import { Layers, Copy, ArrowRight, Plus, Trash2 } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { requireRouteRole } from '@/lib/auth';
import { getActiveStoreId } from '@/lib/store-context';
import { getStoreEntitlements } from '@/lib/plan-guard';
import { PlanUpgradeGate } from '@/components/feedback/PlanUpgradeGate';
import {
  createScenarioAction,
  deleteScenarioAction,
  duplicateScenarioAction,
  promoteScenarioAction,
} from '@/app/actions';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FieldLabel, Input, Select } from '@/components/ui/FormControls';
import { EmptyState } from '@/components/feedback/Feedback';
import { FormModalTrigger } from '@/components/ui/Modal';

export const dynamic = 'force-dynamic';

export default async function CenariosPage() {
  await requireRouteRole('SUPERVISORA');
  const activeStoreId = await getActiveStoreId();
  const entitlements = await getStoreEntitlements(activeStoreId);

  if (!entitlements.hasFeature('SCENARIOS')) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl sm:text-[28px] font-bold text-foreground tracking-tight">
          Simulador de cenários
        </h1>
        <PlanUpgradeGate
          requiredPlan="PRO"
          isTrialExpired={entitlements.isTrialExpired}
          featureTitle="Simulação de cenários estratégicos"
          description="Compare regimes 5x2 vs 6x1, picos de demanda e mudanças sazonais antes de publicar. Disponível a partir do Mogesca Pro."
        />
      </div>
    );
  }

  const [scenarios, activeStaff] = await Promise.all([
    prisma.scenario.findMany({
      where: { storeId: activeStoreId },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.employee.count({ where: { storeId: activeStoreId, active: true } }),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold text-foreground tracking-tight">
            Simulador de cenários
          </h1>
          <p className="text-sm text-text-secondary mt-0.5">
            Compare regimes (5x2 vs 6x1), sazonalidade e aumentos de demanda sem alterar escalas publicadas.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="primary">{activeStaff} colaboradores ativos na unidade</Badge>
          <FormModalTrigger
            triggerLabel="Simular novo cenário"
            triggerIcon={<Plus className="w-4 h-4" />}
            title="Simular novo cenário"
            description="Calcule horas planejadas, capacidade de cobertura e potenciais conflitos antes de gerar a escala real."
          >
            <form action={createScenarioAction} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <FieldLabel htmlFor="sc-name" required>Nome do cenário</FieldLabel>
                <Input id="sc-name" name="name" placeholder="Ex: Cenário B — Verão +20% demanda" required />
              </div>
              <div>
                <FieldLabel htmlFor="sc-reg">Regime</FieldLabel>
                <Select id="sc-reg" name="regimeType" defaultValue="5x2">
                  <option value="5x2">5x2</option>
                  <option value="6x1">6x1</option>
                </Select>
              </div>
              <div>
                <FieldLabel htmlFor="sc-season">Sazonalidade</FieldLabel>
                <Select id="sc-season" name="seasonMode" defaultValue="NORMAL">
                  <option value="NORMAL">Normal</option>
                  <option value="VERAO">Verão</option>
                  <option value="INVERNO">Inverno</option>
                </Select>
              </div>
              <div>
                <FieldLabel htmlFor="sc-wh">Jornada semanal (h)</FieldLabel>
                <Input id="sc-wh" name="weeklyHours" type="number" defaultValue={44} className="tabular-nums" />
              </div>
              <div>
                <FieldLabel htmlFor="sc-open">Mín. abertura</FieldLabel>
                <Input id="sc-open" name="minOpeningStaff" type="number" min={1} defaultValue={2} className="tabular-nums" />
              </div>
              <div>
                <FieldLabel htmlFor="sc-close">Mín. fechamento</FieldLabel>
                <Input id="sc-close" name="minClosingStaff" type="number" min={1} defaultValue={3} className="tabular-nums" />
              </div>
              <div>
                <FieldLabel htmlFor="sc-boost">Variação demanda (%)</FieldLabel>
                <Input id="sc-boost" name="demandBoostPct" type="number" defaultValue={0} className="tabular-nums" />
              </div>
              <div className="sm:col-span-2">
                <FieldLabel htmlFor="sc-desc">Observações (opcional)</FieldLabel>
                <Input id="sc-desc" name="description" placeholder="Ex: Feriado prolongado ou férias de 1 colaborador" />
              </div>
              <div className="sm:col-span-2 pt-2">
                <Button type="submit" variant="primary" className="w-full">
                  <Plus className="w-4 h-4" />
                  <span>Simular cenário</span>
                </Button>
              </div>
            </form>
          </FormModalTrigger>
        </div>
      </div>

      <Card className="overflow-hidden">
        <CardHeader>
          <div>
            <CardTitle>Comparação lado a lado</CardTitle>
            <CardDescription>Duplique cenários ou promova o melhor planejamento para o gerador</CardDescription>
          </div>
          <Badge variant="neutral">{scenarios.length} cenário(s)</Badge>
        </CardHeader>
        {scenarios.length === 0 ? (
          <CardContent>
            <EmptyState
              icon={<Layers className="w-5 h-5" />}
              title="Nenhum cenário simulado"
              description="Crie cenários acima para comparar 5x2 vs 6x1, picos de verão ou redução de inverno."
            />
          </CardContent>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-surface-secondary text-text-secondary text-xs border-b border-border">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold">Cenário</th>
                  <th className="px-4 py-3 text-left font-semibold">Regime / Modo</th>
                  <th className="px-4 py-3 text-left font-semibold">Horas/sem</th>
                  <th className="px-4 py-3 text-left font-semibold">Cobertura</th>
                  <th className="px-4 py-3 text-left font-semibold">Conflitos</th>
                  <th className="px-4 py-3 text-right font-semibold">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border tabular-nums">
                {scenarios.map((sc) => (
                  <tr key={sc.id} className="hover:bg-surface-secondary/40">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-foreground">{sc.name}</p>
                      {sc.description && (
                        <p className="text-xs text-text-secondary">{sc.description}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <Badge variant="primary">{sc.regimeType}</Badge>{' '}
                      <Badge variant="neutral">{sc.seasonMode}</Badge>
                    </td>
                    <td className="px-4 py-3 font-medium">{sc.plannedHours}h</td>
                    <td className="px-4 py-3">
                      <Badge variant={sc.coverageScore >= 95 ? 'success' : 'warning'}>
                        {sc.coverageScore}%
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={sc.conflictsCount === 0 ? 'success' : 'danger'}>
                        {sc.conflictsCount} conflito(s)
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-2">
                        <form action={duplicateScenarioAction.bind(null, sc.id)}>
                          <Button type="submit" variant="outline" size="sm">
                            <Copy className="w-3.5 h-3.5" />
                            <span>Duplicar</span>
                          </Button>
                        </form>
                        <form action={promoteScenarioAction.bind(null, sc.id)}>
                          <Button type="submit" variant="primary" size="sm">
                            <span>Aplicar e gerar</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </Button>
                        </form>
                        <form action={deleteScenarioAction.bind(null, sc.id)}>
                          <Button type="submit" variant="outline" size="sm" title="Excluir cenário" className="text-danger border-danger/30 hover:bg-danger/10">
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
