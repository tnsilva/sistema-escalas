import { CalendarClock, CalendarOff, Trash2 } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import {
  createAvailabilityAction,
  createAbsenceAction,
  deleteAvailabilityAction,
  deleteAbsenceAction,
} from '../actions';
import { requireRouteRole } from '@/lib/auth';
import { getActiveStoreId } from '@/lib/store-context';
import { formatDateRangeBR } from '@/lib/date-br';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FieldLabel, Input, Select } from '@/components/ui/FormControls';
import { EmptyState } from '@/components/feedback/Feedback';
import { FormModalTrigger } from '@/components/ui/Modal';
import { PageGuide } from '@/components/ui/HelpTip';

const DAY_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export default async function DisponibilidadePage() {
  await requireRouteRole('SUPERVISORA');
  const storeId = await getActiveStoreId();

  const [employees, availabilities, absences] = await Promise.all([
    prisma.employee.findMany({ where: { storeId, active: true }, orderBy: { name: 'asc' } }),
    prisma.availability.findMany({
      where: { employee: { storeId } },
      include: { employee: true },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.absence.findMany({
      where: { employee: { storeId } },
      include: { employee: true },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-semibold text-foreground tracking-tight">
            Disponibilidade e ausências
          </h1>
          <p className="text-sm text-text-secondary mt-0.5">
            Configure restrições recorrentes por dia da semana, preferências de horário, férias e afastamentos.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <FormModalTrigger
            triggerLabel="Registrar disponibilidade"
            triggerVariant="outline"
            triggerIcon={<CalendarClock className="w-4 h-4" />}
            title="Disponibilidade recorrente"
            description="Diferencie preferências de horário de indisponibilidades obrigatórias."
          >
            <form action={createAvailabilityAction} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <FieldLabel htmlFor="avail-emp" required>Colaborador</FieldLabel>
                <Select id="avail-emp" name="employeeId" required>
                  <option value="">Selecione...</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <FieldLabel htmlFor="avail-day">Dia da semana</FieldLabel>
                <Select id="avail-day" name="dayOfWeek">
                  {DAY_LABELS.map((d, idx) => (
                    <option key={d} value={idx}>
                      {d}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <FieldLabel htmlFor="avail-start">Início</FieldLabel>
                  <Input id="avail-start" name="startTime" type="time" defaultValue="09:00" />
                </div>
                <div>
                  <FieldLabel htmlFor="avail-end">Fim</FieldLabel>
                  <Input id="avail-end" name="endTime" type="time" defaultValue="18:00" />
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="inline-flex items-center gap-2 text-xs text-foreground cursor-pointer">
                  <input type="checkbox" name="isRequired" className="rounded border-border" />
                  <span>Indisponibilidade obrigatória (não apenas preferência)</span>
                </label>
              </div>
              <div className="sm:col-span-2">
                <Button type="submit" variant="primary" className="w-full">
                  Salvar regra
                </Button>
              </div>
            </form>
          </FormModalTrigger>

          <FormModalTrigger
            triggerLabel="Registrar ausência"
            triggerIcon={<CalendarOff className="w-4 h-4" />}
            title="Férias e ausências"
            description="Registre períodos de férias, afastamentos ou folgas solicitadas."
          >
            <form action={createAbsenceAction} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <FieldLabel htmlFor="abs-emp" required>Colaborador</FieldLabel>
                <Select id="abs-emp" name="employeeId" required>
                  <option value="">Selecione...</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <FieldLabel htmlFor="abs-start" required>Início</FieldLabel>
                <Input id="abs-start" name="startDate" type="date" required />
              </div>
              <div>
                <FieldLabel htmlFor="abs-end" required>Fim</FieldLabel>
                <Input id="abs-end" name="endDate" type="date" required />
              </div>
              <div className="sm:col-span-2">
                <FieldLabel htmlFor="abs-type">Tipo</FieldLabel>
                <Select id="abs-type" name="type">
                  <option value="FERIAS">Férias</option>
                  <option value="AFASTAMENTO">Afastamento</option>
                  <option value="FOLGA_SOLICITADA">Folga solicitada</option>
                </Select>
              </div>
              <div className="sm:col-span-2">
                <FieldLabel htmlFor="abs-reason">Observação (opcional)</FieldLabel>
                <Input id="abs-reason" name="reason" placeholder="Motivo ou detalhe da ausência" />
              </div>
              <div className="sm:col-span-2">
                <Button type="submit" variant="primary" className="w-full">
                  Registrar
                </Button>
              </div>
            </form>
          </FormModalTrigger>
        </div>
      </div>

      <PageGuide
        title="Disponibilidade e Ausências"
        summary="Registre férias, atestados, folgas solicitadas e horários em que o colaborador não pode trabalhar."
        tips={[
          'Indisponibilidades obrigatórias e férias/ausências ativas bloqueiam automaticamente o gerador e impedem publicação se houver conflito.',
        ]}
        links={[
          { label: 'Equipe', href: '/colaboradores' },
          { label: 'Escalas', href: '/escalas' },
        ]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Regras recorrentes</CardTitle>
            <Badge variant="neutral">{availabilities.length}</Badge>
          </CardHeader>
          <CardContent>
            {availabilities.length === 0 ? (
              <EmptyState
                icon={<CalendarClock className="w-5 h-5" />}
                title="Sem regras recorrentes"
                description="Adicione janelas de disponibilidade ou restrições semanais acima."
              />
            ) : (
              <div className="space-y-2.5">
                {availabilities.map((a) => (
                  <div
                    key={a.id}
                    className="p-3 rounded-xl border border-border bg-surface-secondary/40 flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-foreground">{a.employee.name}</p>
                      <p className="text-text-secondary tabular-nums">
                        {DAY_LABELS[a.dayOfWeek]} • {a.startTime}–{a.endTime}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={a.isRequired ? 'danger' : 'info'}>
                        {a.isRequired ? 'Obrigatória' : 'Preferência'}
                      </Badge>
                      <form action={deleteAvailabilityAction.bind(null, a.id)}>
                        <button type="submit" title="Excluir disponibilidade" className="text-danger hover:opacity-75 p-1">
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
            <CardTitle>Ausências registradas</CardTitle>
            <Badge variant="neutral">{absences.length}</Badge>
          </CardHeader>
          <CardContent>
            {absences.length === 0 ? (
              <EmptyState
                icon={<CalendarOff className="w-5 h-5" />}
                title="Nenhuma ausência registrada"
                description="Férias, afastamentos e folgas solicitadas aparecerão aqui."
              />
            ) : (
              <div className="space-y-2.5">
                {absences.map((a) => (
                  <div
                    key={a.id}
                    className="p-3 rounded-xl border border-border bg-surface-secondary/40 flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-foreground">{a.employee.name}</p>
                      <p className="text-text-secondary tabular-nums">
                        {formatDateRangeBR(a.startDate, a.endDate)}
                        {a.reason ? ` • ${a.reason}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="warning">{a.type}</Badge>
                      <form action={deleteAbsenceAction.bind(null, a.id)}>
                        <button type="submit" title="Excluir ausência" className="text-danger hover:opacity-75 p-1">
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
