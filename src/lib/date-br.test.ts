import test from 'node:test';
import assert from 'node:assert/strict';
import { formatDateBR, formatDateRangeBR } from './date-br';

test('formatDateBR converte YYYY-MM-DD para DD/MM/YYYY e preserva rotulos', () => {
  assert.equal(formatDateBR('2026-12-07'), '07/12/2026');
  assert.equal(formatDateBR('Semana'), 'Semana');
  assert.equal(formatDateBR(null), '—');
});

test('formatDateRangeBR formata intervalos no padrao brasileiro', () => {
  assert.equal(formatDateRangeBR('2026-12-07', '2026-12-13'), '07/12/2026 até 13/12/2026');
});
