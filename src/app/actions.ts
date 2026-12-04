'use server';

import crypto from 'crypto';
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
  const redirectTo = String(formData.get('redirectTo') || '/dashboard');

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.active || !verifyPassword(password, user.passwordHash)) {
    redirect('/login?error=1');
  }

  await createSession({ id: user.id, role: user.role });
  redirect(redirectTo.startsWith('/') ? redirectTo : '/dashboard');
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

  await prisma.auditLog.create({
    data: {
      storeId: DEFAULT_STORE_ID,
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

  await prisma.auditLog.create({
    data: {
      storeId: DEFAULT_STORE_ID,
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
  const weeklyHoursTarget = Number(formData.get('weeklyHoursTarget') || 44);
  const canOperateCashier = formData.get('canOperateCashier') === 'on';
  const canOpenStore = formData.get('canOpenStore') === 'on';
  const canCloseStore = formData.get('canCloseStore') === 'on';
  const unavailableDays = formData.getAll('unavailableDays').map((v) => Number(v));

  if (!name) return;

  const [sub, activeCount] = await Promise.all([
    prisma.subscription.findUnique({ where: { storeId } }),
    prisma.employee.count({ where: { active: true } }),
  ]);

  if (sub && sub.maxEmployees > 0 && activeCount >= sub.maxEmployees) {
    redirect('/funcionarias?error=limit');
  }

  await prisma.employee.create({
    data: {
      storeId,
      name,
      role,
      weeklyHoursTarget,
      canOperateCashier,
      canOpenStore,
      canCloseStore,
      unavailableDays: JSON.stringify(unavailableDays),
    },
  });

  revalidatePath('/funcionarias');
  revalidatePath('/dashboard');
}

export async function toggleEmployeeActiveAction(id: string, active: boolean) {
  await requireUser('SUPERVISORA');

  await prisma.employee.update({
    where: { id },
    data: { active: !active },
  });

  revalidatePath('/funcionarias');
  revalidatePath('/');
}

export async function updateStoreConfigAction(formData: FormData) {
  await requireUser('GERENTE');

  await prisma.storeConfig.update({
    where: { id: 'default' },
    data: {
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
    },
  });

  revalidatePath('/regras');
  revalidatePath('/configuracoes');
  revalidatePath('/');
}

export async function updateBackupPolicyAction(formData: FormData) {
  await requireUser('GERENTE');

  await prisma.storeSetting.upsert({
    where: { storeId: DEFAULT_STORE_ID },
    update: {
      backupAutoEnabled: formData.get('backupAutoEnabled') === 'on',
      backupIntervalHours: Number(formData.get('backupIntervalHours') || 24),
      backupRetentionDays: Number(formData.get('backupRetentionDays') || 30),
      coverageGranularity: Number(formData.get('coverageGranularity') || 30),
      defaultBreakMinutes: Number(formData.get('defaultBreakMinutes') || 60),
    },
    create: {
      storeId: DEFAULT_STORE_ID,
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

  const code = String(formData.get('code') || '').trim();
  const value = String(formData.get('value') || '').trim();
  const valueType = String(formData.get('valueType') || 'NUMBER');
  const description = String(formData.get('description') || '').trim();

  if (!code || !value) return;

  await prisma.laborRuleParameter.upsert({
    where: {
      storeId_code: {
        storeId: DEFAULT_STORE_ID,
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
      storeId: DEFAULT_STORE_ID,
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
  const title = String(formData.get('title') || '');
  const numDays = Number(formData.get('numDays') || 7);
  const res = await generateAutomaticSchedule(startDate, title, storeId, numDays);
  revalidatePath('/escalas');
  revalidatePath('/dashboard');
  return res;
}

export async function updateShiftManualAction(
  shiftId: string,
  scheduleId: string,
  newShiftType: string
) {
  const actor = await requireUser('SUPERVISORA');

  const timesMap: Record<string, [string, string, string, string] | null> = {
    FOLGA: null,
    ABERTURA: ['10:30', '19:18', '14:00', '15:00'],
    INTERMEDIARIO: ['13:40', '22:28', '17:30', '18:30'],
    FECHAMENTO: ['14:30', '23:18', '18:30', '19:30'],
  };

  const t = timesMap[newShiftType] ?? null;

  await prisma.scheduleShift.update({
    where: { id: shiftId },
    data: {
      shiftType: newShiftType,
      startTime: t ? t[0] : null,
      endTime: t ? t[1] : null,
      breakStart: t ? t[2] : null,
      breakEnd: t ? t[3] : null,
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

  const [schedule, employees, config, coverageRequirements, laborParams] = await Promise.all([
    prisma.schedule.findUnique({ where: { id: scheduleId }, include: { shifts: true } }),
    prisma.employee.findMany({
      where: { active: true },
      include: {
        absences: { where: { status: 'ATIVA' } },
        skills: { include: { skill: true } },
      },
    }),
    prisma.storeConfig.findUnique({ where: { id: 'default' } }),
    prisma.coverageRequirement.findMany({ where: { active: true } }),
    prisma.laborRuleParameter.findMany({ where: { storeId: DEFAULT_STORE_ID, active: true } }),
  ]);

  if (!schedule || !config) {
    throw new Error('Escala ou configuracao nao encontrada para publicacao.');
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
      storeId: DEFAULT_STORE_ID,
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

  const name = String(formData.get('name') || '').trim();
  if (!name) return;

  await prisma.workRegime.create({
    data: {
      storeId: DEFAULT_STORE_ID,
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

  const name = String(formData.get('name') || '').trim();
  if (!name) return;

  await prisma.operatingTemplate.create({
    data: {
      storeId: DEFAULT_STORE_ID,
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

  const startTime = String(formData.get('startTime') || '11:00');
  const endTime = String(formData.get('endTime') || '22:00');

  await prisma.coverageRequirement.create({
    data: {
      storeId: DEFAULT_STORE_ID,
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

  const title = String(formData.get('title') || '').trim();
  if (!title) return;

  await prisma.scheduleRule.create({
    data: {
      storeId: DEFAULT_STORE_ID,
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

  const date = String(formData.get('date') || '');
  if (!date) return;

  await prisma.demandForecast.create({
    data: {
      storeId: DEFAULT_STORE_ID,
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

  const theme = String(formData.get('theme') || 'light');

  await prisma.storeSetting.upsert({
    where: { storeId: DEFAULT_STORE_ID },
    update: { theme },
    create: {
      storeId: DEFAULT_STORE_ID,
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
  const backup = await createSqliteBackup();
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

  const user = await prisma.user.create({
    data: {
      name,
      email,
      role: 'GERENTE',
      active: true,
      passwordHash: hashPassword(password),
    },
  });

  const storeId = crypto.randomUUID();

  await prisma.store.create({
    data: {
      id: storeId,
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
      userId: user.id,
      action: 'REGISTER_ACCOUNT',
      details: `Nova conta e unidade inicial "${companyName}" cadastrada por ${email}.`,
    },
  });

  await createSession({ id: user.id, role: user.role });
  redirect('/dashboard');
}

export async function createStoreAction(formData: FormData) {
  const actor = await requireUser('GERENTE');
  const name = String(formData.get('name') || '').trim();
  const timezone = String(formData.get('timezone') || 'America/Sao_Paulo').trim();

  if (!name) {
    throw new Error('Nome da unidade obrigatorio.');
  }

  const activeStoreId = await getActiveStoreId();
  const [entitlements, sub, storesCount] = await Promise.all([
    getStoreEntitlements(activeStoreId),
    prisma.subscription.findUnique({ where: { storeId: activeStoreId } }),
    prisma.store.count({ where: { active: true } }),
  ]);

  if (!entitlements.hasFeature('MULTI_UNIT') || (sub && sub.maxUnits > 0 && storesCount >= sub.maxUnits)) {
    redirect('/unidades?error=limit');
  }

  const storeId = crypto.randomUUID();
  const store = await prisma.store.create({
    data: {
      id: storeId,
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

  revalidatePath('/unidades');
  revalidatePath('/dashboard');
}

export async function switchStoreAction(storeId: string) {
  await requireUser('OPERADORA');
  const { cookies } = await import('next/headers');
  const store = await prisma.store.findUnique({ where: { id: storeId } });
  if (!store) return;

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
  const { cookies } = await import('next/headers');
  const { resolvePlan, getPlanPriceCents } = await import('@/lib/plans');
  const {
    createOrFindAsaasCustomer,
    createAsaasSubscription,
    getSubscriptionLatestInvoiceUrl,
    isAsaasConfigured,
  } = await import('@/services/asaas-service');

  if (!isAsaasConfigured()) {
    redirect('/assinatura?error=' + encodeURIComponent('ASAAS_API_KEY nao configurada no servidor.'));
  }

  const storeId = cookies().get('mogesca_store')?.value || DEFAULT_STORE_ID;
  const rawPlanCode = String(formData.get('planCode') || 'PRO');
  const plan = resolvePlan(rawPlanCode);
  if (plan.code === 'ENTERPRISE' || plan.monthlyPriceCents === 0) {
    redirect(
      '/assinatura?error=' +
        encodeURIComponent('O plano Enterprise possui proposta personalizada sob consulta.')
    );
  }

  const billingCycle = String(formData.get('billingCycle') || 'MONTHLY') as 'MONTHLY' | 'YEARLY';
  const billingType = String(formData.get('billingType') || 'UNDEFINED') as
    | 'UNDEFINED'
    | 'PIX'
    | 'BOLETO'
    | 'CREDIT_CARD';
  const customerName = String(formData.get('customerName') || '').trim();
  const customerEmail = String(formData.get('customerEmail') || '').trim();
  const cpfCnpj = String(formData.get('cpfCnpj') || '').trim();

  if (!customerName || !customerEmail || cpfCnpj.replace(/\D/g, '').length < 11) {
    redirect('/assinatura?error=' + encodeURIComponent('Preencha nome/razao social, e-mail e CPF/CNPJ valido.'));
  }

  const priceCents = getPlanPriceCents(plan.code, billingCycle);

  try {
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

    await prisma.auditLog.create({
      data: {
        storeId,
        userId: actor.id,
        action: 'CREATE_SUBSCRIPTION',
        details: `Assinatura Asaas ${plan.name} (${billingCycle}) criada.`,
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro ao integrar com Asaas.';
    redirect('/assinatura?error=' + encodeURIComponent(msg));
  }

  revalidatePath('/assinatura');
  redirect('/assinatura?success=created');
}

export async function cancelSubscriptionAction() {
  const actor = await requireUser('GERENTE');
  const { cookies } = await import('next/headers');
  const { cancelAsaasSubscription, isAsaasConfigured } = await import('@/services/asaas-service');

  const storeId = cookies().get('mogesca_store')?.value || DEFAULT_STORE_ID;
  const sub = await prisma.subscription.findUnique({ where: { storeId } });
  if (!sub) return;

  if (sub.asaasSubscriptionId && isAsaasConfigured()) {
    await cancelAsaasSubscription(sub.asaasSubscriptionId).catch(() => null);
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
