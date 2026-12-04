'use server';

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
  const name = String(formData.get('name') || '').trim();
  const role = String(formData.get('role') || 'ATENDENTE');
  const weeklyHoursTarget = Number(formData.get('weeklyHoursTarget') || 44);
  const canOperateCashier = formData.get('canOperateCashier') === 'on';
  const canOpenStore = formData.get('canOpenStore') === 'on';
  const canCloseStore = formData.get('canCloseStore') === 'on';
  const unavailableDays = formData.getAll('unavailableDays').map((v) => Number(v));

  if (!name) return;

  await prisma.employee.create({
    data: {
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
  revalidatePath('/');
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
      storeName: String(formData.get('storeName') || 'Sorveteria'),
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

  const startDate = String(formData.get('startDate'));
  const title = String(formData.get('title') || '');
  const res = await generateAutomaticSchedule(startDate, title);
  revalidatePath('/escalas');
  revalidatePath('/');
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

export async function publishScheduleAction(scheduleId: string) {
  const actor = await requireUser('SUPERVISORA');

  const [schedule, employees, config, coverageRequirements, laborParams] = await Promise.all([
    prisma.schedule.findUnique({ where: { id: scheduleId }, include: { shifts: true } }),
    prisma.employee.findMany({ where: { active: true } }),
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
