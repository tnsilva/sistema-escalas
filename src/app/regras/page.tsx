import { prisma } from '@/lib/prisma';
import { createRuleAction, updateStoreConfigAction } from '../actions';
import { requireRouteRole } from '@/lib/auth';

export default async function RegrasPage() {
  await requireRouteRole('GERENTE');

  const [config, hours, rules] = await Promise.all([
    prisma.storeConfig.findUnique({ where: { id: 'default' } }),
    prisma.operatingHour.findMany({ orderBy: { dayOfWeek: 'asc' } }),
    prisma.scheduleRule.findMany({ orderBy: { createdAt: 'asc' } }),
  ]);

  if (!config) return null;

  return (
    <div className="space-y-6">
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900 mb-4">
          Parametros Gerais da Loja e Transicao 5x2
        </h2>
        <form action={updateStoreConfigAction} className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Nome da Loja</label>
            <input
              name="storeName"
              defaultValue={config.storeName}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Regime de Escala</label>
            <select
              name="regimeType"
              defaultValue={config.regimeType}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
            >
              <option value="5x2">5x2 (2 folgas na semana)</option>
              <option value="6x1">6x1 (1 folga na semana)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Carga Horaria Semanal (h)
            </label>
            <input
              name="defaultWeeklyHours"
              type="number"
              defaultValue={config.defaultWeeklyHours}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Modelo Sazonal / Periodo
            </label>
            <select
              name="seasonMode"
              defaultValue={config.seasonMode}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
            >
              <option value="NORMAL">Operacao Normal</option>
              <option value="VERAO">Verao / Alta Temporada</option>
              <option value="INVERNO">Inverno / Movimento Reduzido</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Minimo na Abertura
            </label>
            <input
              name="minOpeningStaff"
              type="number"
              min={1}
              defaultValue={config.minOpeningStaff}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Minimo no Fechamento
            </label>
            <input
              name="minClosingStaff"
              type="number"
              min={1}
              defaultValue={config.minClosingStaff}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
          </div>

          <div className="md:col-span-3 space-y-2 pt-2">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="consecutiveDaysOff"
                defaultChecked={config.consecutiveDaysOff}
              />
              Exigir 2 folgas consecutivas no regime 5x2
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="supervisorPairRule"
                defaultChecked={config.supervisorPairRule}
              />
              Incompatibilidade de folga: Supervisora e Substituta nao podem folgar no mesmo dia
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="requireCashierClosing"
                defaultChecked={config.requireCashierClosing}
              />
              Exigir pelo menos 1 operadora de caixa no fechamento
            </label>
          </div>

          <div className="md:col-span-3">
            <button
              type="submit"
              className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-indigo-700"
            >
              Salvar Configuracoes
            </button>
          </div>
        </form>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <h3 className="font-bold text-slate-800 mb-3">Nova Regra</h3>
          <form action={createRuleAction} className="space-y-3">
            <input name="title" required placeholder="Nome da regra" className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
            <textarea name="description" placeholder="Descricao" className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
            <div className="grid grid-cols-2 gap-3">
              <select name="category" className="border border-slate-300 rounded-lg px-3 py-2 text-sm">
                <option value="OPERACIONAL">OPERACIONAL</option>
                <option value="COBERTURA">COBERTURA</option>
                <option value="DESCANSO">DESCANSO</option>
                <option value="CONTRATUAL">CONTRATUAL</option>
              </select>
              <select name="ruleType" className="border border-slate-300 rounded-lg px-3 py-2 text-sm">
                <option value="FIXED">PERMANENTE</option>
                <option value="CONDITIONAL">CONDICIONAL</option>
                <option value="TEMPORARY">TEMPORARIA</option>
                <option value="EXCEPTION">EXCEPCIONAL</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input name="priority" type="number" min={1} defaultValue={1} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
              <input name="scope" defaultValue="GLOBAL" className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="isHardRule" defaultChecked /> Regra obrigatoria
            </label>
            <button type="submit" className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-semibold">
              Cadastrar regra
            </button>
          </form>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <h3 className="font-bold text-slate-800 mb-3">Horarios de Funcionamento</h3>
          <table className="w-full text-sm text-left">
            <thead className="text-xs uppercase bg-slate-100 text-slate-600">
              <tr>
                <th className="px-3 py-2">Dia</th>
                <th className="px-3 py-2">Abertura</th>
                <th className="px-3 py-2">Fechamento</th>
                <th className="px-3 py-2">Pico Min.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {hours.map((h) => (
                <tr key={h.id}>
                  <td className="px-3 py-2 font-medium">{h.dayName}</td>
                  <td className="px-3 py-2">{h.openTime}</td>
                  <td className="px-3 py-2">{h.closeTime}</td>
                  <td className="px-3 py-2">{h.minStaffPeak} pessoas</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <h3 className="font-bold text-slate-800 mb-3">Regras Operacionais Ativas</h3>
          <ul className="space-y-3">
            {rules.map((r) => (
              <li key={r.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm text-slate-900">{r.title}</span>
                  <span
                    className={`text-xs px-2 py-0.5 rounded font-medium ${
                      r.isHardRule ? 'bg-red-100 text-red-800' : 'bg-blue-100 text-blue-800'
                    }`}
                  >
                    {r.isHardRule ? 'Obrigatoria' : 'Preferivel'}
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1">{r.description}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
