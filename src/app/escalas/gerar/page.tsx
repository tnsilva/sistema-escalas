import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Check, Sparkles, ArrowLeft, ArrowRight, ShieldCheck, Users, BarChart3 } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { generateScheduleAction } from '@/app/actions';
import { requireRouteRole } from '@/lib/auth';
import { getActiveStoreId } from '@/lib/store-context';
import { getStoreEntitlements } from '@/lib/plan-guard';
import { PlanUpgradeGate } from '@/components/feedback/PlanUpgradeGate';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FieldLabel, Input } from '@/components/ui/FormControls';
import { EmployeeAvatar } from '@/components/ui/EmployeeAvatar';
import { AlertBanner } from '@/components/feedback/Feedback';

const STEPS = [
  'Período',
  'Equipe',
  'Operação da loja',
  'Jornada e regime',
  'Regras e prioridades',
  'Cobertura',
  'Revisão',
  'Gerar escala',
  'Publicação',
];

export default async function GerarEscalaWizardPage({
  searchParams,
}: {
  searchParams: { step?: string; startDate?: string; title?: string; error?: string };
}) {
  await requireRouteRole('SUPERVISORA');
  const activeStoreId = await getActiveStoreId();
  const entitlements = await getStoreEntitlements(activeStoreId);

  if (!entitlements.hasFeature('AUTO_GENERATOR')) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl sm:text-[28px] font-bold text-foreground tracking-tight">
          Gerador inteligente de escalas
        </h1>
        <PlanUpgradeGate
          requiredPlan="PRO"
          isTrialExpired={entitlements.isTrialExpired}
          featureTitle="Assistente de geração automática"
          description="O gerador automático em etapas com motor de otimização está disponível a partir do plano Mogesca Pro."
        />
      </div>
    );
  }

  const step = Math.min(9, Math.max(1, Number(searchParams.step || '1')));

  const [employees, config, rules, coverage, operatingHours] = await Promise.all([
    prisma.employee.findMany({ where: { storeId: activeStoreId, active: true }, orderBy: { name: 'asc' } }),
    prisma.storeConfig.findFirst({ where: { storeId: activeStoreId } }),
    prisma.scheduleRule.findMany({ where: { storeId: activeStoreId, active: true }, orderBy: { priority: 'asc' } }),
    prisma.coverageRequirement.findMany({ where: { storeId: activeStoreId, active: true }, orderBy: { priority: 'asc' } }),
    prisma.operatingHour.findMany({ where: { storeId: activeStoreId }, orderBy: { dayOfWeek: 'asc' } }),
  ]);

  const nextMonday = new Date();
  nextMonday.setDate(nextMonday.getDate() + ((1 + 7 - nextMonday.getDay()) % 7 || 7));
  const defaultStart = searchParams.startDate || nextMonday.toISOString().split('T')[0];
  const defaultTitle = searchParams.title || `Escala ${defaultStart}`;

  async function handleGenerate(formData: FormData) {
    'use server';
    const res = await generateScheduleAction(formData);
    if (!res.success) {
      redirect(
        `/escalas/gerar?step=7&startDate=${formData.get('startDate')}&title=${encodeURIComponent(
          String(formData.get('title') || '')
        )}&error=${encodeURIComponent(res.conflicts.join(' | '))}`
      );
    }

    redirect(`/escalas?id=${res.scheduleId}&success=generated`);
  }

  const stepHref = (targetStep: number) =>
    `/escalas/gerar?step=${targetStep}&startDate=${defaultStart}&title=${encodeURIComponent(
      defaultTitle
    )}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-semibold text-foreground tracking-tight">
            Gerador inteligente de escalas
          </h1>
          <p className="text-sm text-text-secondary mt-0.5">
            Etapa {step} de {STEPS.length}: {STEPS[step - 1]}
          </p>
        </div>
        <Link
          href="/escalas"
          className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-border bg-surface hover:bg-surface-secondary text-xs font-medium text-foreground"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Voltar para escalas</span>
        </Link>
      </div>

      {/* Stepper */}
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap gap-2">
            {STEPS.map((label, idx) => {
              const num = idx + 1;
              const isCurrent = num === step;
              const isDone = num < step;
              return (
                <Link
                  key={label}
                  href={stepHref(num)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    isCurrent
                      ? 'bg-primary text-primary-foreground border-primary shadow-soft'
                      : isDone
                      ? 'bg-success-bg text-success border-success/25'
                      : 'bg-surface text-text-secondary border-border hover:bg-surface-secondary'
                  }`}
                >
                  {isDone ? <Check className="w-3.5 h-3.5" /> : <span>{num}.</span>}
                  <span>{label}</span>
                </Link>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {searchParams.error && (
        <AlertBanner
          variant="danger"
          title="Não foi possível montar uma escala válida"
          description={searchParams.error}
        />
      )}

      {/* Step Content */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>
              Etapa {step}: {STEPS[step - 1]}
            </CardTitle>
            <CardDescription>
              Revise os parâmetros carregados da configuração da loja antes de gerar o rascunho.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          {(step === 1 || step === 7 || step === 8 || step === 9) && (
            <form action={handleGenerate} className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <FieldLabel htmlFor="wiz-start" required>
                  Data inicial (Segunda-feira)
                </FieldLabel>
                <Input
                  id="wiz-start"
                  name="startDate"
                  type="date"
                  defaultValue={defaultStart}
                  required
                />
              </div>
              <div className="md:col-span-2">
                <FieldLabel htmlFor="wiz-title">Título da escala</FieldLabel>
                <Input id="wiz-title" name="title" defaultValue={defaultTitle} />
              </div>

              {step >= 7 && (
                <div className="md:col-span-3 pt-2 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-text-secondary">
                    A escala gerada será salva como <strong>rascunho</strong> para sua revisão e aprovação.
                  </p>
                  <Button type="submit" variant="primary">
                    <Sparkles className="w-4 h-4" />
                    <span>Gerar escala agora</span>
                  </Button>
                </div>
              )}
            </form>
          )}

          {step === 2 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-text-secondary flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-primary" />
                  {employees.length} colaborador(es) ativo(s)
                </span>
                <Link href="/colaboradores" className="text-xs font-medium text-primary hover:underline">
                  Gerenciar equipe
                </Link>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {employees.map((e) => (
                  <div
                    key={e.id}
                    className="p-3 rounded-xl border border-border bg-surface-secondary/40 flex items-center gap-3"
                  >
                    <EmployeeAvatar name={e.name} size="sm" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground truncate">{e.name}</p>
                      <p className="text-[11px] text-text-secondary tabular-nums">
                        {e.role} • {e.weeklyHoursTarget}h/sem
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {step === 3 && config && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-xl border border-border bg-surface-secondary/40">
                <p className="text-xs text-text-muted">Sazonalidade</p>
                <p className="text-base font-semibold text-foreground mt-1">{config.seasonMode}</p>
              </div>
              <div className="p-3.5 rounded-xl border border-border bg-surface-secondary/40">
                <p className="text-xs text-text-muted">Mínimo na abertura</p>
                <p className="text-base font-semibold text-foreground tabular-nums mt-1">
                  {config.minOpeningStaff} pessoa(s)
                </p>
              </div>
              <div className="p-3.5 rounded-xl border border-border bg-surface-secondary/40">
                <p className="text-xs text-text-muted">Mínimo no fechamento</p>
                <p className="text-base font-semibold text-foreground tabular-nums mt-1">
                  {config.minClosingStaff} pessoa(s)
                </p>
              </div>
              <div className="p-3.5 rounded-xl border border-border bg-surface-secondary/40">
                <p className="text-xs text-text-muted">Dias configurados</p>
                <p className="text-base font-semibold text-foreground tabular-nums mt-1">
                  {operatingHours.filter((o) => !o.isClosed).length} dias abertos
                </p>
              </div>
            </div>
          )}

          {step === 4 && config && (
            <div className="space-y-3 text-sm text-text-secondary">
              <div className="p-4 rounded-xl border border-border bg-surface-secondary/40 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-foreground">
                    Regime padrão: {config.regimeType} ({config.defaultWeeklyHours}h semanais)
                  </p>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Máximo diário: {config.maxDailyHours}h • Descanso mínimo: {config.minRestHours}h • Máximo consecutivo: {config.maxConsecutiveDays} dias
                  </p>
                </div>
                <Link href="/jornadas" className="text-xs font-medium text-primary hover:underline">
                  Ajustar jornadas
                </Link>
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-text-secondary flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-primary" />
                  {rules.length} regra(s) ativa(s)
                </span>
                <Link href="/regras" className="text-xs font-medium text-primary hover:underline">
                  Gerenciar regras
                </Link>
              </div>
              <div className="space-y-2">
                {rules.map((r) => (
                  <div
                    key={r.id}
                    className="p-3 rounded-xl border border-border bg-surface-secondary/40 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <p className="text-xs font-semibold text-foreground">{r.title}</p>
                      <p className="text-[11px] text-text-secondary">{r.description}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={r.isHardRule ? 'danger' : 'info'}>
                        {r.isHardRule ? 'Regra obrigatória' : 'Preferência'}
                      </Badge>
                      <Badge variant="neutral">Prioridade {r.priority}</Badge>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {step === 6 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-text-secondary flex items-center gap-1.5">
                  <BarChart3 className="w-4 h-4 text-primary" />
                  {coverage.length} faixa(s) de cobertura configurada(s)
                </span>
                <Link href="/cobertura" className="text-xs font-medium text-primary hover:underline">
                  Editar cobertura
                </Link>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {coverage.map((c) => (
                  <div
                    key={c.id}
                    className="p-3 rounded-xl border border-border bg-surface-secondary/40 flex items-center justify-between text-xs tabular-nums"
                  >
                    <span className="font-medium text-foreground">
                      {c.specificDate || `Dia ${c.dayOfWeek}`} • {c.startTime}–{c.endTime}
                    </span>
                    <Badge variant="primary">Mín. {c.minStaff}</Badge>
                  </div>
                ))}
              </div>
            </div>
          )}

          {step === 8 && (
            <AlertBanner
              variant="info"
              title="Revisão antes da publicação"
              description="Após gerar o rascunho, você poderá ajustar turnos manualmente, comparar versões e validar conflitos antes de publicar."
            />
          )}

          {step === 9 && (
            <AlertBanner
              variant="warning"
              title="Regra de publicação segura"
              description="A publicação é bloqueada automaticamente caso exista qualquer violação de regra obrigatória."
            />
          )}

          {/* Step navigation footer */}
          <div className="pt-4 border-t border-border flex items-center justify-between">
            {step > 1 ? (
              <Link
                href={stepHref(step - 1)}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-border bg-surface hover:bg-surface-secondary text-xs font-medium text-foreground"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Etapa anterior</span>
              </Link>
            ) : (
              <span />
            )}

            {step < 9 && (
              <Link
                href={stepHref(step + 1)}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-primary hover:bg-primary-hover text-primary-foreground text-xs font-medium"
              >
                <span>Próxima etapa</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
