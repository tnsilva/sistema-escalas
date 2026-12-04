import Link from 'next/link';
import { Lock, Sparkles } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/Card';
import { MOGESCA_PLANS, type PlanCode } from '@/lib/plans';

export function PlanUpgradeGate({
  requiredPlan,
  featureTitle,
  description,
  isTrialExpired = false,
}: {
  requiredPlan: PlanCode;
  featureTitle: string;
  description: string;
  isTrialExpired?: boolean;
}) {
  const plan = MOGESCA_PLANS[requiredPlan];
  return (
    <Card className="border-primary/30 bg-primary-light/25">
      <CardContent className="p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="space-y-2 max-w-xl">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-primary-light text-primary text-xs font-semibold">
            <Lock className="w-3.5 h-3.5" />
            <span>
              {isTrialExpired
                ? 'Período de avaliação expirado'
                : `Disponível no ${plan.name}`}
            </span>
          </div>
          <h2 className="text-lg font-bold text-foreground">{featureTitle}</h2>
          <p className="text-sm text-text-secondary">{description}</p>
        </div>

        <Link
          href="/assinatura"
          className="inline-flex items-center justify-center gap-2 h-10 px-5 rounded-xl bg-primary hover:bg-primary-hover text-primary-foreground text-sm font-semibold shadow-soft shrink-0 transition-all"
        >
          <Sparkles className="w-4 h-4" />
          <span>{isTrialExpired ? 'Ativar plano agora' : `Fazer upgrade para ${plan.name}`}</span>
        </Link>
      </CardContent>
    </Card>
  );
}
