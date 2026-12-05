export interface ValidationWarning {
  date: string;
  severity: 'ERROR' | 'WARNING';
  message: string;
}

type Shift = {
  employeeId: string;
  date: string;
  dayOfWeek: number;
  shiftType: string;
  startTime?: string | null;
  endTime?: string | null;
  breakStart?: string | null;
  breakEnd?: string | null;
};

type Employee = {
  id: string;
  name: string;
  role: string;
  gender?: string | null;
  canOperateCashier: boolean;
  canOpenStore: boolean;
  canCloseStore: boolean;
  unavailableDays?: string | number[];
  absences?: { startDate: string; endDate: string; status?: string }[];
  skills?: string[] | { skill?: { code?: string | null; name?: string | null } | null; skillId?: string }[];
};

type Config = {
  regimeType: string;
  minOpeningStaff: number;
  minClosingStaff: number;
  requireCashierClosing: boolean;
  supervisorPairRule: boolean;
  maxConsecutiveDays?: number;
  maxWeeklyHours?: number;
  maxDailyHours?: number;
  minRestHours?: number;
  maxNightShiftsPerWeek?: number;
};

type CoverageRequirement = {
  dayOfWeek: number | null;
  specificDate: string | null;
  startTime: string;
  endTime: string;
  minStaff: number;
  requiredSkillsJson?: string;
};

type LaborRuleParam = {
  code: string;
  value: string;
  valueType: string;
};

