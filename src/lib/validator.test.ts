import test from 'node:test';
import assert from 'node:assert/strict';
import { validateScheduleShifts } from '@/lib/validator';

const employees = [
  {
    id: 'sup',
    name: 'Supervisora',
    role: 'SUPERVISORA',
    canOperateCashier: true,
    canOpenStore: true,
    canCloseStore: true,
  },
  {
    id: 'sub',
    name: 'Substituta',
    role: 'SUBSTITUTA',
    canOperateCashier: true,
    canOpenStore: true,
    canCloseStore: true,
  },
  {
    id: 'aten',
    name: 'Atendente',
    role: 'ATENDENTE',
    canOperateCashier: false,
    canOpenStore: false,
    canCloseStore: false,
  },
];

const config = {
  regimeType: '5x2',
  minOpeningStaff: 2,
  minClosingStaff: 2,
  requireCashierClosing: true,
  supervisorPairRule: true,
  maxConsecutiveDays: 6,
  maxWeeklyHours: 44,
  maxDailyHours: 9,
  minRestHours: 11,
  maxNightShiftsPerWeek: 3,
};

test('deve sinalizar conflito de lideranca quando supervisora e substituta folgam juntas', () => {
  const shifts = [
    { employeeId: 'sup', date: '2026-12-07', dayOfWeek: 1, shiftType: 'FOLGA' },
    { employeeId: 'sub', date: '2026-12-07', dayOfWeek: 1, shiftType: 'FOLGA' },
    { employeeId: 'aten', date: '2026-12-07', dayOfWeek: 1, shiftType: 'ABERTURA' },
  ];

  const warnings = validateScheduleShifts(shifts, employees, config);
  assert.ok(warnings.some((w) => w.message.includes('Conflito de lideranca')));
});

test('deve sinalizar falta de caixa no fechamento quando exigido', () => {
  const shifts = [
    { employeeId: 'sup', date: '2026-12-08', dayOfWeek: 2, shiftType: 'ABERTURA' },
    { employeeId: 'sub', date: '2026-12-08', dayOfWeek: 2, shiftType: 'ABERTURA' },
    { employeeId: 'aten', date: '2026-12-08', dayOfWeek: 2, shiftType: 'FECHAMENTO' },
  ];

  const warnings = validateScheduleShifts(shifts, employees, config);
  assert.ok(warnings.some((w) => w.message.includes('operadora de caixa')));
});

test('deve gerar warning de folgas semanais fora do regime', () => {
  const shifts = [
    { employeeId: 'sup', date: '2026-12-07', dayOfWeek: 1, shiftType: 'ABERTURA' },
    { employeeId: 'sup', date: '2026-12-08', dayOfWeek: 2, shiftType: 'ABERTURA' },
    { employeeId: 'sup', date: '2026-12-09', dayOfWeek: 3, shiftType: 'ABERTURA' },
    { employeeId: 'sup', date: '2026-12-10', dayOfWeek: 4, shiftType: 'ABERTURA' },
    { employeeId: 'sup', date: '2026-12-11', dayOfWeek: 5, shiftType: 'ABERTURA' },
    { employeeId: 'sup', date: '2026-12-12', dayOfWeek: 6, shiftType: 'ABERTURA' },
    { employeeId: 'sup', date: '2026-12-13', dayOfWeek: 0, shiftType: 'ABERTURA' },
  ];

  const warnings = validateScheduleShifts(shifts, [employees[0]], config);
  assert.ok(warnings.some((w) => w.severity === 'WARNING' && w.date === 'Semana'));
});

test('deve sinalizar cobertura insuficiente em janelas de 30 minutos', () => {
  const shifts = [
    {
      employeeId: 'sup',
      date: '2026-12-09',
      dayOfWeek: 3,
      shiftType: 'ABERTURA',
      startTime: '10:30',
      endTime: '19:18',
    },
  ];

  const coverage = [
    {
      dayOfWeek: 3,
      specificDate: null,
      startTime: '11:00',
      endTime: '12:00',
      minStaff: 2,
    },
  ];

  const warnings = validateScheduleShifts(shifts, employees, config, coverage, []);
  assert.ok(warnings.some((w) => w.message.includes('Cobertura insuficiente em 11:00-11:30')));
});

