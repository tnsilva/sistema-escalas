import { ArrowLeftRight, CheckCircle2, XCircle, Trash2 } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { requireRouteRole, isAuthorizedRole } from '@/lib/auth';
import { getActiveStoreId } from '@/lib/store-context';
import { formatDateBR } from '@/lib/date-br';
import { getStoreEntitlements } from '@/lib/plan-guard';
import { PlanUpgradeGate } from '@/components/feedback/PlanUpgradeGate';
import {
  createSwapRequestAction,
  deleteSwapRequestAction,
  reviewSwapRequestAction,
} from '@/app/actions';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FieldLabel, Input, Select } from '@/components/ui/FormControls';
import { AlertBanner, EmptyState } from '@/components/feedback/Feedback';
import { FormModalTrigger } from '@/components/ui/Modal';

export const dynamic = 'force-dynamic';

export default async function TrocasPage({
  searchParams,
}: {
  searchParams?: { error?: string; success?: string };
}) {
  const user = await requireRouteRole('OPERADORA');
  const activeStoreId = await getActiveStoreId();
  const entitlements = await getStoreEntitlements(activeStoreId);
  if (!entitlements.hasFeature('SWAPS')) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl sm:text-[28px] font-bold text-foreground tracking-tight">
          Trocas de turno e folga
        </h1>
        <PlanUpgradeGate
          requiredPlan="PRO"
          isTrialExpired={entitlements.isTrialExpired}
          featureTitle="Portal de trocas de turno"
          description="Permita que colaboradoras solicitem trocas de turno/folga com aprovação da supervisão a partir do Mogesca Pro."
        />
      </div>
    );
  }
  const canApprove = isAuthorizedRole(user.role, 'SUPERVISORA');

  const [schedules, employees, swaps] = await Promise.all([
    prisma.schedule.findMany({
      where: { storeId: activeStoreId },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
    prisma.employee.findMany({
      where: { storeId: activeStoreId, active: true },
      orderBy: { name: 'asc' },
    }),
    prisma.shiftSwapRequest.findMany({
      where: { storeId: activeStoreId },
      include: {
        schedule: true,
        requester: true,
        targetEmployee: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 30,
    }),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold text-foreground tracking-tight">
            Trocas de turno e folga
          </h1>
          <p className="text-sm text-text-secondary mt-0.5">
            Solicite trocas entre colaboradores com aprovação da supervisão e atualização automática na escala.
          </p>
        </div>
        <FormModalTrigger
          triggerLabel="Solicitar troca"
          triggerIcon={<ArrowLeftRight className="w-4 h-4" />}
          title="Nova solicitação de troca"
          description="Ao ser aprovada, os turnos dos dois colaboradores são trocados automaticamente na escala."
        >
          <form action={createSwapRequestAction} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <FieldLabel htmlFor="sw-sched" required>Escala</FieldLabel>
              <Select id="sw-sched" name="scheduleId" required>
                <option value="">Selecione...</option>
                {schedules.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title} ({formatDateBR(s.startDate)})
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <FieldLabel htmlFor="sw-req" required>Quem solicita</FieldLabel>
              <Select id="sw-req" name="requesterId" required>
                <option value="">Selecione...</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <FieldLabel htmlFor="sw-tgt" required>Trocar com</FieldLabel>
              <Select id="sw-tgt" name="targetEmployeeId" required>
                <option value="">Selecione...</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <FieldLabel htmlFor="sw-date" required>Data</FieldLabel>
              <Input id="sw-date" name="date" type="date" required />
            </div>
            <div>
              <FieldLabel htmlFor="sw-reason">Motivo (opcional)</FieldLabel>
              <Input id="sw-reason" name="reason" placeholder="Ex: Consulta médica" />
            </div>
            <div className="sm:col-span-2 pt-2">
              <Button type="submit" variant="primary" className="w-full">
                <ArrowLeftRight className="w-4 h-4" />
                <span>Enviar solicitação</span>
              </Button>
            </div>
          </form>
        </FormModalTrigger>
      </div>

      {searchParams?.error === 'invalid' && (
        <AlertBanner
          variant="danger"
          title="Dados inválidos"
          description="Selecione uma escala, data e dois colaboradores diferentes para solicitar a troca."
        />
      )}

      {searchParams?.success === 'created' && (
        <AlertBanner
          variant="success"
          title="Solicitação enviada"
          description="A supervisora poderá aprovar ou recusar a troca diretamente nesta tela."
        />
      )}

      <Card>
        <CardHeader>
          <CardTitle>Solicitações registradas</CardTitle>
          <Badge variant="neutral">{swaps.length}</Badge>
        </CardHeader>
        <CardContent>
          {swaps.length === 0 ? (
            <EmptyState
              icon={<ArrowLeftRight className="w-5 h-5" />}
              title="Nenhuma troca solicitada"
              description="As solicitações de troca entre colaboradores aparecerão aqui para aprovação."
            />
          ) : (
            <div className="divide-y divide-border">
              {swaps.map((sw) => (
                <div
                  key={sw.id}
                  className="py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <p className="font-semibold text-foreground">
                      {sw.requester.name} ↔ {sw.targetEmployee.name}
                    </p>
                    <p className="text-text-secondary tabular-nums">
                      {sw.schedule.title} • Data: {formatDateBR(sw.date)}
                      {sw.reason ? ` • "${sw.reason}"` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <Badge
                      variant={
                        sw.status === 'APROVADA'
                          ? 'success'
                          : sw.status === 'RECUSADA'
                          ? 'danger'
                          : 'warning'
                      }
                    >
                      {sw.status}
                    </Badge>

                    {canApprove && sw.status === 'PENDENTE' && (
                      <div className="flex items-center gap-1.5">
                        <form action={reviewSwapRequestAction.bind(null, sw.id, 'APROVADA')}>
                          <Button type="submit" variant="success" size="sm">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Aprovar</span>
                          </Button>
                        </form>
                        <form action={reviewSwapRequestAction.bind(null, sw.id, 'RECUSADA')}>
                          <Button type="submit" variant="outline" size="sm">
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Recusar</span>
                          </Button>
                        </form>
                      </div>
                    )}
                    <form action={deleteSwapRequestAction.bind(null, sw.id)}>
                      <button type="submit" title="Excluir solicitação" className="text-danger hover:opacity-75 p-1">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
