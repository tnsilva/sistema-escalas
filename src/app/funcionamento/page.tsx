import { prisma } from '@/lib/prisma';
import { createOperatingTemplateAction } from '../actions';
import { requireRouteRole } from '@/lib/auth';

export default async function FuncionamentoPage() {
  await requireRouteRole('GERENTE');

  const [templates, hours] = await Promise.all([
    prisma.operatingTemplate.findMany({ orderBy: { createdAt: 'desc' } }),
    prisma.operatingHour.findMany({ orderBy: [{ dayOfWeek: 'asc' }] }),
  ]);

  return (
    <div className="space-y-6">
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <h2 className="text-lg font-bold mb-3">Modelos operacionais</h2>
        <form action={createOperatingTemplateAction} className="grid grid-cols-1 md:grid-cols-5 gap-3">
          <input name="name" placeholder="Nome do modelo" required className="border rounded-lg px-3 py-2 text-sm" />
          <select name="seasonMode" className="border rounded-lg px-3 py-2 text-sm">
            <option value="NORMAL">NORMAL</option>
            <option value="VERAO">VERAO</option>
            <option value="INVERNO">INVERNO</option>
          </select>
          <input name="startDate" type="date" className="border rounded-lg px-3 py-2 text-sm" />
          <input name="endDate" type="date" className="border rounded-lg px-3 py-2 text-sm" />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isDefault" /> Padrao</label>
          <button type="submit" className="md:col-span-5 bg-indigo-600 text-white rounded-lg px-4 py-2 text-sm font-semibold">
            Criar modelo
          </button>
        </form>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <h3 className="font-semibold mb-2">Modelos cadastrados</h3>
          <ul className="space-y-2 text-sm">
            {templates.map((t) => (
              <li key={t.id} className="border border-slate-200 rounded p-2">
                <strong>{t.name}</strong> • {t.seasonMode} {t.isDefault ? '• Padrao' : ''}
              </li>
            ))}
          </ul>
        </div>
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
          <h3 className="font-semibold mb-2">Horarios por dia</h3>
          <table className="w-full text-sm">
            <thead className="bg-slate-100"><tr><th className="p-2 text-left">Dia</th><th className="p-2 text-left">Abre</th><th className="p-2 text-left">Fecha</th></tr></thead>
            <tbody>
              {hours.map((h) => (
                <tr key={h.id} className="border-b border-slate-200"><td className="p-2">{h.dayName}</td><td className="p-2">{h.openTime}</td><td className="p-2">{h.closeTime}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
