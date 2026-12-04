import { ShieldCheck } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { createRuleAction, updateStoreConfigAction } from '../actions';
import { requireRouteRole } from '@/lib/auth';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FieldLabel, Input, Select, Textarea } from '@/components/ui/FormControls';

export default async function RegrasPage() {
  await requireRouteRole('GERENTE');

  const [config, hours, rules] = await Promise.all([
    prisma.storeConfig.findUnique({ where: { id: 'default' } }),
    prisma.operatingHour.findMany({ orderBy: { dayOfWeek: 'asc' } }),
    prisma.scheduleRule.findMany({ orderBy: { createdAt: 'asc' } }),
  ]);

  if (!config) return null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-[28px] font-semibold text-foreground tracking-tight">
          Central de regras e parâmetros
        </h1>
        <p className="text-sm text-text-secondary mt-0.5">
          Defina regras obrigatórias, preferências operacionais e parâmetros gerais da loja.
        </p>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Parâmetros gerais da loja</CardTitle>
            <CardDescription>
              Configurações de regime, carga horária semanal, sazonalidade e regras de abertura/fechamento.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <form action={updateStoreConfigAction} className="grid grid-cols-1 md:grid-cols-3 gap-4">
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

            <div className="md:col-span-3 space-y-2.5 pt-2">
              <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  name="consecutiveDaysOff"
                  defaultChecked={config.consecutiveDaysOff}
                />
                <span>Exigir 2 folgas consecutivas no regime 5x2</span>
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

            <div className="md:col-span-3">
              <Button type="submit" variant="primary">
                Salvar configurações
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Nova regra</CardTitle>
              <CardDescription>Crie regras obrigatórias ou preferenciais em linguagem clara.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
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
              <div>
                <Button type="submit" variant="primary">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Cadastrar regra</span>
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Regras operacionais ativas</CardTitle>
              <Badge variant="neutral">{rules.length}</Badge>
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
                  <div className="flex items-center gap-2 pt-1 text-[11px] text-text-muted">
                    <span>{r.category}</span>
                    <span>•</span>
                    <span>{r.ruleType}</span>
                    <span>•</span>
                    <span>Prioridade {r.priority}</span>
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
    </div>
  );
}
