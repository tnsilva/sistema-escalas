'use server';

import crypto from 'crypto';
import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { generateAutomaticSchedule } from '@/services/schedule-engine';
import { validateScheduleShifts } from '@/lib/validator';
import {
  createSqliteBackup,
  restoreSqliteBackupFromFileContent,
  verifyBackupIntegrity,
} from '@/services/backup-service';
import { clearSession, createSession, hashPassword, requireUser, verifyPassword } from '@/lib/auth';
import { getActiveStoreId } from '@/lib/store-context';
import { getStoreEntitlements } from '@/lib/plan-guard';
import {
  checkRateLimit,
  getClientIpFromHeaders,
  isValidCpfCnpj,
  isValidEmail,
  resetRateLimit,
  sanitizeRedirectPath,
  withConcurrencyLimit,
} from '@/lib/security';

const DEFAULT_STORE_ID = 'default-store';

type ShiftSnapshot = {
  employeeId: string;
  date: string;
  shiftType: string;
  startTime: string | null;
  endTime: string | null;
  breakStart: string | null;
  breakEnd: string | null;
};

async function getScheduleSnapshot(scheduleId: string): Promise<string> {
  const shifts = await prisma.scheduleShift.findMany({
    where: { scheduleId },
    orderBy: [{ date: 'asc' }, { employeeId: 'asc' }],
  });

  const snapshot: ShiftSnapshot[] = shifts.map((s) => ({
    employeeId: s.employeeId,
    date: s.date,
    shiftType: s.shiftType,
    startTime: s.startTime,
    endTime: s.endTime,
    breakStart: s.breakStart,
    breakEnd: s.breakEnd,
  }));

  return JSON.stringify(snapshot);
}

export async function loginAction(formData: FormData) {
  const email = String(formData.get('email') || '').trim().toLowerCase();
  const password = String(formData.get('password') || '');
  const redirectTo = sanitizeRedirectPath(
    String(formData.get('redirectTo') || '/dashboard'),
    '/dashboard'
  );

  const ip = getClientIpFromHeaders(headers());
  const rateKey = `login:${ip}:${email || 'anon'}`;
  const limit = checkRateLimit(rateKey, 8, 10 * 60 * 1000);
  if (!limit.allowed) {
    redirect('/login?error=ratelimit');
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.active || !verifyPassword(password, user.passwordHash)) {
    redirect('/login?error=1');
  }

  if (user.verificationToken && !user.emailVerified) {
    redirect(`/login?error=unverified&email=${encodeURIComponent(email)}`);
  }

  resetRateLimit(rateKey);
  await createSession({ id: user.id, role: user.role });
  redirect(redirectTo);
}

export async function logoutAction() {
  await clearSession();
  redirect('/login');
}

export async function createUserAction(formData: FormData) {
  const actor = await requireUser('ADMIN');
  const email = String(formData.get('email') || '').trim().toLowerCase();
  const name = String(formData.get('name') || '').trim();
  const role = String(formData.get('role') || 'OPERADORA');
  const password = String(formData.get('password') || '').trim();

  if (!email || !name || password.length < 6) {
    throw new Error('Dados invalidos para criar usuaria.');
  }

  await prisma.user.create({
    data: {
      email,
      name,
      role,
      passwordHash: hashPassword(password),
      active: true,
    },
  });

  const activeStoreId = await getActiveStoreId();
  await prisma.auditLog.create({
    data: {
      storeId: activeStoreId !== 'no-store' ? activeStoreId : undefined,
      userId: actor.id,
      action: 'CREATE_USER',
      details: `Usuario ${email} criado com perfil ${role}.`,
    },
  });

  revalidatePath('/usuarios');
}

export async function toggleUserActiveAction(userId: string, active: boolean) {
  const actor = await requireUser('ADMIN');

  await prisma.user.update({
    where: { id: userId },
    data: { active: !active },
  });

  const activeStoreId = await getActiveStoreId();
  await prisma.auditLog.create({
    data: {
      storeId: activeStoreId !== 'no-store' ? activeStoreId : undefined,
      userId: actor.id,
      action: 'TOGGLE_USER_ACTIVE',
      details: `Usuario ${userId} alterado para ativo=${!active}.`,
    },
  });

  revalidatePath('/usuarios');
}

export async function createEmployeeAction(formData: FormData) {
  await requireUser('SUPERVISORA');
  const storeId = await getActiveStoreId();
  const name = String(formData.get('name') || '').trim();
  const role = String(formData.get('role') || 'ATENDENTE');
  const gender = String(formData.get('gender') || 'NAO_INFORMADO');
  const weeklyHoursTarget = Number(formData.get('weeklyHoursTarget') || 44);
  const canOperateCashier = formData.get('canOperateCashier') === 'on';
  const canOpenStore = formData.get('canOpenStore') === 'on';
  const canCloseStore = formData.get('canCloseStore') === 'on';
  const unavailableDays = formData.getAll('unavailableDays').map((v) => Number(v));

  if (!name) return;
  if (!storeId || storeId === 'no-store') {
    redirect('/unidades');
  }

  const [sub, activeCount] = await Promise.all([
    prisma.subscription.findUnique({ where: { storeId } }),
    prisma.employee.count({ where: { storeId, active: true } }),
  ]);

  if (sub && sub.maxEmployees > 0 && activeCount >= sub.maxEmployees) {
    redirect('/colaboradores?error=limit');
  }

  await prisma.employee.create({
    data: {
      store: { connect: { id: storeId } },
      name,
      role,
      gender,
      weeklyHoursTarget,
      canOperateCashier,
      canOpenStore,
      canCloseStore,
      unavailableDays: JSON.stringify(unavailableDays),
    },
  });

  revalidatePath('/colaboradores');
  revalidatePath('/dashboard');
}

export async function toggleEmployeeActiveAction(id: string, active: boolean) {
  await requireUser('SUPERVISORA');

  await prisma.employee.update({
    where: { id },
    data: { active: !active },
  });

  revalidatePath('/colaboradores');
  revalidatePath('/');
}

export async function updateStoreConfigAction(formData: FormData) {
  await requireUser('GERENTE');
  const storeId = await getActiveStoreId();
  if (!storeId || storeId === 'no-store') {
    redirect('/unidades');
  }

  const payload = {
    storeName: String(formData.get('storeName') || 'Unidade Matriz'),
    regimeType: String(formData.get('regimeType') || '5x2'),
    defaultWeeklyHours: Number(formData.get('defaultWeeklyHours') || 44),
    seasonMode: String(formData.get('seasonMode') || 'NORMAL'),
    minOpeningStaff: Number(formData.get('minOpeningStaff') || 2),
    minClosingStaff: Number(formData.get('minClosingStaff') || 3),
    consecutiveDaysOff: formData.get('consecutiveDaysOff') === 'on',
    requireCashierClosing: formData.get('requireCashierClosing') === 'on',
    supervisorPairRule: formData.get('supervisorPairRule') === 'on',
    maxConsecutiveDays: Number(formData.get('maxConsecutiveDays') || 6),
    maxWeeklyHours: Number(formData.get('maxWeeklyHours') || 44),
    maxDailyHours: Number(formData.get('maxDailyHours') || 9),
    minRestHours: Number(formData.get('minRestHours') || 11),
    legalNightStart: String(formData.get('legalNightStart') || '22:00'),
    maxNightShiftsPerWeek: Number(formData.get('maxNightShiftsPerWeek') || 3),
  };

  await prisma.storeConfig.upsert({
    where: { storeId },
    update: payload,
    create: {
      id: `cfg-${storeId}`,
      storeId,
      ...payload,
    },
  });

  revalidatePath('/regras');
  revalidatePath('/configuracoes');
  revalidatePath('/escalas/gerar');
  revalidatePath('/');
}

