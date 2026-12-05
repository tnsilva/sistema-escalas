'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import {
  Calendar,
  Download,
  Printer,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  GitCompare,
  SlidersHorizontal,
  Clock,
  Coffee,
  Zap,
} from 'lucide-react';
import {
  publishScheduleAction,
  updateShiftDetailsAction,
  updateShiftManualAction,
} from '@/app/actions';
import { validateScheduleShifts, type ValidationWarning } from '@/lib/validator';
import { formatDateBR, formatDateRangeBR } from '@/lib/date-br';
import {
  resolveShiftPresetForDay,
  pickStaggeredBreak,
  type ShiftTemplateLite,
} from '@/lib/shift-times';
import { Card, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmployeeAvatar } from '@/components/ui/EmployeeAvatar';
import { AlertBanner } from '@/components/feedback/Feedback';
import { useToast } from '@/components/feedback/ToastProvider';
import { SidePanel } from '@/components/ui/SidePanel';

interface Props {
  schedule: {
    id: string;
    title: string;
    startDate: string;
    endDate: string;
    status: string;
    seasonMode: string;
  };
  employees: Array<{
    id: string;
    name: string;
    role: string;
    canOperateCashier: boolean;
    canOpenStore: boolean;
    canCloseStore: boolean;
  }>;
  shifts: Array<{
    id: string;
    employeeId: string;
    date: string;
    dayOfWeek: number;
    shiftType: string;
    startTime: string | null;
    endTime: string | null;
    breakStart: string | null;
    breakEnd: string | null;
    isManual: boolean;
  }>;
  warnings: ValidationWarning[];
  versions: Array<{
    id: string;
    versionNumber: number;
    status: string;
    createdAt: Date;
    snapshotJson: string;
  }>;
  config?: {
    regimeType: string;
    minOpeningStaff: number;
    minClosingStaff: number;
    requireCashierClosing: boolean;
    supervisorPairRule: boolean;
    maxConsecutiveDays?: number;
    maxWeeklyHours?: number;
    maxDailyHours?: number;
    minRestHours?: number;
    maxNightShiftsPerWeek?: number;
  };
  coverageRequirements?: Array<{
    dayOfWeek: number | null;
    specificDate: string | null;
    startTime: string;
    endTime: string;
    minStaff: number;
  }>;
  laborParams?: Array<{
    code: string;
    value: string;
    valueType: string;
  }>;
  shiftTemplates?: ShiftTemplateLite[];
}

type ViewMode = 'DAILY' | 'WEEKLY' | 'CALENDAR' | 'MONTHLY';

type SnapshotShift = {
  employeeId: string;
  date: string;
  shiftType: string;
  startTime: string | null;
  endTime: string | null;
};

const SHIFT_STYLES: Record<string, string> = {
  FOLGA: 'bg-surface-secondary text-text-secondary border-border',
  ABERTURA: 'bg-warning-bg text-warning border-warning/30',
  INTERMEDIARIO: 'bg-info-bg text-info border-info/30',
  FECHAMENTO: 'bg-primary-light text-primary border-primary/25',
};

const DAY_NAMES = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const DEFAULT_TIMES: Record<string, { start: string; end: string; bStart: string; bEnd: string }> = {
  ABERTURA: { start: '10:00', end: '19:24', bStart: '13:30', bEnd: '14:30' },
  INTERMEDIARIO: { start: '11:00', end: '20:24', bStart: '14:30', bEnd: '15:30' },
  FECHAMENTO: { start: '12:36', end: '22:00', bStart: '16:30', bEnd: '17:30' },
};

function parseSnapshot(snapshotJson: string): SnapshotShift[] {
  try {
    return JSON.parse(snapshotJson) as SnapshotShift[];
  } catch {
    return [];
  }
}

function snapshotMap(snapshot: SnapshotShift[]) {
  const map = new Map<string, SnapshotShift>();
  for (const s of snapshot) {
    map.set(`${s.employeeId}|${s.date}`, s);
  }
  return map;
}

