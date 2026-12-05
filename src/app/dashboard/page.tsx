import Link from 'next/link';
import { formatDateRangeBR } from '@/lib/date-br';
import {
  Users,
  CalendarCheck2,
  ShieldAlert,
  Clock,
  CheckCircle2,
  FileClock,
  Sparkles,
  CalendarDays,
  ArrowRight,
  Sun,
  Moon,
  Coffee,
  CreditCard,
  Building2,
} from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { getActiveStoreId } from '@/lib/store-context';
import { getStoreEntitlements } from '@/lib/plan-guard';
import { switchStoreAction } from '@/app/actions';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { AlertBanner, EmptyState } from '@/components/feedback/Feedback';
import { EmployeeAvatar } from '@/components/ui/EmployeeAvatar';

export const dynamic = 'force-dynamic';

function timeToMinutes(t: string | null | undefined): number {
  if (!t) return 0;
  const [h, m] = t.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function calcShiftMinutes(start?: string | null, end?: string | null, bStart?: string | null, bEnd?: string | null) {
  if (!start || !end) return 0;
  const total = timeToMinutes(end) - timeToMinutes(start);
  const brk = bStart && bEnd ? Math.max(0, timeToMinutes(bEnd) - timeToMinutes(bStart)) : 0;
  return Math.max(0, total - brk);
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams?: { error?: string };
}) {
  const now = new Date();
  const brasiliaParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const getPart = (type: Intl.DateTimeFormatPartTypes) =>
    brasiliaParts.find((p) => p.type === type)?.value || '';
  const todayStr = `${getPart('year')}-${getPart('month')}-${getPart('day')}`;
  const todayDow = new Date(`${todayStr}T12:00:00-03:00`).getDay();
  const hour = Number(getPart('hour')) % 24;
  const greeting =
    hour >= 5 && hour < 12 ? 'Bom dia' : hour >= 12 && hour < 18 ? 'Boa tarde' : 'Boa noite';
  const formattedDate = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(now);

  const [user, activeStoreId] = await Promise.all([getCurrentUser(), getActiveStoreId()]);
  const entitlements = await getStoreEntitlements(activeStoreId);

  const [stores, employees, config, schedules, todayShifts, operatingHour, coverageReqs, violations, logs] =
    await Promise.all([
      prisma.store.findMany({
        where:
          user?.role === 'ADMIN'
            ? { active: true }
            : { active: true, organizationId: user?.organizationId || '__none__' },
        orderBy: { createdAt: 'asc' },
        include: {
          _count: { select: { employees: true, schedules: true } },
        },
      }),
      prisma.employee.findMany({
        where: { storeId: activeStoreId },
        include: { absences: { where: { status: 'ATIVA' } } },
      }),
      prisma.storeConfig.findUnique({ where: { storeId: activeStoreId } }),
      prisma.schedule.findMany({
        where: { storeId: activeStoreId },
        orderBy: { createdAt: 'desc' },
        take: 6,
        include: {
          shifts: true,
          violations: { where: { resolved: false } },
        },
      }),
      prisma.scheduleShift.findMany({
        where: { date: todayStr, schedule: { storeId: activeStoreId } },
        include: { employee: true, schedule: true },
        orderBy: { startTime: 'asc' },
      }),
      prisma.operatingHour.findFirst({
        where: { storeId: activeStoreId, dayOfWeek: todayDow },
      }),
      prisma.coverageRequirement.findMany({
        where: { storeId: activeStoreId, active: true, dayOfWeek: todayDow },
        orderBy: { startTime: 'asc' },
      }),
      prisma.scheduleViolation.findMany({
        where: { resolved: false, schedule: { storeId: activeStoreId } },
        orderBy: { createdAt: 'desc' },
        take: 6,
        include: { schedule: true },
      }),
      prisma.auditLog.findMany({
        where: { storeId: activeStoreId },
        orderBy: { createdAt: 'desc' },
        take: 5,
      }),
    ]);

  const activeEmployees = employees.filter((e) => e.active);
  const cashiers = activeEmployees.filter((e) => e.canOperateCashier);
  const openers = activeEmployees.filter((e) => e.canOpenStore);
  const closers = activeEmployees.filter((e) => e.canCloseStore);

  const workingToday = todayShifts.filter((s) => s.shiftType !== 'FOLGA');
  const draftSchedules = schedules.filter((s) => s.status === 'RASCUNHO');
  const latestSchedule = schedules[0] || null;
  const plannedHoursLatest = latestSchedule
    ? Math.round(
        latestSchedule.shifts.reduce(
          (acc, s) => acc + calcShiftMinutes(s.startTime, s.endTime, s.breakStart, s.breakEnd),
          0
        ) / 60
      )
    : 0;

  const coverageSlots = coverageReqs.map((req) => {
    const rStart = timeToMinutes(req.startTime);
    const rEnd = timeToMinutes(req.endTime);
    const scheduledCount = workingToday.filter((s) => {
      const sStart = timeToMinutes(s.startTime);
      const sEnd = timeToMinutes(s.endTime);
      const bStart = s.breakStart ? timeToMinutes(s.breakStart) : -1;
      const bEnd = s.breakEnd ? timeToMinutes(s.breakEnd) : -1;
      const overlaps = sStart < rEnd && sEnd > rStart;
      const onFullBreak = bStart >= 0 && bStart <= rStart && bEnd >= rEnd;
      return overlaps && !onFullBreak;
    }).length;
    return {
      id: req.id,
      label: `${req.startTime}–${req.endTime}`,
      required: req.minStaff,
      scheduled: scheduledCount,
    };
  });

  const adequateSlots = coverageSlots.filter((s) => s.scheduled >= s.required).length;
  const coveragePct =
    coverageSlots.length > 0 ? Math.round((adequateSlots / coverageSlots.length) * 100) : null;

  return (
    <div className="space-y-6">
      {searchParams?.error === 'forbidden' && (
        <AlertBanner
          variant="warning"
          title="Acesso restrito"
          description="Seu perfil não possui permissão para acessar a área solicitada."
        />
      )}

      {(stores.length === 0 || employees.length === 0 || schedules.length === 0) && (
        <Card className="border-primary/25 bg-primary/5">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-primary" />
              <div>
                <CardTitle>Primeiros passos no Mogesca</CardTitle>
                <CardDescription>
                  Siga esta ordem simples para colocar sua operação funcionando em poucos minutos.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                {
                  step: '1. Cadastre sua loja',
                  desc: 'Defina sua empresa e unidade de trabalho.',
                  done: stores.length > 0,
                  href: '/unidades',
                  cta: 'Ir para Unidades',
                },
                {
                  step: '2. Cadastre a equipe',
                  desc: 'Adicione seus colaboradores, cargos e folgas.',
                  done: employees.length > 0,
                  href: '/colaboradores',
                  cta: 'Cadastrar equipe',
                },
                {
                  step: '3. Escolha as regras',
                  desc: 'Aplique o modelo 5×2, 6×1 ou personalize.',
                  done: Boolean(config),
                  href: '/regras',
                  cta: 'Escolher regras',
                },
                {
                  step: '4. Gere sua 1ª escala',
                  desc: 'Monte os turnos automaticamente sem conflitos.',
                  done: schedules.length > 0,
                  href: '/escalas/gerar',
                  cta: 'Gerar escala',
                },
              ].map((item) => (
                <div
                  key={item.step}
                  className="p-3.5 rounded-xl border border-border bg-surface flex flex-col justify-between gap-2.5"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-foreground">{item.step}</p>
                      <Badge variant={item.done ? 'success' : 'neutral'}>
                        {item.done ? 'Feito' : 'Pendente'}
                      </Badge>
                    </div>
                    <p className="text-xs text-text-secondary">{item.desc}</p>
                  </div>
                  <Link
                    href={item.href}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                  >
                    <span>{item.cta}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {entitlements.isTrialExpired && (
        <AlertBanner
          variant="warning"
          title="Seu período gratuito de 14 dias no Mogesca Pro expirou"
          description="Suas escalas publicadas continuam acessíveis. Ative um plano para continuar usando o gerador automático e recursos avançados."
          action={
            <Link
              href="/assinatura"
              className="inline-flex items-center h-8 px-3 rounded-lg bg-primary text-primary-foreground text-xs font-semibold"
            >
              Ativar plano
            </Link>
          }
        />
      )}

      {entitlements.status === 'PAST_DUE' && (
        <AlertBanner
          variant="danger"
          title="Pagamento pendente"
          description="Identificamos uma fatura em aberto na sua assinatura Asaas. Regularize para manter todos os recursos ativos."
          action={
            <Link
              href="/assinatura"
              className="inline-flex items-center h-8 px-3 rounded-lg bg-danger text-white text-xs font-semibold"
            >
              Ver fatura
            </Link>
          }
        />
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold text-foreground tracking-tight">
            {greeting}, {user?.name?.split(' ')[0] || 'Equipe'}
          </h1>
          <p className="text-sm text-text-secondary capitalize mt-0.5">
            {formattedDate} • {stores.length} unidade(s) ativa(s)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/unidades"
            className="inline-flex items-center gap-2 h-9 px-3.5 rounded-lg border border-border bg-surface hover:bg-surface-secondary text-sm font-medium text-foreground transition-colors shadow-soft"
          >
            <Building2 className="w-4 h-4 text-text-secondary" />
            <span>Unidades ({stores.length})</span>
          </Link>
          <Link
            href="/escalas"
            className="inline-flex items-center gap-2 h-9 px-3.5 rounded-lg border border-border bg-surface hover:bg-surface-secondary text-sm font-medium text-foreground transition-colors shadow-soft"
          >
            <CalendarDays className="w-4 h-4 text-text-secondary" />
            <span>Ver escalas</span>
          </Link>
          <Link
            href="/escalas/gerar"
            className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-primary hover:bg-primary-hover text-primary-foreground text-sm font-semibold shadow-[0_1px_2px_rgba(79,70,229,0.28)] transition-all active:scale-[0.98]"
          >
            <Sparkles className="w-4 h-4" />
            <span>Gerar escala</span>
          </Link>
        </div>
      </div>

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-text-secondary">Equipe ativa</span>
              <span className="w-7 h-7 rounded-lg bg-primary-light text-primary flex items-center justify-center">
                <Users className="w-3.5 h-3.5" />
              </span>
            </div>
            <p className="text-2xl font-bold text-foreground tabular-nums mt-2">
              {activeEmployees.length}
            </p>
            <p className="text-[11px] text-text-muted mt-1">
              {cashiers.length} caixa • {openers.length} abert. • {closers.length} fech.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-text-secondary">Escalados hoje</span>
              <span className="w-7 h-7 rounded-lg bg-info-bg text-info flex items-center justify-center">
                <CalendarCheck2 className="w-3.5 h-3.5" />
              </span>
            </div>
            <p className="text-2xl font-bold text-foreground tabular-nums mt-2">
              {workingToday.length}
            </p>
            <p className="text-[11px] text-text-muted mt-1">
              {operatingHour?.isClosed
                ? 'Unidade fechada hoje'
                : operatingHour
                ? `Horário ${operatingHour.openTime}–${operatingHour.closeTime}`
                : 'Horário padrão'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-text-secondary">Cobertura hoje</span>
              <span className="w-7 h-7 rounded-lg bg-success-bg text-success flex items-center justify-center">
                <CheckCircle2 className="w-3.5 h-3.5" />
              </span>
            </div>
            <p className="text-2xl font-bold text-foreground tabular-nums mt-2">
              {coveragePct !== null ? `${coveragePct}%` : '—'}
            </p>
            <p className="text-[11px] text-text-muted mt-1">
              {coverageSlots.length > 0
                ? `${adequateSlots} de ${coverageSlots.length} faixas atendidas`
                : 'Sem faixas configuradas'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-text-secondary">Horas planejadas</span>
              <span className="w-7 h-7 rounded-lg bg-surface-secondary text-text-secondary flex items-center justify-center">
                <Clock className="w-3.5 h-3.5" />
              </span>
            </div>
            <p className="text-2xl font-bold text-foreground tabular-nums mt-2">
              {plannedHoursLatest}h
            </p>
            <p className="text-[11px] text-text-muted mt-1 truncate">
              {latestSchedule ? latestSchedule.title : 'Nenhuma escala salva'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-text-secondary">Conflitos ativos</span>
              <span
                className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                  violations.length > 0
                    ? 'bg-danger-bg text-danger'
                    : 'bg-success-bg text-success'
                }`}
              >
                <ShieldAlert className="w-3.5 h-3.5" />
              </span>
            </div>
            <p className="text-2xl font-bold text-foreground tabular-nums mt-2">
              {violations.length}
            </p>
            <p className="text-[11px] text-text-muted mt-1">
              {violations.length > 0 ? 'Requerem revisão' : 'Nenhuma pendência'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-text-secondary">Aguardando aprovação</span>
              <span className="w-7 h-7 rounded-lg bg-warning-bg text-warning flex items-center justify-center">
                <FileClock className="w-3.5 h-3.5" />
              </span>
            </div>
            <p className="text-2xl font-bold text-foreground tabular-nums mt-2">
              {draftSchedules.length}
            </p>
            <p className="text-[11px] text-text-muted mt-1">
              Regime {config?.regimeType || '5x2'} • {config?.seasonMode || 'NORMAL'}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Operação de hoje + Cobertura operacional */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>Operação de hoje</CardTitle>
              <CardDescription>
                Turnos, intervalos e responsabilidades registradas para {todayStr}
              </CardDescription>
            </div>
            <Link
              href="/escalas"
              className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
            >
              <span>Abrir grade</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </CardHeader>
          <CardContent>
            {workingToday.length === 0 ? (
              <EmptyState
                icon={<CalendarDays className="w-5 h-5" />}
                title="Sem turnos registrados para hoje"
                description="Não há uma escala com turnos ativos para a data de hoje. Gere ou abra uma escala semanal para visualizar a operação."
                action={
                  <Link
                    href="/escalas/gerar"
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-primary text-primary-foreground text-xs font-semibold"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Gerar escala</span>
                  </Link>
                }
              />
            ) : (
              <div className="space-y-2.5">
                {workingToday.map((shift) => (
                  <div
                    key={shift.id}
                    className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl border border-border bg-surface-secondary/40"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <EmployeeAvatar name={shift.employee.name} size="sm" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground truncate">
                          {shift.employee.name}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[11px] text-text-secondary">
                          <span>{shift.employee.role}</span>
                          {shift.employee.canOperateCashier && (
                            <span className="inline-flex items-center gap-0.5 text-info">
                              • <CreditCard className="w-3 h-3" /> Caixa
                            </span>
                          )}
                          {shift.employee.canOpenStore && (
                            <span className="inline-flex items-center gap-0.5 text-warning">
                              • <Sun className="w-3 h-3" /> Abertura
                            </span>
                          )}
                          {shift.employee.canCloseStore && (
                            <span className="inline-flex items-center gap-0.5 text-primary">
                              • <Moon className="w-3 h-3" /> Fechamento
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-right tabular-nums">
                        <p className="text-xs font-semibold text-foreground">
                          {shift.startTime || '--:--'} – {shift.endTime || '--:--'}
                        </p>
                        {shift.breakStart && shift.breakEnd && (
                          <p className="text-[11px] text-text-muted inline-flex items-center gap-1">
                            <Coffee className="w-3 h-3" />
                            {shift.breakStart}–{shift.breakEnd}
                          </p>
                        )}
                      </div>
                      <Badge
                        variant={
                          shift.shiftType === 'ABERTURA'
                            ? 'warning'
                            : shift.shiftType === 'FECHAMENTO'
                            ? 'primary'
                            : 'info'
                        }
                      >
                        {shift.shiftType}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>Cobertura operacional</CardTitle>
              <CardDescription>Comparativo por faixa horária (necessário vs escalado)</CardDescription>
            </div>
            <Link
              href="/cobertura"
              className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
            >
              <span>Configurar</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </CardHeader>
          <CardContent>
            {coverageSlots.length === 0 ? (
              <EmptyState
                title="Sem faixas de cobertura para hoje"
                description="Configure as faixas horárias mínimas na tela de Cobertura para acompanhar o atendimento."
              />
            ) : (
              <div className="space-y-3.5">
                {coverageSlots.map((slot) => {
                  const maxVal = Math.max(slot.required, slot.scheduled, 1);
                  const pct = Math.min(100, Math.round((slot.scheduled / maxVal) * 100));
                  const ok = slot.scheduled >= slot.required;
                  const diff = slot.scheduled - slot.required;

                  return (
                    <div key={slot.id} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-foreground tabular-nums">{slot.label}</span>
                        <div className="flex items-center gap-2 tabular-nums">
                          <span className="text-text-secondary">
                            {slot.scheduled}/{slot.required} pessoas
                          </span>
                          <Badge variant={ok ? 'success' : 'danger'}>
                            {ok ? (diff > 0 ? `+${diff} folga` : 'Adequado') : `Déficit ${Math.abs(diff)}`}
                          </Badge>
                        </div>
                      </div>
                      <div className="h-2 w-full rounded-full bg-surface-secondary overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            ok ? 'bg-success' : 'bg-danger'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Alertas e pendências + Escalas recentes */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>Alertas e pendências</CardTitle>
              <CardDescription>Conflitos detectados e escalas em rascunho</CardDescription>
            </div>
            <Badge variant={violations.length > 0 ? 'danger' : 'success'}>
              {violations.length} ativos
            </Badge>
          </CardHeader>
          <CardContent>
            {violations.length === 0 && draftSchedules.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 className="w-5 h-5 text-success" />}
                title="Operação em conformidade"
                description="Não há violações pendentes ou escalas aguardando validação."
              />
            ) : (
              <div className="space-y-2.5">
                {violations.map((v) => (
                  <Link
                    key={v.id}
                    href={`/escalas?id=${v.scheduleId}`}
                    className="block p-3 rounded-xl border border-border hover:border-primary/40 bg-surface-secondary/30 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant={v.isBlocking ? 'danger' : 'warning'}>
                        {v.isBlocking ? 'Regra obrigatória' : 'Alerta'}
                      </Badge>
                      <span className="text-[11px] text-text-muted tabular-nums">
                        {v.date || v.schedule.startDate}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-foreground mt-1.5">{v.message}</p>
                  </Link>
                ))}

                {draftSchedules.slice(0, 2).map((sc) => (
                  <Link
                    key={sc.id}
                    href={`/escalas?id=${sc.id}`}
                    className="block p-3 rounded-xl border border-border hover:border-primary/40 bg-surface-secondary/30 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="warning">Aguardando aprovação</Badge>
                      <span className="text-[11px] text-text-muted tabular-nums">{sc.startDate}</span>
                    </div>
                    <p className="text-xs font-medium text-foreground mt-1.5">
                      {sc.title} — revisar e publicar escala.
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>Escalas recentes</CardTitle>
              <CardDescription>Últimos planejamentos salvos e atividade do sistema</CardDescription>
            </div>
            <Link
              href="/historico"
              className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
            >
              <span>Histórico completo</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="space-y-5">
            {schedules.length === 0 ? (
              <EmptyState
                title="Nenhuma escala gerada"
                description="Crie sua primeira escala semanal usando o gerador inteligente."
              />
            ) : (
              <div className="divide-y divide-border">
                {schedules.map((sc) => (
                  <div key={sc.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{sc.title}</p>
                      <p className="text-xs text-text-secondary tabular-nums">
                        {formatDateRangeBR(sc.startDate, sc.endDate)} • Modo {sc.seasonMode} • v{sc.version}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {sc.violations.length > 0 && (
                        <Badge variant="danger">{sc.violations.length} conflito(s)</Badge>
                      )}
                      <Badge variant={sc.status === 'PUBLICADA' ? 'success' : 'warning'}>
                        {sc.status === 'PUBLICADA' ? 'Publicada' : 'Rascunho'}
                      </Badge>
                      <Link
                        href={`/escalas?id=${sc.id}`}
                        className="text-xs font-semibold text-primary hover:underline px-2 py-1"
                      >
                        Abrir
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {logs.length > 0 && (
              <div className="pt-3 border-t border-border">
                <p className="text-xs font-semibold text-text-secondary mb-2">Auditoria recente</p>
                <ul className="space-y-1.5">
                  {logs.map((log) => (
                    <li
                      key={log.id}
                      className="text-xs text-text-secondary flex items-baseline gap-2 border-l-2 border-primary/50 pl-2.5"
                    >
                      <span className="font-medium text-foreground shrink-0">{log.action}:</span>
                      <span className="truncate">{log.details}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Consolidated Network Overview (Multi-Unit) */}
      {stores.length > 1 && (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Visão consolidada da rede</CardTitle>
              <CardDescription>
                Acompanhe todas as unidades cadastradas e alterne rapidamente entre lojas
              </CardDescription>
            </div>
            <Link
              href="/unidades"
              className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
            >
              <span>Gerenciar unidades</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {stores.map((st) => {
                const isCurrent = st.id === activeStoreId;
                return (
                  <div
                    key={st.id}
                    className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
                      isCurrent
                        ? 'border-primary bg-primary-light/40'
                        : 'border-border bg-surface-secondary/30'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground truncate">{st.name}</p>
                      <p className="text-[11px] text-text-secondary tabular-nums">
                        {st._count.employees} colaboradores • {st._count.schedules} escalas
                      </p>
                    </div>
                    {isCurrent ? (
                      <Badge variant="primary">Em uso</Badge>
                    ) : (
                      <form action={switchStoreAction.bind(null, st.id)}>
                        <button
                          type="submit"
                          className="h-7 px-2.5 rounded-lg border border-border bg-surface hover:bg-surface-secondary text-xs font-medium text-foreground"
                        >
                          Acessar
                        </button>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