export async function updateBackupPolicyAction(formData: FormData) {
  await requireUser('GERENTE');
  const storeId = await getActiveStoreId();
  if (!storeId || storeId === 'no-store') redirect('/unidades');

  await prisma.storeSetting.upsert({
    where: { storeId },
    update: {
      backupAutoEnabled: formData.get('backupAutoEnabled') === 'on',
      backupIntervalHours: Number(formData.get('backupIntervalHours') || 24),
      backupRetentionDays: Number(formData.get('backupRetentionDays') || 30),
      coverageGranularity: Number(formData.get('coverageGranularity') || 30),
      defaultBreakMinutes: Number(formData.get('defaultBreakMinutes') || 60),
    },
    create: {
      storeId,
      locale: 'pt-BR',
      theme: 'light',
      backupAutoEnabled: formData.get('backupAutoEnabled') === 'on',
      backupIntervalHours: Number(formData.get('backupIntervalHours') || 24),
      backupRetentionDays: Number(formData.get('backupRetentionDays') || 30),
      coverageGranularity: Number(formData.get('coverageGranularity') || 30),
      defaultBreakMinutes: Number(formData.get('defaultBreakMinutes') || 60),
    },
  });

  revalidatePath('/configuracoes');
}

export async function saveLaborRuleParamAction(formData: FormData) {
  await requireUser('GERENTE');
  const storeId = await getActiveStoreId();

  const code = String(formData.get('code') || '').trim();
  const value = String(formData.get('value') || '').trim();
  const valueType = String(formData.get('valueType') || 'NUMBER');
  const description = String(formData.get('description') || '').trim();

  if (!code || !value) return;

  await prisma.laborRuleParameter.upsert({
    where: {
      storeId_code: {
        storeId,
        code,
      },
    },
    update: {
      value,
      valueType,
      description,
      active: true,
    },
    create: {
      storeId,
      code,
      value,
      valueType,
      description,
      active: true,
    },
  });

  revalidatePath('/regras');
  revalidatePath('/configuracoes');
}

export async function applyRulePresetAction(formData: FormData) {
  const actor = await requireUser('GERENTE');
  const { getRulePreset } = await import('@/lib/rule-presets');
  const storeId = await getActiveStoreId();
  const presetCode = String(formData.get('presetCode') || '');
  const preset = getRulePreset(presetCode);
  if (!preset) return;

  await prisma.storeConfig.updateMany({
    where: { storeId },
    data: {
      regimeType: preset.regimeType,
      defaultWeeklyHours: preset.defaultWeeklyHours,
      maxWeeklyHours: preset.defaultWeeklyHours,
      maxDailyHours: Math.ceil(preset.maxDailyHours),
      minRestHours: preset.minRestHours,
      maxConsecutiveDays: preset.maxConsecutiveDays,
      consecutiveDaysOff: preset.consecutiveDaysOff,
    },
  });

  const paramsToSync = [
    {
      code: 'MAX_WEEKLY_HOURS',
      value: String(preset.defaultWeeklyHours),
      description: `Teto semanal (${preset.legalBasis})`,
    },
    {
      code: 'MAX_DAILY_HOURS',
      value: String(preset.maxDailyHours),
      description: `Teto diário (${preset.title})`,
    },
    {
      code: 'MIN_REST_HOURS',
      value: String(preset.minRestHours),
      description: 'Descanso interjornada mínimo (CLT Art. 66)',
    },
    {
      code: 'MIN_DSR_HOURS',
      value: String(preset.dsrHours),
      description: `DSR mínimo consecutivo (${preset.legalBasis})`,
    },
    {
      code: 'INTRADAY_BREAK_MIN',
      value: String(preset.intradayBreakMinutes),
      description: 'Intervalo intrajornada mínimo para jornadas > 6h',
    },
    {
      code: 'MAX_CONSECUTIVE_SUNDAYS',
      value: String(preset.maxConsecutiveSundays),
      description: 'Limite de domingos consecutivos antes de alerta',
    },
    {
      code: 'FEMALE_SUNDAY_ALTERNATION',
      value: String(preset.femaleSundayAlternation),
      description: 'Revezamento dominical feminino (1 = domingo sim, outro não | 0 = livre)',
    },
    {
      code: 'ALLOW_ACCUMULATED_DAYS_OFF',
      value: String(preset.allowAccumulatedDaysOff ?? 0),
      description: 'Acúmulo de folgas após ciclo > 7 dias fora da base (1 = sim, 0 = não)',
    },
    {
      code: 'MAX_AWAY_CYCLE_DAYS',
      value: String(preset.maxAwayCycleDays ?? preset.maxConsecutiveDays),
      description: 'Ciclo máximo fora da base antes do gozo das folgas acumuladas',
    },
  ];

  for (const p of paramsToSync) {
    await prisma.laborRuleParameter.upsert({
      where: { storeId_code: { storeId, code: p.code } },
      update: { value: p.value, description: p.description, active: true },
      create: {
        storeId,
        code: p.code,
        value: p.value,
        valueType: 'NUMBER',
        description: p.description,
        active: true,
      },
    });
  }

  await prisma.auditLog.create({
    data: {
      storeId,
      userId: actor.id,
      action: 'APPLY_RULE_PRESET',
      details: `Modelo de regras "${preset.title}" (${preset.legalBasis}) aplicado.`,
    },
  });

  revalidatePath('/regras');
  revalidatePath('/configuracoes');
  revalidatePath('/escalas');
  revalidatePath('/escalas/gerar');
}

export async function generateScheduleAction(formData: FormData) {
  await requireUser('SUPERVISORA');
  const storeId = await getActiveStoreId();
  const entitlements = await getStoreEntitlements(storeId);
  if (!entitlements.hasFeature('AUTO_GENERATOR')) {
    return {
      success: false as const,
      conflicts: [
        'Geração automática disponível a partir do plano Mogesca Pro. Faça upgrade em /assinatura.',
      ],
    };
  }

  const startDate = String(formData.get('startDate'));
  const title = String(formData.get('title') || '').slice(0, 120);
  const rawDays = Number(formData.get('numDays') || 7);
  const numDays = Math.min(Math.max(Number.isFinite(rawDays) ? Math.round(rawDays) : 7, 1), 31);

  const genRate = checkRateLimit(`gen:${storeId}`, 6, 2 * 60 * 1000);
  if (!genRate.allowed) {
    return {
      success: false as const,
      conflicts: [
        `Muitas gerações em sequência. Aguarde ${genRate.retryAfterSeconds}s antes de tentar novamente.`,
      ],
    };
  }

  try {
    const res = await withConcurrencyLimit(`gen-store:${storeId}`, 1, () =>
      withConcurrencyLimit('gen-global', 2, () =>
        generateAutomaticSchedule(startDate, title, storeId, numDays)
      )
    );
    revalidatePath('/escalas');
    revalidatePath('/dashboard');
    return res;
  } catch (err) {
    return {
      success: false as const,
      conflicts: [
        err instanceof Error
          ? err.message
          : 'Sistema ocupado processando outra escala. Tente novamente em instantes.',
      ],
    };
  }
}

export async function updateShiftManualAction(
  shiftId: string,
  scheduleId: string,
  newShiftType: string
) {
  const actor = await requireUser('SUPERVISORA');
  const { resolveShiftPresetForDay, pickStaggeredBreak } = await import('@/lib/shift-times');

  const currentShift = await prisma.scheduleShift.findUnique({
    where: { id: shiftId },
    include: { schedule: true },
  });
  if (!currentShift) return;

  let startTime: string | null = null;
  let endTime: string | null = null;
  let breakStart: string | null = null;
  let breakEnd: string | null = null;

  if (newShiftType !== 'FOLGA') {
    const storeId = currentShift.schedule.storeId;
    const [templates, siblingShifts] = await Promise.all([
      prisma.shiftTemplate.findMany({ where: { storeId, active: true } }),
      prisma.scheduleShift.findMany({
        where: {
          scheduleId,
          date: currentShift.date,
          shiftType: newShiftType,
          id: { not: shiftId },
        },
        select: { breakStart: true, breakEnd: true },
      }),
    ]);

    const preset = resolveShiftPresetForDay(
      newShiftType,
      currentShift.dayOfWeek,
      currentShift.schedule.seasonMode,
      templates
    );

    if (preset) {
      const staggered = pickStaggeredBreak(preset, siblingShifts);
      startTime = preset.startTime;
      endTime = preset.endTime;
      breakStart = staggered.breakStart;
      breakEnd = staggered.breakEnd;
    }
  }

  await prisma.scheduleShift.update({
    where: { id: shiftId },
    data: {
      shiftType: newShiftType,
      startTime,
      endTime,
      breakStart,
      breakEnd,
      isManual: true,
    },
  });

  await prisma.auditLog.create({
    data: {
      scheduleId,
      userId: actor.id,
      action: 'EDICAO_MANUAL',
      details: `Turno alterado manualmente para ${newShiftType}.`,
    },
  });

  revalidatePath('/escalas');
}

