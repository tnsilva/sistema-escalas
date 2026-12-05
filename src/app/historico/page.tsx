import Link from 'next/link';
import { History, Layers, ShieldAlert, Activity } from 'lucide-react';

export const dynamic = 'force-dynamic';
import { prisma } from '@/lib/prisma';
import { getActiveStoreId } from '@/lib/store-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/feedback/Feedback';

export default async function HistoricoPage() {
  const storeId = await getActiveStoreId();
  const [schedules, versions, logs, violations] = await Promise.all([
    prisma.schedule.findMany({ where: { storeId }, orderBy: { createdAt: 'desc' }, take: 20 }),
    prisma.scheduleVersion.findMany({
      where: { schedule: { storeId } },
      orderBy: { createdAt: 'desc' },
      take: 20,
      include: { schedule: true, publishedBy: true },
    }),
    prisma.auditLog.findMany({ where: { storeId }, orderBy: { createdAt: 'desc' }, take: 30 }),
    prisma.scheduleViolation.findMany({
      where: { schedule: { storeId } },
      orderBy: { createdAt: 'desc' },
      take: 20,
    }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-[28px] font-semibold text-foreground tracking-tight">
          Histórico e versões
        </h1>
        <p className="text-sm text-text-secondary mt-0.5">
          Rastreabilidade completa de versões de escalas, publicações e eventos de auditoria.
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-text-secondary">Escalas</p>
              <p className="text-2xl font-semibold text-foreground tabular-nums mt-1">{schedules.length}</p>
            </div>
            <History className="w-5 h-5 text-primary" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-text-secondary">Versões</p>
              <p className="text-2xl font-semibold text-foreground tabular-nums mt-1">{versions.length}</p>
            </div>
            <Layers className="w-5 h-5 text-info" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-text-secondary">Eventos</p>
              <p className="text-2xl font-semibold text-foreground tabular-nums mt-1">{logs.length}</p>
            </div>
            <Activity className="w-5 h-5 text-success" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-text-secondary">Violações</p>
              <p className="text-2xl font-semibold text-foreground tabular-nums mt-1">{violations.length}</p>
            </div>
            <ShieldAlert className="w-5 h-5 text-warning" />
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Versões registradas</CardTitle>
              <CardDescription>Snapshots salvos de cada escala gerada ou publicada</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {versions.length === 0 ? (
              <EmptyState
                title="Sem versões registradas"
                description="As versões aparecem automaticamente quando escalas são geradas ou editadas."
              />
            ) : (
              <div className="divide-y divide-border">
                {versions.map((v) => (
                  <div key={v.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground truncate">
                        {v.schedule.title} • v{v.versionNumber}
                      </p>
                      <p className="text-text-secondary tabular-nums">
                        {new Date(v.createdAt).toLocaleString('pt-BR')}
                        {v.publishedBy ? ` • por ${v.publishedBy.name}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge variant={v.status === 'PUBLICADA' ? 'success' : 'warning'}>
                        {v.status}
                      </Badge>
                      <Link
                        href={`/escalas?id=${v.scheduleId}`}
                        className="text-primary font-medium hover:underline"
                      >
                        Abrir
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Linha do tempo de auditoria</CardTitle>
              <CardDescription>Ações recentes executadas no sistema</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {logs.length === 0 ? (
              <EmptyState
                title="Sem eventos registrados"
                description="O histórico de auditoria registrará todas as operações realizadas."
              />
            ) : (
              <ul className="space-y-2.5 text-xs">
                {logs.map((l) => (
                  <li
                    key={l.id}
                    className="border-l-2 border-primary pl-3 py-0.5 flex flex-col gap-0.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">{l.action}</span>
                      <span className="text-[11px] text-text-muted tabular-nums">
                        {new Date(l.createdAt).toLocaleString('pt-BR')}
                      </span>
                    </div>
                    <span className="text-text-secondary">{l.details}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
