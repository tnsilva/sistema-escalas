import { prisma } from '@/lib/prisma';
import { createCoverageRequirementAction, createDemandForecastAction } from '../actions';
import { requireRouteRole } from '@/lib/auth';

export default async function CoberturaPage() {
  await requireRouteRole('GERENTE');

  const [templates, requirements, forecasts, skills] = await Promise.all([
    prisma.operatingTemplate.findMany({ orderBy: { name: 'asc' } }),
    prisma.coverageRequirement.findMany({ orderBy: { createdAt: 'desc' }, take: 100 }),
    prisma.demandForecast.findMany({ orderBy: { date: 'desc' }, take: 40 }),
    prisma.skill.findMany({ orderBy: { name: 'asc' } }),
  ]);

  return (
    <div className="space-y-6">
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <h2 className="text-lg font-bold mb-3">Necessidade de cobertura</h2>
        <form action={createCoverageRequirementAction} className="grid grid-cols-1 md:grid-cols-8 gap-3">
          <select name="templateId" className="border rounded-lg px-3 py-2 text-sm">
            <option value="">Template (opcional)</option>
            {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <input name="dayOfWeek" type="number" min={0} max={6} placeholder="Dia 0-6" className="border rounded-lg px-3 py-2 text-sm" />
          <input name="specificDate" type="date" className="border rounded-lg px-3 py-2 text-sm" />
          <input name="startTime" type="time" defaultValue="11:00" className="border rounded-lg px-3 py-2 text-sm" />
          <input name="endTime" type="time" defaultValue="22:00" className="border rounded-lg px-3 py-2 text-sm" />
          <input name="minStaff" type="number" min={1} defaultValue={2} className="border rounded-lg px-3 py-2 text-sm" />
          <input name="desiredStaff" type="number" min={1} defaultValue={3} className="border rounded-lg px-3 py-2 text-sm" />
          <input name="priority" type="number" min={1} defaultValue={1} className="border rounded-lg px-3 py-2 text-sm" />
          <div className="md:col-span-8 grid grid-cols-2 md:grid-cols-6 gap-2 text-sm">
            {skills.map((s) => (
              <label key={s.id} className="flex items-center gap-2 border rounded px-2 py-1">
                <input type="checkbox" name="requiredSkills" value={s.code} /> {s.name}
              </label>
            ))}
          </div>
          <button type="submit" className="md:col-span-8 bg-indigo-600 text-white rounded-lg px-4 py-2 text-sm font-semibold">
            Salvar cobertura
          </button>
        </form>
      </div>

      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <h2 className="text-lg font-bold mb-3">Previsao de demanda</h2>
        <form action={createDemandForecastAction} className="grid grid-cols-1 md:grid-cols-6 gap-3">
          <input name="date" type="date" required className="border rounded-lg px-3 py-2 text-sm" />
          <input name="startTime" type="time" defaultValue="11:00" className="border rounded-lg px-3 py-2 text-sm" />
          <input name="endTime" type="time" defaultValue="22:00" className="border rounded-lg px-3 py-2 text-sm" />
          <select name="demandLevel" className="border rounded-lg px-3 py-2 text-sm">
            <option value="BAIXA">BAIXA</option>
            <option value="NORMAL">NORMAL</option>
            <option value="ALTA">ALTA</option>
            <option value="EXCEPCIONAL">EXCEPCIONAL</option>
          </select>
          <input name="notes" placeholder="Observacoes" className="border rounded-lg px-3 py-2 text-sm" />
          <button type="submit" className="bg-indigo-600 text-white rounded-lg px-4 py-2 text-sm font-semibold">Salvar</button>
        </form>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <h3 className="font-semibold mb-2">Cobertura cadastrada</h3>
          <ul className="space-y-2 text-sm max-h-80 overflow-y-auto">
            {requirements.map((r) => (
              <li key={r.id} className="border rounded p-2 border-slate-200">
                {r.specificDate || `Dia ${r.dayOfWeek}`} • {r.startTime}-{r.endTime} • min {r.minStaff}
              </li>
            ))}
          </ul>
        </div>
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <h3 className="font-semibold mb-2">Demanda prevista</h3>
          <ul className="space-y-2 text-sm max-h-80 overflow-y-auto">
            {forecasts.map((f) => (
              <li key={f.id} className="border rounded p-2 border-slate-200">
                {f.date} • {f.startTime}-{f.endTime} • {f.demandLevel}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