export async function updateShiftDetailsAction(
  shiftId: string,
  scheduleId: string,
  payload: {
    shiftType: string;
    startTime: string | null;
    endTime: string | null;
    breakStart: string | null;
    breakEnd: string | null;
  }
) {
  await requireUser('SUPERVISORA');

  await prisma.scheduleShift.update({
    where: { id: shiftId },
    data: {
      shiftType: payload.shiftType,
      startTime: payload.shiftType === 'FOLGA' ? null : payload.startTime,
      endTime: payload.shiftType === 'FOLGA' ? null : payload.endTime,
      breakStart: payload.shiftType === 'FOLGA' ? null : payload.breakStart,
      breakEnd: payload.shiftType === 'FOLGA' ? null : payload.breakEnd,
      isManual: true,
    },
  });

  const latestVersion = await prisma.scheduleVersion.findFirst({
    where: { scheduleId },
    orderBy: { versionNumber: 'desc' },
  });

  await prisma.scheduleVersion.create({
    data: {
      scheduleId,
      versionNumber: (latestVersion?.versionNumber || 0) + 1,
      status: 'RASCUNHO',
      summary: 'Ajuste detalhado de horario/turno',
      snapshotJson: await getScheduleSnapshot(scheduleId),
    },
  });

  await prisma.schedule.update({
    where: { id: scheduleId },
    data: {
      status: 'RASCUNHO',
      version: (latestVersion?.versionNumber || 0) + 1,
    },
  });

  revalidatePath('/escalas');
}

export async function publishScheduleAction(scheduleId: string) {
  const actor = await requireUser('SUPERVISORA');

  const schedule = await prisma.schedule.findUnique({
    where: { id: scheduleId },
    include: { shifts: true },
  });
  if (!schedule) {
    throw new Error('Escala nao encontrada para publicacao.');
  }

  const [employees, config, coverageRequirements, laborParams] = await Promise.all([
    prisma.employee.findMany({
      where: { storeId: schedule.storeId, active: true },
      include: {
        absences: { where: { status: 'ATIVA' } },
        skills: { include: { skill: true } },
      },
    }),
    prisma.storeConfig.findFirst({ where: { storeId: schedule.storeId } }) ||
      prisma.storeConfig.findUnique({ where: { id: 'default' } }),
    prisma.coverageRequirement.findMany({ where: { storeId: schedule.storeId, active: true } }),
    prisma.laborRuleParameter.findMany({ where: { storeId: schedule.storeId, active: true } }),
  ]);

  if (!config) {
    throw new Error('Configuracao da loja nao encontrada para publicacao.');
  }

  const warnings = validateScheduleShifts(
    schedule.shifts,
    employees,
    config,
    coverageRequirements,
    laborParams
  );
  const blocking = warnings.filter((w) => w.severity === 'ERROR');

  if (blocking.length > 0) {
    await prisma.scheduleViolation.createMany({
      data: blocking.map((w) => ({
        scheduleId,
        date: w.date,
        severity: 'ERROR',
        ruleCode: 'VALIDACAO_OPERACIONAL',
        message: w.message,
        isBlocking: true,
      })),
    });

    throw new Error(`Publicacao bloqueada: ${blocking.length} violacao(oes) obrigatoria(s).`);
  }

  await prisma.schedule.update({
    where: { id: scheduleId },
    data: { status: 'PUBLICADA' },
  });

  await prisma.auditLog.create({
    data: {
      scheduleId,
      storeId: schedule.storeId,
      userId: actor.id,
      action: 'PUBLICACAO',
      details: 'Escala marcada como PUBLICADA.',
    },
  });

  const lastVersion = await prisma.scheduleVersion.findFirst({
    where: { scheduleId },
    orderBy: { versionNumber: 'desc' },
  });

  await prisma.scheduleVersion.create({
    data: {
      scheduleId,
      versionNumber: (lastVersion?.versionNumber || 0) + 1,
      status: 'PUBLICADA',
      summary: 'Publicacao da escala sem violacoes bloqueantes.',
      snapshotJson: await getScheduleSnapshot(scheduleId),
      publishedAt: new Date(),
      publishedById: actor.id,
    },
  });

  revalidatePath('/escalas');
  revalidatePath('/');

  return {
    success: true as const,
    scheduleId,
  };
}

export async function createAvailabilityAction(formData: FormData) {
  await requireUser('SUPERVISORA');

  const employeeId = String(formData.get('employeeId') || '');
  const dayOfWeek = Number(formData.get('dayOfWeek') || 0);
  const startTime = String(formData.get('startTime') || '09:00');
  const endTime = String(formData.get('endTime') || '18:00');
  const isRequired = formData.get('isRequired') === 'on';

  if (!employeeId) return;

  await prisma.availability.create({
    data: {
      employeeId,
      dayOfWeek,
      startTime,
      endTime,
      isRecurring: true,
      isRequired,
    },
  });

  revalidatePath('/disponibilidade');
}

export async function createAbsenceAction(formData: FormData) {
  await requireUser('SUPERVISORA');

  const employeeId = String(formData.get('employeeId') || '');
  const startDate = String(formData.get('startDate') || '');
  const endDate = String(formData.get('endDate') || '');
  const type = String(formData.get('type') || 'FOLGA_SOLICITADA');
  const reason = String(formData.get('reason') || '');

  if (!employeeId || !startDate || !endDate) return;

  await prisma.absence.create({
    data: {
      employeeId,
      startDate,
      endDate,
      type,
      reason,
      status: 'ATIVA',
    },
  });

  revalidatePath('/disponibilidade');
}

export async function createWorkRegimeAction(formData: FormData) {
  await requireUser('GERENTE');

  const storeId = await getActiveStoreId();
  if (!storeId || storeId === 'no-store') redirect('/unidades');

  const name = String(formData.get('name') || '').trim();
  if (!name) return;

  await prisma.workRegime.create({
    data: {
      storeId,
      name,
      weeklyHours: Number(formData.get('weeklyHours') || 44),
      daysPerWeek: Number(formData.get('daysPerWeek') || 5),
      minDailyHours: Number(formData.get('minDailyHours') || 6),
      maxDailyHours: Number(formData.get('maxDailyHours') || 9),
      minRestHours: Number(formData.get('minRestHours') || 11),
      maxConsecutiveDays: Number(formData.get('maxConsecutiveDays') || 6),
    },
  });

  revalidatePath('/jornadas');
}

export async function createContractAction(formData: FormData) {
  await requireUser('GERENTE');

  const employeeId = String(formData.get('employeeId') || '');
  const workRegimeId = String(formData.get('workRegimeId') || '');
  const startDate = String(formData.get('startDate') || '');
  if (!employeeId || !workRegimeId || !startDate) return;

  await prisma.contract.create({
    data: {
      employeeId,
      workRegimeId,
      weeklyHours: Number(formData.get('weeklyHours') || 44),
      startDate,
      endDate: String(formData.get('endDate') || '') || null,
      isActive: true,
    },
  });

  revalidatePath('/jornadas');
}

export async function createOperatingTemplateAction(formData: FormData) {
  await requireUser('GERENTE');
  const storeId = await getActiveStoreId();
  if (!storeId || storeId === 'no-store') redirect('/unidades');

  const name = String(formData.get('name') || '').trim();
  if (!name) return;

  await prisma.operatingTemplate.create({
    data: {
      storeId,
      name,
      seasonMode: String(formData.get('seasonMode') || 'NORMAL'),
      startDate: String(formData.get('startDate') || '') || null,
      endDate: String(formData.get('endDate') || '') || null,
      isDefault: formData.get('isDefault') === 'on',
    },
  });

  revalidatePath('/funcionamento');
}

