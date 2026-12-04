import os from 'os';
import Link from 'next/link';
import { prisma } from '@/lib/prisma';

function getLocalNetworkIP(): string {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return 'localhost';
}

export default async function DashboardPage() {
  const [employees, config, schedules, logs] = await Promise.all([
    prisma.employee.findMany(),
    prisma.storeConfig.findUnique({ where: { id: 'default' } }),
    prisma.schedule.findMany({ orderBy: { createdAt: 'desc' }, take: 5 }),
    prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 6 }),
  ]);

  const activeEmployees = employees.filter((e) => e.active);
  const cashiers = activeEmployees.filter((e) => e.canOperateCashier);
  const openers = activeEmployees.filter((e) => e.canOpenStore);
  const closers = activeEmployees.filter((e) => e.canCloseStore);
  const networkIp = getLocalNetworkIP();

  return (
    <div className="space-y-6">
      <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-indigo-900">
            Acesso na Rede Local (Celular / Outros Computadores)
          </h2>
          <p className="text-xs text-indigo-700 mt-0.5">
            Dispositivos conectados no mesmo Wi-Fi podem acessar o sistema pelo endereco:
          </p>
        </div>
        <code className="bg-white px-3 py-1.5 rounded-lg border border-indigo-200 text-indigo-900 font-mono text-sm font-bold">
          http://{networkIp}:3000
        </code>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <p className="text-xs font-medium text-slate-500 uppercase">Equipe Ativa</p>
          <p className="text-3xl font-bold text-slate-900 mt-1">{activeEmployees.length}</p>
          <p className="text-xs text-slate-500 mt-1">
            {cashiers.length} caixa(s) • {openers.length} abertura • {closers.length} fechamento
          </p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <p className="text-xs font-medium text-slate-500 uppercase">Regime Atual</p>
          <p className="text-3xl font-bold text-indigo-600 mt-1">{config?.regimeType || '5x2'}</p>
          <p className="text-xs text-slate-500 mt-1">
            Carga semanal: {config?.defaultWeeklyHours}h • Modo: {config?.seasonMode}
          </p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <p className="text-xs font-medium text-slate-500 uppercase">Cobertura Minima</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">
            {config?.minOpeningStaff} Ab. / {config?.minClosingStaff} Fech.
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {config?.requireCashierClosing ? 'Caixa obrigatorio no fechamento' : 'Sem restricao de caixa'}
          </p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <p className="text-xs font-medium text-slate-500 uppercase">Escalas Salvas</p>
          <p className="text-3xl font-bold text-emerald-600 mt-1">{schedules.length}</p>
          <Link href="/escalas" className="text-xs text-indigo-600 font-semibold hover:underline mt-1 inline-block">
            + Gerar nova escala
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <h3 className="font-semibold text-slate-800 mb-3">Ultimas Escalas Geradas</h3>
          {schedules.length === 0 ? (
            <p className="text-sm text-slate-500">Nenhuma escala gerada ainda.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {schedules.map((sc) => (
                <li key={sc.id} className="py-2.5 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-slate-900">{sc.title}</p>
                    <p className="text-xs text-slate-500">
                      {sc.startDate} ate {sc.endDate} • Modo {sc.seasonMode}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                        sc.status === 'PUBLICADA'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {sc.status}
                    </span>
                    <Link
                      href={`/escalas?id=${sc.id}`}
                      className="text-xs text-indigo-600 font-semibold hover:underline"
                    >
                      Abrir
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <h3 className="font-semibold text-slate-800 mb-3">Historico e Auditoria</h3>
          {logs.length === 0 ? (
            <p className="text-sm text-slate-500">Sem registros recentes.</p>
          ) : (
            <ul className="space-y-2.5">
              {logs.map((log) => (
                <li key={log.id} className="text-xs border-l-2 border-indigo-500 pl-3 py-0.5">
                  <span className="font-semibold text-slate-800">{log.action}: </span>
                  <span className="text-slate-600">{log.details}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
