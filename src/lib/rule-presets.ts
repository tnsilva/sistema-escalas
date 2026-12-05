export interface RulePreset {
  code: string;
  title: string;
  badge: string;
  legalBasis: string;
  description: string;
  regimeType: '5x2' | '6x1';
  defaultWeeklyHours: number;
  maxDailyHours: number;
  minRestHours: number;
  maxConsecutiveDays: number;
  consecutiveDaysOff: boolean;
  dsrHours: number;
  intradayBreakMinutes: number;
  maxConsecutiveSundays: number;
  femaleSundayAlternation: number; // 1 = um domingo sim, outro nao (CLT Art. 386 / ACT) | 0 = livre/padrao geral
  allowAccumulatedDaysOff?: number; // 1 = permite acumular folgas apos ciclo > 7 dias fora da base
  maxAwayCycleDays?: number;
}

export const RULE_PRESETS: RulePreset[] = [
  {
    code: '5x2_CLT_44H',
    title: '5×2 CLT Atual (44h/sem)',
    badge: 'Vigente',
    legalBasis: 'CF Art. 7º + CLT Art. 67',
    description:
      '5 dias de trabalho e 2 folgas na semana (até 8h48/dia por compensação), DSR mínimo de 24h, interjornada de 11h e intervalo de 60 min.',
    regimeType: '5x2',
    defaultWeeklyHours: 44,
    maxDailyHours: 9,
    minRestHours: 11,
    maxConsecutiveDays: 5,
    consecutiveDaysOff: true,
    dsrHours: 24,
    intradayBreakMinutes: 60,
    maxConsecutiveSundays: 2,
    femaleSundayAlternation: 1,
  },
  {
    code: '5x2_EC141_2026_42H',
    title: '5×2 EC 141/2026 — Transição (42h/sem)',
    badge: '16/12/2026',
    legalBasis: 'EC nº 141/2026 + Portaria MTE (Fase 1)',
    description:
      'Redução gradual para 42h semanais a partir de 16/12/2026, 2 folgas semanais com DSR mínimo de 48h e interjornada de 11h, sem redução salarial.',
    regimeType: '5x2',
    defaultWeeklyHours: 42,
    maxDailyHours: 9,
    minRestHours: 11,
    maxConsecutiveDays: 5,
    consecutiveDaysOff: true,
    dsrHours: 48,
    intradayBreakMinutes: 60,
    maxConsecutiveSundays: 2,
    femaleSundayAlternation: 1,
  },
  {
    code: '5x2_EC141_2027_40H',
    title: '5×2 EC 141/2026 — Padrão (40h/sem)',
    badge: 'Dez/2027',
    legalBasis: 'EC nº 141/2026 + Portaria MTE (Fase 2)',
    description:
      'Jornada padrão de 40h semanais (8h/dia em 5 dias), 2 folgas (consecutivas ou alternadas), DSR de 48h e interjornada de 11h.',
    regimeType: '5x2',
    defaultWeeklyHours: 40,
    maxDailyHours: 8,
    minRestHours: 11,
    maxConsecutiveDays: 5,
    consecutiveDaysOff: false,
    dsrHours: 48,
    intradayBreakMinutes: 60,
    maxConsecutiveSundays: 2,
    femaleSundayAlternation: 1,
  },
  {
    code: '5x2_PROFISSOES_ESPECIAIS',
    title: '5×2 Profissões com Lei Própria (ACT/CCT)',
    badge: 'Portaria Sit. 1',
    legalBasis: 'Portaria MTE (Jornalistas, Radialistas, Telefonistas, Artistas)',
    description:
      'Permite prorrogação diária com controle de risco e compensação em média mensal dentro do limite semanal com 2 folgas via ACT/CCT.',
    regimeType: '5x2',
    defaultWeeklyHours: 40,
    maxDailyHours: 10,
    minRestHours: 11,
    maxConsecutiveDays: 5,
    consecutiveDaysOff: false,
    dsrHours: 48,
    intradayBreakMinutes: 60,
    maxConsecutiveSundays: 2,
    femaleSundayAlternation: 1,
  },
  {
    code: '5x2_LONGA_DISTANCIA_ACUMULO',
    title: 'Longa Distância / Fora da Base (> 7 dias)',
    badge: 'Portaria Sit. 2',
    legalBasis: 'Portaria MTE (Motoristas, Offshore, Aquaviários, Aeronautas, Mineiros)',
    description:
      'Permite permanência fora da base acima de 7 dias seguidos com acúmulo de folgas gozadas no retorno dentro do ciclo, conforme ACT.',
    regimeType: '5x2',
    defaultWeeklyHours: 42,
    maxDailyHours: 10,
    minRestHours: 11,
    maxConsecutiveDays: 14,
    consecutiveDaysOff: true,
    dsrHours: 48,
    intradayBreakMinutes: 60,
    maxConsecutiveSundays: 3,
    femaleSundayAlternation: 0,
    allowAccumulatedDaysOff: 1,
    maxAwayCycleDays: 14,
  },
  {
    code: 'TELEATENDIMENTO_2026_36H',
    title: 'Teleatendimento — Transição 36h (7h12/dia)',
    badge: 'Portaria Sit. 3 (2026)',
    legalBasis: 'Portaria MTE (16/12/2026 a Dez/2027)',
    description:
      'Regra de transição para teleatendimento: até 7h12/dia (7.2h) e 36h semanais entre 16/12/2026 e dezembro de 2027.',
    regimeType: '5x2',
    defaultWeeklyHours: 36,
    maxDailyHours: 7.2,
    minRestHours: 11,
    maxConsecutiveDays: 5,
    consecutiveDaysOff: false,
    dsrHours: 48,
    intradayBreakMinutes: 20,
    maxConsecutiveSundays: 2,
    femaleSundayAlternation: 1,
  },
  {
    code: 'TELEATENDIMENTO_2028_34H',
    title: 'Teleatendimento — Transição 34h (6h48/dia)',
    badge: 'Portaria Sit. 3 (2028)',
    legalBasis: 'Portaria MTE (Jan/2028 a Dez/2028)',
    description:
      'Segunda etapa de transição do teleatendimento: até 6h48/dia (6.8h) e 34h semanais durante 2028.',
    regimeType: '5x2',
    defaultWeeklyHours: 34,
    maxDailyHours: 6.8,
    minRestHours: 11,
    maxConsecutiveDays: 5,
    consecutiveDaysOff: false,
    dsrHours: 48,
    intradayBreakMinutes: 20,
    maxConsecutiveSundays: 2,
    femaleSundayAlternation: 1,
  },
  {
    code: 'TELEATENDIMENTO_2029_30H',
    title: 'Teleatendimento — Definitiva 30h (6h/dia)',
    badge: 'Portaria Sit. 3 (2029+)',
    legalBasis: 'Portaria MTE (A partir de 2029)',
    description:
      'Limite definitivo para teleatendimento a partir de 2029: até 6h por dia e 30h por semana.',
    regimeType: '5x2',
    defaultWeeklyHours: 30,
    maxDailyHours: 6,
    minRestHours: 11,
    maxConsecutiveDays: 5,
    consecutiveDaysOff: false,
    dsrHours: 48,
    intradayBreakMinutes: 15,
    maxConsecutiveSundays: 2,
    femaleSundayAlternation: 1,
  },
  {
    code: '5x2_ACT_30MIN',
    title: '5×2 Acordo Coletivo (Intervalo 30 min)',
    badge: 'ACT / CCT',
    legalBasis: 'CLT Art. 611-A + Revezamento 5×2',
    description:
      'Modelo 5×2 com folgas alternadas para manter cobertura nos fins de semana e intervalo intrajornada de 30 min previsto em ACT/CCT.',
    regimeType: '5x2',
    defaultWeeklyHours: 40,
    maxDailyHours: 8,
    minRestHours: 11,
    maxConsecutiveDays: 5,
    consecutiveDaysOff: false,
    dsrHours: 24,
    intradayBreakMinutes: 30,
    maxConsecutiveSundays: 2,
    femaleSundayAlternation: 1,
  },
];