export async function createCoverageRequirementAction(formData: FormData) {
  await requireUser('GERENTE');
  const storeId = await getActiveStoreId();
  if (!storeId || storeId === 'no-store') redirect('/unidades');

  const startTime = String(formData.get('startTime') || '11:00');
  const endTime = String(formData.get('endTime') || '22:00');

  await prisma.coverageRequirement.create({
    data: {
      storeId,
      templateId: String(formData.get('templateId') || '') || null,
      dayOfWeek: formData.get('dayOfWeek') ? Number(formData.get('dayOfWeek')) : null,
      specificDate: String(formData.get('specificDate') || '') || null,
      startTime,
      endTime,
      minStaff: Number(formData.get('minStaff') || 2),
      desiredStaff: Number(formData.get('desiredStaff') || 3),
      requiredSkillsJson: JSON.stringify(formData.getAll('requiredSkills').map(String)),
      priority: Number(formData.get('priority') || 1),
    },
  });

  revalidatePath('/cobertura');
}

export async function createRuleAction(formData: FormData) {
  await requireUser('GERENTE');
  const storeId = await getActiveStoreId();
  if (!storeId || storeId === 'no-store') redirect('/unidades');

  const title = String(formData.get('title') || '').trim();
  if (!title) return;

  await prisma.scheduleRule.create({
    data: {
      storeId,
      title,
      description: String(formData.get('description') || ''),
      category: String(formData.get('category') || 'OPERACIONAL'),
      ruleType: String(formData.get('ruleType') || 'FIXED'),
      isHardRule: formData.get('isHardRule') === 'on',
      priority: Number(formData.get('priority') || 1),
      scope: String(formData.get('scope') || 'GLOBAL'),
      active: true,
      paramsJson: String(formData.get('paramsJson') || '{}'),
    },
  });

  revalidatePath('/regras');
}

export async function createDemandForecastAction(formData: FormData) {
  await requireUser('GERENTE');
  const storeId = await getActiveStoreId();
  if (!storeId || storeId === 'no-store') redirect('/unidades');

  const date = String(formData.get('date') || '');
  if (!date) return;

  await prisma.demandForecast.create({
    data: {
      storeId,
      date,
      startTime: String(formData.get('startTime') || '11:00'),
      endTime: String(formData.get('endTime') || '22:00'),
      demandLevel: String(formData.get('demandLevel') || 'NORMAL'),
      notes: String(formData.get('notes') || ''),
    },
  });

  revalidatePath('/cobertura');
}

export async function updateThemeAction(formData: FormData) {
  await requireUser('GERENTE');
  const storeId = await getActiveStoreId();
  if (!storeId || storeId === 'no-store') redirect('/unidades');

  const theme = String(formData.get('theme') || 'light');

  await prisma.storeSetting.upsert({
    where: { storeId },
    update: { theme },
    create: {
      storeId,
      locale: 'pt-BR',
      theme,
      coverageGranularity: 30,
      defaultBreakMinutes: 60,
    },
  });

  revalidatePath('/configuracoes');
  revalidatePath('/');
}

export async function createBackupAction() {
  const actor = await requireUser('GERENTE');
  const limit = checkRateLimit(`backup:${actor.id}`, 3, 5 * 60 * 1000);
  if (!limit.allowed) {
    throw new Error(
      `Limite de backups manuais atingido. Aguarde ${limit.retryAfterSeconds}s antes de gerar outro.`
    );
  }
  const backup = await withConcurrencyLimit('backup-global', 1, () => createSqliteBackup());
  const trigger = 'MANUAL' as const;

  await prisma.backupRecord.create({
    data: {
      storeId: DEFAULT_STORE_ID,
      fileName: backup.fileName,
      filePath: backup.filePath,
      sizeBytes: backup.sizeBytes,
      checksum: backup.checksum,
      status: 'READY',
      trigger,
    },
  });

  await prisma.backupJobRun.create({
    data: {
      storeId: DEFAULT_STORE_ID,
      status: 'SUCCESS',
      trigger,
      details: `Backup ${backup.fileName} gerado com sucesso.`,
    },
  });

  await prisma.auditLog.create({
    data: {
      storeId: DEFAULT_STORE_ID,
      userId: actor.id,
      action: 'CREATE_BACKUP',
      details: `Backup ${backup.fileName} criado com trigger ${trigger}.`,
    },
  });

  revalidatePath('/configuracoes');
}

export async function runAutoBackupAction() {
  const actor = await requireUser('GERENTE');
  const settings = await prisma.storeSetting.findUnique({ where: { storeId: DEFAULT_STORE_ID } });

  if (!settings?.backupAutoEnabled) {
    await prisma.backupJobRun.create({
      data: {
        storeId: DEFAULT_STORE_ID,
        status: 'SKIPPED',
        trigger: 'AUTO',
        details: 'Execucao ignorada: backup automatico desabilitado.',
      },
    });
    return;
  }

  const now = new Date();
  const last = settings.lastAutoBackupAt;
  const intervalMs = settings.backupIntervalHours * 60 * 60 * 1000;

  if (last && now.getTime() - last.getTime() < intervalMs) {
    await prisma.backupJobRun.create({
      data: {
        storeId: DEFAULT_STORE_ID,
        status: 'SKIPPED',
        trigger: 'AUTO',
        details: 'Execucao ignorada: janela minima ainda nao atingida.',
      },
    });
    return;
  }

  const backup = await createSqliteBackup();

  await prisma.backupRecord.create({
    data: {
      storeId: DEFAULT_STORE_ID,
      fileName: backup.fileName,
      filePath: backup.filePath,
      sizeBytes: backup.sizeBytes,
      checksum: backup.checksum,
      status: 'READY',
      trigger: 'AUTO',
    },
  });

  await prisma.storeSetting.update({
    where: { storeId: DEFAULT_STORE_ID },
    data: { lastAutoBackupAt: now },
  });

  const cutoff = new Date(Date.now() - settings.backupRetentionDays * 24 * 60 * 60 * 1000);
  await prisma.backupRecord.deleteMany({
    where: {
      storeId: DEFAULT_STORE_ID,
      createdAt: { lt: cutoff },
    },
  });

  await prisma.backupJobRun.create({
    data: {
      storeId: DEFAULT_STORE_ID,
      status: 'SUCCESS',
      trigger: 'AUTO',
      details: `Backup automatico ${backup.fileName} executado.`,
    },
  });

  await prisma.auditLog.create({
    data: {
      storeId: DEFAULT_STORE_ID,
      userId: actor.id,
      action: 'AUTO_BACKUP_RUN',
      details: `Execucao manual do agendamento automatico: ${backup.fileName}.`,
    },
  });

  revalidatePath('/configuracoes');
}

