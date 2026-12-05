import { PrismaClient } from '@prisma/client';
import crypto from 'crypto';

const prisma = new PrismaClient();
const DEFAULT_STORE_ID = 'default-store';

function hashPassword(password: string) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

async function main() {
  await prisma.store.upsert({
    where: { id: DEFAULT_STORE_ID },
    update: { name: 'Unidade Matriz' },
    create: {
      id: DEFAULT_STORE_ID,
      name: 'Unidade Matriz',
      timezone: 'America/Sao_Paulo',
    },
  });

  await prisma.storeSetting.upsert({
    where: { storeId: DEFAULT_STORE_ID },
    update: {
      coverageGranularity: 30,
      backupAutoEnabled: false,
      backupIntervalHours: 24,
      backupRetentionDays: 30,
    },
    create: {
      storeId: DEFAULT_STORE_ID,
      locale: 'pt-BR',
      theme: 'light',
      coverageGranularity: 30,
      defaultBreakMinutes: 60,
      backupAutoEnabled: false,
      backupIntervalHours: 24,
      backupRetentionDays: 30,
    },
  });

  await prisma.user.upsert({
    where: { email: 'admin@local' },
    update: {
      name: 'Administrador Local',
      role: 'ADMIN',
      active: true,
      passwordHash: hashPassword('admin123'),
    },
    create: {
      email: 'admin@local',
      name: 'Administrador Local',
      role: 'ADMIN',
      active: true,
      passwordHash: hashPassword('admin123'),
    },
  });

  await prisma.user.upsert({
    where: { email: 'supervisora@local' },
    update: {
      role: 'SUPERVISORA',
      active: true,
      passwordHash: hashPassword('super123'),
    },
    create: {
      email: 'supervisora@local',
      name: 'Supervisora Local',
      role: 'SUPERVISORA',
      active: true,
      passwordHash: hashPassword('super123'),
    },
  });

  await prisma.storeConfig.upsert({
    where: { id: 'default' },
    update: {
      storeId: DEFAULT_STORE_ID,
    },
    create: {
      id: 'default',
      storeId: DEFAULT_STORE_ID,
      storeName: 'Unidade Matriz',
      regimeType: '5x2',
      defaultWeeklyHours: 44,
      consecutiveDaysOff: true,
      minOpeningStaff: 2,
      minClosingStaff: 3,
      requireCashierClosing: true,
      supervisorPairRule: true,
      seasonMode: 'NORMAL',
      maxConsecutiveDays: 6,
      maxWeeklyHours: 44,
      maxDailyHours: 9,
      minRestHours: 11,
      legalNightStart: '22:00',
      maxNightShiftsPerWeek: 3,
    },
  });

  const legalParams = [
    {
      code: 'MAX_CONSECUTIVE_DAYS',
      value: '6',
      valueType: 'NUMBER',
      description: 'Maximo de dias consecutivos trabalhados por semana.',
    },
    {
      code: 'MIN_REST_HOURS',
      value: '11',
      valueType: 'NUMBER',
      description: 'Descanso minimo entre jornadas.',
    },
    {
      code: 'MAX_NIGHT_SHIFTS_PER_WEEK',
      value: '3',
      valueType: 'NUMBER',
      description: 'Limite de fechamentos por semana.',
    },
  ];

  for (const p of legalParams) {
    await prisma.laborRuleParameter.upsert({
      where: {
        storeId_code: {
          storeId: DEFAULT_STORE_ID,
          code: p.code,
        },
      },
      update: {
        value: p.value,
        valueType: p.valueType,
        description: p.description,
        active: true,
      },
      create: {
        storeId: DEFAULT_STORE_ID,
        code: p.code,
        value: p.value,
        valueType: p.valueType,
        description: p.description,
        active: true,
      },
    });
  }

  const hours = [
    { dayOfWeek: 0, dayName: 'Domingo', openTime: '11:00', closeTime: '22:30', minStaffPeak: 5 },
    { dayOfWeek: 1, dayName: 'Segunda-feira', openTime: '11:00', closeTime: '22:00', minStaffPeak: 3 },
    { dayOfWeek: 2, dayName: 'Terca-feira', openTime: '11:00', closeTime: '22:00', minStaffPeak: 3 },
    { dayOfWeek: 3, dayName: 'Quarta-feira', openTime: '11:00', closeTime: '22:00', minStaffPeak: 4 },
    { dayOfWeek: 4, dayName: 'Quinta-feira', openTime: '11:00', closeTime: '22:00', minStaffPeak: 4 },
    { dayOfWeek: 5, dayName: 'Sexta-feira', openTime: '11:00', closeTime: '23:00', minStaffPeak: 5 },
    { dayOfWeek: 6, dayName: 'Sabado', openTime: '11:00', closeTime: '23:00', minStaffPeak: 5 },
  ];

  for (const h of hours) {
    const existing = await prisma.operatingHour.findFirst({
      where: { storeId: DEFAULT_STORE_ID, templateId: null, dayOfWeek: h.dayOfWeek },
    });

    if (existing) {
      await prisma.operatingHour.update({
        where: { id: existing.id },
        data: {
          dayName: h.dayName,
          openTime: h.openTime,
          closeTime: h.closeTime,
          minStaffPeak: h.minStaffPeak,
          isClosed: false,
        },
      });
    } else {
      await prisma.operatingHour.create({
        data: {
          storeId: DEFAULT_STORE_ID,
          dayOfWeek: h.dayOfWeek,
          dayName: h.dayName,
          openTime: h.openTime,
          closeTime: h.closeTime,
          minStaffPeak: h.minStaffPeak,
          isClosed: false,
        },
      });
    }
  }

  const defaultTemplate = await prisma.operatingTemplate.upsert({
    where: { id: 'default-template' },
    update: {},
    create: {
      id: 'default-template',
      storeId: DEFAULT_STORE_ID,
      name: 'Normal',
      seasonMode: 'NORMAL',
      isDefault: true,
    },
  });

  const systemSkills = [
    { code: 'CAIXA', name: 'Caixa' },
    { code: 'ABERTURA', name: 'Abertura' },
    { code: 'FECHAMENTO', name: 'Fechamento' },
    { code: 'ATENDIMENTO', name: 'Atendimento' },
    { code: 'SUPERVISAO', name: 'Supervisao' },
    { code: 'LIMPEZA', name: 'Limpeza' },
  ];

  for (const skill of systemSkills) {
    await prisma.skill.upsert({
      where: { storeId_code: { storeId: DEFAULT_STORE_ID, code: skill.code } },
      update: { name: skill.name, isSystem: true },
      create: {
        storeId: DEFAULT_STORE_ID,
        code: skill.code,
        name: skill.name,
        isSystem: true,
      },
    });
  }

  const regime5x2 = await prisma.workRegime.upsert({
    where: { id: 'regime-5x2' },
    update: {},
    create: {
      id: 'regime-5x2',
      storeId: DEFAULT_STORE_ID,
      name: 'Regime 5x2',
      weeklyHours: 44,
      daysPerWeek: 5,
      minDailyHours: 8,
      maxDailyHours: 9,
      minRestHours: 11,
      maxConsecutiveDays: 6,
      active: true,
    },
  });

  const shouldSeedDemo = process.env.NODE_ENV !== 'production' || process.env.SEED_DEMO === 'true';
  const count = await prisma.employee.count();
  if (shouldSeedDemo && count === 0) {
    await prisma.employee.createMany({
      data: [
        {
          storeId: DEFAULT_STORE_ID,
          name: 'Colaborador 01',
          role: 'SUPERVISORA',
          canOperateCashier: true,
          canOpenStore: true,
          canCloseStore: true,
          weeklyHoursTarget: 44,
        },
        {
          storeId: DEFAULT_STORE_ID,
          name: 'Colaborador 02',
          role: 'SUBSTITUTA',
          canOperateCashier: true,
          canOpenStore: true,
          canCloseStore: true,
          weeklyHoursTarget: 44,
        },
        {
          storeId: DEFAULT_STORE_ID,
          name: 'Colaborador 03',
          role: 'CAIXA',
          canOperateCashier: true,
          canOpenStore: false,
          canCloseStore: true,
          weeklyHoursTarget: 44,
        },
        {
          storeId: DEFAULT_STORE_ID,
          name: 'Colaborador 04',
          role: 'ATENDENTE',
          canOperateCashier: false,
          canOpenStore: true,
          canCloseStore: true,
          weeklyHoursTarget: 44,
        },
        {
          storeId: DEFAULT_STORE_ID,
          name: 'Colaborador 05',
          role: 'ATENDENTE',
          canOperateCashier: false,
          canOpenStore: true,
          canCloseStore: false,
          weeklyHoursTarget: 44,
        },
        {
          storeId: DEFAULT_STORE_ID,
          name: 'Colaborador 06',
          role: 'ATENDENTE',
          canOperateCashier: false,
          canOpenStore: false,
          canCloseStore: true,
          weeklyHoursTarget: 44,
        },
        {
          storeId: DEFAULT_STORE_ID,
          name: 'Colaborador 07',
          role: 'ATENDENTE',
          canOperateCashier: false,
          canOpenStore: false,
          canCloseStore: true,
          weeklyHoursTarget: 44,
        },
      ],
    });
  }

  const employees = await prisma.employee.findMany({ where: { storeId: DEFAULT_STORE_ID } });
  for (const emp of employees) {
    const alreadyHasContract = await prisma.contract.findFirst({ where: { employeeId: emp.id, isActive: true } });
    if (!alreadyHasContract) {
      await prisma.contract.create({
        data: {
          employeeId: emp.id,
          workRegimeId: regime5x2.id,
          weeklyHours: emp.weeklyHoursTarget,
          startDate: '2026-01-01',
          isActive: true,
        },
      });
    }
  }

  const coverageCount = await prisma.coverageRequirement.count({ where: { storeId: DEFAULT_STORE_ID } });
  if (coverageCount === 0) {
    await prisma.coverageRequirement.createMany({
      data: [
        {
          storeId: DEFAULT_STORE_ID,
          templateId: defaultTemplate.id,
          dayOfWeek: 1,
          startTime: '11:00',
          endTime: '14:00',
          minStaff: 2,
          desiredStaff: 3,
          priority: 1,
        },
        {
          storeId: DEFAULT_STORE_ID,
          templateId: defaultTemplate.id,
          dayOfWeek: 1,
          startTime: '18:00',
          endTime: '22:00',
          minStaff: 3,
          desiredStaff: 4,
          requiredSkillsJson: JSON.stringify(['CAIXA', 'FECHAMENTO']),
          priority: 1,
        },
        {
          storeId: DEFAULT_STORE_ID,
          templateId: defaultTemplate.id,
          dayOfWeek: 3,
          startTime: '18:00',
          endTime: '22:00',
          minStaff: 4,
          desiredStaff: 5,
          priority: 2,
        },
      ],
    });
  }

  const ruleCount = await prisma.scheduleRule.count();
  if (ruleCount === 0) {
    await prisma.scheduleRule.createMany({
      data: [
        {
          storeId: DEFAULT_STORE_ID,
          title: 'Lideranca Obrigatoria',
          ruleType: 'FIXED',
          category: 'SUPERVISAO',
          description: 'Supervisora e Substituta nao podem folgar no mesmo dia.',
          isHardRule: true,
          priority: 1,
        },
        {
          storeId: DEFAULT_STORE_ID,
          title: 'Caixa no Fechamento',
          ruleType: 'FIXED',
          category: 'COBERTURA',
          description: 'Pelo menos 1 colaborador habilitado no caixa deve estar no turno de fechamento.',
          isHardRule: true,
          priority: 1,
        },
        {
          storeId: DEFAULT_STORE_ID,
          title: 'Reforco Quarta-feira (Feira)',
          ruleType: 'CONDITIONAL',
          category: 'COBERTURA',
          description: 'Priorizar equipe reforcada nas quartas-feiras devido a feira na praca.',
          isHardRule: false,
          priority: 3,
        },
      ],
    });
  }
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
