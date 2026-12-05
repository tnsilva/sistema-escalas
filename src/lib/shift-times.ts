export interface ShiftTemplateLite {
  code: string;
  dayType: string;
  seasonMode: string;
  startTime: string;
  endTime: string;
  breakStart: string | null;
  breakEnd: string | null;
  active?: boolean;
}

export interface ResolvedShiftPreset {
  startTime: string;
  endTime: string;
  breakStart: string;
  breakEnd: string;
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function fromMinutes(min: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, min));
  const h = Math.floor(clamped / 60)
    .toString()
    .padStart(2, '0');
  const m = (clamped % 60).toString().padStart(2, '0');
  return `${h}:${m}`;
}

const FALLBACK_BY_DAY: Record<'WEEKDAY' | 'WEEKEND_HOLIDAY', Record<string, ResolvedShiftPreset>> = {
  WEEKDAY: {
    ABERTURA: { startTime: '10:00', endTime: '19:24', breakStart: '13:00', breakEnd: '14:00' },
    INTERMEDIARIO: { startTime: '11:30', endTime: '20:54', breakStart: '15:00', breakEnd: '16:00' },
    FECHAMENTO: { startTime: '12:36', endTime: '22:00', breakStart: '17:00', breakEnd: '18:00' },
  },
  WEEKEND_HOLIDAY: {
    ABERTURA: { startTime: '09:00', endTime: '18:24', breakStart: '12:00', breakEnd: '13:00' },
    INTERMEDIARIO: { startTime: '11:00', endTime: '20:24', breakStart: '14:30', breakEnd: '15:30' },
    FECHAMENTO: { startTime: '12:36', endTime: '22:00', breakStart: '17:00', breakEnd: '18:00' },
  },
};

export function resolveShiftPresetForDay(
  shiftType: string,
  dayOfWeek: number,
  seasonMode = 'NORMAL',
  templates: ShiftTemplateLite[] = []
): ResolvedShiftPreset | null {
  if (shiftType === 'FOLGA') return null;

  const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
  const targetDayType: 'WEEKDAY' | 'WEEKEND_HOLIDAY' = isWeekend ? 'WEEKEND_HOLIDAY' : 'WEEKDAY';
  const fallback = FALLBACK_BY_DAY[targetDayType][shiftType] || FALLBACK_BY_DAY[targetDayType].INTERMEDIARIO;

  const candidates = templates.filter(
    (t) =>
      t.code === shiftType &&
      (t.active === undefined || t.active) &&
      (t.dayType === 'ALL' || t.dayType === targetDayType) &&
      (t.seasonMode === 'ALL' || t.seasonMode === seasonMode)
  );

  if (candidates.length === 0) return fallback;

  candidates.sort((a, b) => {
    const scoreA = (a.dayType === targetDayType ? 2 : 0) + (a.seasonMode === seasonMode ? 1 : 0);
    const scoreB = (b.dayType === targetDayType ? 2 : 0) + (b.seasonMode === seasonMode ? 1 : 0);
    return scoreB - scoreA;
  });

  const best = candidates[0];
  return {
    startTime: best.startTime,
    endTime: best.endTime,
    breakStart: best.breakStart || fallback.breakStart,
    breakEnd: best.breakEnd || fallback.breakEnd,
  };
}

/**
 * Escolhe um intervalo diferente dos colegas já escalados no mesmo turno e dia.
 */
export function pickStaggeredBreak(
  preset: ResolvedShiftPreset,
  existingBreaks: Array<{ breakStart?: string | null; breakEnd?: string | null }>
): { breakStart: string; breakEnd: string } {
  const sMin = toMinutes(preset.startTime);
  const eMin = toMinutes(preset.endTime);
  const baseBStart = toMinutes(preset.breakStart);
  const baseBEnd = toMinutes(preset.breakEnd);
  const dur = Math.max(15, baseBEnd - baseBStart);

  const usedStarts = new Set(
    existingBreaks
      .map((b) => (b.breakStart ? toMinutes(b.breakStart) : -1))
      .filter((m) => m >= 0)
  );

  const minAllowed = sMin + 90;
  const maxAllowedStart = eMin - dur - 60;

  const candidateOffsets = [0, dur, -dur, dur * 2, 30, -30, 90, -90, dur * 3];
  for (const offset of candidateOffsets) {
    const candStart = baseBStart + offset;
    if (candStart >= minAllowed && candStart <= maxAllowedStart && !usedStarts.has(candStart)) {
      return {
        breakStart: fromMinutes(candStart),
        breakEnd: fromMinutes(candStart + dur),
      };
    }
  }

  return { breakStart: preset.breakStart, breakEnd: preset.breakEnd };
}