export async function restoreBackupAction(formData: FormData) {
  const actor = await requireUser('GERENTE');

  const file = formData.get('backupFile');
  if (!(file instanceof File)) {
    throw new Error('Arquivo de backup nao informado.');
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  await restoreSqliteBackupFromFileContent(file.name, bytes);

  await prisma.auditLog.create({
    data: {
      action: 'RESTORE_BACKUP',
      details: `Restore executado a partir de ${file.name}.`,
      storeId: DEFAULT_STORE_ID,
      userId: actor.id,
    },
  });

  revalidatePath('/');
  revalidatePath('/configuracoes');
}

export async function verifyBackupAction(backupId: string) {
  await requireUser('GERENTE');

  const record = await prisma.backupRecord.findUnique({ where: { id: backupId } });
  if (!record) {
    throw new Error('Backup nao encontrado.');
  }

  const result = await verifyBackupIntegrity(record.filePath, record.checksum);

  await prisma.backupRecord.update({
    where: { id: backupId },
    data: {
      checksum: result.checksum,
      sizeBytes: result.sizeBytes,
      status: result.ok ? 'VERIFIED' : 'CHECKSUM_MISMATCH',
    },
  });

  await prisma.auditLog.create({
    data: {
      storeId: DEFAULT_STORE_ID,
      action: 'VERIFY_BACKUP',
      details: `Backup ${record.fileName} verificado com status ${result.ok ? 'VERIFIED' : 'CHECKSUM_MISMATCH'}.`,
    },
  });

  revalidatePath('/configuracoes');
}

export async function registerAction(formData: FormData) {
  const ip = getClientIpFromHeaders(headers());
  const regLimit = checkRateLimit(`register:${ip}`, 10, 15 * 60 * 1000);
  if (!regLimit.allowed) {
    redirect('/cadastro?error=ratelimit');
  }

  const { sendVerificationEmail } = await import('@/lib/mailer');
  const name = String(formData.get('name') || '').trim();
  const email = String(formData.get('email') || '').trim().toLowerCase();
  const password = String(formData.get('password') || '');
  const companyName = String(formData.get('companyName') || '').trim();

  if (!name || !email || password.length < 6 || !companyName) {
    redirect('/cadastro?error=invalid');
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    redirect('/cadastro?error=exists');
  }

  const slugBase = companyName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const org = await prisma.organization.create({
    data: {
      name: companyName,
      slug: `${slugBase || 'empresa'}-${Date.now().toString(36)}`,
    },
  });

  const verificationToken = crypto.randomBytes(24).toString('hex');
  const verificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);

  const user = await prisma.user.create({
    data: {
      organizationId: org.id,
      name,
      email,
      role: 'GERENTE',
      active: true,
      passwordHash: hashPassword(password),
      emailVerified: null,
      verificationToken,
      verificationExpires,
    },
  });

  const storeId = crypto.randomUUID();

  await prisma.store.create({
    data: {
      id: storeId,
      organizationId: org.id,
      name: companyName,
      timezone: 'America/Sao_Paulo',
      active: true,
    },
  });

  await prisma.storeSetting.create({
    data: {
      storeId,
      locale: 'pt-BR',
      theme: 'light',
      coverageGranularity: 30,
      defaultBreakMinutes: 60,
    },
  });

  await prisma.storeConfig.create({
    data: {
      id: `cfg-${storeId}`,
      storeId,
      storeName: companyName,
    },
  });

  const trialEnd = new Date();
  trialEnd.setDate(trialEnd.getDate() + 14);
  await prisma.subscription.create({
    data: {
      storeId,
      planCode: 'PRO',
      billingCycle: 'MONTHLY',
      status: 'TRIAL',
      priceCents: 9990,
      maxUnits: 1,
      maxEmployees: 15,
      currentPeriodEnd: trialEnd,
    },
  });

  await prisma.auditLog.create({
    data: {
      storeId,
      userId: user.id,
      action: 'REGISTER_ACCOUNT',
      details: `Nova conta e unidade inicial "${companyName}" cadastrada por ${email}.`,
    },
  });

  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || '';
  const verifyPath = `/confirmar-email?token=${verificationToken}`;
  const verifyUrl = baseUrl ? `${baseUrl}${verifyPath}` : verifyPath;
  const mailRes = await sendVerificationEmail({ to: email, name, verifyUrl });

  if (mailRes.sent) {
    redirect(`/cadastro?pending=1&email=${encodeURIComponent(email)}`);
  }
  redirect(
    `/cadastro?pending=1&email=${encodeURIComponent(email)}&verifyUrl=${encodeURIComponent(verifyPath)}`
  );
}

export async function resendVerificationAction(formData: FormData) {
  const { sendVerificationEmail } = await import('@/lib/mailer');
  const email = String(formData.get('email') || '').trim().toLowerCase();
  if (!email) redirect('/login');

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || user.emailVerified) {
    redirect('/login?verified=1');
  }

  const verificationToken = crypto.randomBytes(24).toString('hex');
  const verificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);
  await prisma.user.update({
    where: { id: user.id },
    data: { verificationToken, verificationExpires },
  });

  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || '';
  const verifyPath = `/confirmar-email?token=${verificationToken}`;
  const mailRes = await sendVerificationEmail({
    to: email,
    name: user.name,
    verifyUrl: baseUrl ? `${baseUrl}${verifyPath}` : verifyPath,
  });

  if (mailRes.sent) {
    redirect(`/cadastro?pending=1&email=${encodeURIComponent(email)}`);
  }
  redirect(
    `/cadastro?pending=1&email=${encodeURIComponent(email)}&verifyUrl=${encodeURIComponent(verifyPath)}`
  );
}

export async function createStoreAction(formData: FormData) {
  const actor = await requireUser('GERENTE');
  const { cookies } = await import('next/headers');
  const name = String(formData.get('name') || '').trim();
  const companyName = String(formData.get('companyName') || '').trim();
  const timezone = String(formData.get('timezone') || 'America/Sao_Paulo').trim();

  if (!name) {
    throw new Error('Nome da unidade obrigatorio.');
  }

  let organizationId = actor.organizationId || null;
  if (!organizationId) {
    const orgLabel = companyName || name;
    const slugBase = orgLabel
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const org = await prisma.organization.create({
      data: {
        name: orgLabel,
        slug: `${slugBase || 'empresa'}-${Date.now().toString(36)}`,
      },
    });
    organizationId = org.id;
    await prisma.user.update({
      where: { id: actor.id },
      data: { organizationId },
    });
  }

  const activeStoreId = await getActiveStoreId();
  const [entitlements, sub, storesCount] = await Promise.all([
    getStoreEntitlements(activeStoreId),
    activeStoreId !== 'no-store'
      ? prisma.subscription.findUnique({ where: { storeId: activeStoreId } })
      : Promise.resolve(null),
    prisma.store.count({ where: { organizationId, active: true } }),
  ]);

  if (
    storesCount >= 1 &&
    (!entitlements.hasFeature('MULTI_UNIT') || (sub && sub.maxUnits > 0 && storesCount >= sub.maxUnits))
  ) {
    redirect('/unidades?error=limit');
  }

  const storeId = crypto.randomUUID();
  const store = await prisma.store.create({
    data: {
      id: storeId,
      organizationId,
      name,
      timezone,
      active: true,
    },
  });

  await prisma.storeSetting.create({
    data: {
      storeId: store.id,
      locale: 'pt-BR',
      theme: 'light',
      coverageGranularity: 30,
      defaultBreakMinutes: 60,
    },
  });

  await prisma.storeConfig.create({
    data: {
      id: `cfg-${store.id}`,
      storeId: store.id,
      storeName: name,
    },
  });

  await prisma.auditLog.create({
    data: {
      storeId: store.id,
      userId: actor.id,
      action: 'CREATE_STORE',
      details: `Unidade "${name}" adicionada ao grupo.`,
    },
  });

  cookies().set('mogesca_store', store.id, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });

  revalidatePath('/', 'layout');
  revalidatePath('/unidades');
  revalidatePath('/dashboard');
}

export async function switchStoreAction(storeId: string) {
  const actor = await requireUser('OPERADORA');
  const { cookies } = await import('next/headers');
  const store = await prisma.store.findUnique({ where: { id: storeId } });
  if (!store) return;

  if (actor.role !== 'ADMIN' && (!actor.organizationId || store.organizationId !== actor.organizationId)) {
    throw new Error('Sem permissao para acessar esta unidade.');
  }

  cookies().set('mogesca_store', store.id, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });

  revalidatePath('/', 'layout');
  revalidatePath('/dashboard');
  revalidatePath('/unidades');
}

