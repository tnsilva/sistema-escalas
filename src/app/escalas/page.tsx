import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Sparkles, Download, CalendarDays, SlidersHorizontal } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { validateScheduleShifts } from '@/lib/validator';
import ScheduleGrid from '@/components/ScheduleGrid';
import { generateScheduleAction } from '../actions';
import { requireRouteRole } from '@/lib/auth';
import { getActiveStoreId } from '@/lib/store-context';
import { getStoreEntitlements } from '@/lib/plan-guard';
import { PlanUpgradeGate } from '@/components/feedback/PlanUpgradeGate';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { FieldLabel, Input, Select } from '@/components/ui/FormControls';
import { AlertBanner, EmptyState } from '@/components/feedback/Feedback';

export default async function EscalasPage({
  searchParams,
}: {
  searchParams: { id?: string; error?: string; success?: string };
}) {
  await requireRouteRole('SUPERVISORA');
  const activeStoreId = await getActiveStoreId();
  const entitlements = await getStoreEntitlements(activeStoreId);
  const canAutoGenerate = entitlements.hasFeature('AUTO_GENERATOR');

  const [schedules, employees, config, defaultConfig, coverageRequirements, laborParams] = await Promise.all([
    prisma.schedule.findMany({ where: { storeId: activeStoreId }, orderBy: { createdAt: 'desc' } }),
    prisma.employee.findMany({ where: { active: true, storeId: activeStoreId }, orderBy: { createdAt: 'asc' } }),
    prisma.storeConfig.findUnique({ where: { storeId: activeStoreId } }),
    prisma.storeConfig.findUnique({ where: { id: 'default' } }),
    prisma.coverageRequirement.findMany({ where: { active: true, storeId: activeStoreId } }),
    prisma.laborRuleParameter.findMany({ where: { storeId: activeStoreId, active: true } }),
  ]);
  const effectiveConfig = config || defaultConfig;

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
    currentSchedule && effectiveConfig
      ? validateScheduleShifts(
          currentSchedule.shifts,
          employees,
          effectiveConfig,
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
      redirect(`/escalas?error=${encodeURIComponent(res.conflicts.join(' | '))}`);
    }

    redirect(`/escalas?id=${res.scheduleId}&success=generated`);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-semibold text-foreground tracking-tight">
            Escalas
          </h1>
          <p className="text-sm text-text-secondary mt-0.5">
            Planejamento semanal, ajustes manuais, comparação de versões e publicação.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/escalas/gerar"
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-border bg-surface hover:bg-surface-secondary text-xs font-medium text-foreground transition-colors"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-text-secondary" />
            <span>Assistente em etapas</span>
          </Link>
          <a
            href="/api/reports/monthly"
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-border bg-surface hover:bg-surface-secondary text-xs font-medium text-foreground transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-text-secondary" />
            <span>Exportar CSV mensal</span>
          </a>
        </div>
      </div>

      {/* Quick Generator Card (Pro+) */}
      {canAutoGenerate ? (
        <Card className="print:hidden">
          <CardHeader>
            <div>
              <CardTitle>Gerar nova escala automática</CardTitle>
              <CardDescription>
                Escolha a data inicial e o horizonte (semanal, quinzenal ou mensal) respeitando cobertura e regras ativas.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <form action={handleGenerate} className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
              <div className="md:col-span-3">
                <FieldLabel htmlFor="quick-start-date" required>
                  Data inicial
                </FieldLabel>
                <Input
                  id="quick-start-date"
                  type="date"
                  name="startDate"
                  defaultValue={defaultStart}
                  required
                />
              </div>

              <div className="md:col-span-2">
                <FieldLabel htmlFor="quick-days">Horizonte</FieldLabel>
                <Select id="quick-days" name="numDays" defaultValue="7">
                  <option value="7">Semanal (7 dias)</option>
                  <option value="14">Quinzenal (14 dias)</option>
                  <option value="30">Mensal (30 dias)</option>
                </Select>
              </div>

              <div className="md:col-span-4">
                <FieldLabel htmlFor="quick-title">Título / Identificação</FieldLabel>
                <Input
                  id="quick-title"
                  type="text"
                  name="title"
                  placeholder="Ex: Escala Janeiro 2027"
                />
              </div>

              <div className="md:col-span-3">
                <Button type="submit" variant="primary" className="w-full">
                  <Sparkles className="w-4 h-4" />
                  <span>Gerar automaticamente</span>
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : (
        <div className="print:hidden">
          <PlanUpgradeGate
            requiredPlan="PRO"
            isTrialExpired={entitlements.isTrialExpired}
            featureTitle="Geração automática com motor de otimização"
            description="No plano Start você pode visualizar, editar e exportar suas escalas manualmente. Faça upgrade para o Mogesca Pro para gerar escalas automáticas com otimização."
          />
        </div>
      )}

      {searchParams.error && (
        <AlertBanner
          variant="danger"
          title="Não foi possível montar uma escala válida"
          description={searchParams.error}
          className="print:hidden"
        />
      )}

      {searchParams.success === 'generated' && (
        <AlertBanner
          variant="success"
          title="Escala gerada com sucesso"
          description="Revise os turnos, verifique os alertas e publique quando estiver tudo em conformidade."
          className="print:hidden"
        />
      )}

      {schedules.length > 0 && (
        <div className="flex flex-wrap gap-2 print:hidden">
          {schedules.map((sc) => {
            const isActive = sc.id === currentSchedule?.id;
            return (
              <Link
                key={sc.id}
                href={`/escalas?id=${sc.id}`}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors tabular-nums ${
                  isActive
                    ? 'bg-primary text-primary-foreground border-primary shadow-soft'
                    : 'bg-surface text-text-secondary border-border hover:bg-surface-secondary hover:text-foreground'
                }`}
              >
                {sc.title} ({sc.startDate})
              </Link>
            );
          })}
        </div>
      )}

      {currentSchedule ? (
        <ScheduleGrid
          schedule={currentSchedule}
          employees={employees}
          shifts={currentSchedule.shifts}
          warnings={warnings}
          versions={currentSchedule.versions}
          config={effectiveConfig || undefined}
          coverageRequirements={coverageRequirements}
          laborParams={laborParams}
        />
      ) : (
        <EmptyState
          icon={<CalendarDays className="w-5 h-5" />}
          title="Nenhuma escala selecionada"
          description="Clique em Gerar automaticamente acima ou utilize o assistente em etapas para criar sua primeira escala."
        />
      )}
    </div>
  );
}
