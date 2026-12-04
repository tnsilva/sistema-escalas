import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

function verifyWebhookToken(received: string | null): boolean {
  const expected = process.env.ASAAS_WEBHOOK_TOKEN || '';
  if (!expected || !received) return false;
  const a = Buffer.from(received, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  const token = request.headers.get('asaas-access-token');
  if (!verifyWebhookToken(token)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const payload = await request.json().catch(() => null);
  if (!payload || !payload.event) {
    return NextResponse.json({ error: 'invalid payload' }, { status: 400 });
  }

  const eventId = String(payload.id || `${payload.event}-${payload.payment?.id || Date.now()}`);
  const eventType = String(payload.event);
  const asaasSubId: string | null =
    payload.payment?.subscription || payload.subscription?.id || null;

  if (!asaasSubId) {
    return NextResponse.json({ ok: true, ignored: 'no subscription reference' });
  }

  const existingEvent = await prisma.paymentEvent.findUnique({
    where: { asaasEventId: eventId },
  });
  if (existingEvent) {
    return NextResponse.json({ ok: true, duplicate: true });
  }

  const sub = await prisma.subscription.findUnique({
    where: { asaasSubscriptionId: asaasSubId },
  });
  if (!sub) {
    return NextResponse.json({ ok: true, ignored: 'subscription not found' });
  }

  let nextStatus = sub.status;
  let nextPeriodEnd = sub.currentPeriodEnd;

  if (eventType === 'PAYMENT_CONFIRMED' || eventType === 'PAYMENT_RECEIVED') {
    nextStatus = 'ACTIVE';
    const base = new Date();
    base.setDate(base.getDate() + (sub.billingCycle === 'YEARLY' ? 365 : 30));
    nextPeriodEnd = base;
  } else if (eventType === 'PAYMENT_OVERDUE') {
    nextStatus = 'PAST_DUE';
  } else if (eventType === 'SUBSCRIPTION_DELETED' || eventType === 'SUBSCRIPTION_INACTIVATED') {
    nextStatus = 'CANCELED';
  }

  const amountCents =
    typeof payload.payment?.value === 'number'
      ? Math.round(payload.payment.value * 100)
      : null;

  await prisma.$transaction([
    prisma.paymentEvent.create({
      data: {
        subscriptionId: sub.id,
        asaasEventId: eventId,
        eventType,
        amountCents,
        status: nextStatus,
        payloadJson: JSON.stringify(payload),
      },
    }),
    prisma.subscription.update({
      where: { id: sub.id },
      data: {
        status: nextStatus,
        currentPeriodEnd: nextPeriodEnd,
        invoiceUrl: payload.payment?.invoiceUrl || sub.invoiceUrl,
      },
    }),
  ]);

  return NextResponse.json({ ok: true, status: nextStatus });
}
