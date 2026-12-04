import Link from 'next/link';
import { UserPlus, Users } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { createEmployeeAction, toggleEmployeeActiveAction } from '../actions';
import { requireRouteRole } from '@/lib/auth';
import { getActiveStoreId } from '@/lib/store-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FieldLabel, Input, Select } from '@/components/ui/FormControls';
import { EmployeeAvatar } from '@/components/ui/EmployeeAvatar';
import { AlertBanner, EmptyState } from '@/components/feedback/Feedback';

const WEEKDAYS = [
  { id: 0, label: 'Dom' },
  { id: 1, label: 'Seg' },
  { id: 2, label: 'Ter' },
  { id: 3, label: 'Qua' },
  { id: 4, label: 'Qui' },
  { id: 5, label: 'Sex' },
  { id: 6, label: 'Sáb' },
];

export default async function FuncionariasPage({
  searchParams,
}: {
  searchParams?: { error?: string };
}) {
  await requireRouteRole('SUPERVISORA');
  const activeStoreId = await getActiveStoreId();

  const employees = await prisma.employee.findMany({
    where: { storeId: activeStoreId },
    orderBy: { createdAt: 'asc' },
  });
  const activeCount = employees.filter((e) => e.active).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-semibold text-foreground tracking-tight">
            Equipe
          </h1>
          <p className="text-sm text-text-secondary mt-0.5">
            Cadastro de funcionárias, habilidades operacionais, carga semanal e dias indisponíveis.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="primary">{activeCount} ativa(s)</Badge>
          <Badge variant="neutral">{employees.length} total</Badge>
        </div>
      </div>

      {searchParams?.error === 'limit' && (
        <AlertBanner
          variant="warning"
          title="Limite de colaboradores do plano atingido"
          description="Faça upgrade para o plano Rede Pro ou Enterprise para cadastrar colaboradores ilimitados."
          action={
            <Link
              href="/assinatura"
              className="inline-flex items-center h-8 px-3 rounded-lg bg-primary text-primary-foreground text-xs font-semibold"
            >
              Ver planos
            </Link>
          }
        />
      )}

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Adicionar funcionária</CardTitle>
            <CardDescription>
              Defina cargo, carga horária semanal, permissões operacionais e folgas obrigatórias.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <form action={createEmployeeAction} className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <FieldLabel htmlFor="emp-name" required>
                Nome / Código
              </FieldLabel>
              <Input id="emp-name" name="name" required placeholder="Ex: Patrícia" />
            </div>

            <div>
              <FieldLabel htmlFor="emp-role" required>
                Cargo / Função
              </FieldLabel>
              <Select id="emp-role" name="role">
                <option value="ATENDENTE">Atendente</option>
                <option value="CAIXA">Operadora de Caixa</option>
                <option value="SUBSTITUTA">Substituta da Supervisora</option>
                <option value="SUPERVISORA">Supervisora</option>
              </Select>
            </div>

            <div>
              <FieldLabel htmlFor="emp-hours">Carga semanal (h)</FieldLabel>
              <Input
                id="emp-hours"
                name="weeklyHoursTarget"
                type="number"
                defaultValue={44}
                className="tabular-nums"
              />
            </div>

            <div className="md:col-span-3 flex flex-wrap gap-6 pt-1">
              <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  name="canOperateCashier"
                  className="rounded border-border text-primary focus:ring-primary"
                />
                <span>Opera caixa</span>
              </label>
              <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  name="canOpenStore"
                  className="rounded border-border text-primary focus:ring-primary"
                />
                <span>Pode abrir a loja</span>
              </label>
              <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  name="canCloseStore"
                  className="rounded border-border text-primary focus:ring-primary"
                />
                <span>Pode fechar a loja</span>
              </label>
            </div>

            <div className="md:col-span-3">
              <FieldLabel>Dias indisponíveis (folga obrigatória)</FieldLabel>
              <div className="flex flex-wrap gap-2">
                {WEEKDAYS.map((d) => (
                  <label
                    key={d.id}
                    className="inline-flex items-center gap-1.5 text-xs bg-surface-secondary hover:bg-primary-light/60 border border-border px-3 py-1.5 rounded-lg cursor-pointer transition-colors"
                  >
                    <input type="checkbox" name="unavailableDays" value={d.id} />
                    <span>{d.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="md:col-span-3">
              <Button type="submit" variant="primary">
                <UserPlus className="w-4 h-4" />
                <span>Adicionar Funcionária</span>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        {employees.length === 0 ? (
          <CardContent>
            <EmptyState
              icon={<Users className="w-5 h-5" />}
              title="Nenhuma funcionária cadastrada"
              description="Cadastre a primeira funcionária usando o formulário acima para montar as escalas."
            />
          </CardContent>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-surface-secondary text-text-secondary text-xs border-b border-border">
                <tr>
                  <th className="px-4 py-3 font-semibold">Funcionária</th>
                  <th className="px-4 py-3 font-semibold">Cargo</th>
                  <th className="px-4 py-3 font-semibold">Carga</th>
                  <th className="px-4 py-3 font-semibold">Habilidades</th>
                  <th className="px-4 py-3 font-semibold">Indisponibilidade</th>
                  <th className="px-4 py-3 font-semibold">Situação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {employees.map((emp) => {
                  const unavail: number[] = JSON.parse(emp.unavailableDays || '[]');
                  return (
                    <tr
                      key={emp.id}
                      className={`hover:bg-surface-secondary/40 transition-colors ${
                        !emp.active ? 'opacity-60' : ''
                      }`}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <EmployeeAvatar name={emp.name} size="sm" />
                          <span className="font-medium text-foreground">{emp.name}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-text-secondary">{emp.role}</td>
                      <td className="px-4 py-3 text-xs tabular-nums text-foreground">
                        {emp.weeklyHoursTarget}h/sem
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {emp.canOperateCashier && <Badge variant="info">Caixa</Badge>}
                          {emp.canOpenStore && <Badge variant="warning">Abertura</Badge>}
                          {emp.canCloseStore && <Badge variant="primary">Fechamento</Badge>}
                          {!emp.canOperateCashier && !emp.canOpenStore && !emp.canCloseStore && (
                            <span className="text-xs text-text-muted">Atendimento</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-text-secondary">
                        {unavail.length === 0
                          ? 'Sem restrição fixa'
                          : unavail.map((d) => WEEKDAYS.find((w) => w.id === d)?.label).join(', ')}
                      </td>
                      <td className="px-4 py-3">
                        <form action={toggleEmployeeActiveAction.bind(null, emp.id, emp.active)}>
                          <button
                            type="submit"
                            className={`text-xs px-2.5 py-1 rounded-lg font-medium border transition-colors ${
                              emp.active
                                ? 'bg-success-bg text-success border-success/25 hover:opacity-85'
                                : 'bg-surface-secondary text-text-secondary border-border hover:text-foreground'
                            }`}
                          >
                            {emp.active ? 'Ativa • Desativar' : 'Inativa • Reativar'}
                          </button>
                        </form>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
