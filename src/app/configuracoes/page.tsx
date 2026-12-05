import Link from 'next/link';
import { Database, Download, CheckCircle2, Settings, Palette, Shield, Store } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { requireRouteRole } from '@/lib/auth';
import { getActiveStoreId } from '@/lib/store-context';
import {
  createBackupAction,
  runAutoBackupAction,
  restoreBackupAction,
  saveLaborRuleParamAction,
  updateBackupPolicyAction,
  updateStoreConfigAction,
  updateThemeAction,
  verifyBackupAction,
} from '../actions';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FieldLabel, Input, Select } from '@/components/ui/FormControls';
import { FormModalTrigger } from '@/components/ui/Modal';

export default async function ConfiguracoesPage() {
  await requireRouteRole('GERENTE');
  const storeId = await getActiveStoreId();

  const [config, settings, backups, backupRuns, laborParams] = await Promise.all([
    prisma.storeConfig.findUnique({ where: { storeId } }),
    prisma.storeSetting.findUnique({ where: { storeId } }),
    prisma.backupRecord.findMany({ orderBy: { createdAt: 'desc' }, take: 20 }),
    prisma.backupJobRun.findMany({ orderBy: { createdAt: 'desc' }, take: 20 }),
    prisma.laborRuleParameter.findMany({ where: { storeId }, orderBy: { code: 'asc' } }),
  ]);

  if (!config) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-semibold text-foreground tracking-tight">
            Configurações do sistema
          </h1>
          <p className="text-sm text-text-secondary mt-0.5">
            Cadastre sua primeira loja para liberar as configurações gerais da operação.
          </p>
        </div>
        <Card>
          <CardContent className="p-6 text-center space-y-3">
            <Store className="w-6 h-6 text-primary mx-auto" />
            <p className="text-sm font-semibold text-foreground">Nenhuma loja configurada ainda</p>
            <p className="text-xs text-text-secondary">
              Acesse Unidades para criar sua primeira loja e começar a configurar a operação.
            </p>
            <div>
              <Link href="/unidades">
                <Button variant="primary" size="sm">
                  Cadastrar primeira loja
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-[28px] font-semibold text-foreground tracking-tight">
          Configurações do sistema
        </h1>
        <p className="text-sm text-text-secondary mt-0.5">
          Parâmetros gerais, aparência, regras trabalhistas, backup e restauração do banco de dados.
        </p>
      </div>

      {/* Geral e Jornada */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Settings className="w-4 h-4 text-primary" />
            <div>
              <CardTitle>Configurações gerais da loja</CardTitle>
              <CardDescription>Regime padrão, limites diários/semanais e regras operacionais</CardDescription>
            </div>
          </div>
          <FormModalTrigger
            triggerLabel="Editar configurações"
            triggerVariant="outline"
            triggerSize="sm"
            title="Configurações gerais da loja"
            description="Edite regime padrão, limites diários/semanais e regras operacionais."
          >
            <form action={updateStoreConfigAction} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <FieldLabel htmlFor="c-store">Nome da loja</FieldLabel>
                <Input id="c-store" name="storeName" defaultValue={config.storeName} />
              </div>
              <div>
                <FieldLabel htmlFor="c-reg">Regime</FieldLabel>
                <Select id="c-reg" name="regimeType" defaultValue={config.regimeType}>
                  <option value="5x2">5x2</option>
                  <option value="6x1">6x1</option>
                </Select>
              </div>
              <div>
                <FieldLabel htmlFor="c-wh">Carga semanal (h)</FieldLabel>
                <Input id="c-wh" name="defaultWeeklyHours" type="number" defaultValue={config.defaultWeeklyHours} className="tabular-nums" />
              </div>
              <div>
                <FieldLabel htmlFor="c-season">Sazonalidade</FieldLabel>
                <Select id="c-season" name="seasonMode" defaultValue={config.seasonMode}>
                  <option value="NORMAL">NORMAL</option>
                  <option value="VERAO">VERÃO</option>
                  <option value="INVERNO">INVERNO</option>
                </Select>
              </div>
              <div>
                <FieldLabel htmlFor="c-open">Mín. abertura</FieldLabel>
                <Input id="c-open" name="minOpeningStaff" type="number" defaultValue={config.minOpeningStaff} className="tabular-nums" />
              </div>
              <div>
                <FieldLabel htmlFor="c-close">Mín. fechamento</FieldLabel>
                <Input id="c-close" name="minClosingStaff" type="number" defaultValue={config.minClosingStaff} className="tabular-nums" />
              </div>
              <div>
                <FieldLabel htmlFor="c-cons">Máx. dias consecutivos</FieldLabel>
                <Input id="c-cons" name="maxConsecutiveDays" type="number" defaultValue={config.maxConsecutiveDays} className="tabular-nums" />
              </div>
              <div>
                <FieldLabel htmlFor="c-maxwh">Máx. horas semanais</FieldLabel>
                <Input id="c-maxwh" name="maxWeeklyHours" type="number" defaultValue={config.maxWeeklyHours} className="tabular-nums" />
              </div>
              <div>
                <FieldLabel htmlFor="c-maxdh">Máx. horas diárias</FieldLabel>
                <Input id="c-maxdh" name="maxDailyHours" type="number" defaultValue={config.maxDailyHours} className="tabular-nums" />
              </div>
              <div>
                <FieldLabel htmlFor="c-rest">Descanso mínimo (h)</FieldLabel>
                <Input id="c-rest" name="minRestHours" type="number" defaultValue={config.minRestHours} className="tabular-nums" />
              </div>
              <div>
                <FieldLabel htmlFor="c-night">Início noturno</FieldLabel>
                <Input id="c-night" name="legalNightStart" defaultValue={config.legalNightStart} className="tabular-nums" />
              </div>
              <div>
                <FieldLabel htmlFor="c-maxnight">Máx. noturnos/sem</FieldLabel>
                <Input id="c-maxnight" name="maxNightShiftsPerWeek" type="number" defaultValue={config.maxNightShiftsPerWeek} className="tabular-nums" />
              </div>

              <div className="sm:col-span-2 flex flex-wrap gap-6 pt-2">
                <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                  <input type="checkbox" name="consecutiveDaysOff" defaultChecked={config.consecutiveDaysOff} />
                  <span>Folga consecutiva</span>
                </label>
                <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                  <input type="checkbox" name="requireCashierClosing" defaultChecked={config.requireCashierClosing} />
                  <span>Caixa no fechamento</span>
                </label>
                <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                  <input type="checkbox" name="supervisorPairRule" defaultChecked={config.supervisorPairRule} />
                  <span>Supervisão exclusiva</span>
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
              <p className="text-text-muted">Regime / Carga</p>
              <p className="font-semibold text-foreground mt-0.5 tabular-nums">{config.regimeType} • {config.defaultWeeklyHours}h/sem</p>
            </div>
            <div className="p-3 rounded-xl border border-border bg-surface-secondary/30">
              <p className="text-text-muted">Abertura / Fechamento</p>
              <p className="font-semibold text-foreground mt-0.5 tabular-nums">{config.minOpeningStaff} mín. / {config.minClosingStaff} mín.</p>
            </div>
            <div className="p-3 rounded-xl border border-border bg-surface-secondary/30">
              <p className="text-text-muted">Descanso / Noturno</p>
              <p className="font-semibold text-foreground mt-0.5 tabular-nums">{config.minRestHours}h • {config.legalNightStart}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Parâmetros legais + Aparência */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-8">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-primary" />
              <div>
                <CardTitle>Parâmetros legais configuráveis</CardTitle>
                <CardDescription>Valores dinâmicos aplicados na validação das escalas</CardDescription>
              </div>
            </div>
            <FormModalTrigger
              triggerLabel="Personalizar parâmetro"
              triggerVariant="outline"
              triggerSize="sm"
              title="Personalizar parâmetro legal"
              description="Defina valores dinâmicos aplicados na validação das escalas."
            >
              <form action={saveLaborRuleParamAction} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <FieldLabel htmlFor="lp-code" required>Código</FieldLabel>
                  <Input id="lp-code" name="code" placeholder="MAX_WEEKLY_HOURS" required />
                </div>
                <div>
                  <FieldLabel htmlFor="lp-val" required>Valor</FieldLabel>
                  <Input id="lp-val" name="value" placeholder="44" required />
                </div>
                <div>
                  <FieldLabel htmlFor="lp-type">Tipo</FieldLabel>
                  <Select id="lp-type" name="valueType" defaultValue="NUMBER">
                    <option value="NUMBER">NUMBER</option>
                    <option value="BOOLEAN">BOOLEAN</option>
                    <option value="STRING">STRING</option>
                  </Select>
                </div>
                <div>
                  <FieldLabel htmlFor="lp-desc">Descrição</FieldLabel>
                  <Input id="lp-desc" name="description" placeholder="Descrição" />
                </div>
                <div className="sm:col-span-2 pt-2">
                  <Button type="submit" variant="primary" className="w-full">
                    Salvar parâmetro
                  </Button>
                </div>
              </form>
            </FormModalTrigger>
          </CardHeader>
          <CardContent className="space-y-4">

            <div className="space-y-2">
              {laborParams.map((p) => (
                <div
                  key={p.id}
                  className="p-2.5 rounded-lg border border-border bg-surface-secondary/40 flex items-center justify-between text-xs"
                >
                  <span className="font-mono text-foreground">
                    {p.code} = <strong>{p.value}</strong> ({p.valueType})
                  </span>
                  <Badge variant={p.active ? 'success' : 'neutral'}>
                    {p.active ? 'ATIVO' : 'INATIVO'}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-4">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Palette className="w-4 h-4 text-primary" />
              <div>
                <CardTitle>Aparência padrão</CardTitle>
                <CardDescription>Tema padrão salvo nas preferências da loja</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs text-text-secondary">
              Tema atual: <strong className="text-foreground">{settings?.theme === 'dark' ? 'Escuro' : 'Claro'}</strong>
            </p>
            <FormModalTrigger
              triggerLabel="Alterar tema"
              triggerVariant="outline"
              triggerSize="sm"
              title="Aparência padrão"
              description="Escolha o tema padrão salvo nas preferências da loja."
            >
              <form action={updateThemeAction} className="space-y-4">
                <div>
                  <FieldLabel htmlFor="cfg-theme">Tema</FieldLabel>
                  <Select id="cfg-theme" name="theme" defaultValue={settings?.theme || 'light'}>
                    <option value="light">Claro</option>
                    <option value="dark">Escuro</option>
                  </Select>
                </div>
                <Button type="submit" variant="primary" className="w-full">
                  Aplicar tema
                </Button>
              </form>
            </FormModalTrigger>
          </CardContent>
        </Card>
      </div>

      {/* Backup e Restauração */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-primary" />
            <div>
              <CardTitle>Backup, política automática e restauração</CardTitle>
              <CardDescription>
                Proteja os dados do banco SQLite com backups manuais ou automáticos e verificação de integridade.
              </CardDescription>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <FormModalTrigger
              triggerLabel="Configurar política"
              triggerVariant="outline"
              triggerSize="sm"
              title="Política automática de backup e cobertura"
              description="Ajuste retenção, frequência de backup e granularidade padrão."
            >
              <form action={updateBackupPolicyAction} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="inline-flex items-center gap-2 text-sm text-foreground cursor-pointer">
                    <input
                      type="checkbox"
                      name="backupAutoEnabled"
                      defaultChecked={settings?.backupAutoEnabled || false}
                    />
                    <span>Habilitar backup automático</span>
                  </label>
                </div>
                <div>
                  <FieldLabel htmlFor="bk-int">Intervalo (horas)</FieldLabel>
                  <Input id="bk-int" name="backupIntervalHours" type="number" defaultValue={settings?.backupIntervalHours || 24} className="tabular-nums" />
                </div>
                <div>
                  <FieldLabel htmlFor="bk-ret">Retenção (dias)</FieldLabel>
                  <Input id="bk-ret" name="backupRetentionDays" type="number" defaultValue={settings?.backupRetentionDays || 30} className="tabular-nums" />
                </div>
                <div>
                  <FieldLabel htmlFor="bk-gran">Granularidade</FieldLabel>
                  <Select id="bk-gran" name="coverageGranularity" defaultValue={String(settings?.coverageGranularity || 30)}>
                    <option value="30">Cobertura 30 minutos</option>
                    <option value="60">Cobertura 60 minutos</option>
                  </Select>
                </div>
                <div>
                  <FieldLabel htmlFor="bk-brk">Intervalo padrão (min)</FieldLabel>
                  <Input id="bk-brk" name="defaultBreakMinutes" type="number" defaultValue={settings?.defaultBreakMinutes || 60} className="tabular-nums" />
                </div>
                <div className="sm:col-span-2 pt-2">
                  <Button type="submit" variant="primary" className="w-full">
                    Salvar política
                  </Button>
                </div>
              </form>
            </FormModalTrigger>

            <FormModalTrigger
              triggerLabel="Restaurar backup (.db)"
              triggerVariant="secondary"
              triggerSize="sm"
              title="Restaurar backup SQLite (.db)"
              description="Envie um arquivo .db válido para restaurar a base de dados."
            >
              <form action={restoreBackupAction} className="space-y-4">
                <input type="file" name="backupFile" accept=".db" required className="block w-full text-xs text-foreground" />
                <Button type="submit" variant="primary" className="w-full">
                  Confirmar restauração (.db)
                </Button>
              </form>
            </FormModalTrigger>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex flex-wrap items-center gap-3">
            <form action={createBackupAction}>
              <Button type="submit" variant="success" size="sm">
                Gerar backup manual
              </Button>
            </form>
            <form action={runAutoBackupAction}>
              <Button type="submit" variant="outline" size="sm">
                Executar verificação automática agora
              </Button>
            </form>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div>
              <h3 className="text-xs font-semibold text-text-secondary uppercase tracking-wider mb-2">
                Arquivos de backup
              </h3>
              <div className="space-y-2">
                {backups.map((b) => (
                  <div
                    key={b.id}
                    className="p-3 rounded-xl border border-border bg-surface-secondary/40 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-foreground truncate">{b.fileName}</p>
                      <p className="text-text-muted tabular-nums">
                        {(b.sizeBytes / 1024).toFixed(1)} KB • {new Date(b.createdAt).toLocaleString('pt-BR')} • {b.status}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <a
                        href={`/api/backups/${b.id}`}
                        className="inline-flex items-center gap-1 text-primary font-medium hover:underline"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download</span>
                      </a>
                      <form action={verifyBackupAction.bind(null, b.id)}>
                        <button
                          type="submit"
                          className="inline-flex items-center gap-1 text-success font-medium hover:underline"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Verificar</span>
                        </button>
                      </form>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-text-secondary uppercase tracking-wider mb-2">
                Execuções automáticas
              </h3>
              <div className="space-y-2">
                {backupRuns.map((job) => (
                  <div
                    key={job.id}
                    className="p-3 rounded-xl border border-border bg-surface-secondary/40 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant={job.status === 'SUCCESS' ? 'success' : job.status === 'ERROR' ? 'danger' : 'neutral'}>
                        {job.status}
                      </Badge>
                      <span className="text-text-muted tabular-nums">
                        {new Date(job.createdAt).toLocaleString('pt-BR')}
                      </span>
                    </div>
                    <p className="text-text-secondary mt-1">
                      {job.trigger} • {job.details}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
