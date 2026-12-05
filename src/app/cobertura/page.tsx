import { BarChart3, TrendingUp, CloudSun, Trash2 } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import {
  createCoverageRequirementAction,
  createDemandForecastAction,
  deleteCoverageRequirementAction,
  deleteDemandForecastAction,
  fetchWeatherDemandAction,
} from '../actions';
import { requireRouteRole } from '@/lib/auth';
import { getActiveStoreId } from '@/lib/store-context';
import { formatDateBR } from '@/lib/date-br';
import { getStoreEntitlements } from '@/lib/plan-guard';
import { PlanUpgradeGate } from '@/components/feedback/PlanUpgradeGate';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FieldLabel, Input, Select } from '@/components/ui/FormControls';
import { EmptyState } from '@/components/feedback/Feedback';
import { FormModalTrigger } from '@/components/ui/Modal';
import { PageGuide } from '@/components/ui/HelpTip';

const DAY_NAMES = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export default async function CoberturaPage() {
  await requireRouteRole('GERENTE');
  const activeStoreId = await getActiveStoreId();
  const entitlements = await getStoreEntitlements(activeStoreId);
  const canUseWeather = entitlements.hasFeature('DEMAND_WEATHER');

  const [templates, requirements, forecasts, skills] = await Promise.all([
    prisma.operatingTemplate.findMany({ where: { storeId: activeStoreId }, orderBy: { name: 'asc' } }),
    prisma.coverageRequirement.findMany({ where: { storeId: activeStoreId }, orderBy: { createdAt: 'desc' }, take: 100 }),
    prisma.demandForecast.findMany({ where: { storeId: activeStoreId }, orderBy: { date: 'desc' }, take: 40 }),
    prisma.skill.findMany({ where: { storeId: activeStoreId }, orderBy: { name: 'asc' } }),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-semibold text-foreground tracking-tight">
            Cobertura operacional e demanda
          </h1>
          <p className="text-sm text-text-secondary mt-0.5">
            Defina a quantidade mínima e desejada de pessoas e habilidades por faixa horária.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <FormModalTrigger
            triggerLabel="Nova faixa de cobertura"
            triggerIcon={<BarChart3 className="w-4 h-4" />}
            title="Nova faixa de cobertura"
            description="Configure requisitos por dia da semana (0–6) ou data específica e habilidades exigidas."
          >
            <form action={createCoverageRequirementAction} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <FieldLabel htmlFor="cov-tpl">Modelo (opcional)</FieldLabel>
                <Select id="cov-tpl" name="templateId">
                  <option value="">Padrão da loja</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <FieldLabel htmlFor="cov-dow">Dia (0–6)</FieldLabel>
                <Input id="cov-dow" name="dayOfWeek" type="number" min={0} max={6} placeholder="0-6" className="tabular-nums" />
              </div>
              <div>
                <FieldLabel htmlFor="cov-date">Data específica</FieldLabel>
                <Input id="cov-date" name="specificDate" type="date" />
              </div>
              <div>
                <FieldLabel htmlFor="cov-start">Início</FieldLabel>
                <Input id="cov-start" name="startTime" type="time" defaultValue="11:00" />
              </div>
              <div>
                <FieldLabel htmlFor="cov-end">Fim</FieldLabel>
                <Input id="cov-end" name="endTime" type="time" defaultValue="22:00" />
              </div>
              <div>
                <FieldLabel htmlFor="cov-min">Mínimo</FieldLabel>
                <Input id="cov-min" name="minStaff" type="number" min={1} defaultValue={2} className="tabular-nums" />
              </div>
              <div>
                <FieldLabel htmlFor="cov-des">Desejado</FieldLabel>
                <Input id="cov-des" name="desiredStaff" type="number" min={1} defaultValue={3} className="tabular-nums" />
              </div>
              <input type="hidden" name="priority" value="1" />

              {skills.length > 0 && (
                <div className="sm:col-span-2">
                  <FieldLabel>Habilidades exigidas nesta faixa</FieldLabel>
                  <div className="flex flex-wrap gap-2">
                    {skills.map((s) => (
                      <label
                        key={s.id}
                        className="inline-flex items-center gap-1.5 text-xs bg-surface-secondary border border-border px-3 py-1.5 rounded-lg cursor-pointer"
                      >
                        <input type="checkbox" name="requiredSkills" value={s.code} />
                        <span>{s.name}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div className="sm:col-span-2 pt-2">
                <Button type="submit" variant="primary" className="w-full">
                  <BarChart3 className="w-4 h-4" />
                  <span>Salvar cobertura</span>
                </Button>
              </div>
            </form>
          </FormModalTrigger>

          <FormModalTrigger
            triggerLabel="Registrar previsão"
            triggerVariant="outline"
            triggerIcon={<TrendingUp className="w-4 h-4" />}
            title="Registrar previsão de demanda"
            description="Registre dias de demanda especial (ex: evento na praça, calor intenso) para referência."
          >
            <form action={createDemandForecastAction} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <FieldLabel htmlFor="dem-date" required>Data</FieldLabel>
                <Input id="dem-date" name="date" type="date" required />
              </div>
              <div>
                <FieldLabel htmlFor="dem-start">Início</FieldLabel>
                <Input id="dem-start" name="startTime" type="time" defaultValue="11:00" />
              </div>
              <div>
                <FieldLabel htmlFor="dem-end">Fim</FieldLabel>
                <Input id="dem-end" name="endTime" type="time" defaultValue="22:00" />
              </div>
              <div>
                <FieldLabel htmlFor="dem-level">Nível</FieldLabel>
                <Select id="dem-level" name="demandLevel">
                  <option value="BAIXA">BAIXA</option>
                  <option value="NORMAL">NORMAL</option>
                  <option value="ALTA">ALTA</option>
                  <option value="EXCEPCIONAL">EXCEPCIONAL</option>
                </Select>
              </div>
              <div>
                <FieldLabel htmlFor="dem-notes">Observações</FieldLabel>
                <Input id="dem-notes" name="notes" placeholder="Ex: Evento na praça" />
              </div>
              <div className="sm:col-span-2 pt-2">
                <Button type="submit" variant="primary" className="w-full">
                  <TrendingUp className="w-4 h-4" />
                  <span>Salvar previsão</span>
                </Button>
              </div>
            </form>
          </FormModalTrigger>
        </div>
      </div>

      <PageGuide
        title="Cobertura e Demanda"
        summary="Defina quantas pessoas precisam estar na loja em cada faixa de horário."
        tips={[
          'Você pode exigir habilidades específicas (ex: Caixa) em horários de pico.',
          'O validador independente desconta os intervalos de almoço/descanso da cobertura ativa automaticamente.',
        ]}
        links={[
          { label: 'Horários e Turnos', href: '/funcionamento' },
          { label: 'Regras', href: '/regras' },
          { label: 'Gerar Escala', href: '/escalas/gerar' },
        ]}
      />

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <CloudSun className="w-4 h-4 text-primary" />
            <div>
              <CardTitle>Previsão de demanda &amp; clima (Open-Meteo)</CardTitle>
              <CardDescription>
                Informe manualmente ou importe a previsão meteorológica dos próximos 7 dias (com fonte e confiança explícitas).
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {canUseWeather ? (
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border border-border bg-surface-secondary/40">
              <p className="text-xs text-text-secondary">
                Importe automaticamente a previsão de temperatura e chuva dos próximos 7 dias via Open-Meteo.
              </p>
              <FormModalTrigger
                triggerLabel="Importar clima (7 dias)"
                triggerVariant="outline"
                triggerSize="sm"
                triggerIcon={<CloudSun className="w-3.5 h-3.5 text-primary" />}
                title="Importar previsão climática (Open-Meteo)"
                description="Informe as coordenadas da loja para buscar a previsão dos próximos 7 dias."
              >
                <form action={fetchWeatherDemandAction} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <FieldLabel htmlFor="w-lat">Latitude</FieldLabel>
                    <Input id="w-lat" name="lat" defaultValue="-22.9056" className="tabular-nums" />
                  </div>
                  <div>
                    <FieldLabel htmlFor="w-lon">Longitude</FieldLabel>
                    <Input id="w-lon" name="lon" defaultValue="-47.0608" className="tabular-nums" />
                  </div>
                  <div className="sm:col-span-2 pt-2">
                    <Button type="submit" variant="primary" className="w-full">
                      <CloudSun className="w-4 h-4" />
                      <span>Importar previsão climática</span>
                    </Button>
                  </div>
                </form>
              </FormModalTrigger>
            </div>
          ) : (
            <PlanUpgradeGate
              requiredPlan="BUSINESS"
              isTrialExpired={entitlements.isTrialExpired}
              featureTitle="Inteligência de demanda climática"
              description="Importe automaticamente previsões de temperatura e chuva para ajustar a demanda da equipe no plano Mogesca Business."
            />
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Faixas de cobertura cadastradas</CardTitle>
            <Badge variant="neutral">{requirements.length}</Badge>
          </CardHeader>
          <CardContent>
            {requirements.length === 0 ? (
              <EmptyState
                title="Nenhuma faixa configurada"
                description="Adicione faixas horárias acima para orientar a geração de escalas."
              />
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                {requirements.map((r) => (
                  <div
                    key={r.id}
                    className="p-3 rounded-xl border border-border bg-surface-secondary/40 flex items-center justify-between gap-2 text-xs tabular-nums"
                  >
                    <div>
                      <p className="font-semibold text-foreground">
                        {r.specificDate || (r.dayOfWeek !== null ? DAY_NAMES[r.dayOfWeek] : 'Todos os dias')} •{' '}
                        {r.startTime}–{r.endTime}
                      </p>
                      <p className="text-text-secondary">
                        Mínimo: {r.minStaff} {r.desiredStaff ? `• Desejado: ${r.desiredStaff}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="primary">Mín. {r.minStaff}</Badge>
                      <form action={deleteCoverageRequirementAction.bind(null, r.id)}>
                        <button type="submit" title="Excluir requisito de cobertura" className="text-danger hover:opacity-75 p-1">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </form>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Demanda prevista</CardTitle>
            <Badge variant="neutral">{forecasts.length}</Badge>
          </CardHeader>
          <CardContent>
            {forecasts.length === 0 ? (
              <EmptyState
                title="Sem previsões registradas"
                description="Registre dias de demanda especial para referência do planejamento."
              />
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                {forecasts.map((f) => (
                  <div
                    key={f.id}
                    className="p-3 rounded-xl border border-border bg-surface-secondary/40 flex items-center justify-between gap-2 text-xs tabular-nums"
                  >
                    <div>
                      <p className="font-semibold text-foreground">
                        {formatDateBR(f.date)} • {f.startTime}–{f.endTime}
                      </p>
                      {f.notes && <p className="text-text-secondary">{f.notes}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={
                          f.demandLevel === 'EXCEPCIONAL' || f.demandLevel === 'ALTA'
                            ? 'warning'
                            : f.demandLevel === 'BAIXA'
                            ? 'neutral'
                            : 'info'
                        }
                      >
                        {f.demandLevel}
                      </Badge>
                      <form action={deleteDemandForecastAction.bind(null, f.id)}>
                        <button type="submit" title="Excluir previsão" className="text-danger hover:opacity-75 p-1">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </form>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