export async function subscribeAsaasAction(formData: FormData) {
  const actor = await requireUser('GERENTE');
  const { resolvePlan, getPlanPriceCents } = await import('@/lib/plans');
  const {
    createOrFindAsaasCustomer,
    createAsaasSubscription,
    getSubscriptionLatestInvoiceUrl,
    isAsaasConfigured,
  } = await import('@/services/asaas-service');

  if (!isAsaasConfigured()) {
    redirect(
      '/assinatura?error=' +
        encodeURIComponent(
          'O pagamento online está temporariamente indisponível. Tente novamente em instantes ou fale com o suporte.'
        )
    );
  }

  const storeId = await getActiveStoreId();
  if (!storeId || storeId === 'no-store') redirect('/unidades');
  const rawPlanCode = String(formData.get('planCode') || 'PRO');
  const plan = resolvePlan(rawPlanCode);
  if (plan.code === 'ENTERPRISE' || plan.monthlyPriceCents === 0) {
    redirect(
      '/assinatura?error=' +
        encodeURIComponent('O plano Enterprise possui proposta personalizada sob consulta.')
    );
  }

  const rawCycle = String(formData.get('billingCycle') || 'MONTHLY');
  const billingCycle: 'MONTHLY' | 'YEARLY' = rawCycle === 'YEARLY' ? 'YEARLY' : 'MONTHLY';
  const rawBillingType = String(formData.get('billingType') || 'UNDEFINED');
  const allowedBillingTypes = new Set(['UNDEFINED', 'PIX', 'BOLETO', 'CREDIT_CARD']);
  const billingType = (
    allowedBillingTypes.has(rawBillingType) ? rawBillingType : 'UNDEFINED'
  ) as 'UNDEFINED' | 'PIX' | 'BOLETO' | 'CREDIT_CARD';

  const customerName = String(formData.get('customerName') || '').trim().slice(0, 120);
  const customerEmail = String(formData.get('customerEmail') || '').trim().toLowerCase();
  const cpfCnpj = String(formData.get('cpfCnpj') || '').trim();

  const subLimit = checkRateLimit(`sub:${storeId}`, 5, 10 * 60 * 1000);
  if (!subLimit.allowed) {
    redirect(
      '/assinatura?error=' +
        encodeURIComponent(
          `Muitas tentativas de assinatura em sequência. Aguarde ${subLimit.retryAfterSeconds}s.`
        )
    );
  }

  if (!customerName || !isValidEmail(customerEmail) || !isValidCpfCnpj(cpfCnpj)) {
    redirect(
      '/assinatura?error=' +
        encodeURIComponent('Preencha nome/razão social, e-mail válido e CPF ou CNPJ válido.')
    );
  }

  const priceCents = getPlanPriceCents(plan.code, billingCycle);

  try {
    const existingSub = await prisma.subscription.findUnique({ where: { storeId } });
    await withConcurrencyLimit(`subscription:${storeId}`, 1, async () => {
      const customer = await createOrFindAsaasCustomer({
        name: customerName,
        email: customerEmail,
        cpfCnpj,
      });

      const asaasSub = await createAsaasSubscription({
        customerId: customer.id,
        billingType,
        valueReais: priceCents / 100,
        cycle: billingCycle,
        description: `${plan.name} (${billingCycle === 'YEARLY' ? 'Anual' : 'Mensal'})`,
        externalReference: `${storeId}:${plan.code}`,
      });

      const invoiceUrl = await getSubscriptionLatestInvoiceUrl(asaasSub.id).catch(() => null);

      // Preserve the current billing agreement until the replacement exists.
      if (
        existingSub?.asaasSubscriptionId &&
        existingSub.asaasSubscriptionId !== asaasSub.id &&
        existingSub.status !== 'CANCELED'
      ) {
        const { cancelAsaasSubscription } = await import('@/services/asaas-service');
        try {
          await cancelAsaasSubscription(existingSub.asaasSubscriptionId);
        } catch (error) {
          await cancelAsaasSubscription(asaasSub.id).catch(() => undefined);
          throw error;
        }
      }

      await prisma.subscription.upsert({
        where: { storeId },
        update: {
          planCode: plan.code,
          billingCycle,
          status: 'TRIAL',
          asaasCustomerId: customer.id,
          asaasSubscriptionId: asaasSub.id,
          invoiceUrl,
          billingType,
          priceCents,
          maxUnits: plan.maxUnits,
          maxEmployees: plan.maxEmployees,
        },
        create: {
          storeId,
          planCode: plan.code,
          billingCycle,
          status: 'TRIAL',
          asaasCustomerId: customer.id,
          asaasSubscriptionId: asaasSub.id,
          invoiceUrl,
          billingType,
          priceCents,
          maxUnits: plan.maxUnits,
          maxEmployees: plan.maxEmployees,
        },
      });
    });

    await prisma.auditLog.create({
      data: {
        storeId,
        userId: actor.id,
        action: 'CREATE_SUBSCRIPTION',
        details: `Assinatura Asaas ${plan.name} (${billingCycle}) criada.`,
      },
    });
  } catch (err) {
    console.error('[createSubscriptionAction]', err);
    const raw = err instanceof Error ? err.message : '';
    const isSafeUserMsg =
      raw.includes('CPF') ||
      raw.includes('CNPJ') ||
      raw.includes('pagamento') ||
      raw.includes('plano');
    const msg = isSafeUserMsg
      ? raw
      : 'Não foi possível concluir a assinatura neste momento. Verifique os dados informados (nome e CPF/CNPJ) e tente novamente.';
    redirect('/assinatura?error=' + encodeURIComponent(msg));
  }

  revalidatePath('/assinatura');
  redirect('/assinatura?success=created');
}

export async function cancelSubscriptionAction() {
  const actor = await requireUser('GERENTE');
  const { cancelAsaasSubscription, isAsaasConfigured } = await import('@/services/asaas-service');

  const storeId = await getActiveStoreId();
  if (!storeId || storeId === 'no-store') redirect('/unidades');
  const sub = await prisma.subscription.findUnique({ where: { storeId } });
  if (!sub) return;

  if (sub.asaasSubscriptionId && isAsaasConfigured()) {
    await cancelAsaasSubscription(sub.asaasSubscriptionId);
  }

  await prisma.subscription.update({
    where: { id: sub.id },
    data: { status: 'CANCELED' },
  });

  await prisma.auditLog.create({
    data: {
      storeId,
      userId: actor.id,
      action: 'CANCEL_SUBSCRIPTION',
      details: `Assinatura ${sub.planCode} cancelada.`,
    },
  });

  revalidatePath('/assinatura');
}

export async function createShiftTemplateAction(formData: FormData) {
  await requireUser('GERENTE');
  const storeId = await getActiveStoreId();
  const code = String(formData.get('code') || 'ABERTURA');
  const name = String(formData.get('name') || '').trim();
  const dayType = String(formData.get('dayType') || 'ALL');
  const seasonMode = String(formData.get('seasonMode') || 'ALL');
  const startTime = String(formData.get('startTime') || '10:00');
  const endTime = String(formData.get('endTime') || '19:24');
  const breakStart = String(formData.get('breakStart') || '') || null;
  const breakEnd = String(formData.get('breakEnd') || '') || null;

  if (!name) return;

  await prisma.shiftTemplate.create({
    data: {
      storeId,
      code,
      name,
      dayType,
      seasonMode,
      startTime,
      endTime,
      breakStart,
      breakEnd,
      active: true,
    },
  });

  revalidatePath('/funcionamento');
  revalidatePath('/escalas');
}

export async function deleteShiftTemplateAction(id: string) {
  await requireUser('GERENTE');
  await prisma.shiftTemplate.delete({ where: { id } });
  revalidatePath('/funcionamento');
}

export async function createSwapRequestAction(formData: FormData) {
  await requireUser('OPERADORA');
  const storeId = await getActiveStoreId();
  const entitlements = await getStoreEntitlements(storeId);
  if (!entitlements.hasFeature('SWAPS')) {
    redirect('/trocas?error=plan');
  }
  const scheduleId = String(formData.get('scheduleId') || '');
  const requesterId = String(formData.get('requesterId') || '');
  const targetEmployeeId = String(formData.get('targetEmployeeId') || '');
  const date = String(formData.get('date') || '');
  const targetDate = String(formData.get('targetDate') || '') || date;
  const reason = String(formData.get('reason') || '').trim();

  if (!scheduleId || !requesterId || !targetEmployeeId || !date || requesterId === targetEmployeeId) {
    redirect('/trocas?error=invalid');
  }

  await prisma.shiftSwapRequest.create({
    data: {
      storeId,
      scheduleId,
      requesterId,
      targetEmployeeId,
      date,
      targetDate,
      reason: reason || null,
      status: 'PENDENTE',
    },
  });

  revalidatePath('/trocas');
  redirect('/trocas?success=created');
}

