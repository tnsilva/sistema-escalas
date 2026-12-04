import { prisma } from '@/lib/prisma';
import { requireRouteRole } from '@/lib/auth';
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

export default async function ConfiguracoesPage() {
  await requireRouteRole('GERENTE');

  const [config, settings, backups, backupRuns, laborParams] = await Promise.all([
    prisma.storeConfig.findUnique({ where: { id: 'default' } }),
    prisma.storeSetting.findUnique({ where: { storeId: 'default-store' } }),
    prisma.backupRecord.findMany({ orderBy: { createdAt: 'desc' }, take: 20 }),
    prisma.backupJobRun.findMany({ orderBy: { createdAt: 'desc' }, take: 20 }),
    prisma.laborRuleParameter.findMany({ where: { storeId: 'default-store' }, orderBy: { code: 'asc' } }),
  ]);

  if (!config) return null;

  return (
    <div className="space-y-6">
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <h2 className="text-lg font-bold mb-3">Configuracoes gerais da loja</h2>
        <form action={updateStoreConfigAction} className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <input name="storeName" defaultValue={config.storeName} className="border rounded-lg px-3 py-2 text-sm" />
          <select name="regimeType" defaultValue={config.regimeType} className="border rounded-lg px-3 py-2 text-sm">
            <option value="5x2">5x2</option>
            <option value="6x1">6x1</option>
          </select>
          <input name="defaultWeeklyHours" type="number" defaultValue={config.defaultWeeklyHours} className="border rounded-lg px-3 py-2 text-sm" />
          <select name="seasonMode" defaultValue={config.seasonMode} className="border rounded-lg px-3 py-2 text-sm">
            <option value="NORMAL">NORMAL</option>
            <option value="VERAO">VERAO</option>
            <option value="INVERNO">INVERNO</option>
          </select>
          <input name="minOpeningStaff" type="number" defaultValue={config.minOpeningStaff} className="border rounded-lg px-3 py-2 text-sm" />
          <input name="minClosingStaff" type="number" defaultValue={config.minClosingStaff} className="border rounded-lg px-3 py-2 text-sm" />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="consecutiveDaysOff" defaultChecked={config.consecutiveDaysOff} /> Folga consecutiva</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="requireCashierClosing" defaultChecked={config.requireCashierClosing} /> Caixa no fechamento</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="supervisorPairRule" defaultChecked={config.supervisorPairRule} /> Supervisao exclusiva</label>
          <input name="maxConsecutiveDays" type="number" defaultValue={config.maxConsecutiveDays} className="border rounded-lg px-3 py-2 text-sm" />
          <input name="maxWeeklyHours" type="number" defaultValue={config.maxWeeklyHours} className="border rounded-lg px-3 py-2 text-sm" />
          <input name="maxDailyHours" type="number" defaultValue={config.maxDailyHours} className="border rounded-lg px-3 py-2 text-sm" />
          <input name="minRestHours" type="number" defaultValue={config.minRestHours} className="border rounded-lg px-3 py-2 text-sm" />
          <input name="legalNightStart" defaultValue={config.legalNightStart} className="border rounded-lg px-3 py-2 text-sm" />
          <input name="maxNightShiftsPerWeek" type="number" defaultValue={config.maxNightShiftsPerWeek} className="border rounded-lg px-3 py-2 text-sm" />
          <button type="submit" className="md:col-span-4 bg-indigo-600 text-white rounded-lg px-4 py-2 text-sm font-semibold">Salvar configuracoes</button>
        </form>
      </div>

      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
        <h2 className="text-lg font-bold">Politica de cobertura e backup automatico</h2>
        <form action={updateBackupPolicyAction} className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <label className="flex items-center gap-2 text-sm md:col-span-3">
            <input type="checkbox" name="backupAutoEnabled" defaultChecked={settings?.backupAutoEnabled || false} />
            Habilitar backup automatico
          </label>
          <input name="backupIntervalHours" type="number" defaultValue={settings?.backupIntervalHours || 24} className="border rounded-lg px-3 py-2 text-sm" placeholder="Intervalo em horas" />
          <input name="backupRetentionDays" type="number" defaultValue={settings?.backupRetentionDays || 30} className="border rounded-lg px-3 py-2 text-sm" placeholder="Retencao em dias" />
          <select name="coverageGranularity" defaultValue={String(settings?.coverageGranularity || 30)} className="border rounded-lg px-3 py-2 text-sm">
            <option value="30">Cobertura 30 minutos</option>
            <option value="60">Cobertura 60 minutos</option>
          </select>
          <input name="defaultBreakMinutes" type="number" defaultValue={settings?.defaultBreakMinutes || 60} className="border rounded-lg px-3 py-2 text-sm" placeholder="Intervalo padrao" />
          <button type="submit" className="bg-indigo-600 text-white rounded-lg px-4 py-2 text-sm font-semibold">
            Salvar politica
          </button>
        </form>

        <form action={runAutoBackupAction}>
          <button type="submit" className="bg-slate-700 text-white rounded-lg px-4 py-2 text-sm font-semibold">
            Executar verificacao de backup automatico agora
          </button>
        </form>

        <div>
          <h3 className="font-semibold mb-2">Historico da automacao</h3>
          <ul className="space-y-1 text-sm">
            {backupRuns.map((job) => (
              <li key={job.id}>
                {new Date(job.createdAt).toLocaleString('pt-BR')} • {job.trigger} • {job.status} • {job.details}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
        <h2 className="text-lg font-bold">Parametros legais (sem hardcode)</h2>
        <form action={saveLaborRuleParamAction} className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <input name="code" placeholder="Codigo (ex: MAX_WEEKLY_HOURS)" className="border rounded-lg px-3 py-2 text-sm" required />
          <input name="value" placeholder="Valor" className="border rounded-lg px-3 py-2 text-sm" required />
          <select name="valueType" className="border rounded-lg px-3 py-2 text-sm" defaultValue="NUMBER">
            <option value="NUMBER">NUMBER</option>
            <option value="BOOLEAN">BOOLEAN</option>
            <option value="STRING">STRING</option>
          </select>
          <input name="description" placeholder="Descricao" className="border rounded-lg px-3 py-2 text-sm" />
          <button type="submit" className="md:col-span-4 bg-indigo-600 text-white rounded-lg px-4 py-2 text-sm font-semibold">
            Salvar parametro
          </button>
        </form>

        <ul className="space-y-1 text-sm">
          {laborParams.map((p) => (
            <li key={p.id}>
              {p.code} = {p.value} ({p.valueType}) {p.active ? 'ATIVO' : 'INATIVO'}
            </li>
          ))}
        </ul>
      </div>

      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <h2 className="text-lg font-bold mb-3">Tema</h2>
        <form action={updateThemeAction} className="flex items-center gap-3">
          <select name="theme" defaultValue={settings?.theme || 'light'} className="border rounded-lg px-3 py-2 text-sm">
            <option value="light">Claro</option>
            <option value="dark">Escuro</option>
          </select>
          <button type="submit" className="bg-indigo-600 text-white rounded-lg px-4 py-2 text-sm font-semibold">Aplicar tema</button>
        </form>
      </div>

      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
        <h2 className="text-lg font-bold">Backup e restauracao</h2>
        <form action={createBackupAction}>
          <button type="submit" className="bg-emerald-600 text-white rounded-lg px-4 py-2 text-sm font-semibold">Gerar backup manual</button>
        </form>

        <form action={restoreBackupAction} className="flex flex-wrap items-center gap-3">
          <input type="file" name="backupFile" accept=".db" required className="text-sm" />
          <button type="submit" className="bg-amber-600 text-white rounded-lg px-4 py-2 text-sm font-semibold">Restaurar backup</button>
        </form>

        <div>
          <h3 className="font-semibold mb-2">Historico de backups</h3>
          <ul className="space-y-1 text-sm">
            {backups.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-3">
                <span>
                  {b.fileName} • {(b.sizeBytes / 1024).toFixed(1)} KB • {new Date(b.createdAt).toLocaleString('pt-BR')} • {b.status}
                </span>
                <div className="flex items-center gap-3">
                  <a href={`/api/backups/${b.id}`} className="text-indigo-600 hover:underline font-semibold">
                    Download
                  </a>
                  <form action={verifyBackupAction.bind(null, b.id)}>
                    <button type="submit" className="text-emerald-700 hover:underline font-semibold">
                      Verificar
                    </button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
