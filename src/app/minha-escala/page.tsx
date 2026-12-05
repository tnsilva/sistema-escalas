import Link from 'next/link';
import { CalendarDays, Clock, Coffee, ArrowLeftRight, CalendarOff } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { requireRouteRole, isAuthorizedRole } from '@/lib/auth';
import { getActiveStoreId } from '@/lib/store-context';
import { formatDateBR, formatDateRangeBR } from '@/lib/date-br';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { EmployeeAvatar } from '@/components/ui/EmployeeAvatar';
import { EmptyState } from '@/components/feedback/Feedback';

export const dynamic = 'force-dynamic';

const DAY_NAMES = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

function toMinutes(t?: string | null) {
  if (!t) return 0;
  const [h, m] = t.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export default async function MinhaEscalaPage({
  searchParams,
}: {
  searchParams: { employeeId?: string };
}) {
  const user = await requireRouteRole('OPERADORA');
  const activeStoreId = await getActiveStoreId();
  const canSwitchEmployee = isAuthorizedRole(user.role, 'SUPERVISORA');

  const [employees, latestSchedule] = await Promise.all([
    prisma.employee.findMany({
      where: { storeId: activeStoreId, active: true },
      orderBy: { name: 'asc' },
    }),
    prisma.schedule.findFirst({
      where: { storeId: activeStoreId },
      orderBy: { createdAt: 'desc' },
      include: {
        shifts: { orderBy: { date: 'asc' } },
      },
    }),
  ]);

  const matchedByName = employees.find(
    (e) => e.name.toLowerCase() === user.name.toLowerCase()
  );
  const selectedEmployee =
    (canSwitchEmployee && searchParams.employeeId
      ? employees.find((e) => e.id === searchParams.employeeId)
      : null) ||
    matchedByName ||
    employees[0] ||
    null;

  const myShifts = selectedEmployee
    ? (latestSchedule?.shifts || []).filter((s) => s.employeeId === selectedEmployee.id)
    : [];

  const absences = selectedEmployee
    ? await prisma.absence.findMany({
        where: { employeeId: selectedEmployee.id, status: 'ATIVA' },
        orderBy: { startDate: 'asc' },
      })
    : [];

  const totalMinutes = myShifts.reduce((acc, s) => {
    if (s.shiftType === 'FOLGA' || !s.startTime || !s.endTime) return acc;
    const gross = toMinutes(s.endTime) - toMinutes(s.startTime);
    const brk =
      s.breakStart && s.breakEnd
        ? Math.max(0, toMinutes(s.breakEnd) - toMinutes(s.breakStart))
        : 0;
    return acc + Math.max(0, gross - brk);
  }, 0);

  const workDays = myShifts.filter((s) => s.shiftType !== 'FOLGA').length;
  const offDays = myShifts.filter((s) => s.shiftType === 'FOLGA').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl lg:text-[28px] font-bold text-foreground tracking-tight">
            Portal do colaborador
          </h1>
          <p className="text-sm text-text-secondary mt-0.5">
            Consulte seus próximos turnos, horários de intervalo, folgas e solicite trocas.
          </p>
        </div>

        <Link
          href="/trocas"
          className="inline-flex items-center justify-center gap-2 h-9 px-4 rounded-lg bg-primary hover:bg-primary-hover text-primary-foreground text-xs font-semibold shadow-soft transition-all"
        >
          <ArrowLeftRight className="w-3.5 h-3.5" />
          <span>Solicitar troca</span>
        </Link>
      </div>

      {canSwitchEmployee && employees.length > 0 && (
        <Card>
          <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-medium text-text-secondary">
              Visualizar portal como colaborador:
            </span>
            <form method="GET" action="/minha-escala" className="flex items-center gap-2">
              <select
                name="employeeId"
                defaultValue={selectedEmployee?.id || ''}
                className="h-8 px-2.5 rounded-lg border border-border bg-surface text-xs text-foreground"
              >
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} ({e.role})
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="h-8 px-3 rounded-lg border border-border bg-surface-secondary hover:bg-surface text-xs font-semibold text-foreground"
              >
                Ver
              </button>
            </form>
          </CardContent>
        </Card>
      )}

      {!selectedEmployee ? (
        <EmptyState
          icon={<CalendarDays className="w-5 h-5" />}
          title="Nenhum colaborador vinculado"
          description="Peça à supervisora para cadastrar seu perfil na equipe da unidade."
        />
      ) : (
        <>
          {/* Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Card>
              <CardContent className="p-4 flex items-center gap-3">
                <EmployeeAvatar name={selectedEmployee.name} size="md" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate">
                    {selectedEmployee.name}
                  </p>
                  <p className="text-xs text-text-muted">{selectedEmployee.role}</p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-text-secondary">Carga planejada</p>
                <p className="text-2xl font-bold text-foreground tabular-nums mt-1">
                  {Math.round(totalMinutes / 60)}h
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-text-secondary">Dias de trabalho</p>
                <p className="text-2xl font-bold text-primary tabular-nums mt-1">{workDays}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-text-secondary">Folgas no período</p>
                <p className="text-2xl font-bold text-success tabular-nums mt-1">{offDays}</p>
              </CardContent>
            </Card>
          </div>

          {/* Shift Cards (Mobile-First) */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Meus turnos</CardTitle>
                <CardDescription>
                  {latestSchedule
                    ? `${latestSchedule.title} (${formatDateRangeBR(latestSchedule.startDate, latestSchedule.endDate)})`
                    : 'Nenhuma escala publicada ainda'}
                </CardDescription>
              </div>
              {latestSchedule && (
                <Badge variant={latestSchedule.status === 'PUBLICADA' ? 'success' : 'warning'}>
                  {latestSchedule.status}
                </Badge>
              )}
            </CardHeader>
            <CardContent>
              {myShifts.length === 0 ? (
                <EmptyState
                  title="Sem turnos cadastrados"
                  description="Quando uma escala for gerada para sua unidade, seus horários aparecerão aqui."
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {myShifts.map((s) => {
                    const isOff = s.shiftType === 'FOLGA';
                    return (
                      <div
                        key={s.id}
                        className={`p-4 rounded-xl border flex flex-col justify-between gap-2.5 ${
                          isOff
                            ? 'bg-surface-secondary/50 border-border'
                            : 'bg-surface border-border shadow-soft'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="text-xs font-semibold text-foreground">
                              {DAY_NAMES[s.dayOfWeek]}
                            </p>
                            <p className="text-[11px] text-text-muted tabular-nums">{formatDateBR(s.date)}</p>
                          </div>
                          <Badge
                            variant={
                              isOff
                                ? 'success'
                                : s.shiftType === 'ABERTURA'
                                ? 'warning'
                                : s.shiftType === 'FECHAMENTO'
                                ? 'primary'
                                : 'info'
                            }
                          >
                            {s.shiftType}
                          </Badge>
                        </div>

                        {isOff ? (
                          <p className="text-xs text-text-secondary">Dia de descanso programado</p>
                        ) : (
                          <div className="space-y-1 text-xs tabular-nums">
                            <p className="font-semibold text-foreground flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-primary" />
                              <span>
                                {s.startTime} – {s.endTime}
                              </span>
                            </p>
                            {s.breakStart && s.breakEnd && (
                              <p className="text-text-secondary flex items-center gap-1.5">
                                <Coffee className="w-3.5 h-3.5 text-text-muted" />
                                <span>
                                  Intervalo: {s.breakStart} – {s.breakEnd}
                                </span>
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {absences.length > 0 && (
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <CalendarOff className="w-4 h-4 text-warning" />
                  <CardTitle>Férias e ausências registradas</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="space-y-2">
                {absences.map((a) => (
                  <div
                    key={a.id}
                    className="p-3 rounded-xl border border-border bg-surface-secondary/40 flex items-center justify-between text-xs tabular-nums"
                  >
                    <span>
                      {formatDateRangeBR(a.startDate, a.endDate)} {a.reason ? `• ${a.reason}` : ''}
                    </span>
                    <Badge variant="warning">{a.type}</Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
