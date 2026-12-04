import { requireRouteRole } from '@/lib/auth';
import { getActiveStoreId } from '@/lib/store-context';
import { getStoreEntitlements } from '@/lib/plan-guard';
import { PlanUpgradeGate } from '@/components/feedback/PlanUpgradeGate';
import { AssistantClient } from '@/components/assistant/AssistantClient';

export const dynamic = 'force-dynamic';

export default async function AssistentePage() {
  await requireRouteRole('SUPERVISORA');
  const activeStoreId = await getActiveStoreId();
  const entitlements = await getStoreEntitlements(activeStoreId);

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl sm:text-[28px] font-bold text-foreground tracking-tight">
          Assistente de planejamento
        </h1>
        <p className="text-sm text-text-secondary mt-0.5">
          Consulte escalas, conflitos, fechamentos e regras em linguagem natural com base nos dados reais.
        </p>
      </div>

      {entitlements.hasFeature('AI_ASSISTANT') ? (
        <AssistantClient
          aiQuotaMonthly={entitlements.aiQuotaMonthly}
          initialUsed={entitlements.aiUsedThisMonth}
        />
      ) : (
        <PlanUpgradeGate
          requiredPlan="BUSINESS"
          isTrialExpired={entitlements.isTrialExpired}
          featureTitle="Assistente de IA com franquia mensal"
          description="Tire dúvidas sobre distribuição de fechamentos, conflitos e regras da equipe em linguagem natural a partir do Mogesca Business."
        />
      )}
    </div>
  );
}
