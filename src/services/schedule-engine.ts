import { spawnSync } from 'child_process';
import path from 'path';
import { prisma } from '@/lib/prisma';

type OptimizerShift = {
  employeeId: string;
  date: string;
  dayOfWeek: number;
  shiftType: string;
  startTime: string | null;
  endTime: string | null;
  breakStart: string | null;
  breakEnd: string | null;
};

export async function generateAutomaticSchedule(
  startDateStr: string,
  title: string,
  storeId = 'default-store',
  numDays = 7
) {
  const safeDays = Math.min(31, Math.max(7, numDays));

  const [
    employees,
    configByStore,
    defaultConfig,
    settings,
    absences,
    contracts,
    coverageRequirements,
    rules,
    laborParams,
    shiftTemplates,
  ] = await Promise.all([
    prisma.employee.findMany({
      where: { active: true, storeId },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.storeConfig.findUnique({ where: { storeId } }),
    prisma.storeConfig.findUnique({ where: { id: 'default' } }),
    prisma.storeSetting.findUnique({ where: { storeId } }),
    prisma.absence.findMany({ where: { status: 'ATIVA', employee: { storeId } } }),
    prisma.contract.findMany({ where: { isActive: true, employee: { storeId } } }),
    prisma.coverageRequirement.findMany({ where: { active: true, storeId } }),
    prisma.scheduleRule.findMany({ where: { active: true, storeId }, orderBy: { priority: 'asc' } }),
    prisma.laborRuleParameter.findMany({ where: { storeId, active: true } }),
    prisma.shiftTemplate.findMany({ where: { storeId, active: true } }),
  ]);

  const config = configByStore || defaultConfig;
  if (!config) throw new Error('Configuracao da unidade nao encontrada.');

  const days: Array<{ date: string; dayOfWeek: number }> = [];
  const baseDate = new Date(`${startDateStr}T12:00:00`);
  for (let i = 0; i < safeDays; i++) {
    const d = new Date(baseDate);
    d.setDate(baseDate.getDate() + i);
    days.push({
      date: d.toISOString().split('T')[0],
      dayOfWeek: d.getDay(),
    });
  }

  const payload = {
    employees: employees.map((e) => ({
      id: e.id,
      name: e.name,
      role: e.role,
      gender: e.gender || 'NAO_INFORMADO',
      canOperateCashier: e.canOperateCashier,
      canOpenStore: e.canOpenStore,
      canCloseStore: e.canCloseStore,
      unavailableDays: JSON.parse(e.unavailableDays || '[]'),
      contract: contracts.find((c) => c.employeeId === e.id)
        ? {
            weeklyHours: contracts.find((c) => c.employeeId === e.id)?.weeklyHours,
          }
        : null,
      absences: absences
        .filter((a) => a.employeeId === e.id)
        .map((a) => ({ startDate: a.startDate, endDate: a.endDate, type: a.type })),
    })),
    config,
    settings: {
      coverageGranularity: settings?.coverageGranularity || 30,
      defaultBreakMinutes: settings?.defaultBreakMinutes || 60,
    },
    laborParams: laborParams.map((p) => ({
      code: p.code,
      value: p.value,
      valueType: p.valueType,
    })),
    shiftTemplates: shiftTemplates.map((t) => ({
      code: t.code,
      dayType: t.dayType,
      seasonMode: t.seasonMode,
      startTime: t.startTime,
      endTime: t.endTime,
      breakStart: t.breakStart,
      breakEnd: t.breakEnd,
      active: t.active,
    })),
    coverageRequirements: coverageRequirements.map((c) => ({
      dayOfWeek: c.dayOfWeek,
      specificDate: c.specificDate,
      startTime: c.startTime,
      endTime: c.endTime,
      minStaff: c.minStaff,
      requiredSkills: JSON.parse(c.requiredSkillsJson || '[]'),
      priority: c.priority,
    })),
    rules: rules.map((r) => ({
      title: r.title,
      category: r.category,
      ruleType: r.ruleType,
      isHardRule: r.isHardRule,
      priority: r.priority,
      paramsJson: r.paramsJson,
    })),
    days,
  };

  const pythonBin = process.env.PYTHON_BIN || 'python3';
  const scriptPath = path.join(process.cwd(), 'optimizer', 'scheduler.py');

  const proc = spawnSync(pythonBin, [scriptPath], {
    input: JSON.stringify(payload),
    encoding: 'utf-8',
    timeout: 45000,
    maxBuffer: 10 * 1024 * 1024,
  });

  if (proc.error || proc.status !== 0) {
    console.error('[schedule-engine] Falha no motor de otimização:', {
      pythonBin,
      status: proc.status,
      signal: proc.signal,
      error: proc.error?.message,
      stderr: proc.stderr,
    });
    const isTimeout =
      proc.signal === 'SIGTERM' || Boolean(proc.error?.message?.includes('ETIMEDOUT'));
    throw new Error(
      isTimeout
        ? 'O cálculo da escala demorou mais do que o esperado para este conjunto de regras. Tente reduzir restrições simultâneas ou gerar um período menor.'
        : 'Não foi possível concluir o cálculo automático da escala neste momento. Revise os parâmetros da unidade e tente novamente.'
    );
  }

  const result = JSON.parse(proc.stdout);
  if (!result.success) {
    return {
      success: false as const,
      conflicts: result.conflicts as string[],
    };
  }

  const endDateStr = days[days.length - 1].date;
  const schedule = await prisma.schedule.create({
    data: {
      storeId,
      title: title || `Escala ${startDateStr} a ${endDateStr}`,
      startDate: startDateStr,
      endDate: endDateStr,
      month: Number(startDateStr.slice(5, 7)),
      year: Number(startDateStr.slice(0, 4)),
      seasonMode: config.seasonMode,
      shifts: {
        create: (result.shifts as OptimizerShift[]).map((s) => ({
          employeeId: s.employeeId,
          date: s.date,
          dayOfWeek: s.dayOfWeek,
          shiftType: s.shiftType,
          startTime: s.startTime,
          endTime: s.endTime,
          breakStart: s.breakStart,
          breakEnd: s.breakEnd,
          isManual: false,
        })),
      },
      versions: {
        create: {
          versionNumber: 1,
          status: 'RASCUNHO',
          summary: 'Geracao inicial automatica',
          snapshotJson: JSON.stringify(result.shifts),
        },
      },
    },
  });

  await prisma.auditLog.create({
    data: {
      storeId,
      action: 'GENERATE_SCHEDULE',
      scheduleId: schedule.id,
      details: `Escala "${schedule.title}" (${safeDays} dias) gerada pelo otimizador.`,
    },
  });

  return {
    success: true as const,
    scheduleId: schedule.id,
  };
}
