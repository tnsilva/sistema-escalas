import Link from 'next/link';
import { ShieldCheck, Scale, Sliders, Store, Trash2 } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import {
  applyRulePresetAction,
  createRuleAction,
  deleteScheduleRuleAction,
  saveLaborRuleParamAction,
  toggleScheduleRuleAction,
  updateStoreConfigAction,
} from '../actions';
import { requireRouteRole } from '@/lib/auth';
import { getActiveStoreId } from '@/lib/store-context';
import { RULE_PRESETS, formatLaborParamDisplay } from '@/lib/rule-presets';
import { EmptyState } from '@/components/feedback/Feedback';
import { PageGuide } from '@/components/ui/HelpTip';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FieldLabel, Input, Select, Textarea } from '@/components/ui/FormControls';
import { FormModalTrigger } from '@/components/ui/Modal';

export default async function RegrasPage() {
  await requireRouteRole('GERENTE');
  const storeId = await getActiveStoreId();

  const [config, hours, rules, laborParams] = await Promise.all([
    prisma.storeConfig.findFirst({ where: { storeId } }),
    prisma.operatingHour.findMany({ where: { storeId }, orderBy: { dayOfWeek: 'asc' } }),
    prisma.scheduleRule.findMany({ where: { storeId }, orderBy: { createdAt: 'asc' } }),
    prisma.laborRuleParameter.findMany({ where: { storeId }, orderBy: { code: 'asc' } }),
  ]);

  if (!config) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-semibold text-foreground tracking-tight">
            Central de regras e parâmetros
          </h1>
          <p className="text-sm text-text-secondary mt-0.5">
            Para configurar as regras de escala, cadastre primeiro sua loja ou unidade.
          </p>
        </div>
        <Card>
          <CardContent className="p-6">
            <EmptyState
              icon={<Store className="w-5 h-5" />}
              title="Nenhuma loja configurada ainda"
              description="Crie sua primeira loja em Unidades para liberar os modelos de jornada (5×2, 6×1, EC 141/2026) e regras personalizadas."
              action={
                <Link href="/unidades">
                  <Button variant="primary" size="sm">
                    Cadastrar minha primeira loja
                  </Button>
                </Link>
              }
            />
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-[28px] font-semibold text-foreground tracking-tight">
          Central de regras e parâmetros
        </h1>
        <p className="text-sm text-text-secondary mt-0.5">
          Defina regras obrigatórias, modelos legais (CLT / EC 141/2026) e parâmetros personalizados por escala.
        </p>
      </div>

      <PageGuide
        title="Central de Regras"
        summary="Escolha um modelo pronto (5×2, 6×1, EC 141/2026, Portaria MTE) e personalize cada limite."
        tips={[
          'Regras fixas (jornada semanal, DSR, intervalo intrajornada, regra dominical) não podem ser excluídas, mas podem ser totalmente personalizadas conforme sua convenção coletiva.',
          'Ao aplicar um modelo pronto, os parâmetros são atualizados automaticamente para o motor de geração e para o validador.',
          'Desmarque "Exigir 2 folgas seguidas no 5×2" para permitir folgas alternadas na semana.',
        ]}
        links={[
          { label: 'Horários e Turnos', href: '/funcionamento' },
          { label: 'Cobertura Mínima', href: '/cobertura' },
          { label: 'Gerar Escala', href: '/escalas' },
        ]}
      />

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-primary" />
            <div>
              <CardTitle>Modelos de Escala &amp; Legislação (CLT / EC 141/2026)</CardTitle>
              <CardDescription>
                Aplique um modelo pronto (5×2, 6×1, transição 44h → 42h → 40h, acordo coletivo ou parcial) e personalize os detalhes abaixo conforme sua operação.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {RULE_PRESETS.map((preset) => (
              <div
                key={preset.code}
                className="p-4 rounded-xl border border-border bg-surface-secondary/40 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-foreground">{preset.title}</span>
                    <Badge variant="info">{preset.badge}</Badge>
                  </div>
                  <p className="text-[11px] font-medium text-primary">{preset.legalBasis}</p>
                  <p className="text-xs text-text-secondary leading-relaxed">{preset.description}</p>
                  <div className="flex flex-wrap gap-1.5 pt-1 text-[11px] text-text-muted tabular-nums">
                    <span>{preset.defaultWeeklyHours}h/sem</span>
                    <span>• Máx {preset.maxDailyHours}h/dia</span>
                    <span>• DSR {preset.dsrHours}h</span>
                    <span>• Intervalo {preset.intradayBreakMinutes}m</span>
                    <span>• {preset.consecutiveDaysOff ? 'Folgas consecutivas' : 'Folgas alternadas'}</span>
                  </div>
                </div>
                <form action={applyRulePresetAction}>
                  <input type="hidden" name="presetCode" value={preset.code} />
                  <Button type="submit" variant="secondary" size="sm" className="w-full">
                    Aplicar modelo
                  </Button>
                </form>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-primary" />
            <div>
              <CardTitle>Parâmetros trabalhistas personalizáveis</CardTitle>
              <CardDescription>
                Ajuste limites específicos de jornada, DSR, intervalo intrajornada e domingos consecutivos para esta unidade.
              </CardDescription>
            </div>
          </div>
          <FormModalTrigger
            triggerLabel="Personalizar parâmetro"
            triggerSize="sm"
            triggerIcon={<Sliders className="w-3.5 h-3.5" />}
            title="Personalizar parâmetro trabalhista"
            description="Ajuste regras fixas da unidade conforme sua convenção coletiva ou operação."
          >
            <form action={saveLaborRuleParamAction} className="space-y-3">
              <div>
                <FieldLabel htmlFor="param-code">Parâmetro</FieldLabel>
                <Select id="param-code" name="code" defaultValue="MAX_WEEKLY_HOURS">
                  <option value="MAX_WEEKLY_HOURS">Carga semanal máxima (h)</option>
                  <option value="MAX_DAILY_HOURS">Carga diária máxima (h — ex: 7.2, 6.8, 8)</option>
                  <option value="MIN_REST_HOURS">Descanso interjornada (h)</option>
                  <option value="MIN_DSR_HOURS">DSR mínimo (24h ou 48h)</option>
                  <option value="INTRADAY_BREAK_MIN">Intervalo intrajornada &gt;6h (min)</option>
                  <option value="MAX_CONSECUTIVE_DAYS">Máx. dias consecutivos trabalhados</option>
                  <option value="MAX_CONSECUTIVE_SUNDAYS">Máx. domingos seguidos (geral)</option>
                  <option value="FEMALE_SUNDAY_ALTERNATION">Domingo sim/não mulheres (1=sim, 0=não)</option>
                  <option value="ALLOW_ACCUMULATED_DAYS_OFF">Acúmulo de folgas fora da base (1=sim, 0=não)</option>
                  <option value="MAX_AWAY_CYCLE_DAYS">Ciclo máx. fora da base (dias)</option>
                  <option value="MAX_NIGHT_SHIFTS_PER_WEEK">Máx. fechamentos/semana</option>
                </Select>
              </div>
              <div>
                <FieldLabel htmlFor="param-value" required>Valor</FieldLabel>
                <Input id="param-value" name="value" type="number" step="0.5" placeholder="Ex: 40" required className="tabular-nums" />
              </div>
              <div>
                <FieldLabel htmlFor="param-desc">Observação / CCT</FieldLabel>
                <Input id="param-desc" name="description" placeholder="Ex: Acordo coletivo 2026" />
              </div>
              <Button type="submit" variant="primary" className="w-full">
                Salvar parâmetro
              </Button>
            </form>
          </FormModalTrigger>
        </CardHeader>
        <CardContent className="space-y-4">

          {laborParams.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {laborParams.map((lp) => {
                const display = formatLaborParamDisplay(lp.code, lp.value);
                return (
                  <div key={lp.id} className="p-3 rounded-xl border border-border bg-surface-secondary/30 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-semibold text-foreground">{display.title}</p>
                      <p className="text-text-secondary">{lp.description || 'Regra personalizada da unidade'}</p>
                    </div>
                    <Badge variant="primary" className="tabular-nums shrink-0">{display.valueLabel}</Badge>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Parâmetros gerais da loja</CardTitle>
            <CardDescription>
              Configurações de regime, carga horária semanal, sazonalidade e regras de abertura/fechamento.
            </CardDescription>
          </div>
          <FormModalTrigger
            triggerLabel="Editar parâmetros da loja"
            triggerVariant="outline"
            triggerSize="sm"
            title="Parâmetros gerais da loja"
            description="Edite regime, carga semanal, mínimos de abertura/fechamento e regras operacionais."
          >
            <form action={updateStoreConfigAction} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <FieldLabel htmlFor="cfg-store">Nome da loja</FieldLabel>
                <Input id="cfg-store" name="storeName" defaultValue={config.storeName} />
              </div>

              <div>
                <FieldLabel htmlFor="cfg-regime">Regime de escala</FieldLabel>
                <Select id="cfg-regime" name="regimeType" defaultValue={config.regimeType}>
                  <option value="5x2">5x2 (2 folgas na semana)</option>
                  <option value="6x1">6x1 (1 folga na semana)</option>
                </Select>
              </div>

              <div>
                <FieldLabel htmlFor="cfg-hours">Carga horária semanal (h)</FieldLabel>
                <Input
                  id="cfg-hours"
                  name="defaultWeeklyHours"
                  type="number"
                  defaultValue={config.defaultWeeklyHours}
                  className="tabular-nums"
                />
              </div>

              <div>
                <FieldLabel htmlFor="cfg-season">Modelo sazonal</FieldLabel>
                <Select id="cfg-season" name="seasonMode" defaultValue={config.seasonMode}>
                  <option value="NORMAL">Operação Normal</option>
                  <option value="VERAO">Verão / Alta Temporada</option>
                  <option value="INVERNO">Inverno / Movimento Reduzido</option>
                </Select>
              </div>

              <div>
                <FieldLabel htmlFor="cfg-open">Mínimo na abertura</FieldLabel>
                <Input
                  id="cfg-open"
                  name="minOpeningStaff"
                  type="number"
                  min={1}
                  defaultValue={config.minOpeningStaff}
                  className="tabular-nums"
                />
              </div>

              <div>
                <FieldLabel htmlFor="cfg-close">Mínimo no fechamento</FieldLabel>
                <Input
                  id="cfg-close"
                  name="minClosingStaff"
                  type="number"
                  min={1}
                  defaultValue={config.minClosingStaff}
                  className="tabular-nums"
                />
              </div>

              <div className="sm:col-span-2 space-y-2.5 pt-2">
                <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    name="consecutiveDaysOff"
                    defaultChecked={config.consecutiveDaysOff}
                  />
                  <span>Exigir 2 folgas seguidas no 5×2 (desmarque para permitir folgas alternadas na semana)</span>
                </label>

                <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    name="supervisorPairRule"
                    defaultChecked={config.supervisorPairRule}
                  />
                  <span>Incompatibilidade de folga: Supervisora e Substituta não folgam no mesmo dia</span>
                </label>

                <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    name="requireCashierClosing"
                    defaultChecked={config.requireCashierClosing}
                  />
                  <span>Exigir pelo menos 1 operadora de caixa no fechamento</span>
                </label>
              </div>

              <div className="sm:col-span-2 pt-2">
                <Button type="submit" variant="primary" className="w-full">
                  Salvar configurações
                </Button>
              </div>
            </form>
          </FormModalTrigger>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-xl border border-border bg-surface-secondary/30">
              <p className="text-text-muted">Loja</p>
              <p className="font-semibold text-foreground mt-0.5">{config.storeName}</p>
            </div>
            <div className="p-3 rounded-xl border border-border bg-surface-secondary/30">
              <p className="text-text-muted">Regime / Jornada</p>
              <p className="font-semibold text-foreground mt-0.5 tabular-nums">{config.regimeType} • {config.defaultWeeklyHours}h/sem</p>
            </div>
            <div className="p-3 rounded-xl border border-border bg-surface-secondary/30">
              <p className="text-text-muted">Abertura / Fechamento</p>
              <p className="font-semibold text-foreground mt-0.5 tabular-nums">{config.minOpeningStaff} mín. / {config.minClosingStaff} mín.</p>
            </div>
            <div className="p-3 rounded-xl border border-border bg-surface-secondary/30">
              <p className="text-text-muted">Folgas 5×2</p>
              <p className="font-semibold text-foreground mt-0.5">{config.consecutiveDaysOff ? 'Consecutivas' : 'Alternadas'}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <CardTitle>Regras operacionais ativas</CardTitle>
              <Badge variant="neutral">{rules.length}</Badge>
            </div>
            <FormModalTrigger
              triggerLabel="Nova regra"
              triggerSize="sm"
              triggerIcon={<ShieldCheck className="w-3.5 h-3.5" />}
              title="Nova regra operacional"
              description="Crie regras obrigatórias ou preferenciais em linguagem clara."
            >
              <form action={createRuleAction} className="space-y-3">
                <div>
                  <FieldLabel htmlFor="rule-title" required>Nome da regra</FieldLabel>
                  <Input id="rule-title" name="title" required placeholder="Ex: Reforço de caixa sexta à noite" />
                </div>
                <div>
                  <FieldLabel htmlFor="rule-desc">Descrição</FieldLabel>
                  <Textarea id="rule-desc" name="description" rows={2} placeholder="Explique quando e como a regra se aplica" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <FieldLabel htmlFor="rule-cat">Categoria</FieldLabel>
                    <Select id="rule-cat" name="category">
                      <option value="OPERACIONAL">OPERACIONAL</option>
                      <option value="COBERTURA">COBERTURA</option>
                      <option value="DESCANSO">DESCANSO</option>
                      <option value="CONTRATUAL">CONTRATUAL</option>
                    </Select>
                  </div>
                  <div>
                    <FieldLabel htmlFor="rule-type">Tipo</FieldLabel>
                    <Select id="rule-type" name="ruleType">
                      <option value="FIXED">PERMANENTE</option>
                      <option value="CONDITIONAL">CONDICIONAL</option>
                      <option value="TEMPORARY">TEMPORÁRIA</option>
                      <option value="EXCEPTION">EXCEPCIONAL</option>
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <FieldLabel htmlFor="rule-prio">Prioridade</FieldLabel>
                    <Input id="rule-prio" name="priority" type="number" min={1} defaultValue={1} className="tabular-nums" />
                  </div>
                  <div>
                    <FieldLabel htmlFor="rule-scope">Escopo</FieldLabel>
                    <Input id="rule-scope" name="scope" defaultValue="GLOBAL" />
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 text-sm text-foreground cursor-pointer pt-1">
                  <input type="checkbox" name="isHardRule" defaultChecked />
                  <span>Regra obrigatória (bloqueia publicação se violada)</span>
                </label>
                <div className="pt-2">
                  <Button type="submit" variant="primary" className="w-full">
                    <ShieldCheck className="w-4 h-4" />
                    <span>Cadastrar regra</span>
                  </Button>
                </div>
              </form>
            </FormModalTrigger>
          </CardHeader>
          <CardContent className="space-y-2.5 max-h-96 overflow-y-auto">
              {rules.map((r) => (
                <div
                  key={r.id}
                  className="p-3.5 rounded-xl bg-surface-secondary/40 border border-border space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-foreground">{r.title}</span>
                    <Badge variant={r.isHardRule ? 'danger' : 'info'}>
                      {r.isHardRule ? 'Obrigatória' : 'Preferência'}
                    </Badge>
                  </div>
                  {r.description && <p className="text-xs text-text-secondary">{r.description}</p>}
                  <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-text-muted">
                    <div className="flex items-center gap-2">
                      <span>{r.category}</span>
                      <span>•</span>
                      <span>{r.ruleType}</span>
                      <span>•</span>
                      <span>Prioridade {r.priority}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <form action={toggleScheduleRuleAction.bind(null, r.id, r.active)}>
                        <button type="submit" className="text-primary hover:underline font-medium">
                          {r.active ? 'Desativar' : 'Ativar'}
                        </button>
                      </form>
                      <form action={deleteScheduleRuleAction.bind(null, r.id)}>
                        <button type="submit" className="inline-flex items-center gap-1 text-danger hover:underline font-medium">
                          <Trash2 className="w-3 h-3" />
                          <span>Excluir</span>
                        </button>
                      </form>
                    </div>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>Horários de funcionamento</CardTitle>
          </CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs bg-surface-secondary text-text-secondary border-b border-border">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Dia</th>
                  <th className="px-4 py-2.5 font-semibold">Abertura</th>
                  <th className="px-4 py-2.5 font-semibold">Fechamento</th>
                  <th className="px-4 py-2.5 font-semibold">Pico mín.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border tabular-nums">
                {hours.map((h) => (
                  <tr key={h.id}>
                    <td className="px-4 py-2.5 font-medium text-foreground">{h.dayName}</td>
                    <td className="px-4 py-2.5 text-text-secondary">{h.openTime}</td>
                    <td className="px-4 py-2.5 text-text-secondary">{h.closeTime}</td>
                    <td className="px-4 py-2.5 text-text-secondary">{h.minStaffPeak} pessoas</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}
