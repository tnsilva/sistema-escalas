import { prisma } from '@/lib/prisma';
import { resolvePlan, type PlanCode } from '@/lib/plans';

export type PlanFeature =
  | 'AUTO_GENERATOR'
  | 'SCENARIOS'
  | 'SWAPS'
  | 'EQUITY'
  | 'DEMAND_WEATHER'
  | 'AI_ASSISTANT'
  | 'MULTI_UNIT'
  | 'AUDIT_LOGS';

const FEATURE_MIN_PLAN: Record<PlanFeature, PlanCode> = {
  AUTO_GENERATOR: 'PRO',
  SCENARIOS: 'PRO',
  SWAPS: 'PRO',
  EQUITY: 'PRO',
  DEMAND_WEATHER: 'BUSINESS',
  AI_ASSISTANT: 'BUSINESS',
  MULTI_UNIT: 'BUSINESS',
  AUDIT_LOGS: 'BUSINESS',
};

const PLAN_RANK: Record<PlanCode, number> = {
  START: 1,
  PRO: 2,
  BUSINESS: 3,
  ENTERPRISE: 4,
};

export function hasPlanFeature(planCode: PlanCode, feature: PlanFeature): boolean {
  return PLAN_RANK[planCode] >= PLAN_RANK[FEATURE_MIN_PLAN[feature]];
}

export function requiredPlanForFeature(feature: PlanFeature): PlanCode {
  return FEATURE_MIN_PLAN[feature];
}

export interface StoreEntitlements {
  planCode: PlanCode;
  planName: string;
  status: string;
  isTrialExpired: boolean;
  isRestricted: boolean;
  maxUnits: number;
  maxEmployees: number;
  aiQuotaMonthly: number;
  aiUsedThisMonth: number;
  hasFeature: (feature: PlanFeature) => boolean;
}

export async function getStoreEntitlements(storeId: string): Promise<StoreEntitlements> {
  const sub = await prisma.subscription.findUnique({ where: { storeId } });

  // Seeded default workspace without a subscription record retains full access
  if (!sub) {
    return {
      planCode: 'ENTERPRISE',
      planName: 'Mogesca Enterprise',
      status: 'ACTIVE',
      isTrialExpired: false,
      isRestricted: false,
      maxUnits: -1,
      maxEmployees: -1,
      aiQuotaMonthly: -1,
      aiUsedThisMonth: 0,
      hasFeature: () => true,
    };
  }

  const plan = resolvePlan(sub.planCode);
  const now = new Date();
  const isTrialExpired =
    sub.status === 'TRIAL' && Boolean(sub.currentPeriodEnd && sub.currentPeriodEnd < now);
  const isRestricted = isTrialExpired || sub.status === 'CANCELED' || sub.status === 'PAST_DUE';
  const currentMonth = now.toISOString().slice(0, 7);
  const aiUsed = sub.aiUsageMonth === currentMonth ? sub.aiUsedThisMonth : 0;

  return {
    planCode: plan.code,
    planName: plan.name,
    status: sub.status,
    isTrialExpired,
    isRestricted,
    maxUnits: sub.maxUnits,
    maxEmployees: sub.maxEmployees,
    aiQuotaMonthly: plan.aiQuotaMonthly,
    aiUsedThisMonth: aiUsed,
    hasFeature: (feature: PlanFeature) => {
      if (isRestricted) return false;
      return hasPlanFeature(plan.code, feature);
    },
  };
}
