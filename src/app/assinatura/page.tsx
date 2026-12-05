import { cookies } from 'next/headers';
import { CreditCard, CheckCircle2, ExternalLink, ShieldCheck, Building2, Users } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { requireRouteRole } from '@/lib/auth';
import { MOGESCA_PLANS, formatBRL, resolvePlan } from '@/lib/plans';
import { isAsaasConfigured } from '@/services/asaas-service';
import { cancelSubscriptionAction, subscribeAsaasAction } from '@/app/actions';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FieldLabel, Input, Select } from '@/components/ui/FormControls';
import { AlertBanner } from '@/components/feedback/Feedback';
import { FormModalTrigger } from '@/components/ui/Modal';

export const dynamic = 'force-dynamic';

export default async function AssinaturaPage({
  searchParams,
}: {
  searchParams: { success?: string; error?: string };
}) {
  const user = await requireRouteRole('GERENTE');
  const activeStoreId = cookies().get('mogesca_store')?.value || 'default-store';

  const [subscription, storesCount, employeesCount, events] = await Promise.all([
    prisma.subscription.findUnique({ where: { storeId: activeStoreId } }),
    prisma.store.count({ where: { active: true } }),
    prisma.employee.count({ where: { storeId: activeStoreId, active: true } }),
    prisma.paymentEvent.findMany({
      where: { subscription: { storeId: activeStoreId } },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
  ]);

  const asaasReady = isAsaasConfigured();
  const currentPlan = resolvePlan(subscription?.planCode);
  const maxUnits = subscription?.maxUnits ?? currentPlan.maxUnits;
  const maxEmployees = subscription?.maxEmployees ?? currentPlan.maxEmployees;
  const selectablePlans = Object.values(MOGESCA_PLANS).filter((p) => p.monthlyPriceCents > 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold text-foreground tracking-tight">
            Assinatura e monetização
          </h1>
          <p className="text-sm text-text-secondary mt-0.5">
            Cobrança baseada em colaboradores ativos e unidades (sem taxa por login de usuário).
          </p>
        </div>

        <Badge
          variant={
            subscription?.status === 'ACTIVE'
              ? 'success'
              : subscription?.status === 'PAST_DUE'
              ? 'danger'
              : subscription?.status === 'CANCELED'
              ? 'neutral'
              : 'warning'
          }
        >
          {subscription
            ? `${currentPlan.name} • ${subscription.status}`
            : 'Teste gratuito de 14 dias (Mogesca Pro)'}
        </Badge>
      </div>

      {!asaasReady && (
        <AlertBanner
          variant="warning"
          title="Pagamento online temporariamente indisponível"
          description="O faturamento automático está em configuração no momento. Caso precise contratar ou alterar seu plano agora, entre em contato com o suporte comercial."
        />
      )}

      {searchParams.error && (
        <AlertBanner
          variant="danger"
          title="Não foi possível processar a assinatura"
          description={searchParams.error}
        />
      )}

      {searchParams.success === 'created' && (
        <AlertBanner
          variant="success"
          title="Assinatura criada no Asaas"
          description="Utilize o link da fatura abaixo para concluir o pagamento via PIX, Boleto ou Cartão."
        />
      )}

      {/* Current Usage & Active Subscription */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>Uso da conta</CardTitle>
              <CardDescription>
                Login ilimitado para proprietário(a), gerentes, supervisores e colaboradores
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 tabular-nums">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 text-text-secondary">
                  <Building2 className="w-3.5 h-3.5" /> Unidades ativas
                </span>
                <span className="font-semibold text-foreground">
                  {storesCount} / {maxUnits === -1 ? 'Personalizado' : maxUnits}
                </span>
              </div>
              <div className="h-2 rounded-full bg-surface-secondary overflow-hidden">
                <div
                  className="h-full bg-primary rounded-full"
                  style={{
                    width:
                      maxUnits === -1
                        ? '25%'
                        : `${Math.min(100, Math.round((storesCount / Math.max(1, maxUnits)) * 100))}%`,
                  }}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 text-text-secondary">
                  <Users className="w-3.5 h-3.5" /> Colaboradores ativos
                </span>
                <span className="font-semibold text-foreground">
                  {employeesCount} / {maxEmployees === -1 ? 'Personalizado' : maxEmployees}
                </span>
              </div>
              <div className="h-2 rounded-full bg-surface-secondary overflow-hidden">
                <div
                  className="h-full bg-success rounded-full"
                  style={{
                    width:
                      maxEmployees === -1
                        ? '25%'
                        : `${Math.min(100, Math.round((employeesCount / Math.max(1, maxEmployees)) * 100))}%`,
                  }}
                />
              </div>
            </div>

            {subscription?.currentPeriodEnd && (
              <p className="text-[11px] text-text-muted">
                Vigência atual até {new Date(subscription.currentPeriodEnd).toLocaleDateString('pt-BR')}
              </p>
            )}

            {subscription?.invoiceUrl && (
              <div className="pt-3 border-t border-border flex flex-wrap items-center justify-between gap-2">
                <a
                  href={subscription.invoiceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary-hover"
                >
                  <span>Abrir fatura no Asaas</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>

                {subscription.status !== 'CANCELED' && (
                  <form action={cancelSubscriptionAction}>
                    <Button type="submit" variant="outline" size="sm">
                      Cancelar assinatura
                    </Button>
                  </form>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Checkout / Upgrade Form */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <div className="flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-primary" />
              <div>
                <CardTitle>Contratar ou atualizar plano via Asaas</CardTitle>
                <CardDescription>
                  Geração automática ilimitada de escalas nos planos Pro e superiores.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-xs text-text-secondary">
              Escolha o plano ideal (Start, Pro ou Business), ciclo mensal ou anual com desconto e forma de pagamento via Asaas (PIX, Boleto ou Cartão).
            </p>
            <FormModalTrigger
              triggerLabel="Contratar ou alterar plano"
              triggerIcon={<CreditCard className="w-4 h-4" />}
              title="Contratar ou atualizar plano via Asaas"
              description="Preencha os dados financeiros da empresa para gerar o checkout seguro."
            >
              <form action={subscribeAsaasAction} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <FieldLabel htmlFor="sub-plan" required>Plano</FieldLabel>
                  <Select
                    id="sub-plan"
                    name="planCode"
                    defaultValue={currentPlan.code === 'ENTERPRISE' ? 'BUSINESS' : currentPlan.code}
                  >
                    {selectablePlans.map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.name} — {formatBRL(p.monthlyPriceCents)}/mês (até {p.maxEmployees} colab. · {p.maxUnits} unid.)
                      </option>
                    ))}
                  </Select>
                </div>

                <div>
                  <FieldLabel htmlFor="sub-cycle" required>Ciclo de cobrança</FieldLabel>
                  <Select
                    id="sub-cycle"
                    name="billingCycle"
                    defaultValue={subscription?.billingCycle || 'MONTHLY'}
                  >
                    <option value="MONTHLY">Mensal</option>
                    <option value="YEARLY">Anual (~16,7% de desconto)</option>
                  </Select>
                </div>

                <div>
                  <FieldLabel htmlFor="sub-method" required>Forma de pagamento</FieldLabel>
                  <Select id="sub-method" name="billingType" defaultValue="UNDEFINED">
                    <option value="UNDEFINED">Escolher no checkout (PIX, Boleto ou Cartão)</option>
                    <option value="PIX">PIX</option>
                    <option value="BOLETO">Boleto Bancário</option>
                    <option value="CREDIT_CARD">Cartão de Crédito</option>
                  </Select>
                </div>

                <div>
                  <FieldLabel htmlFor="sub-doc" required>CPF ou CNPJ</FieldLabel>
                  <Input id="sub-doc" name="cpfCnpj" required placeholder="00.000.000/0001-00" />
                </div>

                <div>
                  <FieldLabel htmlFor="sub-name" required>Nome ou Razão Social</FieldLabel>
                  <Input id="sub-name" name="customerName" required defaultValue={user.name} />
                </div>

                <div>
                  <FieldLabel htmlFor="sub-email" required>E-mail financeiro</FieldLabel>
                  <Input id="sub-email" name="customerEmail" type="email" required defaultValue={user.email} />
                </div>

                <div className="sm:col-span-2 flex items-center justify-between gap-3 pt-2">
                  <span className="text-[11px] text-text-muted inline-flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-success" />
                    Pagamento seguro Asaas
                  </span>
                  <Button type="submit" variant="primary" disabled={!asaasReady}>
                    Gerar assinatura no Asaas
                  </Button>
                </div>
              </form>
            </FormModalTrigger>
          </CardContent>
        </Card>
      </div>

      {/* 4 Monetization Tiers */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {Object.values(MOGESCA_PLANS).map((plan) => (
          <Card
            key={plan.code}
            className={plan.popular ? 'border-primary ring-1 ring-primary/20' : ''}
          >
            <CardContent className="p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-foreground">{plan.name}</h3>
                  <p className="text-[11px] text-text-muted">{plan.subtitle}</p>
                </div>
                {plan.popular && <Badge variant="primary">Recomendado</Badge>}
              </div>
              <div className="tabular-nums">
                {plan.monthlyPriceCents > 0 ? (
                  <>
                    <span className="text-2xl font-extrabold text-foreground">
                      {formatBRL(plan.monthlyPriceCents)}
                    </span>
                    <span className="text-xs text-text-secondary">/mês</span>
                    <p className="text-[11px] text-success mt-0.5">
                      ou {formatBRL(plan.yearlyMonthlyEquivalentCents)}/mês no plano anual
                    </p>
                  </>
                ) : (
                  <>
                    <span className="text-2xl font-extrabold text-foreground">Sob consulta</span>
                    <p className="text-[11px] text-text-muted mt-0.5">Contrato personalizado</p>
                  </>
                )}
              </div>
              <p className="text-xs text-text-secondary">{plan.tagline}</p>
              <ul className="space-y-2 pt-1">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-xs text-foreground">
                    <CheckCircle2 className="w-3.5 h-3.5 text-success shrink-0 mt-0.5" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Payment Events Log */}
      {events.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Histórico de cobranças e webhooks</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="divide-y divide-border text-xs">
              {events.map((ev) => (
                <div key={ev.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-foreground">{ev.eventType}</p>
                    <p className="text-text-muted tabular-nums">
                      {new Date(ev.createdAt).toLocaleString('pt-BR')}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 tabular-nums">
                    {ev.amountCents !== null && (
                      <span className="font-semibold text-foreground">
                        {formatBRL(ev.amountCents)}
                      </span>
                    )}
                    <Badge variant={ev.status === 'ACTIVE' ? 'success' : 'warning'}>
                      {ev.status}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
