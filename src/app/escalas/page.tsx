import Link from 'next/link';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { validateScheduleShifts } from '@/lib/validator';
import ScheduleGrid from '@/components/ScheduleGrid';
import { generateScheduleAction } from '../actions';
import { requireRouteRole } from '@/lib/auth';

export default async function EscalasPage({
  searchParams,
}: {
  searchParams: { id?: string; error?: string; success?: string };
}) {
  await requireRouteRole('SUPERVISORA');

  const [schedules, employees, config, coverageRequirements, laborParams] = await Promise.all([
    prisma.schedule.findMany({ orderBy: { createdAt: 'desc' } }),
    prisma.employee.findMany({ where: { active: true }, orderBy: { createdAt: 'asc' } }),
    prisma.storeConfig.findUnique({ where: { id: 'default' } }),
    prisma.coverageRequirement.findMany({ where: { active: true } }),
    prisma.laborRuleParameter.findMany({ where: { storeId: 'default-store', active: true } }),
  ]);

  const activeId = searchParams.id || schedules[0]?.id;
  const currentSchedule = activeId
    ? await prisma.schedule.findUnique({
        where: { id: activeId },
        include: {
          shifts: true,
          versions: {
            orderBy: { versionNumber: 'desc' },
          },
        },
      })
    : null;

  const warnings =
    currentSchedule && config
      ? validateScheduleShifts(
          currentSchedule.shifts,
          employees,
          config,
          coverageRequirements,
          laborParams
        )
      : [];

  const nextMonday = new Date();
  nextMonday.setDate(nextMonday.getDate() + ((1 + 7 - nextMonday.getDay()) % 7 || 7));
  const defaultStart = nextMonday.toISOString().split('T')[0];

  async function handleGenerate(formData: FormData) {
    'use server';
    const res = await generateScheduleAction(formData);
    if (!res.success) {
      redirect(`/escalas?error=${res.conflicts.join(' | ')}`);
    }

    redirect(`/escalas?id=${res.scheduleId}&success=generated`);
  }

  return (
    <div className="space-y-6">
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="text-lg font-bold text-slate-900">Gerar Nova Escala Automatica</h2>
          <div className="flex items-center gap-2">
            <a href="/escalas/gerar" className="text-xs px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50">
              Assistente em etapas
            </a>
            <a href="/api/reports/monthly" className="text-xs px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50">
              Exportar CSV mensal
            </a>
          </div>
        </div>
        <form action={handleGenerate} className="flex flex-wrap items-end gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Data Inicial (Segunda-feira)
            </label>
            <input
              type="date"
              name="startDate"
              defaultValue={defaultStart}
              required
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
          </div>

          <div className="flex-1 min-w-[200px]">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Titulo / Identificacao
            </label>
            <input
              type="text"
              name="title"
              placeholder="Ex: Escala Semana 01 - Dezembro"
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            className="bg-indigo-600 text-white px-5 py-2 rounded-lg text-sm font-semibold hover:bg-indigo-700"
          >
            Gerar com Otimizador
          </button>
        </form>
      </div>

      {searchParams.error && (
        <div className="bg-rose-50 border border-rose-300 rounded-xl p-4 text-sm text-rose-800 print:hidden">
          <strong>Falha ao gerar escala:</strong> {searchParams.error}
        </div>
      )}

      {searchParams.success === 'generated' && (
        <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-4 text-sm text-emerald-800 print:hidden">
          <strong>Sucesso:</strong> Escala gerada automaticamente.
        </div>
      )}

      {schedules.length > 0 && (
        <div className="flex flex-wrap gap-2 print:hidden">
          {schedules.map((sc) => (
            <Link
              key={sc.id}
              href={`/escalas?id=${sc.id}`}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                sc.id === currentSchedule?.id
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              {sc.title} ({sc.startDate})
            </Link>
          ))}
        </div>
      )}

      {currentSchedule ? (
        <ScheduleGrid
          schedule={currentSchedule}
          employees={employees}
          shifts={currentSchedule.shifts}
          warnings={warnings}
          versions={currentSchedule.versions}
        />
      ) : (
        <div className="bg-white p-8 rounded-xl border border-slate-200 text-center text-sm text-slate-500">
          Clique em <strong>Gerar com Otimizador</strong> acima para criar a primeira escala.
        </div>
      )}
    </div>
  );
}
