import { Briefcase, Trash2 } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import {
  createWorkRegimeAction,
  createContractAction,
  deleteWorkRegimeAction,
  deleteContractAction,
} from '../actions';
import { requireRouteRole } from '@/lib/auth';
import { getActiveStoreId } from '@/lib/store-context';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FieldLabel, Input, Select } from '@/components/ui/FormControls';
import { EmptyState } from '@/components/feedback/Feedback';
import { FormModalTrigger } from '@/components/ui/Modal';

export default async function JornadasPage() {
  await requireRouteRole('GERENTE');
  const storeId = await getActiveStoreId();

  const [regimes, employees, contracts] = await Promise.all([
    prisma.workRegime.findMany({ where: { storeId }, orderBy: { createdAt: 'desc' } }),
    prisma.employee.findMany({ where: { storeId, active: true }, orderBy: { name: 'asc' } }),
    prisma.contract.findMany({
      where: { employee: { storeId } },
      include: { employee: true, workRegime: true },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-semibold text-foreground tracking-tight">
            Jornadas e regimes de trabalho
          </h1>
          <p className="text-sm text-text-secondary mt-0.5">
            Cadastre regimes flexíveis (carga semanal, limites diários, descanso mínimo) e vincule contratos.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <FormModalTrigger
            triggerLabel="Novo regime"
            triggerVariant="outline"
            triggerIcon={<Briefcase className="w-4 h-4" />}
            title="Novo regime de trabalho"
            description="Configure parâmetros de jornada sem alterar históricos de escalas anteriores."
          >
            <form action={createWorkRegimeAction} className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <FieldLabel htmlFor="reg-name" required>Nome</FieldLabel>
                <Input id="reg-name" name="name" placeholder="Ex: 44h Padrão" required />
              </div>
              <div>
                <FieldLabel htmlFor="reg-wh">Horas/sem</FieldLabel>
                <Input id="reg-wh" name="weeklyHours" type="number" defaultValue={44} className="tabular-nums" />
              </div>
              <div>
                <FieldLabel htmlFor="reg-days">Dias/sem</FieldLabel>
                <Input id="reg-days" name="daysPerWeek" type="number" defaultValue={5} className="tabular-nums" />
              </div>
              <div>
                <FieldLabel htmlFor="reg-min">Mín/dia (h)</FieldLabel>
                <Input id="reg-min" name="minDailyHours" type="number" defaultValue={6} className="tabular-nums" />
              </div>
              <div>
                <FieldLabel htmlFor="reg-max">Máx/dia (h)</FieldLabel>
                <Input id="reg-max" name="maxDailyHours" type="number" defaultValue={9} className="tabular-nums" />
              </div>
              <div>
                <FieldLabel htmlFor="reg-rest">Descanso (h)</FieldLabel>
                <Input id="reg-rest" name="minRestHours" type="number" defaultValue={11} className="tabular-nums" />
              </div>
              <div>
                <FieldLabel htmlFor="reg-cons">Máx consec.</FieldLabel>
                <Input id="reg-cons" name="maxConsecutiveDays" type="number" defaultValue={6} className="tabular-nums" />
              </div>
              <div className="col-span-2 pt-2">
                <Button type="submit" variant="primary" className="w-full">
                  Criar regime
                </Button>
              </div>
            </form>
          </FormModalTrigger>

          <FormModalTrigger
            triggerLabel="Vincular contrato"
            title="Contratos por colaborador"
            description="Associe um regime de trabalho e vigência para cada colaborador."
          >
            <form action={createContractAction} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <FieldLabel htmlFor="con-emp" required>Colaborador</FieldLabel>
                <Select id="con-emp" name="employeeId" required>
                  <option value="">Selecione...</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <FieldLabel htmlFor="con-reg" required>Regime</FieldLabel>
                <Select id="con-reg" name="workRegimeId" required>
                  <option value="">Selecione...</option>
                  {regimes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <FieldLabel htmlFor="con-wh">Carga semanal</FieldLabel>
                <Input id="con-wh" name="weeklyHours" type="number" defaultValue={44} className="tabular-nums" />
              </div>
              <div>
                <FieldLabel htmlFor="con-start" required>Início</FieldLabel>
                <Input id="con-start" name="startDate" type="date" required />
              </div>
              <div className="sm:col-span-2">
                <FieldLabel htmlFor="con-end">Fim (opcional)</FieldLabel>
                <Input id="con-end" name="endDate" type="date" />
              </div>
              <div className="sm:col-span-2 pt-2">
                <Button type="submit" variant="primary" className="w-full">
                  Salvar contrato
                </Button>
              </div>
            </form>
          </FormModalTrigger>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Regimes cadastrados</CardTitle>
            <Badge variant="neutral">{regimes.length}</Badge>
          </CardHeader>
          <CardContent>
            {regimes.length === 0 ? (
              <EmptyState
                icon={<Briefcase className="w-5 h-5" />}
                title="Nenhum regime cadastrado"
                description="Crie um regime acima para definir regras de jornada."
              />
            ) : (
              <div className="space-y-2.5">
                {regimes.map((r) => (
                  <div
                    key={r.id}
                    className="p-3 rounded-xl border border-border bg-surface-secondary/40 flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-foreground">{r.name}</p>
                      <p className="text-text-secondary tabular-nums">
                        {r.minDailyHours}h–{r.maxDailyHours}h/dia • Descanso {r.minRestHours}h • Máx {r.maxConsecutiveDays} dias
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="primary" className="tabular-nums">
                        {r.weeklyHours}h / {r.daysPerWeek}d
                      </Badge>
                      <form action={deleteWorkRegimeAction.bind(null, r.id)}>
                        <button type="submit" title="Excluir regime" className="text-danger hover:opacity-75 p-1">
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

        <Card>
          <CardHeader>
            <CardTitle>Contratos ativos</CardTitle>
            <Badge variant="neutral">{contracts.length}</Badge>
          </CardHeader>
          <CardContent>
            {contracts.length === 0 ? (
              <EmptyState
                title="Nenhum contrato vinculado"
                description="Vincule colaboradores aos regimes de trabalho acima."
              />
            ) : (
              <div className="space-y-2.5">
                {contracts.map((c) => (
                  <div
                    key={c.id}
                    className="p-3 rounded-xl border border-border bg-surface-secondary/40 flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-foreground">{c.employee.name}</p>
                      <p className="text-text-secondary tabular-nums">
                        {c.workRegime.name} • Início {c.startDate}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="success" className="tabular-nums">
                        {c.weeklyHours}h/sem
                      </Badge>
                      <form action={deleteContractAction.bind(null, c.id)}>
                        <button type="submit" title="Excluir contrato" className="text-danger hover:opacity-75 p-1">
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
    </div>
  );
}
