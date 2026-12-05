import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveShiftPresetForDay, pickStaggeredBreak } from './shift-times';

test('resolveShiftPresetForDay carrega horario e intervalo por dia da semana e tipo de turno', () => {
  const weekdayOpen = resolveShiftPresetForDay('ABERTURA', 1, 'NORMAL', []);
  const weekendOpen = resolveShiftPresetForDay('ABERTURA', 0, 'NORMAL', []);
  const closing = resolveShiftPresetForDay('FECHAMENTO', 1, 'NORMAL', []);

  assert.equal(weekdayOpen?.startTime, '10:00');
  assert.equal(weekdayOpen?.endTime, '19:24');
  assert.equal(weekendOpen?.startTime, '09:00');
  assert.equal(weekendOpen?.endTime, '18:24');
  assert.equal(closing?.startTime, '12:36');
  assert.equal(closing?.endTime, '22:00');
});

test('pickStaggeredBreak escolhe intervalo diferente dos colegas no mesmo turno', () => {
  const preset = resolveShiftPresetForDay('ABERTURA', 1, 'NORMAL', [])!;
  const first = pickStaggeredBreak(preset, []);
  const second = pickStaggeredBreak(preset, [first]);
  const third = pickStaggeredBreak(preset, [first, second]);

  assert.notEqual(first.breakStart, second.breakStart);
  assert.notEqual(second.breakStart, third.breakStart);
  assert.notEqual(first.breakStart, third.breakStart);
});
