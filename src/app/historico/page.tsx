import { prisma } from '@/lib/prisma';

export default async function HistoricoPage() {
  const [schedules, versions, logs, violations] = await Promise.all([
    prisma.schedule.findMany({ orderBy: { createdAt: 'desc' }, take: 20 }),
    prisma.scheduleVersion.findMany({ orderBy: { createdAt: 'desc' }, take: 20 }),
    prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 30 }),
    prisma.scheduleViolation.findMany({ orderBy: { createdAt: 'desc' }, take: 20 }),
  ]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm"><p className="text-xs uppercase text-slate-500">Escalas</p><p className="text-2xl font-bold">{schedules.length}</p></div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm"><p className="text-xs uppercase text-slate-500">Versoes</p><p className="text-2xl font-bold">{versions.length}</p></div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm"><p className="text-xs uppercase text-slate-500">Logs</p><p className="text-2xl font-bold">{logs.length}</p></div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm"><p className="text-xs uppercase text-slate-500">Violacoes</p><p className="text-2xl font-bold">{violations.length}</p></div>
      </div>

      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <h2 className="text-lg font-bold mb-3">Linha do tempo</h2>
        <ul className="space-y-2 text-sm">
          {logs.map((l) => (
            <li key={l.id} className="border-l-2 border-indigo-500 pl-3">
              <strong>{l.action}</strong> • {l.details}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
