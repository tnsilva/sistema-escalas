export type PlanCode = 'START' | 'PRO' | 'BUSINESS' | 'ENTERPRISE';
export type BillingCycle = 'MONTHLY' | 'YEARLY';

export interface MogescaPlan {
  code: PlanCode;
  name: string;
  subtitle: string;
  tagline: string;
  monthlyPriceCents: number; // 0 = Sob consulta
  yearlyTotalCents: number; // ~16.7% discount (10 months for 12)
  yearlyMonthlyEquivalentCents: number;
  maxUnits: number; // -1 = personalizado
  maxEmployees: number; // -1 = personalizado
  aiQuotaMonthly: number; // 0 = sem franquia, -1 = personalizado
  popular?: boolean;
  features: string[];
}

export const MOGESCA_PLANS: Record<PlanCode, MogescaPlan> = {
  START: {
    code: 'START',
    name: 'Mogesca Start',
    subtitle: 'Pequenos negócios',
    tagline: 'Para empresas que querem abandonar as planilhas.',
    monthlyPriceCents: 4990,
    yearlyTotalCents: 49900,
    yearlyMonthlyEquivalentCents: 4158,
    maxUnits: 1,
    maxEmployees: 5,
    aiQuotaMonthly: 0,
    features: [
      'Até 5 colaboradores ativos · 1 unidade',
      'Cadastro da equipe, disponibilidade e habilidades',
      'Criação manual de escalas (calendário mensal e semanal)',
      'Regras operacionais e validação de conflitos básicos',
      'Exportação PDF, Excel (XLSX) e CSV + histórico',
    ],
  },
  PRO: {
    code: 'PRO',
    name: 'Mogesca Pro',
    subtitle: 'Plano recomendado',
    tagline: 'Para empresas que precisam de planejamento inteligente.',
    monthlyPriceCents: 9990,
    yearlyTotalCents: 99900,
    yearlyMonthlyEquivalentCents: 8325,
    maxUnits: 1,
    maxEmployees: 15,
    aiQuotaMonthly: 0,
    popular: true,
    features: [
      'Até 15 colaboradores ativos · 1 unidade',
      'Tudo do Start + Geração automática com motor de otimização',
      'Regras avançadas, cobertura por faixa horária e equilíbrio',
      'Simulação de cenários, férias e ausências',
      'Portal de trocas de turno e relatórios gerenciais',
    ],
  },
  BUSINESS: {
    code: 'BUSINESS',
    name: 'Mogesca Business',
    subtitle: 'Operações em crescimento',
    tagline: 'Para empresas com equipes maiores e operação multiunidade.',
    monthlyPriceCents: 19990,
    yearlyTotalCents: 199900,
    yearlyMonthlyEquivalentCents: 16658,
    maxUnits: 3,
    maxEmployees: 40,
    aiQuotaMonthly: 200,
    features: [
      'Até 40 colaboradores ativos · Até 3 unidades',
      'Tudo do Pro + Inteligência de demanda (clima e histórico)',
      'Assistente de IA com franquia mensal',
      'Gestão centralizada e comparação entre unidades',
      'Permissões avançadas, auditoria e suporte prioritário',
    ],
  },
  ENTERPRISE: {
    code: 'ENTERPRISE',
    name: 'Mogesca Enterprise',
    subtitle: 'Redes e grandes operações',
    tagline: 'Para empresas com dezenas de unidades e regras corporativas.',
    monthlyPriceCents: 0,
    yearlyTotalCents: 0,
    yearlyMonthlyEquivalentCents: 0,
    maxUnits: -1,
    maxEmployees: -1,
    aiQuotaMonthly: -1,
    features: [
      'Quantidade personalizada de colaboradores e unidades',
      'Tudo do Business + Painel corporativo e regras globais',
      'API, integrações (ponto/folha) e SSO sob contratação',
      'Relatórios personalizados e SLA contratual',
      'Onboarding assistido e gerente de conta dedicado',
    ],
  },
};

export function resolvePlan(code?: string | null): MogescaPlan {
  if (code === 'START' || code === 'STARTER') return MOGESCA_PLANS.START;
  if (code === 'PRO') return MOGESCA_PLANS.PRO;
  if (code === 'BUSINESS' || code === 'REDE_PRO') return MOGESCA_PLANS.BUSINESS;
  if (code === 'ENTERPRISE') return MOGESCA_PLANS.ENTERPRISE;
  return MOGESCA_PLANS.PRO;
}

export function getPlanPriceCents(planCode: PlanCode, cycle: BillingCycle): number {
  const plan = MOGESCA_PLANS[planCode];
  if (cycle === 'YEARLY') {
    return plan.yearlyTotalCents;
  }
  return plan.monthlyPriceCents;
}

export function formatBRL(cents: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(cents / 100);
}
