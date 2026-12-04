import { prisma } from '@/lib/prisma';
import { createWorkRegimeAction, createContractAction } from '../actions';
import { requireRouteRole } from '@/lib/auth';

export default async function JornadasPage() {
  await requireRouteRole('GERENTE');

  const [regimes, employees, contracts] = await Promise.all([
    prisma.workRegime.findMany({ orderBy: { createdAt: 'desc' } }),
    prisma.employee.findMany({ where: { active: true }, orderBy: { name: 'asc' } }),
    prisma.contract.findMany({ include: { employee: true, workRegime: true }, orderBy: { createdAt: 'desc' } }),
  ]);

  return (
    <div className="space-y-6">
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <h2 className="text-lg font-bold mb-3">Regimes de trabalho</h2>
        <form action={createWorkRegimeAction} className="grid grid-cols-2 md:grid-cols-7 gap-3">
          <input name="name" placeholder="Nome" required className="border rounded-lg px-3 py-2 text-sm" />
          <input name="weeklyHours" type="number" defaultValue={44} className="border rounded-lg px-3 py-2 text-sm" />
          <input name="daysPerWeek" type="number" defaultValue={5} className="border rounded-lg px-3 py-2 text-sm" />
          <input name="minDailyHours" type="number" defaultValue={6} className="border rounded-lg px-3 py-2 text-sm" />
          <input name="maxDailyHours" type="number" defaultValue={9} className="border rounded-lg px-3 py-2 text-sm" />
          <input name="minRestHours" type="number" defaultValue={11} className="border rounded-lg px-3 py-2 text-sm" />
          <input name="maxConsecutiveDays" type="number" defaultValue={6} className="border rounded-lg px-3 py-2 text-sm" />
          <button type="submit" className="col-span-2 md:col-span-7 bg-indigo-600 text-white rounded-lg px-4 py-2 text-sm font-semibold">
            Criar regime
          </button>
        </form>
      </div>

      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <h2 className="text-lg font-bold mb-3">Contratos por funcionaria</h2>
        <form action={createContractAction} className="grid grid-cols-1 md:grid-cols-6 gap-3">
          <select name="employeeId" required className="border rounded-lg px-3 py-2 text-sm">
            <option value="">Funcionaria</option>
            {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
          <select name="workRegimeId" required className="border rounded-lg px-3 py-2 text-sm">
            <option value="">Regime</option>
            {regimes.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
          <input name="weeklyHours" type="number" defaultValue={44} className="border rounded-lg px-3 py-2 text-sm" />
          <input name="startDate" type="date" required className="border rounded-lg px-3 py-2 text-sm" />
          <input name="endDate" type="date" className="border rounded-lg px-3 py-2 text-sm" />
          <button type="submit" className="bg-indigo-600 text-white rounded-lg px-4 py-2 text-sm font-semibold">Salvar</button>
        </form>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <h3 className="font-semibold mb-2">Regimes cadastrados</h3>
          <ul className="space-y-2 text-sm">
            {regimes.map((r) => (
              <li key={r.id} className="border border-slate-200 rounded p-2">
                <strong>{r.name}</strong> • {r.weeklyHours}h/sem • {r.daysPerWeek} dias
              </li>
            ))}
          </ul>
        </div>
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <h3 className="font-semibold mb-2">Contratos ativos</h3>
          <ul className="space-y-2 text-sm">
            {contracts.map((c) => (
              <li key={c.id} className="border border-slate-200 rounded p-2">
                <strong>{c.employee.name}</strong> • {c.workRegime.name} • {c.weeklyHours}h
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
