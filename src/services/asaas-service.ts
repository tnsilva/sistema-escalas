import { sanitizeAsaasInvoiceUrl } from '@/lib/security';

export type AsaasBillingType = 'UNDEFINED' | 'PIX' | 'BOLETO' | 'CREDIT_CARD';

function getAsaasBaseUrl(): string {
  return process.env.ASAAS_ENV === 'sandbox'
    ? 'https://sandbox.asaas.com/api/v3'
    : 'https://api.asaas.com/api/v3';
}

function getAsaasHeaders(): HeadersInit {
  const apiKey = process.env.ASAAS_API_KEY;
  if (!apiKey) {
    console.error('[asaas-service] ASAAS_API_KEY não configurada no ambiente.');
    throw new Error('O serviço de pagamento online está temporariamente indisponível. Tente novamente mais tarde.');
  }
  return {
    'Content-Type': 'application/json',
    access_token: apiKey,
    'User-Agent': 'Mogesca-SaaS/1.0',
  };
}

export function isAsaasConfigured(): boolean {
  return Boolean(process.env.ASAAS_API_KEY);
}

async function asaasFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${getAsaasBaseUrl()}${path}`, {
    ...init,
    headers: {
      ...getAsaasHeaders(),
      ...(init.headers || {}),
    },
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`[asaas-service] HTTP ${res.status} em ${path}:`, JSON.stringify(data));
    if (res.status === 401 || res.status === 403 || res.status >= 500) {
      throw new Error(
        'Não foi possível conectar ao serviço de pagamento no momento. Tente novamente em alguns minutos ou fale com o suporte.'
      );
    }
    const firstErr = Array.isArray(data?.errors) ? data.errors[0]?.description : null;
    throw new Error(
      firstErr || 'Verifique os dados cadastrais informados (nome e CPF/CNPJ) e tente novamente.'
    );
  }
  return data as T;
}

export async function createOrFindAsaasCustomer(input: {
  name: string;
  email: string;
  cpfCnpj: string;
}): Promise<{ id: string }> {
  const cleanDoc = input.cpfCnpj.replace(/\D/g, '');
  const search = await asaasFetch<{ data?: Array<{ id: string }> }>(
    `/customers?cpfCnpj=${encodeURIComponent(cleanDoc)}`
  );
  if (search.data && search.data.length > 0) {
    return { id: search.data[0].id };
  }

  return asaasFetch<{ id: string }>('/customers', {
    method: 'POST',
    body: JSON.stringify({
      name: input.name,
      email: input.email,
      cpfCnpj: cleanDoc,
      notificationDisabled: false,
    }),
  });
}

export async function createAsaasSubscription(input: {
  customerId: string;
  billingType: AsaasBillingType;
  valueReais: number;
  cycle: 'MONTHLY' | 'YEARLY';
  description: string;
  externalReference: string;
}): Promise<{ id: string }> {
  const nextDue = new Date();
  nextDue.setDate(nextDue.getDate() + 1);
  const nextDueDate = nextDue.toISOString().slice(0, 10);

  return asaasFetch<{ id: string }>('/subscriptions', {
    method: 'POST',
    body: JSON.stringify({
      customer: input.customerId,
      billingType: input.billingType,
      value: Number(input.valueReais.toFixed(2)),
      nextDueDate,
      cycle: input.cycle,
      description: input.description,
      externalReference: input.externalReference,
    }),
  });
}

export async function getSubscriptionLatestInvoiceUrl(
  asaasSubscriptionId: string
): Promise<string | null> {
  const res = await asaasFetch<{
    data?: Array<{ invoiceUrl?: string; bankSlipUrl?: string }>;
  }>(`/subscriptions/${encodeURIComponent(asaasSubscriptionId)}/payments?limit=1`);

  const first = res.data?.[0];
  return sanitizeAsaasInvoiceUrl(first?.invoiceUrl || first?.bankSlipUrl || null);
}

export async function cancelAsaasSubscription(asaasSubscriptionId: string): Promise<void> {
  await asaasFetch(`/subscriptions/${encodeURIComponent(asaasSubscriptionId)}`, {
    method: 'DELETE',
  });
}
