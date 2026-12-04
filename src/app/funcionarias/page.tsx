import { prisma } from '@/lib/prisma';
import { createEmployeeAction, toggleEmployeeActiveAction } from '../actions';
import { requireRouteRole } from '@/lib/auth';

const WEEKDAYS = [
  { id: 0, label: 'Dom' },
  { id: 1, label: 'Seg' },
  { id: 2, label: 'Ter' },
  { id: 3, label: 'Qua' },
  { id: 4, label: 'Qui' },
  { id: 5, label: 'Sex' },
  { id: 6, label: 'Sab' },
];

export default async function FuncionariasPage() {
  await requireRouteRole('SUPERVISORA');

  const employees = await prisma.employee.findMany({ orderBy: { createdAt: 'asc' } });

  return (
    <div className="space-y-6">
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900 mb-4">Cadastrar Nova Funcionaria</h2>
        <form action={createEmployeeAction} className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Nome / Codigo</label>
            <input
              name="name"
              required
              placeholder="Ex: Patricia"
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Cargo / Funcao</label>
            <select name="role" className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm">
              <option value="ATENDENTE">Atendente</option>
              <option value="CAIXA">Operadora de Caixa</option>
              <option value="SUBSTITUTA">Substituta da Supervisora</option>
              <option value="SUPERVISORA">Supervisora</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Carga Semanal (h)</label>
            <input
              name="weeklyHoursTarget"
              type="number"
              defaultValue={44}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
          </div>

          <div className="md:col-span-3 flex flex-wrap gap-6 pt-1">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="canOperateCashier" className="rounded" />
              Opera Caixa
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="canOpenStore" className="rounded" />
              Pode Abrir a Loja
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="canCloseStore" className="rounded" />
              Pode Fechar a Loja
            </label>
          </div>

          <div className="md:col-span-3">
            <span className="block text-xs font-semibold text-slate-700 mb-1">
              Dias Indisponiveis (folga obrigatoria nestes dias):
            </span>
            <div className="flex flex-wrap gap-3">
              {WEEKDAYS.map((d) => (
                <label key={d.id} className="flex items-center gap-1.5 text-xs bg-slate-100 px-2.5 py-1 rounded">
                  <input type="checkbox" name="unavailableDays" value={d.id} />
                  {d.label}
                </label>
              ))}
            </div>
          </div>

          <div className="md:col-span-3">
            <button
              type="submit"
              className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-indigo-700"
            >
              Adicionar Funcionaria
            </button>
          </div>
        </form>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-100 text-slate-700 text-xs uppercase">
            <tr>
              <th className="px-4 py-3">Nome</th>
              <th className="px-4 py-3">Cargo</th>
              <th className="px-4 py-3">Habilidades</th>
              <th className="px-4 py-3">Indisponibilidade</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {employees.map((emp) => {
              const unavail: number[] = JSON.parse(emp.unavailableDays || '[]');
              return (
                <tr key={emp.id} className={!emp.active ? 'opacity-50 bg-slate-50' : ''}>
                  <td className="px-4 py-3 font-medium">{emp.name}</td>
                  <td className="px-4 py-3 text-xs">{emp.role}</td>
                  <td className="px-4 py-3 text-xs space-x-1">
                    {emp.canOperateCashier && (
                      <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">Caixa</span>
                    )}
                    {emp.canOpenStore && (
                      <span className="bg-blue-100 text-blue-800 px-2 py-0.5 rounded">Abre</span>
                    )}
                    {emp.canCloseStore && (
                      <span className="bg-violet-100 text-violet-800 px-2 py-0.5 rounded">Fecha</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {unavail.length === 0
                      ? 'Nenhuma'
                      : unavail.map((d) => WEEKDAYS.find((w) => w.id === d)?.label).join(', ')}
                  </td>
                  <td className="px-4 py-3">
                    <form action={toggleEmployeeActiveAction.bind(null, emp.id, emp.active)}>
                      <button
                        type="submit"
                        className={`text-xs px-2.5 py-1 rounded font-semibold ${
                          emp.active
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {emp.active ? 'Ativa (Desativar)' : 'Inativa (Reativar)'}
                      </button>
                    </form>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