export async function reviewSwapRequestAction(requestId: string, decision: 'APROVADA' | 'RECUSADA') {
  const actor = await requireUser('SUPERVISORA');

  const req = await prisma.shiftSwapRequest.findUnique({ where: { id: requestId } });
  if (!req || req.status !== 'PENDENTE') return;

  if (decision === 'APROVADA') {
    const d1 = req.date;
    const d2 = req.targetDate || req.date;
    const [shiftA, shiftB] = await Promise.all([
      prisma.scheduleShift.findFirst({
        where: { scheduleId: req.scheduleId, employeeId: req.requesterId, date: d1 },
      }),
      prisma.scheduleShift.findFirst({
        where: { scheduleId: req.scheduleId, employeeId: req.targetEmployeeId, date: d2 },
      }),
    ]);

    if (shiftA && shiftB) {
      await prisma.$transaction([
        prisma.scheduleShift.update({
          where: { id: shiftA.id },
          data: {
            shiftType: shiftB.shiftType,
            startTime: shiftB.startTime,
            endTime: shiftB.endTime,
            breakStart: shiftB.breakStart,
            breakEnd: shiftB.breakEnd,
            isManual: true,
          },
        }),
        prisma.scheduleShift.update({
          where: { id: shiftB.id },
          data: {
            shiftType: shiftA.shiftType,
            startTime: shiftA.startTime,
            endTime: shiftA.endTime,
            breakStart: shiftA.breakStart,
            breakEnd: shiftA.breakEnd,
            isManual: true,
          },
        }),
      ]);
    }
  }

  await prisma.shiftSwapRequest.update({
    where: { id: requestId },
    data: {
      status: decision,
      reviewedById: actor.id,
      reviewedAt: new Date(),
    },
  });

  await prisma.auditLog.create({
    data: {
      storeId: req.storeId,
      userId: actor.id,
      scheduleId: req.scheduleId,
      action: `SWAP_${decision}`,
      details: `Solicitacao de troca ${req.id} marcada como ${decision}.`,
    },
  });

  revalidatePath('/trocas');
  revalidatePath('/escalas');
}

export async function createScenarioAction(formData: FormData) {
  await requireUser('SUPERVISORA');
  const storeId = await getActiveStoreId();
  const entitlements = await getStoreEntitlements(storeId);
  if (!entitlements.hasFeature('SCENARIOS')) {
    redirect('/cenarios?error=plan');
  }

  const name = String(formData.get('name') || '').trim();
  const description = String(formData.get('description') || '').trim() || null;
  const regimeType = String(formData.get('regimeType') || '5x2');
  const seasonMode = String(formData.get('seasonMode') || 'NORMAL');
  const weeklyHours = Number(formData.get('weeklyHours') || 44);
  const minOpeningStaff = Number(formData.get('minOpeningStaff') || 2);
  const minClosingStaff = Number(formData.get('minClosingStaff') || 3);
  const demandBoostPct = Number(formData.get('demandBoostPct') || 0);

  if (!name) return;

  const activeEmployees = await prisma.employee.findMany({
    where: { storeId, active: true },
  });

  const daysWorkedPerPerson = regimeType === '5x2' ? 5 : 6;
  const dailyReqSlots = minOpeningStaff + minClosingStaff;
  const requiredPersonDays = Math.ceil(dailyReqSlots * 7 * (1 + demandBoostPct / 100));
  const availablePersonDays = activeEmployees.length * daysWorkedPerPerson;
  const plannedHours = activeEmployees.length * weeklyHours;

  const deficit = Math.max(0, requiredPersonDays - availablePersonDays);
  const hasOpener = activeEmployees.some((e) => e.canOpenStore);
  const hasCashier = activeEmployees.some((e) => e.canOperateCashier);
  const conflictsCount = (deficit > 0 ? 1 : 0) + (hasOpener ? 0 : 1) + (hasCashier ? 0 : 1);
  const coverageScore =
    requiredPersonDays > 0
      ? Math.min(100, Math.round((availablePersonDays / requiredPersonDays) * 100))
      : 100;

  await prisma.scenario.create({
    data: {
      storeId,
      name,
      description,
      regimeType,
      seasonMode,
      weeklyHours,
      minOpeningStaff,
      minClosingStaff,
      demandBoostPct,
      plannedHours,
      conflictsCount,
      coverageScore,
    },
  });

  revalidatePath('/cenarios');
}

export async function duplicateScenarioAction(scenarioId: string) {
  await requireUser('SUPERVISORA');
  const existing = await prisma.scenario.findUnique({ where: { id: scenarioId } });
  if (!existing) return;

  await prisma.scenario.create({
    data: {
      storeId: existing.storeId,
      name: `${existing.name} (Cópia)`,
      description: existing.description,
      regimeType: existing.regimeType,
      seasonMode: existing.seasonMode,
      weeklyHours: existing.weeklyHours,
      minOpeningStaff: existing.minOpeningStaff,
      minClosingStaff: existing.minClosingStaff,
      demandBoostPct: existing.demandBoostPct,
      plannedHours: existing.plannedHours,
      conflictsCount: existing.conflictsCount,
      coverageScore: existing.coverageScore,
    },
  });

  revalidatePath('/cenarios');
}

export async function promoteScenarioAction(scenarioId: string) {
  await requireUser('GERENTE');
  const sc = await prisma.scenario.findUnique({ where: { id: scenarioId } });
  if (!sc) return;

  await prisma.storeConfig.upsert({
    where: { storeId: sc.storeId },
    update: {
      regimeType: sc.regimeType,
      seasonMode: sc.seasonMode,
      defaultWeeklyHours: sc.weeklyHours,
      minOpeningStaff: sc.minOpeningStaff,
      minClosingStaff: sc.minClosingStaff,
    },
    create: {
      id: sc.storeId === 'default-store' ? 'default' : `cfg-${sc.storeId}`,
      storeId: sc.storeId,
      storeName: 'Unidade',
      regimeType: sc.regimeType,
      seasonMode: sc.seasonMode,
      defaultWeeklyHours: sc.weeklyHours,
      minOpeningStaff: sc.minOpeningStaff,
      minClosingStaff: sc.minClosingStaff,
    },
  });

  revalidatePath('/regras');
  revalidatePath('/escalas/gerar');
  redirect('/escalas/gerar');
}

export async function createSpecialDayAction(formData: FormData) {
  await requireUser('GERENTE');
  const storeId = await getActiveStoreId();
  const date = String(formData.get('date') || '');
  const name = String(formData.get('name') || '').trim();
  const type = String(formData.get('type') || 'FERIADO');

  if (!date || !name) return;

  await prisma.specialDay.create({
    data: {
      storeId,
      date,
      name,
      type,
    },
  });

  revalidatePath('/funcionamento');
}

