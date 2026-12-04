import { prisma } from '@/lib/prisma';
import { createAvailabilityAction, createAbsenceAction } from '../actions';
import { requireRouteRole } from '@/lib/auth';

const DAY_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sab'];

export default async function DisponibilidadePage() {
  await requireRouteRole('SUPERVISORA');

  const [employees, availabilities, absences] = await Promise.all([
    prisma.employee.findMany({ where: { active: true }, orderBy: { name: 'asc' } }),
    prisma.availability.findMany({ include: { employee: true }, orderBy: { createdAt: 'desc' } }),
    prisma.absence.findMany({ include: { employee: true }, orderBy: { createdAt: 'desc' } }),
  ]);

  return (
    <div className="space-y-6">
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <h2 className="text-lg font-bold mb-3">Disponibilidade Recorrente</h2>
        <form action={createAvailabilityAction} className="grid grid-cols-1 md:grid-cols-6 gap-3">
          <select name="employeeId" required className="border rounded-lg px-3 py-2 text-sm md:col-span-2">
            <option value="">Funcionaria</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
          <select name="dayOfWeek" className="border rounded-lg px-3 py-2 text-sm">
            {DAY_LABELS.map((d, idx) => (
              <option key={d} value={idx}>{d}</option>
            ))}
          </select>
          <input name="startTime" type="time" defaultValue="09:00" className="border rounded-lg px-3 py-2 text-sm" />
          <input name="endTime" type="time" defaultValue="18:00" className="border rounded-lg px-3 py-2 text-sm" />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="isRequired" /> Indisponibilidade obrigatoria
          </label>
          <button type="submit" className="bg-indigo-600 text-white rounded-lg px-4 py-2 text-sm font-semibold">
            Salvar
          </button>
        </form>
      </div>

      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <h2 className="text-lg font-bold mb-3">Ausencias</h2>
        <form action={createAbsenceAction} className="grid grid-cols-1 md:grid-cols-6 gap-3">
          <select name="employeeId" required className="border rounded-lg px-3 py-2 text-sm md:col-span-2">
            <option value="">Funcionaria</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>{e.name}</option>
            ))}
          </select>
          <input name="startDate" type="date" required className="border rounded-lg px-3 py-2 text-sm" />
          <input name="endDate" type="date" required className="border rounded-lg px-3 py-2 text-sm" />
          <select name="type" className="border rounded-lg px-3 py-2 text-sm">
            <option value="FERIAS">Ferias</option>
            <option value="AFASTAMENTO">Afastamento</option>
            <option value="FOLGA_SOLICITADA">Folga solicitada</option>
          </select>
          <input name="reason" placeholder="Observacao (opcional)" className="border rounded-lg px-3 py-2 text-sm" />
          <button type="submit" className="bg-indigo-600 text-white rounded-lg px-4 py-2 text-sm font-semibold">
            Registrar
          </button>
        </form>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <h3 className="font-semibold mb-3">Regras recorrentes</h3>
          <ul className="space-y-2 text-sm">
            {availabilities.map((a) => (
              <li key={a.id} className="p-2 rounded border border-slate-200">
                <strong>{a.employee.name}</strong> • {DAY_LABELS[a.dayOfWeek]} • {a.startTime}-{a.endTime}
              </li>
            ))}
          </ul>
        </div>
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <h3 className="font-semibold mb-3">Ausencias registradas</h3>
          <ul className="space-y-2 text-sm">
            {absences.map((a) => (
              <li key={a.id} className="p-2 rounded border border-slate-200">
                <strong>{a.employee.name}</strong> • {a.type} • {a.startDate} ate {a.endDate}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
