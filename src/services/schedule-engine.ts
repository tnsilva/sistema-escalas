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

export async function generateAutomaticSchedule(startDateStr: string, title: string) {
  const [employees, config, settings, absences, contracts, coverageRequirements, rules, laborParams] =
    await Promise.all([
    prisma.employee.findMany({
      where: { active: true, storeId: 'default-store' },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.storeConfig.findUnique({
      where: { id: 'default' },
    }),
    prisma.storeSetting.findUnique({ where: { storeId: 'default-store' } }),
    prisma.absence.findMany({ where: { status: 'ATIVA' } }),
    prisma.contract.findMany({ where: { isActive: true } }),
    prisma.coverageRequirement.findMany({ where: { active: true } }),
    prisma.scheduleRule.findMany({ where: { active: true }, orderBy: { priority: 'asc' } }),
    prisma.laborRuleParameter.findMany({ where: { storeId: 'default-store', active: true } }),
  ]);

  if (!config) throw new Error('Configuracao da loja nao encontrada.');

  const days: Array<{ date: string; dayOfWeek: number }> = [];
  const baseDate = new Date(`${startDateStr}T12:00:00`);
  for (let i = 0; i < 7; i++) {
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
    timeout: 15000,
  });

  if (proc.error || proc.status !== 0) {
    throw new Error(
      `Erro ao executar motor Python (${pythonBin}): ${proc.stderr || proc.error?.message}`
    );
  }

  const result = JSON.parse(proc.stdout);
  if (!result.success) {
    return {
      success: false as const,
      conflicts: result.conflicts as string[],
    };
  }

  const endDateStr = days[6].date;
  const schedule = await prisma.schedule.create({
    data: {
      storeId: 'default-store',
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
        })),
      },
      logs: {
        create: {
          storeId: 'default-store',
          action: 'GERACAO_AUTOMATICA',
          details: `Escala gerada automaticamente no regime ${config.regimeType} (${config.seasonMode}).`,
        },
      },
      versions: {
        create: {
          versionNumber: 1,
          status: 'RASCUNHO',
          summary: 'Versao inicial gerada pelo otimizador.',
          snapshotJson: JSON.stringify(result.shifts),
        },
      },
    },
  });

  return {
    success: true as const,
    scheduleId: schedule.id,
  };
}
