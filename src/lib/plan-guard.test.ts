import test from 'node:test';
import assert from 'node:assert/strict';
import { hasPlanFeature, requiredPlanForFeature } from './plan-guard';
import { getPlanPriceCents, resolvePlan, formatBRL } from './plans';

test('plano START nao libera gerador automatico nem assistente IA', () => {
  assert.equal(hasPlanFeature('START', 'AUTO_GENERATOR'), false);
  assert.equal(hasPlanFeature('START', 'SCENARIOS'), false);
  assert.equal(hasPlanFeature('START', 'AI_ASSISTANT'), false);
  assert.equal(hasPlanFeature('START', 'MULTI_UNIT'), false);
});

test('plano PRO libera gerador, cenarios, trocas e equilibrio, mas nao IA ou multiunidade', () => {
  assert.equal(hasPlanFeature('PRO', 'AUTO_GENERATOR'), true);
  assert.equal(hasPlanFeature('PRO', 'SCENARIOS'), true);
  assert.equal(hasPlanFeature('PRO', 'SWAPS'), true);
  assert.equal(hasPlanFeature('PRO', 'EQUITY'), true);
  assert.equal(hasPlanFeature('PRO', 'AI_ASSISTANT'), false);
  assert.equal(hasPlanFeature('PRO', 'DEMAND_WEATHER'), false);
  assert.equal(hasPlanFeature('PRO', 'MULTI_UNIT'), false);
});

test('planos BUSINESS e ENTERPRISE liberam recursos avancados', () => {
  assert.equal(hasPlanFeature('BUSINESS', 'AI_ASSISTANT'), true);
  assert.equal(hasPlanFeature('BUSINESS', 'DEMAND_WEATHER'), true);
  assert.equal(hasPlanFeature('BUSINESS', 'MULTI_UNIT'), true);
  assert.equal(hasPlanFeature('ENTERPRISE', 'AI_ASSISTANT'), true);
  assert.equal(requiredPlanForFeature('AUTO_GENERATOR'), 'PRO');
  assert.equal(requiredPlanForFeature('AI_ASSISTANT'), 'BUSINESS');
});

test('calcula precos mensais, desconto anual e compatibilidade de planos', () => {
  assert.equal(getPlanPriceCents('START', 'MONTHLY'), 4990);
  assert.equal(getPlanPriceCents('PRO', 'MONTHLY'), 9990);
  assert.equal(getPlanPriceCents('BUSINESS', 'MONTHLY'), 19990);
  assert.equal(getPlanPriceCents('PRO', 'YEARLY'), 99900);
  assert.equal(resolvePlan('STARTER').code, 'START');
  assert.equal(resolvePlan('REDE_PRO').code, 'BUSINESS');
  assert.ok(formatBRL(9990).includes('99,90'));
});
