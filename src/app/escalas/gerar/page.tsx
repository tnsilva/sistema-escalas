import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { generateScheduleAction } from '@/app/actions';
import { requireRouteRole } from '@/lib/auth';

const STEPS = [
  'Periodo',
  'Equipe',
  'Modelo operacional',
  'Jornada',
  'Regras',
  'Cobertura',
  'Otimizacao',
  'Revisao',
  'Publicacao',
];

export default async function GerarEscalaWizardPage({
  searchParams,
}: {
  searchParams: { step?: string; startDate?: string; title?: string };
}) {
  await requireRouteRole('SUPERVISORA');

  const step = Math.min(9, Math.max(1, Number(searchParams.step || '1')));

  const [employees, config, rules, coverage] = await Promise.all([
    prisma.employee.findMany({ where: { active: true }, orderBy: { name: 'asc' } }),
    prisma.storeConfig.findUnique({ where: { id: 'default' } }),
    prisma.scheduleRule.findMany({ where: { active: true }, orderBy: { priority: 'asc' } }),
    prisma.coverageRequirement.findMany({ where: { active: true }, orderBy: { priority: 'asc' } }),
  ]);

  const nextMonday = new Date();
  nextMonday.setDate(nextMonday.getDate() + ((1 + 7 - nextMonday.getDay()) % 7 || 7));
  const defaultStart = searchParams.startDate || nextMonday.toISOString().split('T')[0];
  const defaultTitle = searchParams.title || `Escala ${defaultStart}`;

  async function handleGenerate(formData: FormData) {
    'use server';
    const res = await generateScheduleAction(formData);
    if (!res.success) {
      redirect(`/escalas/gerar?step=8&startDate=${formData.get('startDate')}&title=${formData.get('title')}`);
    }

    redirect(`/escalas?id=${res.scheduleId}&success=generated`);
  }

  return (
    <div className="space-y-6">
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <h1 className="text-xl font-bold">Assistente de Geracao de Escala</h1>
        <p className="text-sm text-slate-600 mt-1">Etapa {step} de 9: {STEPS[step - 1]}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {STEPS.map((label, idx) => (
            <a
              key={label}
              href={`/escalas/gerar?step=${idx + 1}&startDate=${defaultStart}&title=${encodeURIComponent(defaultTitle)}`}
              className={`px-2.5 py-1 rounded text-xs border ${idx + 1 === step ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-700 border-slate-300'}`}
            >
              {idx + 1}. {label}
            </a>
          ))}
        </div>
      </div>

      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
        {(step === 1 || step === 7 || step === 8 || step === 9) && (
          <form action={handleGenerate} className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Data inicial</label>
              <input name="startDate" type="date" defaultValue={defaultStart} className="border rounded-lg px-3 py-2 text-sm w-full" required />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold mb-1">Titulo</label>
              <input name="title" defaultValue={defaultTitle} className="border rounded-lg px-3 py-2 text-sm w-full" />
            </div>
            {step >= 7 && (
              <button type="submit" className="md:col-span-3 bg-indigo-600 text-white rounded-lg px-4 py-2 text-sm font-semibold">
                Executar motor de otimizacao
              </button>
            )}
          </form>
        )}

        {step === 2 && (
          <div>
            <h2 className="font-semibold mb-2">Equipe ativa selecionada</h2>
            <ul className="text-sm space-y-1">
              {employees.map((e) => (
                <li key={e.id} className="border border-slate-200 rounded p-2">
                  {e.name} • {e.role} • {e.weeklyHoursTarget}h
                </li>
              ))}
            </ul>
          </div>
        )}

        {step === 3 && config && (
          <div className="text-sm space-y-1">
            <p><strong>Modo:</strong> {config.seasonMode}</p>
            <p><strong>Regime:</strong> {config.regimeType}</p>
            <p><strong>Abertura minima:</strong> {config.minOpeningStaff}</p>
            <p><strong>Fechamento minimo:</strong> {config.minClosingStaff}</p>
          </div>
        )}

        {step === 4 && (
          <p className="text-sm text-slate-700">As jornadas e contratos ativos sao carregados diretamente do banco e aplicados no payload do motor.</p>
        )}

        {step === 5 && (
          <div>
            <h2 className="font-semibold mb-2">Regras ativas</h2>
            <ul className="text-sm space-y-1">
              {rules.map((r) => (
                <li key={r.id} className="border border-slate-200 rounded p-2">
                  {r.title} • {r.isHardRule ? 'Obrigatoria' : 'Preferencial'} • prioridade {r.priority}
                </li>
              ))}
            </ul>
          </div>
        )}

        {step === 6 && (
          <div>
            <h2 className="font-semibold mb-2">Cobertura configurada</h2>
            <ul className="text-sm space-y-1">
              {coverage.map((c) => (
                <li key={c.id} className="border border-slate-200 rounded p-2">
                  {(c.specificDate || `Dia ${c.dayOfWeek}`)} • {c.startTime}-{c.endTime} • minimo {c.minStaff}
                </li>
              ))}
            </ul>
          </div>
        )}

        {step === 8 && (
          <p className="text-sm text-slate-700">Apos executar o otimizador, revise a grade em Escalas e valide alertas antes de publicar.</p>
        )}

        {step === 9 && (
          <p className="text-sm text-slate-700">A publicacao sera bloqueada automaticamente se houver violacoes obrigatorias.</p>
        )}
      </div>
    </div>
  );
}
