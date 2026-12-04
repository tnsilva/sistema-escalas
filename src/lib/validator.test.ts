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