export async function fetchWeatherDemandAction(formData: FormData) {
  await requireUser('GERENTE');
  const storeId = await getActiveStoreId();
  const entitlements = await getStoreEntitlements(storeId);
  if (!entitlements.hasFeature('DEMAND_WEATHER')) {
    redirect('/cobertura?error=plan');
  }
  const lat = Number(formData.get('lat') || -22.9056); // Campinas default
  const lon = Number(formData.get('lon') || -47.0608);

  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=temperature_2m_max,precipitation_sum&timezone=America%2FSao_Paulo&forecast_days=7`;
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) {
    redirect('/cobertura?error=weather');
  }

  const data = (await res.json()) as {
    daily?: {
      time: string[];
      temperature_2m_max: number[];
      precipitation_sum: number[];
    };
  };

  if (data.daily) {
    for (let i = 0; i < data.daily.time.length; i++) {
      const date = data.daily.time[i];
      const tempMax = data.daily.temperature_2m_max[i] ?? 25;
      const rain = data.daily.precipitation_sum[i] ?? 0;

      let demandLevel = 'NORMAL';
      if (rain >= 10) demandLevel = 'BAIXA';
      else if (tempMax >= 30) demandLevel = 'ALTA';

      const notes = `Fonte: Open-Meteo (Confiança média) • Máx ${tempMax.toFixed(1)}°C • Chuva ${rain.toFixed(1)}mm`;

      await prisma.demandForecast.create({
        data: {
          storeId,
          date,
          startTime: '10:00',
          endTime: '22:00',
          demandLevel,
          notes,
        },
      });
    }
  }

  revalidatePath('/cobertura');
  redirect('/cobertura?success=weather');
}

export async function adminUpdateSubscriptionAction(formData: FormData) {
  const actor = await requireUser('ADMIN');
  const { resolvePlan } = await import('@/lib/plans');

  const storeId = String(formData.get('storeId') || '');
  const planCode = String(formData.get('planCode') || 'PRO');
  const status = String(formData.get('status') || 'ACTIVE');

  if (!storeId) return;
  const plan = resolvePlan(planCode);
  const periodEnd = new Date();
  periodEnd.setDate(periodEnd.getDate() + 30);

  await prisma.subscription.upsert({
    where: { storeId },
    update: {
      planCode: plan.code,
      status,
      priceCents: plan.monthlyPriceCents,
      maxUnits: plan.maxUnits,
      maxEmployees: plan.maxEmployees,
      currentPeriodEnd: periodEnd,
    },
    create: {
      storeId,
      planCode: plan.code,
      billingCycle: 'MONTHLY',
      status,
      priceCents: plan.monthlyPriceCents,
      maxUnits: plan.maxUnits,
      maxEmployees: plan.maxEmployees,
      currentPeriodEnd: periodEnd,
    },
  });

  await prisma.auditLog.create({
    data: {
      storeId,
      userId: actor.id,
      action: 'ADMIN_UPDATE_SUBSCRIPTION',
      details: `Backoffice alterou assinatura da unidade ${storeId} para ${plan.code} (${status}).`,
    },
  });

  revalidatePath('/backoffice');
  revalidatePath('/assinatura');
}

export async function updateStoreAction(formData: FormData) {
  const actor = await requireUser('GERENTE');
  const id = String(formData.get('id') || '').trim();
  const name = String(formData.get('name') || '').trim();
  const timezone = String(formData.get('timezone') || 'America/Sao_Paulo').trim();
  if (!id || !name) return;

  const store = await prisma.store.findUnique({ where: { id } });
  if (!store) return;
  if (actor.role !== 'ADMIN' && store.organizationId !== actor.organizationId) {
    throw new Error('Sem permissao para editar esta unidade.');
  }

  await prisma.store.update({ where: { id }, data: { name, timezone } });
  await prisma.storeConfig.updateMany({ where: { storeId: id }, data: { storeName: name } });
  revalidatePath('/unidades');
  revalidatePath('/dashboard');
  revalidatePath('/', 'layout');
}

export async function deleteStoreAction(id: string) {
  const actor = await requireUser('GERENTE');
  const { cookies } = await import('next/headers');
  const store = await prisma.store.findUnique({ where: { id } });
  if (!store) return;
  if (actor.role !== 'ADMIN' && store.organizationId !== actor.organizationId) {
    throw new Error('Sem permissao para excluir esta unidade.');
  }

  await prisma.store.delete({ where: { id } });
  if (cookies().get('mogesca_store')?.value === id) {
    cookies().delete('mogesca_store');
  }
  revalidatePath('/unidades');
  revalidatePath('/dashboard');
  revalidatePath('/', 'layout');
}

export async function updateEmployeeAction(formData: FormData) {
  await requireUser('SUPERVISORA');
  const storeId = await getActiveStoreId();
  const id = String(formData.get('id') || '').trim();
  const name = String(formData.get('name') || '').trim();
  const role = String(formData.get('role') || 'ATENDENTE');
  const gender = String(formData.get('gender') || 'NAO_INFORMADO');
  const weeklyHoursTarget = Number(formData.get('weeklyHoursTarget') || 44);
  const canOperateCashier = formData.get('canOperateCashier') === 'on';
  const canOpenStore = formData.get('canOpenStore') === 'on';
  const canCloseStore = formData.get('canCloseStore') === 'on';
  const unavailableDays = formData.getAll('unavailableDays').map((v) => Number(v));

  if (!id || !name) return;

  await prisma.employee.updateMany({
    where: { id, storeId },
    data: {
      name,
      role,
      gender,
      weeklyHoursTarget,
      canOperateCashier,
      canOpenStore,
      canCloseStore,
      unavailableDays: JSON.stringify(unavailableDays),
    },
  });

  revalidatePath('/colaboradores');
  revalidatePath('/dashboard');
}

export async function deleteEmployeeAction(id: string) {
  await requireUser('SUPERVISORA');
  const storeId = await getActiveStoreId();
  await prisma.employee.deleteMany({ where: { id, storeId } });
  revalidatePath('/colaboradores');
  revalidatePath('/dashboard');
}

export async function deleteAvailabilityAction(id: string) {
  await requireUser('SUPERVISORA');
  const storeId = await getActiveStoreId();
  await prisma.availability.deleteMany({ where: { id, employee: { storeId } } });
  revalidatePath('/disponibilidade');
}

export async function deleteAbsenceAction(id: string) {
  await requireUser('SUPERVISORA');
  const storeId = await getActiveStoreId();
  await prisma.absence.deleteMany({ where: { id, employee: { storeId } } });
  revalidatePath('/disponibilidade');
}

export async function deleteWorkRegimeAction(id: string) {
  await requireUser('GERENTE');
  const storeId = await getActiveStoreId();
  await prisma.workRegime.deleteMany({ where: { id, storeId } });
  revalidatePath('/jornadas');
}

export async function deleteContractAction(id: string) {
  await requireUser('GERENTE');
  const storeId = await getActiveStoreId();
  await prisma.contract.deleteMany({ where: { id, employee: { storeId } } });
  revalidatePath('/jornadas');
}

export async function toggleScheduleRuleAction(id: string, active: boolean) {
  await requireUser('GERENTE');
  const storeId = await getActiveStoreId();
  await prisma.scheduleRule.updateMany({ where: { id, storeId }, data: { active: !active } });
  revalidatePath('/regras');
}

export async function deleteScheduleRuleAction(id: string) {
  await requireUser('GERENTE');
  const storeId = await getActiveStoreId();
  await prisma.scheduleRule.deleteMany({ where: { id, storeId } });
  revalidatePath('/regras');
}

export async function deleteOperatingTemplateAction(id: string) {
  await requireUser('GERENTE');
  const storeId = await getActiveStoreId();
  await prisma.operatingTemplate.deleteMany({ where: { id, storeId } });
  revalidatePath('/funcionamento');
}

export async function deleteSpecialDayAction(id: string) {
  await requireUser('GERENTE');
  const storeId = await getActiveStoreId();
  await prisma.specialDay.deleteMany({ where: { id, storeId } });
  revalidatePath('/funcionamento');
}

export async function deleteCoverageRequirementAction(id: string) {
  await requireUser('SUPERVISORA');
  const storeId = await getActiveStoreId();
  await prisma.coverageRequirement.deleteMany({ where: { id, storeId } });
  revalidatePath('/cobertura');
}

export async function deleteDemandForecastAction(id: string) {
  await requireUser('SUPERVISORA');
  const storeId = await getActiveStoreId();
  await prisma.demandForecast.deleteMany({ where: { id, storeId } });
  revalidatePath('/cobertura');
}

export async function deleteScheduleAction(id: string) {
  await requireUser('SUPERVISORA');
  const storeId = await getActiveStoreId();
  await prisma.schedule.deleteMany({ where: { id, storeId } });
  revalidatePath('/escalas');
  revalidatePath('/dashboard');
  revalidatePath('/relatorios');
  revalidatePath('/historico');
}

export async function deleteScenarioAction(id: string) {
  await requireUser('SUPERVISORA');
  const storeId = await getActiveStoreId();
  await prisma.scenario.deleteMany({ where: { id, storeId } });
  revalidatePath('/cenarios');
}

export async function deleteSwapRequestAction(id: string) {
  await requireUser('OPERADORA');
  const storeId = await getActiveStoreId();
  await prisma.shiftSwapRequest.deleteMany({ where: { id, schedule: { storeId } } });
  revalidatePath('/trocas');
}
