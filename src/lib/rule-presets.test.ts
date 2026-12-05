import test from 'node:test';
import assert from 'node:assert/strict';
import { RULE_PRESETS, getRulePreset } from './rule-presets';

test('RULE_PRESETS inclui modelos 5x2 CLT, EC 141/2026 e as 3 situacoes da Portaria MTE', () => {
  assert.ok(RULE_PRESETS.length >= 9);
  const ec2026 = getRulePreset('5x2_EC141_2026_42H');
  const ec2027 = getRulePreset('5x2_EC141_2027_40H');
  const tele2026 = getRulePreset('TELEATENDIMENTO_2026_36H');
  const tele2028 = getRulePreset('TELEATENDIMENTO_2028_34H');
  const tele2029 = getRulePreset('TELEATENDIMENTO_2029_30H');
  const longa = getRulePreset('5x2_LONGA_DISTANCIA_ACUMULO');

  assert.equal(ec2026?.defaultWeeklyHours, 42);
  assert.equal(ec2026?.dsrHours, 48);
  assert.equal(ec2027?.defaultWeeklyHours, 40);
  assert.equal(tele2026?.defaultWeeklyHours, 36);
  assert.equal(tele2026?.maxDailyHours, 7.2);
  assert.equal(tele2028?.defaultWeeklyHours, 34);
  assert.equal(tele2029?.defaultWeeklyHours, 30);
  assert.equal(longa?.allowAccumulatedDaysOff, 1);
});