export function getRulePreset(code: string): RulePreset | undefined {
  return RULE_PRESETS.find((p) => p.code === code);
}

const PARAM_LABELS: Record<string, { title: string; unit?: string; isBoolean?: boolean }> = {
  MAX_WEEKLY_HOURS: { title: 'Limite de horas na semana', unit: 'h' },
  MAX_DAILY_HOURS: { title: 'Limite de horas por dia', unit: 'h' },
  MIN_REST_HOURS: { title: 'Descanso mínimo entre turnos', unit: 'h' },
  MIN_DSR_HOURS: { title: 'Descanso semanal mínimo (DSR)', unit: 'h' },
  INTRADAY_BREAK_MIN: { title: 'Intervalo mínimo (>6h)', unit: ' min' },
  MAX_CONSECUTIVE_DAYS: { title: 'Máximo de dias seguidos', unit: ' dias' },
  MAX_CONSECUTIVE_SUNDAYS: { title: 'Máximo de domingos seguidos', unit: ' domingos' },
  FEMALE_SUNDAY_ALTERNATION: { title: 'Domingo sim, domingo não (mulheres)', isBoolean: true },
  ALLOW_ACCUMULATED_DAYS_OFF: { title: 'Acúmulo de folgas fora da base', isBoolean: true },
  MAX_AWAY_CYCLE_DAYS: { title: 'Ciclo máximo fora da base', unit: ' dias' },
  MAX_NIGHT_SHIFTS_PER_WEEK: { title: 'Máximo de fechamentos na semana', unit: 'x' },
};

export function formatLaborParamDisplay(code: string, value: string): { title: string; valueLabel: string } {
  const meta = PARAM_LABELS[code];
  if (!meta) return { title: code, valueLabel: value };
  if (meta.isBoolean) {
    return { title: meta.title, valueLabel: value === '0' ? 'Desativado' : 'Ativado' };
  }
  return { title: meta.title, valueLabel: `${value}${meta.unit || ''}` };
}