function toMinutes(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function fromMinutes(minutes: number) {
  const h = Math.floor(minutes / 60)
    .toString()
    .padStart(2, '0');
  const m = (minutes % 60).toString().padStart(2, '0');
  return `${h}:${m}`;
}

function parseNumberParam(params: LaborRuleParam[], code: string, fallback: number) {
  const found = params.find((p) => p.code === code);
  if (!found) return fallback;
  const value = Number(found.value);
  return Number.isFinite(value) ? value : fallback;
}

function shiftDurationHours(shift: Shift) {
  if (!shift.startTime || !shift.endTime || shift.shiftType === 'FOLGA') return 0;
  let totalMin = toMinutes(shift.endTime) - toMinutes(shift.startTime);
  if (shift.breakStart && shift.breakEnd) {
    const breakMin = toMinutes(shift.breakEnd) - toMinutes(shift.breakStart);
    if (breakMin > 0) totalMin -= breakMin;
  }
  return Math.max(0, totalMin) / 60;
}

function parseJsonArray<T>(raw: string | T[] | undefined): T[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function getEmployeeSkillTokens(emp: Employee | undefined): Set<string> {
  const tokens = new Set<string>();
  if (!emp) return tokens;
  if (emp.canOperateCashier) tokens.add('CAIXA');
  if (emp.canOpenStore) tokens.add('ABERTURA');
  if (emp.canCloseStore) tokens.add('FECHAMENTO');
  if (Array.isArray(emp.skills)) {
    for (const entry of emp.skills) {
      if (typeof entry === 'string') {
        tokens.add(entry.toUpperCase());
      } else {
        if (entry.skill?.code) tokens.add(entry.skill.code.toUpperCase());
        if (entry.skill?.name) tokens.add(entry.skill.name.toUpperCase());
        if (entry.skillId) tokens.add(entry.skillId.toUpperCase());
      }
    }
  }
  return tokens;
}

function coversSlot(shift: Shift, slotStart: number, slotEnd: number) {
  if (!shift.startTime || !shift.endTime || shift.shiftType === 'FOLGA') return false;
  const start = toMinutes(shift.startTime);
  const end = toMinutes(shift.endTime);
  if (start > slotStart || end < slotEnd) return false;
  if (shift.breakStart && shift.breakEnd) {
    const bStart = toMinutes(shift.breakStart);
    const bEnd = toMinutes(shift.breakEnd);
    if (slotStart < bEnd && slotEnd > bStart) return false;
  }
  return true;
}

export function validateScheduleShifts(
  shifts: Shift[],
  employees: Employee[],
  config: Config,
  coverageRequirements: CoverageRequirement[] = [],
  laborParams: LaborRuleParam[] = []
): ValidationWarning[] {
  const warnings: ValidationWarning[] = [];
  const empMap = new Map(employees.map((e) => [e.id, e]));

  const allowAccumulatedDaysOff =
    parseNumberParam(laborParams, 'ALLOW_ACCUMULATED_DAYS_OFF', 0) === 1;
  const maxAwayCycleDays = parseNumberParam(
    laborParams,
    'MAX_AWAY_CYCLE_DAYS',
    config.maxConsecutiveDays || 6
  );
  const maxConsecutiveDays = allowAccumulatedDaysOff
    ? Math.max(
        parseNumberParam(laborParams, 'MAX_CONSECUTIVE_DAYS', config.maxConsecutiveDays || 6),
        maxAwayCycleDays
      )
    : parseNumberParam(laborParams, 'MAX_CONSECUTIVE_DAYS', config.maxConsecutiveDays || 6);
  const minRestHours = parseNumberParam(laborParams, 'MIN_REST_HOURS', config.minRestHours || 11);
  const maxWeeklyHours = parseNumberParam(
    laborParams,
    'MAX_WEEKLY_HOURS',
    config.maxWeeklyHours || 44
  );
  const maxDailyHours = parseNumberParam(laborParams, 'MAX_DAILY_HOURS', config.maxDailyHours || 9);
  const maxNightShifts = parseNumberParam(
    laborParams,
    'MAX_NIGHT_SHIFTS_PER_WEEK',
    config.maxNightShiftsPerWeek || 3
  );
  const minIntradayBreak = parseNumberParam(laborParams, 'INTRADAY_BREAK_MIN', 60);
  const maxConsecutiveSundays = parseNumberParam(laborParams, 'MAX_CONSECUTIVE_SUNDAYS', 2);
  const femaleSundayAlternation =
    parseNumberParam(laborParams, 'FEMALE_SUNDAY_ALTERNATION', 1) !== 0;

  const byDate = new Map<string, Shift[]>();
  for (const s of shifts) {
    const arr = byDate.get(s.date) || [];
    arr.push(s);
    byDate.set(s.date, arr);
  }

  byDate.forEach((dayShifts, date) => {
    const opening = dayShifts.filter((s) => s.shiftType === 'ABERTURA');
    const closing = dayShifts.filter((s) => s.shiftType === 'FECHAMENTO');
    const off = dayShifts.filter((s) => s.shiftType === 'FOLGA');

    if (opening.length < config.minOpeningStaff) {
      warnings.push({
        date,
        severity: 'ERROR',
        message: `Abertura com apenas ${opening.length} pessoa(s) (minimo: ${config.minOpeningStaff}).`,
      });
    }

    if (!opening.some((s) => empMap.get(s.employeeId)?.canOpenStore)) {
      warnings.push({
        date,
        severity: 'ERROR',
        message: 'Nenhuma funcionaria habilitada para abrir a loja escalada na abertura.',
      });
    }

    if (closing.length < config.minClosingStaff) {
      warnings.push({
        date,
        severity: 'ERROR',
        message: `Fechamento com apenas ${closing.length} pessoa(s) (minimo: ${config.minClosingStaff}).`,
      });
    }

    if (
      config.requireCashierClosing &&
      !closing.some((s) => empMap.get(s.employeeId)?.canOperateCashier)
    ) {
      warnings.push({
        date,
        severity: 'ERROR',
        message: 'Nenhuma operadora de caixa escalada no fechamento.',
      });
    }

    if (config.supervisorPairRule) {
      const supOff = off.filter((s) => {
        const role = empMap.get(s.employeeId)?.role;
        return role === 'SUPERVISORA' || role === 'SUBSTITUTA';
      });
      if (supOff.length >= 2) {
        warnings.push({
          date,
          severity: 'ERROR',
          message: 'Conflito de lideranca: Supervisora e Substituta estao de folga no mesmo dia.',
        });
      }
    }

    if (employees.length >= 4 && off.length > Math.floor(employees.length / 2)) {
      warnings.push({
        date,
        severity: 'WARNING',
        message: `${off.length} de ${employees.length} colaboradores de folga no mesmo dia — risco de sobrecarga na equipe.`,
      });
    }

    for (const shift of dayShifts) {
      const emp = empMap.get(shift.employeeId);
      if (shift.shiftType !== 'FOLGA' && emp) {
        const unavailDays = parseJsonArray<number>(emp.unavailableDays);
        if (unavailDays.includes(shift.dayOfWeek)) {
          warnings.push({
            date,
            severity: 'ERROR',
            message: `${emp.name} escalada em dia de indisponibilidade obrigatoria.`,
          });
        }
        const activeAbsence = (emp.absences || []).find(
          (a) => (!a.status || a.status === 'ATIVA') && date >= a.startDate && date <= a.endDate
        );
        if (activeAbsence) {
          warnings.push({
            date,
            severity: 'ERROR',
            message: `${emp.name} escalada durante ausencia/ferias (${activeAbsence.startDate} a ${activeAbsence.endDate}).`,
          });
        }
      }

      const dailyHours = shiftDurationHours(shift);
      if (dailyHours > maxDailyHours) {
        warnings.push({
          date,
          severity: 'ERROR',
          message: `${emp?.name || 'Funcionario'} excedeu o limite diario de ${maxDailyHours}h.`,
        });
      }
      if (dailyHours > 6 && shift.breakStart && shift.breakEnd && emp) {
        const breakMin = toMinutes(shift.breakEnd) - toMinutes(shift.breakStart);
        if (breakMin < minIntradayBreak) {
          warnings.push({
            date,
            severity: 'WARNING',
            message: `${emp.name} com intervalo intrajornada de ${breakMin} min (mínimo configurado: ${minIntradayBreak} min para jornadas > 6h).`,
          });
        }
      }
    }

    const dayOfWeek = dayShifts[0]?.dayOfWeek;
    const activeRequirements = coverageRequirements.filter((r) => {
      if (r.specificDate && r.specificDate !== date) return false;
      if (r.dayOfWeek !== null && r.dayOfWeek !== undefined && r.dayOfWeek !== dayOfWeek) return false;
      return true;
    });

    for (const req of activeRequirements) {
      const start = toMinutes(req.startTime);
      const end = toMinutes(req.endTime);
      const requiredSkills = parseJsonArray<string>(req.requiredSkillsJson).map((s) =>
        String(s).toUpperCase()
      );
      for (let slot = start; slot < end; slot += 30) {
        const slotStart = slot;
        const slotEnd = Math.min(slot + 30, end);
        const coveringShifts = dayShifts.filter((s) => coversSlot(s, slotStart, slotEnd));
        const assigned = coveringShifts.length;
        if (assigned < req.minStaff) {
          warnings.push({
            date,
            severity: 'ERROR',
            message: `Cobertura insuficiente em ${fromMinutes(slotStart)}-${fromMinutes(slotEnd)}: ${assigned}/${req.minStaff}.`,
          });
        }
        for (const reqSkill of requiredSkills) {
          const hasSkill = coveringShifts.some((s) =>
            getEmployeeSkillTokens(empMap.get(s.employeeId)).has(reqSkill)
          );
          if (!hasSkill) {
            warnings.push({
              date,
              severity: 'ERROR',
              message: `Habilidade obrigatoria (${reqSkill}) sem cobertura em ${fromMinutes(slotStart)}-${fromMinutes(slotEnd)}.`,
            });
          }
        }
      }
    }
  });

  const expectedOff = config.regimeType === '5x2' ? 2 : 1;
  for (const emp of employees) {
    const empShifts = shifts
      .filter((s) => s.employeeId === emp.id)
      .sort((a, b) => a.date.localeCompare(b.date));

    const offCount = empShifts.filter((s) => s.shiftType === 'FOLGA').length;
    if (empShifts.length === 7 && offCount !== expectedOff) {
      warnings.push({
        date: 'Semana',
        severity: 'WARNING',
        message: `${emp.name} esta com ${offCount} folga(s) (esperado no regime ${config.regimeType}: ${expectedOff}).`,
      });
    }

    const workedHours = empShifts.reduce((acc, s) => acc + shiftDurationHours(s), 0);
    if (workedHours > maxWeeklyHours) {
      warnings.push({
        date: 'Semana',
        severity: 'ERROR',
        message: `${emp.name} excedeu o limite semanal de ${maxWeeklyHours}h (${workedHours.toFixed(1)}h).`,
      });
    }

    let nightCount = 0;
    let consecutiveDays = 0;
    let maxConsecutive = 0;

    for (let i = 0; i < empShifts.length; i++) {
      const current = empShifts[i];
      if (current.shiftType !== 'FOLGA') {
        consecutiveDays += 1;
        maxConsecutive = Math.max(maxConsecutive, consecutiveDays);
      } else {
        consecutiveDays = 0;
      }

      if (current.shiftType === 'FECHAMENTO') {
        nightCount += 1;
      }

      if (i > 0) {
        const previous = empShifts[i - 1];
        if (previous.endTime && current.startTime && previous.shiftType !== 'FOLGA' && current.shiftType !== 'FOLGA') {
          const restHours = (toMinutes(current.startTime) + 24 * 60 - toMinutes(previous.endTime)) / 60;
          if (restHours < minRestHours) {
            warnings.push({
              date: current.date,
              severity: 'ERROR',
              message: `${emp.name} sem descanso minimo legal de ${minRestHours}h entre jornadas.`,
            });
          }
        }
      }
    }

    if (maxConsecutive > maxConsecutiveDays) {
      warnings.push({
        date: 'Semana',
        severity: 'ERROR',
        message: `${emp.name} excedeu o limite de ${maxConsecutiveDays} dias consecutivos trabalhados.`,
      });
    }

    if (nightCount > maxNightShifts) {
      warnings.push({
        date: 'Semana',
        severity: 'WARNING',
        message: `${emp.name} excedeu o limite recomendado de ${maxNightShifts} fechamentos na semana.`,
      });
    }

    const sundays = empShifts.filter((s) => s.dayOfWeek === 0);
    let consecutiveSundays = 0;
    for (const sun of sundays) {
      if (sun.shiftType !== 'FOLGA') {
        consecutiveSundays += 1;
        if (emp.gender === 'FEMININO' && femaleSundayAlternation && consecutiveSundays >= 2) {
          warnings.push({
            date: sun.date,
            severity: 'ERROR',
            message: `${emp.name} trabalhou ${consecutiveSundays} domingos seguidos (CLT Art. 386 / ACT: um domingo sim, outro não).`,
          });
        } else if (consecutiveSundays >= maxConsecutiveSundays) {
          warnings.push({
            date: sun.date,
            severity: 'WARNING',
            message: `${emp.name} trabalhou ${consecutiveSundays} domingos seguidos sem folga dominical.`,
          });
        }
      } else {
        consecutiveSundays = 0;
      }
    }
  }

  return warnings;
}