test('deve sinalizar extrapolacao de horas semanais por parametro legal', () => {
  const shifts = [
    { employeeId: 'sup', date: '2026-12-07', dayOfWeek: 1, shiftType: 'ABERTURA', startTime: '10:30', endTime: '19:18' },
    { employeeId: 'sup', date: '2026-12-08', dayOfWeek: 2, shiftType: 'ABERTURA', startTime: '10:30', endTime: '19:18' },
    { employeeId: 'sup', date: '2026-12-09', dayOfWeek: 3, shiftType: 'ABERTURA', startTime: '10:30', endTime: '19:18' },
    { employeeId: 'sup', date: '2026-12-10', dayOfWeek: 4, shiftType: 'ABERTURA', startTime: '10:30', endTime: '19:18' },
    { employeeId: 'sup', date: '2026-12-11', dayOfWeek: 5, shiftType: 'ABERTURA', startTime: '10:30', endTime: '19:18' },
    { employeeId: 'sup', date: '2026-12-12', dayOfWeek: 6, shiftType: 'ABERTURA', startTime: '10:30', endTime: '19:18' },
    { employeeId: 'sup', date: '2026-12-13', dayOfWeek: 0, shiftType: 'ABERTURA', startTime: '10:30', endTime: '19:18' },
  ];

  const laborParams = [
    { code: 'MAX_WEEKLY_HOURS', value: '40', valueType: 'NUMBER' },
  ];

  const warnings = validateScheduleShifts(shifts, [employees[0]], config, [], laborParams);
  assert.ok(warnings.some((w) => w.message.includes('limite semanal de 40h')));
});

test('deve sinalizar violacao de descanso minimo legal de 11h entre jornadas', () => {
  const shifts = [
    {
      employeeId: 'sup',
      date: '2026-12-07',
      dayOfWeek: 1,
      shiftType: 'FECHAMENTO',
      startTime: '14:30',
      endTime: '23:18',
    },
    {
      employeeId: 'sup',
      date: '2026-12-08',
      dayOfWeek: 2,
      shiftType: 'ABERTURA',
      startTime: '08:00',
      endTime: '16:00',
    },
  ];

  const warnings = validateScheduleShifts(shifts, [employees[0]], config);
  assert.ok(warnings.some((w) => w.message.includes('descanso minimo legal')));
});

test('deve sinalizar excesso de folgas simultaneas e domingos consecutivos trabalhados', () => {
  const fourEmps = [
    employees[0],
    employees[1],
    { id: 'e3', name: 'Emp 3', role: 'ATENDENTE', canOperateCashier: true, canOpenStore: true, canCloseStore: true },
    { id: 'e4', name: 'Emp 4', role: 'ATENDENTE', canOperateCashier: false, canOpenStore: true, canCloseStore: true },
  ];

  const shifts = [
    { employeeId: 'sup', date: '2026-12-06', dayOfWeek: 0, shiftType: 'ABERTURA', startTime: '09:00', endTime: '18:00' },
    { employeeId: 'sub', date: '2026-12-06', dayOfWeek: 0, shiftType: 'FOLGA' },
    { employeeId: 'e3', date: '2026-12-06', dayOfWeek: 0, shiftType: 'FOLGA' },
    { employeeId: 'e4', date: '2026-12-06', dayOfWeek: 0, shiftType: 'FOLGA' },
    { employeeId: 'sup', date: '2026-12-13', dayOfWeek: 0, shiftType: 'ABERTURA', startTime: '09:00', endTime: '18:00' },
  ];

  const warnings = validateScheduleShifts(shifts, fourEmps, config);
  assert.ok(warnings.some((w) => w.message.includes('colaboradores de folga no mesmo dia')));
  assert.ok(warnings.some((w) => w.message.includes('domingos seguidos')));
});

