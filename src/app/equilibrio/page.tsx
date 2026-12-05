import Link from 'next/link';
import { Scale, UserCheck, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { requireRouteRole } from '@/lib/auth';
import { getActiveStoreId } from '@/lib/store-context';
import { formatDateRangeBR } from '@/lib/date-br';
import { getStoreEntitlements } from '@/lib/plan-guard';
import { PlanUpgradeGate } from '@/components/feedback/PlanUpgradeGate';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmployeeAvatar } from '@/components/ui/EmployeeAvatar';
import { FieldLabel, Input, Select } from '@/components/ui/FormControls';
import { AlertBanner, EmptyState } from '@/components/feedback/Feedback';

export const dynamic = 'force-dynamic';

function toMinutes(t?: string | null) {
  if (!t) return 0;
  const [h, m] = t.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export default async function EquilibrioPage({
  searchParams,
}: {
  searchParams: { absentId?: string; date?: string };
}) {
  await requireRouteRole('SUPERVISORA');
  const activeStoreId = await getActiveStoreId();
  const entitlements = await getStoreEntitlements(activeStoreId);

  if (!entitlements.hasFeature('EQUITY')) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl sm:text-[28px] font-bold text-foreground tracking-tight">
          Equilíbrio da equipe e substituições
        </h1>
        <PlanUpgradeGate
          requiredPlan="PRO"
          isTrialExpired={entitlements.isTrialExpired}
          featureTitle="Distribuição equilibrada e banco de substituições"
          description="Analise equilíbrio de fechamentos, domingos e encontre substitutos elegíveis automaticamente a partir do Mogesca Pro."
        />
      </div>
    );
  }

  const [employees, latestSchedule, absences] = await Promise.all([
    prisma.employee.findMany({
      where: { storeId: activeStoreId, active: true },
      orderBy: { name: 'asc' },
    }),
    prisma.schedule.findFirst({
      where: { storeId: activeStoreId },
      orderBy: { createdAt: 'desc' },
      include: { shifts: true },
    }),
    prisma.absence.findMany({
      where: { status: 'ATIVA', employee: { storeId: activeStoreId } },
    }),
  ]);

  const shifts = latestSchedule?.shifts || [];

  const stats = employees.map((emp) => {
    const empShifts = shifts.filter((s) => s.employeeId === emp.id);
    const openings = empShifts.filter((s) => s.shiftType === 'ABERTURA').length;
    const closings = empShifts.filter((s) => s.shiftType === 'FECHAMENTO').length;
    const offDays = empShifts.filter((s) => s.shiftType === 'FOLGA').length;
    const sundaysWorked = empShifts.filter(
      (s) => s.dayOfWeek === 0 && s.shiftType !== 'FOLGA'
    ).length;
    const sundaysOff = empShifts.filter(
      (s) => s.dayOfWeek === 0 && s.shiftType === 'FOLGA'
    ).length;

    const totalMinutes = empShifts.reduce((acc, s) => {
      if (s.shiftType === 'FOLGA' || !s.startTime || !s.endTime) return acc;
      const gross = toMinutes(s.endTime) - toMinutes(s.startTime);
      const brk =
        s.breakStart && s.breakEnd
          ? Math.max(0, toMinutes(s.breakEnd) - toMinutes(s.breakStart))
          : 0;
      return acc + Math.max(0, gross - brk);
    }, 0);

    return {
      emp,
      hours: Math.round(totalMinutes / 60),
      openings,
      closings,
      offDays,
      sundaysWorked,
      sundaysOff,
    };
  });

  const avgClosings =
    stats.length > 0
      ? stats.reduce((a, b) => a + b.closings, 0) / stats.length
      : 0;
  const maxHours = Math.max(0, ...stats.map((s) => s.hours));
  const minHours = stats.length > 0 ? Math.min(...stats.map((s) => s.hours)) : 0;
  const hoursSpread = maxHours - minHours;

  // Substitution Finder
  const absentEmp = searchParams.absentId
    ? employees.find((e) => e.id === searchParams.absentId) || null
    : null;
  const targetDate = searchParams.date || new Date().toISOString().slice(0, 10);
  const targetDow = new Date(`${targetDate}T12:00:00`).getDay();

  const eligibleSubstitutes = absentEmp
    ? stats
        .filter(({ emp }) => {
          if (emp.id === absentEmp.id) return false;
          const unavail: number[] = JSON.parse(emp.unavailableDays || '[]');
          if (unavail.includes(targetDow)) return false;
          const hasAbsence = absences.some(
            (a) => a.employeeId === emp.id && targetDate >= a.startDate && targetDate <= a.endDate
          );
          if (hasAbsence) return false;
          if (absentEmp.canOperateCashier && !emp.canOperateCashier) return false;
          return true;
        })
        .sort((a, b) => a.hours - b.hours)
    : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-[28px] font-bold text-foreground tracking-tight">
          Equilíbrio da equipe e substituições
        </h1>
        <p className="text-sm text-text-secondary mt-0.5">
          Analise a distribuição justa de fechamentos, domingos e horas, e encontre substitutos elegíveis.
        </p>
      </div>

      {hoursSpread >= 8 && stats.length > 1 && (
        <AlertBanner
          variant="warning"
          title="Desequilíbrio detectado na carga horária"
          description={`Existe uma diferença de ${hoursSpread}h entre colaboradores na escala mais recente (${latestSchedule?.title}).`}
        />
      )}

      {/* Equity Table */}
      <Card className="overflow-hidden">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-primary" />
            <div>
              <CardTitle>Indicadores individuais de equilíbrio</CardTitle>
              <CardDescription>
                {latestSchedule
                  ? `Baseado em: ${latestSchedule.title} (${formatDateRangeBR(latestSchedule.startDate, latestSchedule.endDate)})`
                  : 'Nenhuma escala gerada ainda para esta unidade'}
              </CardDescription>
            </div>
          </div>
          {latestSchedule && (
            <Link
              href={`/escalas?id=${latestSchedule.id}`}
              className="text-xs font-semibold text-primary hover:underline"
            >
              Abrir escala
            </Link>
          )}
        </CardHeader>
        {stats.length === 0 ? (
          <CardContent>
            <EmptyState
              title="Sem colaboradores cadastrados"
              description="Cadastre sua equipe para acompanhar a distribuição justa de turnos."
            />
          </CardContent>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-surface-secondary text-text-secondary text-xs border-b border-border">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold">Colaborador</th>
                  <th className="px-4 py-3 text-left font-semibold">Horas</th>
                  <th className="px-4 py-3 text-left font-semibold">Aberturas</th>
                  <th className="px-4 py-3 text-left font-semibold">Fechamentos</th>
                  <th className="px-4 py-3 text-left font-semibold">Domingos trab. / folga</th>
                  <th className="px-4 py-3 text-left font-semibold">Folgas</th>
                  <th className="px-4 py-3 text-left font-semibold">Situação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border tabular-nums">
                {stats.map((row) => {
                  const highClosing = row.closings > avgClosings + 1;
                  return (
                    <tr key={row.emp.id} className="hover:bg-surface-secondary/40">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <EmployeeAvatar name={row.emp.name} size="sm" />
                          <div>
                            <p className="font-medium text-foreground">{row.emp.name}</p>
                            <p className="text-[11px] text-text-muted">{row.emp.role}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-semibold">{row.hours}h</td>
                      <td className="px-4 py-3">{row.openings}</td>
                      <td className="px-4 py-3">{row.closings}</td>
                      <td className="px-4 py-3">
                        {row.sundaysWorked} / {row.sundaysOff}
                      </td>
                      <td className="px-4 py-3">{row.offDays}</td>
                      <td className="px-4 py-3">
                        {highClosing ? (
                          <Badge variant="warning">
                            <AlertTriangle className="w-3 h-3" /> Muitos fechamentos
                          </Badge>
                        ) : (
                          <Badge variant="success">
                            <CheckCircle2 className="w-3 h-3" /> Equilibrado
                          </Badge>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Substitution Bank */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-primary" />
            <div>
              <CardTitle>Banco de substituições elegíveis</CardTitle>
              <CardDescription>
                Encontre rapidamente quem pode cobrir uma falta considerando habilidades, disponibilidade e carga horária.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <form method="GET" action="/equilibrio" className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <FieldLabel htmlFor="sub-emp" required>Colaborador ausente</FieldLabel>
              <Select id="sub-emp" name="absentId" defaultValue={searchParams.absentId || ''} required>
                <option value="">Selecione...</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} ({e.role})
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <FieldLabel htmlFor="sub-date" required>Data da ausência</FieldLabel>
              <Input id="sub-date" name="date" type="date" defaultValue={targetDate} required />
            </div>
            <div>
              <Button type="submit" variant="primary" className="w-full">
                Buscar substitutos elegíveis
              </Button>
            </div>
          </form>

          {absentEmp && (
            <div className="space-y-2.5 pt-2">
              <p className="text-xs font-semibold text-text-secondary">
                {eligibleSubstitutes.length} substituto(s) elegível(is) para cobrir {absentEmp.name} em {targetDate}:
              </p>
              {eligibleSubstitutes.length === 0 ? (
                <EmptyState
                  title="Nenhum substituto compatível encontrado"
                  description="Todos os colaboradores com as habilidades necessárias estão indisponíveis ou ausentes nesta data."
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {eligibleSubstitutes.map((cand, idx) => (
                    <div
                      key={cand.emp.id}
                      className="p-3.5 rounded-xl border border-border bg-surface-secondary/40 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <EmployeeAvatar name={cand.emp.name} size="sm" />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-foreground truncate">
                            {cand.emp.name}
                          </p>
                          <p className="text-[11px] text-text-muted tabular-nums">
                            {cand.emp.role} • {cand.hours}h na semana
                          </p>
                        </div>
                      </div>
                      <Badge variant={idx === 0 ? 'success' : 'neutral'}>
                        {idx === 0 ? 'Melhor opção' : 'Elegível'}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
