import { prisma } from '@/lib/prisma';

export default async function RelatoriosPage() {
  const [employees, shifts, schedules] = await Promise.all([
    prisma.employee.findMany({ where: { active: true } }),
    prisma.scheduleShift.findMany(),
    prisma.schedule.findMany({ orderBy: { createdAt: 'desc' }, take: 12 }),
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
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <h2 className="text-lg font-bold mb-3">Relatorio consolidado</h2>
        <p className="text-sm text-slate-600">
          Este relatorio usa dados reais persistidos no SQLite e pode ser exportado pela tela de escalas em CSV.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <a
            href="/api/reports/monthly"
            className="text-xs px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50"
          >
            Exportar CSV
          </a>
          <a
            href="/api/reports/monthly.xlsx"
            className="text-xs px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50"
          >
            Exportar Excel (XLSX)
          </a>
          <a
            href="/api/reports/monthly.pdf"
            className="text-xs px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50"
          >
            Exportar PDF
          </a>
        </div>
      </div>

      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <h3 className="font-semibold mb-3">Indicadores analiticos</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <p className="text-xs font-semibold text-slate-600 mb-2">Horas planejadas por funcionaria</p>
            <div className="space-y-2">
              {perEmployee.map((row) => {
                const width = Math.max(4, Math.round((row.plannedHours / maxHours) * 100));
                return (
                  <div key={row.name}>
                    <div className="flex items-center justify-between text-xs">
                      <span>{row.name}</span>
                      <span>{row.plannedHours}h</span>
                    </div>
                    <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-indigo-500" style={{ width: `${width}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-600 mb-2">Distribuicao de turnos</p>
            <div className="space-y-2 text-sm">
              <p>Abertura: <strong>{totalByShift.abertura}</strong></p>
              <p>Intermediario: <strong>{totalByShift.intermediario}</strong></p>
              <p>Fechamento: <strong>{totalByShift.fechamento}</strong></p>
              <p>Folga: <strong>{totalByShift.folga}</strong></p>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-100 text-slate-700">
            <tr>
              <th className="p-3 text-left">Funcionaria</th>
              <th className="p-3 text-left">Horas planejadas</th>
              <th className="p-3 text-left">Folgas</th>
              <th className="p-3 text-left">Aberturas</th>
              <th className="p-3 text-left">Fechamentos</th>
            </tr>
          </thead>
          <tbody>
            {perEmployee.map((row) => (
              <tr key={row.name} className="border-t border-slate-200">
                <td className="p-3">{row.name}</td>
                <td className="p-3">{row.plannedHours}h</td>
                <td className="p-3">{row.off}</td>
                <td className="p-3">{row.opening}</td>
                <td className="p-3">{row.closing}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <h3 className="font-semibold mb-2">Escalas recentes</h3>
        <ul className="space-y-1 text-sm">
          {schedules.map((s) => (
            <li key={s.id}>{s.title} • {s.startDate} ate {s.endDate} • {s.status}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