test('deve bloquear colaborador escalado em indisponibilidade obrigatoria ou ausencia', () => {
  const empWithUnavail = [
    {
      ...employees[0],
      unavailableDays: '[1]',
      absences: [{ startDate: '2026-12-08', endDate: '2026-12-10', status: 'ATIVA' }],
    },
  ];
  const shifts = [
    { employeeId: 'sup', date: '2026-12-07', dayOfWeek: 1, shiftType: 'ABERTURA', startTime: '09:00', endTime: '17:00' },
    { employeeId: 'sup', date: '2026-12-08', dayOfWeek: 2, shiftType: 'ABERTURA', startTime: '09:00', endTime: '17:00' },
  ];

  const warnings = validateScheduleShifts(shifts, empWithUnavail, config);
  assert.ok(warnings.some((w) => w.severity === 'ERROR' && w.message.includes('indisponibilidade obrigatoria')));
  assert.ok(warnings.some((w) => w.severity === 'ERROR' && w.message.includes('ausencia/ferias')));
});

test('deve bloquear funcao/faixa sem habilidade obrigatoria exigida', () => {
  const unskilled = [
    { id: 'u1', name: 'Sem Caixa', role: 'ATENDENTE', canOperateCashier: false, canOpenStore: true, canCloseStore: true, skills: ['ATENDIMENTO'] },
  ];
  const shifts = [
    { employeeId: 'u1', date: '2026-12-07', dayOfWeek: 1, shiftType: 'ABERTURA', startTime: '14:00', endTime: '16:00' },
  ];
  const coverage = [
    { dayOfWeek: 1, specificDate: null, startTime: '14:00', endTime: '16:00', minStaff: 1, requiredSkillsJson: '["CAIXA"]' },
  ];

  const warnings = validateScheduleShifts(shifts, unskilled, config, coverage);
  assert.ok(warnings.some((w) => w.severity === 'ERROR' && w.message.includes('Habilidade obrigatoria (CAIXA)')));
});

test('deve descontar intervalos simultaneos da cobertura por faixa horaria', () => {
  const shifts = [
    { employeeId: 'sup', date: '2026-12-07', dayOfWeek: 1, shiftType: 'ABERTURA', startTime: '09:00', endTime: '18:00', breakStart: '13:00', breakEnd: '14:00' },
    { employeeId: 'sub', date: '2026-12-07', dayOfWeek: 1, shiftType: 'FECHAMENTO', startTime: '09:00', endTime: '18:00', breakStart: '13:00', breakEnd: '14:00' },
  ];
  const coverage = [
    { dayOfWeek: 1, specificDate: null, startTime: '13:00', endTime: '14:00', minStaff: 1 },
  ];

  const warnings = validateScheduleShifts(shifts, employees, config, coverage);
  assert.ok(warnings.some((w) => w.severity === 'ERROR' && w.message.includes('Cobertura insuficiente em 13:00-13:30: 0/1')));
  assert.ok(warnings.some((w) => w.severity === 'ERROR' && w.message.includes('Cobertura insuficiente em 13:30-14:00: 0/1')));
});

test('deve bloquear colaboradora mulher trabalhando dois domingos seguidos (CLT Art. 386 / ACT)', () => {
  const femaleEmp = [
    {
      ...employees[0],
      gender: 'FEMININO',
    },
  ];
  const shifts = [
    { employeeId: 'sup', date: '2026-12-06', dayOfWeek: 0, shiftType: 'ABERTURA', startTime: '09:00', endTime: '17:00' },
    { employeeId: 'sup', date: '2026-12-13', dayOfWeek: 0, shiftType: 'ABERTURA', startTime: '09:00', endTime: '17:00' },
  ];

  const warnings = validateScheduleShifts(shifts, femaleEmp, config);
  assert.ok(warnings.some((w) => w.severity === 'ERROR' && w.message.includes('CLT Art. 386 / ACT')));
});

test('deve descontar intervalo intrajornada na duracao do turno (ex: 10:00 as 19:24 com 1h de almoco = 8h24)', () => {
  const shifts = [
    {
      employeeId: 'sup',
      date: '2026-12-07',
      dayOfWeek: 1,
      shiftType: 'ABERTURA',
      startTime: '10:00',
      endTime: '19:24',
      breakStart: '13:00',
      breakEnd: '14:00',
    },
  ];
  const warnings = validateScheduleShifts(shifts, [employees[0]], config);
  assert.equal(
    warnings.some((w) => w.message.includes('excedeu o limite diario')),
    false
  );
});
