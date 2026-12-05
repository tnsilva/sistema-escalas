import Link from 'next/link';
import { FileSpreadsheet, FileText, Download } from 'lucide-react';

export const dynamic = 'force-dynamic';
import { prisma } from '@/lib/prisma';
import { getActiveStoreId } from '@/lib/store-context';
import { formatDateRangeBR } from '@/lib/date-br';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { EmployeeAvatar } from '@/components/ui/EmployeeAvatar';
import { EmptyState } from '@/components/feedback/Feedback';

export default async function RelatoriosPage() {
  const storeId = await getActiveStoreId();
  const [employees, shifts, schedules] = await Promise.all([
    prisma.employee.findMany({ where: { storeId, active: true }, orderBy: { name: 'asc' } }),
    prisma.scheduleShift.findMany({ where: { schedule: { storeId } } }),
    prisma.schedule.findMany({ where: { storeId }, orderBy: { createdAt: 'desc' }, take: 12 }),
  ]);

  const perEmployee = employees.map((e) => {
    const empShifts = shifts.filter((s) => s.employeeId === e.id);
    const off = empShifts.filter((s) => s.shiftType === 'FOLGA').length;
    const opening = empShifts.filter((s) => s.shiftType === 'ABERTURA').length;
    const closing = empShifts.filter((s) => s.shiftType === 'FECHAMENTO').length;
    const worked = empShifts.filter((s) => s.shiftType !== 'FOLGA').length;
    const plannedHours = worked * 8;
    return {
      name: e.name,
      role: e.role,
      off,
      opening,
      closing,
      plannedHours,
    };
  });

  const maxHours = Math.max(1, ...perEmployee.map((p) => p.plannedHours));

  const totalByShift = {
    abertura: shifts.filter((s) => s.shiftType === 'ABERTURA').length,
    intermediario: shifts.filter((s) => s.shiftType === 'INTERMEDIARIO').length,
    fechamento: shifts.filter((s) => s.shiftType === 'FECHAMENTO').length,
    folga: shifts.filter((s) => s.shiftType === 'FOLGA').length,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-semibold text-foreground tracking-tight">
            Relatorio consolidado
          </h1>
          <p className="text-sm text-text-secondary mt-0.5">
            Indicadores reais de horas planejadas, folgas, turnos e exportações executivas.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href="/api/reports/monthly"
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-border bg-surface hover:bg-surface-secondary text-xs font-medium text-foreground transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-text-secondary" />
            <span>Exportar CSV</span>
          </a>
          <a
            href="/api/reports/monthly.xlsx"
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-border bg-surface hover:bg-surface-secondary text-xs font-medium text-foreground transition-colors"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-success" />
            <span>Exportar Excel (XLSX)</span>
          </a>
          <a
            href="/api/reports/monthly.pdf"
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-primary hover:bg-primary-hover text-primary-foreground text-xs font-medium transition-colors"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Exportar PDF</span>
          </a>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>Horas planejadas por colaborador</CardTitle>
              <CardDescription>Distribuição acumulada nos turnos registrados</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-3.5">
            {perEmployee.length === 0 ? (
              <EmptyState
                title="Sem dados para exibir"
                description="Cadastre colaboradores e gere escalas para visualizar os indicadores."
              />
            ) : (
              perEmployee.map((row) => {
                const width = Math.max(4, Math.round((row.plannedHours / maxHours) * 100));
                return (
                  <div key={row.name} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-foreground">{row.name}</span>
                      <span className="tabular-nums font-semibold text-foreground">
                        {row.plannedHours}h
                      </span>
                    </div>
                    <div className="h-2 bg-surface-secondary rounded-full overflow-hidden">
                      <div className="h-full bg-primary rounded-full" style={{ width: `${width}%` }} />
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>Distribuição de turnos</CardTitle>
              <CardDescription>Contagem total por categoria de turno</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 tabular-nums">
            <div className="p-3.5 rounded-xl border border-border bg-warning-bg/60">
              <p className="text-xs text-text-secondary">Abertura</p>
              <p className="text-2xl font-semibold text-foreground mt-1">{totalByShift.abertura}</p>
            </div>
            <div className="p-3.5 rounded-xl border border-border bg-info-bg/60">
              <p className="text-xs text-text-secondary">Intermediário</p>
              <p className="text-2xl font-semibold text-foreground mt-1">{totalByShift.intermediario}</p>
            </div>
            <div className="p-3.5 rounded-xl border border-border bg-primary-light/70">
              <p className="text-xs text-text-secondary">Fechamento</p>
              <p className="text-2xl font-semibold text-foreground mt-1">{totalByShift.fechamento}</p>
            </div>
            <div className="p-3.5 rounded-xl border border-border bg-surface-secondary">
              <p className="text-xs text-text-secondary">Folgas</p>
              <p className="text-2xl font-semibold text-foreground mt-1">{totalByShift.folga}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Resumo por colaborador</CardTitle>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-surface-secondary text-text-secondary text-xs border-b border-border">
              <tr>
                <th className="px-4 py-3 text-left font-semibold">Colaborador</th>
                <th className="px-4 py-3 text-left font-semibold">Horas planejadas</th>
                <th className="px-4 py-3 text-left font-semibold">Folgas</th>
                <th className="px-4 py-3 text-left font-semibold">Aberturas</th>
                <th className="px-4 py-3 text-left font-semibold">Fechamentos</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border tabular-nums">
              {perEmployee.map((row) => (
                <tr key={row.name} className="hover:bg-surface-secondary/40">
                  <td className="px-4 py-3 font-medium text-foreground">
                    <div className="flex items-center gap-2.5">
                      <EmployeeAvatar name={row.name} size="sm" />
                      <div>
                        <p>{row.name}</p>
                        <p className="text-[11px] text-text-muted">{row.role}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-semibold">{row.plannedHours}h</td>
                  <td className="px-4 py-3">{row.off}</td>
                  <td className="px-4 py-3">{row.opening}</td>
                  <td className="px-4 py-3">{row.closing}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Escalas consideradas</CardTitle>
          <Badge variant="neutral">{schedules.length}</Badge>
        </CardHeader>
        <CardContent>
          <div className="divide-y divide-border">
            {schedules.map((s) => (
              <div key={s.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-medium text-foreground">{s.title}</p>
                  <p className="text-text-secondary tabular-nums">
                    {formatDateRangeBR(s.startDate, s.endDate)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={s.status === 'PUBLICADA' ? 'success' : 'warning'}>{s.status}</Badge>
                  <Link href={`/escalas?id=${s.id}`} className="text-primary font-medium hover:underline">
                    Abrir
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