function timeToMinutes(t: string | null | undefined) {
  if (!t) return 0;
  const [h, m] = t.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export default function ScheduleGrid({
  schedule,
  employees,
  shifts,
  warnings,
  versions,
  config,
  coverageRequirements = [],
  laborParams = [],
  shiftTemplates = [],
}: Props) {
  const [isPending, startTransition] = useTransition();
  const { showToast } = useToast();
  const [localShifts, setLocalShifts] = useState(shifts);
  const [filterEmp, setFilterEmp] = useState<string>('ALL');
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('WEEKLY');
  const [editingCellId, setEditingCellId] = useState<string | null>(null);

  useEffect(() => {
    setLocalShifts(shifts);
  }, [shifts]);

  const uniqueDates = Array.from(new Set(localShifts.map((s) => s.date))).sort();
  const [selectedDate, setSelectedDate] = useState<string>(uniqueDates[0] || '');
  const [baseVersion, setBaseVersion] = useState<number | null>(versions[0]?.versionNumber ?? null);
  const [compareVersion, setCompareVersion] = useState<number | null>(versions[1]?.versionNumber ?? null);

  // Instant client-side conflict detection & prediction
  const liveWarnings = useMemo(() => {
    if (!config) return warnings;
    return validateScheduleShifts(
      localShifts,
      employees,
      config,
      coverageRequirements,
      laborParams
    );
  }, [localShifts, employees, config, coverageRequirements, laborParams, warnings]);

  const warningsByDate = useMemo(() => {
    const map = new Map<string, ValidationWarning[]>();
    for (const w of liveWarnings) {
      const list = map.get(w.date) || [];
      list.push(w);
      map.set(w.date, list);
    }
    return map;
  }, [liveWarnings]);

  const autopilotSuggestions = useMemo(() => {
    const suggestions: Array<{
      id: string;
      label: string;
      shiftId: string;
      newType: string;
    }> = [];

    for (const w of liveWarnings) {
      if (!w.date || w.date === 'Semana') continue;
      const dayShifts = localShifts.filter((s) => s.date === w.date);

      if (w.message.includes('Supervisora e Substituta')) {
        const subOff = dayShifts.find(
          (s) => s.shiftType === 'FOLGA' && employees.find((e) => e.id === s.employeeId)?.role === 'SUBSTITUTA'
        );
        if (subOff) {
          const emp = employees.find((e) => e.id === subOff.employeeId);
          suggestions.push({
            id: `fix-sup-${w.date}`,
            label: `Escalar ${emp?.name || 'Substituta'} no Intermediário em ${w.date}`,
            shiftId: subOff.id,
            newType: 'INTERMEDIARIO',
          });
        }
      } else if (w.message.includes('caixa escalada no fechamento')) {
        const availCashier = dayShifts.find(
          (s) =>
            s.shiftType !== 'FECHAMENTO' &&
            s.shiftType !== 'FOLGA' &&
            employees.find((e) => e.id === s.employeeId)?.canOperateCashier
        );
        if (availCashier) {
          const emp = employees.find((e) => e.id === availCashier.employeeId);
          suggestions.push({
            id: `fix-cashier-${w.date}`,
            label: `Mover ${emp?.name || 'Caixa'} para Fechamento em ${w.date}`,
            shiftId: availCashier.id,
            newType: 'FECHAMENTO',
          });
        }
      } else if (w.message.includes('habilitada para abrir')) {
        const availOpener = dayShifts.find(
          (s) =>
            s.shiftType !== 'ABERTURA' &&
            s.shiftType !== 'FOLGA' &&
            employees.find((e) => e.id === s.employeeId)?.canOpenStore
        );
        if (availOpener) {
          const emp = employees.find((e) => e.id === availOpener.employeeId);
          suggestions.push({
            id: `fix-open-${w.date}`,
            label: `Mover ${emp?.name || 'Colaborador'} para Abertura em ${w.date}`,
            shiftId: availOpener.id,
            newType: 'ABERTURA',
          });
        }
      }
    }

    return suggestions.slice(0, 4);
  }, [liveWarnings, localShifts, employees]);

  const comparisonChanges = useMemo(() => {
    if (!baseVersion || !compareVersion || baseVersion === compareVersion) return new Set<string>();

    const base = versions.find((v) => v.versionNumber === baseVersion);
    const compare = versions.find((v) => v.versionNumber === compareVersion);
    if (!base || !compare) return new Set<string>();

    const baseMap = snapshotMap(parseSnapshot(base.snapshotJson));
    const compareMap = snapshotMap(parseSnapshot(compare.snapshotJson));

    const keys = new Set<string>(Array.from(baseMap.keys()).concat(Array.from(compareMap.keys())));
    const changed = new Set<string>();

    keys.forEach((key) => {
      const a = baseMap.get(key);
      const b = compareMap.get(key);
      const diff =
        !a ||
        !b ||
        a.shiftType !== b.shiftType ||
        a.startTime !== b.startTime ||
        a.endTime !== b.endTime;
      if (diff) changed.add(key);
    });

    return changed;
  }, [baseVersion, compareVersion, versions]);

  const handleShiftChange = (shiftId: string, newType: string) => {
    setSuccessMessage(null);
    setErrorMessage(null);

    setLocalShifts((prev) => {
      const target = prev.find((s) => s.id === shiftId);
      if (!target) return prev;
      const siblingBreaks = prev
        .filter((s) => s.id !== shiftId && s.date === target.date && s.shiftType === newType)
        .map((s) => ({ breakStart: s.breakStart, breakEnd: s.breakEnd }));

      return prev.map((s) => {
        if (s.id !== shiftId) return s;
        if (newType === 'FOLGA') {
          return {
            ...s,
            shiftType: 'FOLGA',
            startTime: null,
            endTime: null,
            breakStart: null,
            breakEnd: null,
            isManual: true,
          };
        }
        const preset = resolveShiftPresetForDay(
          newType,
          s.dayOfWeek,
          schedule.seasonMode || 'NORMAL',
          shiftTemplates
        );
        const fallback = DEFAULT_TIMES[newType] || DEFAULT_TIMES.INTERMEDIARIO;
        const resolved = preset || {
          startTime: fallback.start,
          endTime: fallback.end,
          breakStart: fallback.bStart,
          breakEnd: fallback.bEnd,
        };
        const staggered = pickStaggeredBreak(resolved, siblingBreaks);
        return {
          ...s,
          shiftType: newType,
          startTime: resolved.startTime,
          endTime: resolved.endTime,
          breakStart: staggered.breakStart,
          breakEnd: staggered.breakEnd,
          isManual: true,
        };
      });
    });

    startTransition(async () => {
      await updateShiftManualAction(shiftId, schedule.id, newType);
    });
  };

  const handleShiftDetailsSave = (
    shiftId: string,
    payload: {
      shiftType: string;
      startTime: string | null;
      endTime: string | null;
      breakStart: string | null;
      breakEnd: string | null;
    }
  ) => {
    setSuccessMessage(null);
    setErrorMessage(null);

    setLocalShifts((prev) =>
      prev.map((s) =>
        s.id === shiftId
          ? {
              ...s,
              shiftType: payload.shiftType,
              startTime: payload.shiftType === 'FOLGA' ? null : payload.startTime,
              endTime: payload.shiftType === 'FOLGA' ? null : payload.endTime,
              breakStart: payload.shiftType === 'FOLGA' ? null : payload.breakStart,
              breakEnd: payload.shiftType === 'FOLGA' ? null : payload.breakEnd,
              isManual: true,
            }
          : s
      )
    );

    startTransition(async () => {
      await updateShiftDetailsAction(shiftId, schedule.id, payload);
      setSuccessMessage('Turno atualizado e revalidado.');
      showToast({
        variant: 'success',
        title: 'Turno atualizado',
        description: 'A escala foi revalidada com as alterações.',
      });
    });
  };

  const handlePublish = () => {
    setSuccessMessage(null);
    setErrorMessage(null);
    showToast({
      variant: 'info',
      title: 'Validando escala...',
      description: 'Verificando todas as regras antes de publicar.',
    });
    startTransition(async () => {
      try {
        const res = await publishScheduleAction(schedule.id);
        if (res?.success) {
          setSuccessMessage('Escala publicada com sucesso.');
          showToast({
            variant: 'success',
            title: 'Escala publicada',
            description: 'A equipe já pode consultar os turnos.',
          });
        }
      } catch (error) {
        const msg = error instanceof Error ? error.message : 'Falha ao publicar escala.';
        setErrorMessage(msg);
        showToast({
          variant: 'error',
          title: 'Publicação bloqueada',
          description: msg,
        });
      }
    });
  };

  const handleExportCSV = () => {
    const header = ['Colaborador', 'Cargo', ...uniqueDates];
    const rows = employees.map((emp) => {
      const cols = uniqueDates.map((date) => {
        const s = localShifts.find((x) => x.employeeId === emp.id && x.date === date);
        if (!s || s.shiftType === 'FOLGA') return 'FOLGA';
        return `${s.shiftType} (${s.startTime}-${s.endTime} | Int: ${s.breakStart}-${s.breakEnd})`;
      });
      return [emp.name, emp.role, ...cols];
    });

    const csvContent =
      'data:text/csv;charset=utf-8,\uFEFF' +
      [header, ...rows].map((e) => e.map((v) => `"${v}"`).join(';')).join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `escala_${schedule.startDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const visibleEmployees =
    filterEmp === 'ALL' ? employees : employees.filter((e) => e.id === filterEmp);

  const summary = useMemo(() => {
    let totalMinutes = 0;
    let folgas = 0;
    let ativos = 0;
    for (const s of localShifts) {
      if (s.shiftType === 'FOLGA') {
        folgas++;
      } else {
        ativos++;
        const gross = timeToMinutes(s.endTime) - timeToMinutes(s.startTime);
        const brk =
          s.breakStart && s.breakEnd
            ? Math.max(0, timeToMinutes(s.breakEnd) - timeToMinutes(s.breakStart))
            : 0;
        totalMinutes += Math.max(0, gross - brk);
      }
    }
    return {
      horas: Math.round(totalMinutes / 60),
      folgas,
      ativos,
      blocking: liveWarnings.filter((w) => w.severity === 'ERROR').length,
      alerts: liveWarnings.filter((w) => w.severity !== 'ERROR').length,
    };
  }, [localShifts, liveWarnings]);

  const monthlySummary = visibleEmployees.map((emp) => {
    const empShifts = localShifts.filter((s) => s.employeeId === emp.id);
    return {
      emp,
      abertura: empShifts.filter((s) => s.shiftType === 'ABERTURA').length,
      intermediario: empShifts.filter((s) => s.shiftType === 'INTERMEDIARIO').length,
      fechamento: empShifts.filter((s) => s.shiftType === 'FECHAMENTO').length,
      folga: empShifts.filter((s) => s.shiftType === 'FOLGA').length,
    };
  });

  // Calendar matrix aligned to DOM (0) .. SAB (6)
  const calendarCells = useMemo(() => {
    if (uniqueDates.length === 0) return [];
    const firstDow = new Date(`${uniqueDates[0]}T12:00:00`).getDay();
    const cells: Array<string | null> = Array.from({ length: firstDow }, () => null);
    for (const d of uniqueDates) cells.push(d);
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [uniqueDates]);

  const editingCell = editingCellId ? localShifts.find((s) => s.id === editingCellId) : null;
  const editingEmployee = editingCell
    ? employees.find((e) => e.id === editingCell.employeeId)
    : null;

  return (
    <div className="space-y-4">
      {/* Schedule Header & Actions */}
      <Card className="print:border-none print:shadow-none">
        <CardContent className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-bold text-foreground">{schedule.title}</h3>
              <Badge variant={schedule.status === 'PUBLICADA' ? 'success' : 'warning'}>
                {schedule.status === 'PUBLICADA' ? 'Publicada' : 'Rascunho'}
              </Badge>
              <Badge variant="neutral">Modo {schedule.seasonMode}</Badge>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-primary">
                <Zap className="w-3 h-3" />
                Detecção instantânea ativa
              </span>
            </div>
            <p className="text-xs text-text-secondary tabular-nums flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-text-muted" />
              <span>
                Período: {formatDateRangeBR(schedule.startDate, schedule.endDate)}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <select
              aria-label="Filtrar colaborador"
              value={filterEmp}
              onChange={(e) => setFilterEmp(e.target.value)}
              className="h-8 px-2.5 rounded-lg border border-border bg-surface text-xs text-foreground"
            >
              <option value="ALL">Toda a equipe</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>

            <div className="inline-flex flex-wrap rounded-lg border border-border bg-surface-secondary p-0.5">
              {(
                [
                  ['WEEKLY', 'Semanal'],
                  ['CALENDAR', 'Calendário (Folgas)'],
                  ['DAILY', 'Diário'],
                  ['MONTHLY', 'Resumo'],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setViewMode(mode)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                    viewMode === mode
                      ? 'bg-surface text-foreground shadow-soft'
                      : 'text-text-secondary hover:text-foreground'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <Button type="button" variant="outline" size="sm" onClick={handleExportCSV}>
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </Button>

            <Button type="button" variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimir</span>
            </Button>

            {schedule.status !== 'PUBLICADA' && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={isPending}
                onClick={handlePublish}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Publicar Escala</span>
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 print:hidden">
        <div className="bg-surface border border-border rounded-xl px-3.5 py-2.5">
          <p className="text-[11px] text-text-muted">Equipe</p>
          <p className="text-base font-bold text-foreground tabular-nums">{visibleEmployees.length}</p>
        </div>
        <div className="bg-surface border border-border rounded-xl px-3.5 py-2.5">
          <p className="text-[11px] text-text-muted">Turnos ativos</p>
          <p className="text-base font-bold text-foreground tabular-nums">{summary.ativos}</p>
        </div>
        <div className="bg-surface border border-border rounded-xl px-3.5 py-2.5">
          <p className="text-[11px] text-text-muted">Folgas</p>
          <p className="text-base font-bold text-foreground tabular-nums">{summary.folgas}</p>
        </div>
        <div className="bg-surface border border-border rounded-xl px-3.5 py-2.5">
          <p className="text-[11px] text-text-muted">Horas planejadas</p>
          <p className="text-base font-bold text-foreground tabular-nums">{summary.horas}h</p>
        </div>
        <div className="bg-surface border border-border rounded-xl px-3.5 py-2.5 col-span-2 sm:col-span-1">
          <p className="text-[11px] text-text-muted">Validação em tempo real</p>
          <p
            className={`text-base font-bold tabular-nums ${
              summary.blocking > 0
                ? 'text-danger'
                : summary.alerts > 0
                ? 'text-warning'
                : 'text-success'
            }`}
          >
            {liveWarnings.length > 0 ? `${liveWarnings.length} alerta(s)` : 'Conforme'}
          </p>
        </div>
      </div>

      {/* Version Comparison */}
      <Card className="print:hidden">
        <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <GitCompare className="w-4 h-4 text-primary shrink-0" />
            <h4 className="text-sm font-semibold text-foreground">Comparacao visual de versoes</h4>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Versão base"
              value={baseVersion ?? ''}
              onChange={(e) => setBaseVersion(Number(e.target.value) || null)}
              className="h-8 px-2.5 rounded-lg border border-border bg-surface text-xs text-foreground"
            >
              {versions.map((v) => (
                <option key={v.id} value={v.versionNumber}>
                  Base v{v.versionNumber} ({v.status})
                </option>
              ))}
            </select>
            <select
              aria-label="Versão de comparação"
              value={compareVersion ?? ''}
              onChange={(e) => setCompareVersion(Number(e.target.value) || null)}
              className="h-8 px-2.5 rounded-lg border border-border bg-surface text-xs text-foreground"
            >
              {versions.map((v) => (
                <option key={v.id} value={v.versionNumber}>
                  Comparar v{v.versionNumber} ({v.status})
                </option>
              ))}
            </select>
            <span className="text-xs text-text-secondary">
              Células destacadas em amarelo indicam alterações entre versões.
            </span>
          </div>
        </CardContent>
      </Card>

      {successMessage && (
        <AlertBanner variant="success" title="Sucesso" description={successMessage} className="print:hidden" />
      )}

      {errorMessage && (
        <AlertBanner variant="danger" title="Não foi possível publicar" description={errorMessage} className="print:hidden" />
      )}

      {liveWarnings.length > 0 && (
        <Card className="border-warning/40 bg-warning-bg/50 print:hidden">
          <CardContent className="p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {summary.blocking > 0 ? (
                  <ShieldAlert className="w-4 h-4 text-danger" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-warning" />
                )}
                <h4 className="text-sm font-semibold text-foreground">
                  Conflitos e Alertas Detectados ({liveWarnings.length})
                </h4>
              </div>
              {summary.blocking > 0 && (
                <Badge variant="danger">{summary.blocking} regra(s) obrigatória(s)</Badge>
              )}
            </div>
            <ul className="space-y-1 text-xs text-text-secondary">
              {liveWarnings.map((w, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <Badge variant={w.severity === 'ERROR' ? 'danger' : 'warning'} className="mt-0.5">
                    {w.severity === 'ERROR' ? 'Obrigatória' : 'Aviso'}
                  </Badge>
                  <span>
                    <strong className="text-foreground tabular-nums">[{formatDateBR(w.date)}]</strong> {w.message}
                  </span>
                </li>
              ))}
            </ul>
            {autopilotSuggestions.length > 0 && (
              <div className="pt-2 border-t border-warning/30 space-y-1.5">
                <p className="text-[11px] font-semibold text-foreground">
                  Sugestões rápidas de correção:
                </p>
                <div className="flex flex-wrap gap-2">
                  {autopilotSuggestions.map((sug) => (
                    <button
                      key={sug.id}
                      type="button"
                      disabled={isPending}
                      onClick={() => handleShiftChange(sug.shiftId, sug.newType)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface border border-border hover:border-primary text-xs font-medium text-foreground shadow-soft transition-colors"
                    >
                      <Zap className="w-3 h-3 text-primary" />
                      <span>{sug.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* CALENDAR VIEW (Escala de Folgas — DOM..SAB) */}
      {viewMode === 'CALENDAR' && (
        <Card className="overflow-hidden">
          <CardContent className="p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-foreground">
                  Calendário de Folgas e Cobertura
                </h4>
                <p className="text-xs text-text-secondary">
                  Visualização mensal por dia da semana exibindo quem folga em cada data e alertas instantâneos.
                </p>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-text-secondary">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-success" /> Sem conflitos
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-danger" /> Conflito detectado
                </span>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-2 text-center text-xs font-semibold text-text-secondary pb-1 border-b border-border">
              {DAY_NAMES.map((d) => (
                <div key={d} className="py-1 uppercase tracking-wider text-[11px]">
                  {d}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-7 gap-2">
              {calendarCells.map((date, idx) => {
                if (!date) {
                  return (
                    <div
                      key={`empty-${idx}`}
                      className="hidden sm:block min-h-[112px] rounded-xl bg-surface-secondary/30 border border-border/50"
                    />
                  );
                }

                const dayShifts = localShifts.filter((s) => s.date === date);
                const offPeople = dayShifts
                  .filter((s) => s.shiftType === 'FOLGA')
                  .map((s) => employees.find((e) => e.id === s.employeeId)?.name)
                  .filter(Boolean) as string[];
                const workingCount = dayShifts.filter((s) => s.shiftType !== 'FOLGA').length;
                const dayWarnings = warningsByDate.get(date) || [];
                const hasError = dayWarnings.some((w) => w.severity === 'ERROR');
                const hasWarn = dayWarnings.length > 0 && !hasError;

                return (
                  <button
                    key={date}
                    type="button"
                    onClick={() => {
                      setSelectedDate(date);
                      setViewMode('DAILY');
                    }}
                    className={`text-left min-h-[112px] p-2.5 rounded-xl border transition-colors flex flex-col justify-between gap-2 hover:border-primary/50 ${
                      hasError
                        ? 'border-danger/40 bg-danger-bg/30'
                        : hasWarn
                        ? 'border-warning/40 bg-warning-bg/30'
                        : 'border-border bg-surface'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 w-full">
                      <span className="text-xs font-bold text-foreground tabular-nums">
                        {date.slice(8)}/{date.slice(5, 7)}
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-1.5 py-0.5 rounded tabular-nums ${
                          hasError
                            ? 'bg-danger text-white'
                            : hasWarn
                            ? 'bg-warning text-white'
                            : 'bg-success-bg text-success'
                        }`}
                      >
                        {workingCount} trab.
                      </span>
                    </div>

                    <div className="space-y-1 flex-1">
                      <p className="text-[10px] font-semibold text-text-muted uppercase">
                        Folgas ({offPeople.length})
                      </p>
                      {offPeople.length === 0 ? (
                        <p className="text-[11px] text-text-muted italic">Nenhuma folga</p>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {offPeople.map((name) => (
                            <span
                              key={name}
                              className="inline-block px-1.5 py-0.5 rounded bg-surface-secondary text-foreground text-[10px] font-medium border border-border"
                            >
                              {name}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* DAILY VIEW */}
      {viewMode === 'DAILY' && (
        <Card>
          <CardContent className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <label htmlFor="daily-date" className="text-xs font-medium text-text-secondary">
                  Data selecionada:
                </label>
                <select
                  id="daily-date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="h-8 px-2.5 rounded-lg border border-border bg-surface text-xs text-foreground tabular-nums"
                >
                  {uniqueDates.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              {(warningsByDate.get(selectedDate) || []).length > 0 && (
                <Badge variant="danger">
                  {(warningsByDate.get(selectedDate) || []).length} alerta(s) nesta data
                </Badge>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {visibleEmployees.map((emp) => {
                const cell = localShifts.find(
                  (s) => s.employeeId === emp.id && s.date === selectedDate
                );
                if (!cell) return null;
                const changed = comparisonChanges.has(`${emp.id}|${selectedDate}`);
                return (
                  <div
                    key={emp.id}
                    className={`p-3.5 rounded-xl border transition-colors ${
                      SHIFT_STYLES[cell.shiftType] || 'bg-surface-secondary border-border'
                    } ${changed ? 'ring-2 ring-warning' : ''}`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <EmployeeAvatar name={emp.name} size="sm" />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-foreground truncate">{emp.name}</p>
                          <p className="text-[10px] text-text-muted">{emp.role}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditingCellId(cell.id)}
                        className="p-1 rounded hover:bg-surface/60 text-text-secondary"
                        title="Editar horário e intervalo"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <select
                      disabled={isPending}
                      value={cell.shiftType}
                      onChange={(e) => handleShiftChange(cell.id, e.target.value)}
                      className="w-full h-8 px-2 rounded-lg border border-border/60 bg-surface/80 text-foreground font-semibold text-xs"
                    >
                      <option value="FOLGA">FOLGA</option>
                      <option value="ABERTURA">ABERTURA</option>
                      <option value="INTERMEDIARIO">INTERMEDIARIO</option>
                      <option value="FECHAMENTO">FECHAMENTO</option>
                    </select>
                    {cell.shiftType !== 'FOLGA' && (
                      <div className="text-[11px] mt-2 text-foreground tabular-nums flex items-center justify-between">
                        <span>
                          {cell.startTime} – {cell.endTime}
                        </span>
                        {cell.breakStart && (
                          <span className="text-text-muted">
                            Int: {cell.breakStart}–{cell.breakEnd}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* WEEKLY GRID */}
      {viewMode === 'WEEKLY' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-surface-secondary text-text-secondary border-b border-border">
                  <th className="p-3.5 font-semibold min-w-[180px]">Colaborador</th>
                  {uniqueDates.map((date) => {
                    const dow = new Date(`${date}T12:00:00`).getDay();
                    const dayWarns = warningsByDate.get(date) || [];
                    const hasErr = dayWarns.some((w) => w.severity === 'ERROR');
                    return (
                      <th key={date} className="p-2.5 text-center min-w-[142px]">
                        <div className="flex items-center justify-center gap-1">
                          <span className="font-semibold text-foreground">{DAY_NAMES[dow]}</span>
                          {dayWarns.length > 0 && (
                            <span
                              title={dayWarns.map((w) => w.message).join(' | ')}
                              className={`w-2 h-2 rounded-full ${
                                hasErr ? 'bg-danger' : 'bg-warning'
                              }`}
                            />
                          )}
                        </div>
                        <div className="text-[11px] font-normal text-text-muted tabular-nums">
                          {formatDateBR(date).slice(0, 5)}
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {visibleEmployees.map((emp) => (
                  <tr key={emp.id} className="hover:bg-surface-secondary/40 transition-colors">
                    <td className="p-3">
                      <div className="flex items-center gap-2.5">
                        <EmployeeAvatar name={emp.name} size="sm" />
                        <div className="min-w-0">
                          <div className="font-semibold text-foreground truncate">{emp.name}</div>
                          <div className="text-[10px] text-text-muted">{emp.role}</div>
                        </div>
                      </div>
                    </td>
                    {uniqueDates.map((date) => {
                      const cell = localShifts.find(
                        (s) => s.employeeId === emp.id && s.date === date
                      );
                      if (!cell) return <td key={date} className="p-2" />;
                      const changed = comparisonChanges.has(`${emp.id}|${date}`);
                      return (
                        <td key={date} className="p-2 align-top">
                          <div
                            className={`p-2 rounded-lg border transition-colors ${
                              SHIFT_STYLES[cell.shiftType] || 'bg-surface-secondary border-border'
                            } ${changed ? 'ring-2 ring-warning' : ''}`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <select
                                disabled={isPending}
                                value={cell.shiftType}
                                onChange={(e) => handleShiftChange(cell.id, e.target.value)}
                                className="w-full bg-transparent font-semibold text-[11px] focus:outline-none cursor-pointer text-foreground"
                              >
                                <option value="FOLGA" className="bg-surface text-foreground">
                                  FOLGA
                                </option>
                                <option value="ABERTURA" className="bg-surface text-foreground">
                                  ABERTURA
                                </option>
                                <option value="INTERMEDIARIO" className="bg-surface text-foreground">
                                  INTERMEDIARIO
                                </option>
                                <option value="FECHAMENTO" className="bg-surface text-foreground">
                                  FECHAMENTO
                                </option>
                              </select>
                              <button
                                type="button"
                                onClick={() => setEditingCellId(cell.id)}
                                title="Editar horário e intervalo"
                                className="p-0.5 rounded hover:bg-surface/60 text-text-muted hover:text-foreground shrink-0 print:hidden"
                              >
                                <SlidersHorizontal className="w-3 h-3" />
                              </button>
                            </div>
                            {cell.shiftType !== 'FOLGA' && (
                              <div className="mt-1.5 text-[10px] text-text-secondary tabular-nums leading-tight space-y-0.5">
                                <div className="font-medium text-foreground">
                                  {cell.startTime} – {cell.endTime}
                                </div>
                                {cell.breakStart && (
                                  <div className="text-text-muted">
                                    Int: {cell.breakStart}–{cell.breakEnd}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* MONTHLY / SUMMARY VIEW */}
      {viewMode === 'MONTHLY' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-surface-secondary text-text-secondary border-b border-border text-xs">
                <tr>
                  <th className="p-3.5 text-left font-semibold">Colaborador</th>
                  <th className="p-3.5 text-left font-semibold">Abertura</th>
                  <th className="p-3.5 text-left font-semibold">Intermediário</th>
                  <th className="p-3.5 text-left font-semibold">Fechamento</th>
                  <th className="p-3.5 text-left font-semibold">Folgas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border tabular-nums">
                {monthlySummary.map((row) => (
                  <tr key={row.emp.id} className="hover:bg-surface-secondary/40">
                    <td className="p-3.5 font-medium text-foreground">
                      <div className="flex items-center gap-2.5">
                        <EmployeeAvatar name={row.emp.name} size="sm" />
                        <div>
                          <p>{row.emp.name}</p>
                          <p className="text-[11px] text-text-muted">{row.emp.role}</p>
                        </div>
                      </div>
                    </td>
                    <td className="p-3.5">{row.abertura}</td>
                    <td className="p-3.5">{row.intermediario}</td>
                    <td className="p-3.5">{row.fechamento}</td>
                    <td className="p-3.5">{row.folga}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Contextual Side Panel with Custom Shift Hours */}
      <SidePanel
        open={Boolean(editingCell)}
        onClose={() => setEditingCellId(null)}
        title={editingEmployee ? editingEmployee.name : 'Detalhes do turno'}
        subtitle={
          editingCell
            ? `${formatDateBR(editingCell.date)} • ${editingEmployee?.role || ''}`
            : undefined
        }
      >
        {editingCell && (
          <ShiftDetailsForm
            key={editingCell.id}
            cell={editingCell}
            seasonMode={schedule.seasonMode || 'NORMAL'}
            shiftTemplates={shiftTemplates}
            siblingShifts={localShifts.filter(
              (s) => s.id !== editingCell.id && s.date === editingCell.date
            )}
            isPending={isPending}
            onSave={(payload) => {
              handleShiftDetailsSave(editingCell.id, payload);
              setEditingCellId(null);
            }}
          />
        )}
      </SidePanel>
    </div>
  );
}

function ShiftDetailsForm({
  cell,
  seasonMode,
  shiftTemplates,
  siblingShifts,
  isPending,
  onSave,
}: {
  cell: Props['shifts'][number];
  seasonMode: string;
  shiftTemplates: ShiftTemplateLite[];
  siblingShifts: Props['shifts'];
  isPending: boolean;
  onSave: (payload: {
    shiftType: string;
    startTime: string | null;
    endTime: string | null;
    breakStart: string | null;
    breakEnd: string | null;
  }) => void;
}) {
  const initialPreset = resolveShiftPresetForDay(
    cell.shiftType,
    cell.dayOfWeek,
    seasonMode,
    shiftTemplates
  );
  const initialBreak = initialPreset
    ? pickStaggeredBreak(
        initialPreset,
        siblingShifts.filter((s) => s.shiftType === cell.shiftType)
      )
    : null;

  const [shiftType, setShiftType] = useState(cell.shiftType);
  const [startTime, setStartTime] = useState(cell.startTime || initialPreset?.startTime || '10:00');
  const [endTime, setEndTime] = useState(cell.endTime || initialPreset?.endTime || '19:24');
  const [breakStart, setBreakStart] = useState(
    cell.breakStart || initialBreak?.breakStart || '13:00'
  );
  const [breakEnd, setBreakEnd] = useState(cell.breakEnd || initialBreak?.breakEnd || '14:00');

  const handleTypeChange = (nextType: string) => {
    setShiftType(nextType);
    const resolved = resolveShiftPresetForDay(nextType, cell.dayOfWeek, seasonMode, shiftTemplates);
    if (resolved) {
      const staggered = pickStaggeredBreak(
        resolved,
        siblingShifts.filter((s) => s.shiftType === nextType)
      );
      setStartTime(resolved.startTime);
      setEndTime(resolved.endTime);
      setBreakStart(staggered.breakStart);
      setBreakEnd(staggered.breakEnd);
    }
  };

  const applyPreset = (type: string, start: string, end: string, bStart: string, bEnd: string) => {
    setShiftType(type);
    setStartTime(start);
    setEndTime(end);
    setBreakStart(bStart);
    setBreakEnd(bEnd);
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <p className="text-xs font-medium text-text-secondary">Atalhos de horário</p>
        <div className="grid grid-cols-1 gap-1.5">
          <button
            type="button"
            onClick={() => applyPreset('ABERTURA', '10:00', '19:24', '13:30', '14:30')}
            className="text-left px-3 py-2 rounded-lg border border-border bg-surface-secondary/50 hover:bg-surface-secondary text-xs tabular-nums"
          >
            <strong>Manhã (Seg–Sex):</strong> 10:00 – 19:24
          </button>
          <button
            type="button"
            onClick={() => applyPreset('ABERTURA', '09:00', '18:24', '13:00', '14:00')}
            className="text-left px-3 py-2 rounded-lg border border-border bg-surface-secondary/50 hover:bg-surface-secondary text-xs tabular-nums"
          >
            <strong>Manhã (Sáb/Dom/Fer):</strong> 09:00 – 18:24
          </button>
          <button
            type="button"
            onClick={() => applyPreset('FECHAMENTO', '12:36', '22:00', '16:30', '17:30')}
            className="text-left px-3 py-2 rounded-lg border border-border bg-surface-secondary/50 hover:bg-surface-secondary text-xs tabular-nums"
          >
            <strong>Tarde / Fechamento:</strong> 12:36 – 22:00
          </button>
        </div>
      </div>

      <div className="space-y-3 pt-2 border-t border-border">
        <div>
          <label className="block text-xs font-medium text-text-secondary mb-1">Tipo de turno</label>
          <select
            value={shiftType}
            onChange={(e) => handleTypeChange(e.target.value)}
            className="w-full h-9 px-3 rounded-lg border border-border bg-surface text-sm text-foreground"
          >
            <option value="FOLGA">FOLGA</option>
            <option value="ABERTURA">ABERTURA</option>
            <option value="INTERMEDIARIO">INTERMEDIARIO</option>
            <option value="FECHAMENTO">FECHAMENTO</option>
          </select>
        </div>

        {shiftType !== 'FOLGA' && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1">
                  <Clock className="w-3 h-3 inline mr-1" />
                  Início
                </label>
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-border bg-surface text-sm text-foreground tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1">
                  <Clock className="w-3 h-3 inline mr-1" />
                  Término
                </label>
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-border bg-surface text-sm text-foreground tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1">
                  <Coffee className="w-3 h-3 inline mr-1" />
                  Início intervalo
                </label>
                <input
                  type="time"
                  value={breakStart}
                  onChange={(e) => setBreakStart(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-border bg-surface text-sm text-foreground tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1">
                  <Coffee className="w-3 h-3 inline mr-1" />
                  Fim intervalo
                </label>
                <input
                  type="time"
                  value={breakEnd}
                  onChange={(e) => setBreakEnd(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-border bg-surface text-sm text-foreground tabular-nums"
                />
              </div>
            </div>
          </>
        )}

        <Button
          type="button"
          variant="primary"
          className="w-full"
          disabled={isPending}
          onClick={() =>
            onSave({
              shiftType,
              startTime: shiftType === 'FOLGA' ? null : startTime,
              endTime: shiftType === 'FOLGA' ? null : endTime,
              breakStart: shiftType === 'FOLGA' ? null : breakStart,
              breakEnd: shiftType === 'FOLGA' ? null : breakEnd,
            })
          }
        >
          Salvar e revalidar
        </Button>
      </div>
    </div>
  );
}
