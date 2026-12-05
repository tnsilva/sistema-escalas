import { Shield, Building2, Users, CreditCard, Activity, CalendarDays } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { requireRouteRole } from '@/lib/auth';
import { MOGESCA_PLANS, formatBRL } from '@/lib/plans';
import { adminUpdateSubscriptionAction } from '@/app/actions';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FormModalTrigger } from '@/components/ui/Modal';

export const dynamic = 'force-dynamic';

export default async function BackofficePage() {
  await requireRouteRole('ADMIN');

  const [orgsCount, stores, usersCount, schedulesCount, employeesCount, subscriptions, paymentEvents, auditLogs] =
    await Promise.all([
      prisma.organization.count(),
      prisma.store.findMany({
        orderBy: { createdAt: 'asc' },
        include: {
          subscription: true,
          _count: { select: { employees: true, schedules: true } },
        },
      }),
      prisma.user.count(),
      prisma.schedule.count(),
      prisma.employee.count({ where: { active: true } }),
      prisma.subscription.findMany(),
      prisma.paymentEvent.findMany({
        orderBy: { createdAt: 'desc' },
        take: 15,
        include: { subscription: { include: { store: true } } },
      }),
      prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
    ]);

  const activeSubs = subscriptions.filter((s) => s.status === 'ACTIVE');
  const mrrCents = activeSubs.reduce((acc, s) => acc + s.priceCents, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-danger-bg text-danger text-xs font-semibold mb-1.5">
            <Shield className="w-3.5 h-3.5" />
            <span>Acesso exclusivo Administrador (Backoffice)</span>
          </div>
          <h1 className="text-xl sm:text-2xl lg:text-[28px] font-bold text-foreground tracking-tight">
            Backoffice SaaS Mogesca
          </h1>
          <p className="text-sm text-text-secondary mt-0.5">
            Administração global de contas, assinaturas, planos, cobranças Asaas e auditoria da plataforma.
          </p>
        </div>
      </div>

      {/* Platform KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 tabular-nums">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-text-secondary">MRR Ativo</p>
            <p className="text-xl font-bold text-success mt-1">{formatBRL(mrrCents)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-text-secondary flex items-center gap-1">
              <CreditCard className="w-3.5 h-3.5" /> Assinaturas
            </p>
            <p className="text-xl font-bold text-foreground mt-1">
              {activeSubs.length}/{subscriptions.length}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-text-secondary flex items-center gap-1">
              <Building2 className="w-3.5 h-3.5" /> Unidades
            </p>
            <p className="text-xl font-bold text-foreground mt-1">{stores.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-text-secondary flex items-center gap-1">
              <Users className="w-3.5 h-3.5" /> Usuários
            </p>
            <p className="text-xl font-bold text-foreground mt-1">{usersCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-text-secondary">Colaboradores</p>
            <p className="text-xl font-bold text-foreground mt-1">{employeesCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-text-secondary flex items-center gap-1">
              <CalendarDays className="w-3.5 h-3.5" /> Escalas
            </p>
            <p className="text-xl font-bold text-foreground mt-1">{schedulesCount}</p>
            {orgsCount > 0 && (
              <p className="text-[10px] text-text-muted">{orgsCount} org(s)</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Stores & Subscription Admin */}
      <Card className="overflow-hidden">
        <CardHeader>
          <div>
            <CardTitle>Gestão de unidades e assinaturas</CardTitle>
            <CardDescription>
              Gerencie manualmente o plano e o status de qualquer unidade ou cliente da plataforma.
            </CardDescription>
          </div>
          <Badge variant="neutral">{stores.length} unidade(s)</Badge>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-surface-secondary text-text-secondary text-xs border-b border-border">
              <tr>
                <th className="px-4 py-3 text-left font-semibold">Unidade</th>
                <th className="px-4 py-3 text-left font-semibold">Equipe / Escalas</th>
                <th className="px-4 py-3 text-left font-semibold">Plano Atual</th>
                <th className="px-4 py-3 text-left font-semibold">Alterar Plano / Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border tabular-nums">
              {stores.map((st) => {
                const sub = st.subscription;
                return (
                  <tr key={st.id} className="hover:bg-surface-secondary/40">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-foreground">{st.name}</p>
                      <p className="text-[11px] text-text-muted font-mono">{st.id}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-text-secondary">
                      {st._count.employees} colab. • {st._count.schedules} escalas
                    </td>
                    <td className="px-4 py-3">
                      {sub ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="primary">{sub.planCode}</Badge>
                          <Badge
                            variant={
                              sub.status === 'ACTIVE'
                                ? 'success'
                                : sub.status === 'PAST_DUE'
                                ? 'danger'
                                : 'warning'
                            }
                          >
                            {sub.status}
                          </Badge>
                        </div>
                      ) : (
                        <Badge variant="neutral">Sem assinatura (Matriz)</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <FormModalTrigger
                        triggerLabel="Alterar plano"
                        triggerVariant="outline"
                        triggerSize="sm"
                        title={`Gerenciar assinatura: ${st.name}`}
                        description="Atualize o plano e o status da assinatura desta unidade."
                      >
                        <form action={adminUpdateSubscriptionAction} className="space-y-4">
                          <input type="hidden" name="storeId" value={st.id} />
                          <div>
                            <label className="block text-xs font-medium text-text-secondary mb-1">Plano</label>
                            <select
                              name="planCode"
                              defaultValue={sub?.planCode || 'PRO'}
                              className="w-full h-9 px-3 rounded-lg border border-border bg-surface text-sm text-foreground"
                            >
                              {Object.values(MOGESCA_PLANS).map((p) => (
                                <option key={p.code} value={p.code}>
                                  {p.name} ({p.code})
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-text-secondary mb-1">Status</label>
                            <select
                              name="status"
                              defaultValue={sub?.status || 'ACTIVE'}
                              className="w-full h-9 px-3 rounded-lg border border-border bg-surface text-sm text-foreground"
                            >
                              <option value="TRIAL">TRIAL</option>
                              <option value="ACTIVE">ACTIVE</option>
                              <option value="PAST_DUE">PAST_DUE</option>
                              <option value="CANCELED">CANCELED</option>
                            </select>
                          </div>
                          <Button type="submit" variant="primary" className="w-full">
                            Salvar assinatura
                          </Button>
                        </form>
                      </FormModalTrigger>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Global Webhooks & Audit */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Eventos Asaas recentes</CardTitle>
            <Badge variant="neutral">{paymentEvents.length}</Badge>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {paymentEvents.length === 0 ? (
              <p className="text-text-secondary">Nenhum evento de webhook recebido ainda.</p>
            ) : (
              paymentEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="p-2.5 rounded-lg border border-border bg-surface-secondary/40 flex items-center justify-between gap-2"
                >
                  <div>
                    <p className="font-semibold text-foreground">
                      {ev.eventType} • {ev.subscription.store.name}
                    </p>
                    <p className="text-text-muted tabular-nums">
                      {new Date(ev.createdAt).toLocaleString('pt-BR')}
                    </p>
                  </div>
                  <Badge variant={ev.status === 'ACTIVE' ? 'success' : 'warning'}>
                    {ev.status}
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-primary" />
              <CardTitle>Auditoria global da plataforma</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-2 text-xs max-h-80 overflow-y-auto">
            {auditLogs.map((l) => (
              <div key={l.id} className="border-l-2 border-primary pl-2.5 py-0.5">
                <p className="font-semibold text-foreground">{l.action}</p>
                <p className="text-text-secondary">{l.details}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
