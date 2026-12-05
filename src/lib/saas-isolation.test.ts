import test from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from './prisma';
import { getStoreEntitlements } from './plan-guard';
import { resolvePlan } from './plans';
import { POST as asaasWebhookPost } from '../app/api/webhooks/asaas/route';

test('isolamento multi-tenant, preservacao em downgrade e bloqueio por falha de pagamento/webhook', async () => {
  const suffix = Date.now().toString();
  const orgAId = `qa-org-a-${suffix}`;
  const orgBId = `qa-org-b-${suffix}`;
  const storeAId = `qa-store-a-${suffix}`;
  const storeBId = `qa-store-b-${suffix}`;
  const asaasSubId = `sub_qa_${suffix}`;

  process.env.ASAAS_WEBHOOK_TOKEN = process.env.ASAAS_WEBHOOK_TOKEN || 'qa-asaas-secret';
  const token = process.env.ASAAS_WEBHOOK_TOKEN;

  try {
    await prisma.organization.create({
      data: { id: orgAId, name: 'Empresa QA A', slug: `qa-a-${suffix}` },
    });
    await prisma.organization.create({
      data: { id: orgBId, name: 'Empresa QA B', slug: `qa-b-${suffix}` },
    });

    await prisma.store.create({
      data: { id: storeAId, organizationId: orgAId, name: 'Unidade A' },
    });
    await prisma.store.create({
      data: { id: storeBId, organizationId: orgBId, name: 'Unidade B' },
    });

    await prisma.employee.create({
      data: { storeId: storeAId, name: 'Colaboradora A', role: 'ATENDENTE' },
    });
    await prisma.employee.create({
      data: { storeId: storeBId, name: 'Colaboradora B', role: 'ATENDENTE' },
    });

    await prisma.schedule.create({
      data: {
        storeId: storeAId,
        title: 'Escala Historica A',
        startDate: '2026-11-02',
        endDate: '2026-11-08',
        status: 'PUBLICADA',
      },
    });

    const business = resolvePlan('BUSINESS');
    await prisma.subscription.create({
      data: {
        storeId: storeAId,
        planCode: business.code,
        billingCycle: 'MONTHLY',
        status: 'ACTIVE',
        priceCents: business.monthlyPriceCents,
        maxUnits: business.maxUnits,
        maxEmployees: business.maxEmployees,
        asaasSubscriptionId: asaasSubId,
      },
    });

    // 8. Isolamento multi-tenant: consulta com escopo da Empresa A nao enxerga dados da Empresa B
    const tenantAEmployees = await prisma.employee.findMany({
      where: { store: { organizationId: orgAId } },
    });
    assert.equal(tenantAEmployees.length, 1);
    assert.equal(tenantAEmployees[0].name, 'Colaboradora A');

    const tenantBForOrgA = await prisma.schedule.findMany({
      where: { storeId: storeBId, store: { organizationId: orgAId } },
    });
    assert.equal(tenantBForOrgA.length, 0);

    // 9. Downgrade para START nao pode apagar colaboradores nem escalas historicas
    const start = resolvePlan('START');
    await prisma.subscription.update({
      where: { storeId: storeAId },
      data: {
        planCode: start.code,
        priceCents: start.monthlyPriceCents,
        maxUnits: start.maxUnits,
        maxEmployees: start.maxEmployees,
      },
    });

    const employeesAfterDowngrade = await prisma.employee.count({ where: { storeId: storeAId } });
    const schedulesAfterDowngrade = await prisma.schedule.count({ where: { storeId: storeAId } });
    assert.equal(employeesAfterDowngrade, 1);
    assert.equal(schedulesAfterDowngrade, 1);

    // 10. Webhook invalido retorna 401; PAYMENT_OVERDUE restringe plano (nao libera indevidamente)
    const invalidReq = new Request('http://localhost/api/webhooks/asaas', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'asaas-access-token': 'wrong-token' },
      body: JSON.stringify({ event: 'PAYMENT_CONFIRMED', payment: { subscription: asaasSubId } }),
    });
    const invalidRes = await asaasWebhookPost(invalidReq);
    assert.equal(invalidRes.status, 401);

    const overdueReq = new Request('http://localhost/api/webhooks/asaas', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'asaas-access-token': token },
      body: JSON.stringify({
        id: `evt-overdue-${suffix}`,
        event: 'PAYMENT_OVERDUE',
        payment: { id: `pay-${suffix}`, subscription: asaasSubId, value: 199.9 },
      }),
    });
    const overdueRes = await asaasWebhookPost(overdueReq);
    assert.equal(overdueRes.status, 200);

    const entitlements = await getStoreEntitlements(storeAId);
    assert.equal(entitlements.status, 'PAST_DUE');
    assert.equal(entitlements.isRestricted, true);
    assert.equal(entitlements.hasFeature('AUTO_GENERATOR'), false);
    assert.equal(entitlements.hasFeature('AI_ASSISTANT'), false);
  } finally {
    await prisma.organization.deleteMany({
      where: { id: { in: [orgAId, orgBId] } },
    });
  }
});
