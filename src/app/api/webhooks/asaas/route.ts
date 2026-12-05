import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { sanitizeAsaasInvoiceUrl } from '@/lib/security';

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

  const contentLength = Number(request.headers.get('content-length') || 0);
  if (contentLength > 256 * 1024) {
    return NextResponse.json({ error: 'payload too large' }, { status: 413 });
  }
  const rawBody = await request.text();
  if (Buffer.byteLength(rawBody, 'utf8') > 256 * 1024) {
    return NextResponse.json({ error: 'payload too large' }, { status: 413 });
  }
  const payload = await Promise.resolve().then(() => JSON.parse(rawBody)).catch(() => null);
  if (!payload || typeof payload.event !== 'string' || payload.event.length > 80) {
    return NextResponse.json({ error: 'invalid payload' }, { status: 400 });
  }

  const eventId = String(payload.id || `${payload.event}-${payload.payment?.id || ''}`).slice(0, 120);
  if (!eventId || eventId.endsWith('-')) {
    return NextResponse.json({ error: 'missing event id' }, { status: 400 });
  }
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

  const isPaymentConfirm = eventType === 'PAYMENT_CONFIRMED' || eventType === 'PAYMENT_RECEIVED';
  const amountMismatch =
    isPaymentConfirm &&
    sub.priceCents > 0 &&
    (amountCents === null || amountCents + 1 < sub.priceCents);

  if (amountMismatch) {
    nextStatus = sub.status;
    nextPeriodEnd = sub.currentPeriodEnd;
  }

  const safeInvoiceUrl = sanitizeAsaasInvoiceUrl(payload.payment?.invoiceUrl) || sub.invoiceUrl;

  try {
    await prisma.$transaction([
      prisma.paymentEvent.create({
        data: {
          subscriptionId: sub.id,
          asaasEventId: eventId,
          eventType: amountMismatch ? `${eventType}_AMOUNT_MISMATCH` : eventType,
          amountCents,
          status: nextStatus,
          // Keep only fields needed for auditing; provider payloads can include PII.
          payloadJson: JSON.stringify({
            event: eventType,
            eventId,
            paymentId: payload.payment?.id || null,
            subscriptionId: asaasSubId,
          }),
        },
      }),
      prisma.subscription.update({
        where: { id: sub.id },
        data: {
          status: nextStatus,
          currentPeriodEnd: nextPeriodEnd,
          invoiceUrl: safeInvoiceUrl,
        },
      }),
    ]);
  } catch (error) {
    // Asaas may retry concurrently; the unique event id makes processing idempotent.
    if (
      error &&
      typeof error === 'object' &&
      'code' in error &&
      (error as { code?: string }).code === 'P2002'
    ) {
      return NextResponse.json({ ok: true, duplicate: true });
    }
    throw error;
  }

  return NextResponse.json({ ok: true, status: nextStatus });
}
