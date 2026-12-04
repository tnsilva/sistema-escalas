'use client';

import { useMemo, useState, useTransition } from 'react';
import { publishScheduleAction, updateShiftManualAction } from '@/app/actions';
import type { ValidationWarning } from '@/lib/validator';

interface Props {
  schedule: {
    id: string;
    title: string;
    startDate: string;
    endDate: string;
    status: string;
    seasonMode: string;
  };
  employees: Array<{ id: string; name: string; role: string }>;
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
}

type ViewMode = 'DAILY' | 'WEEKLY' | 'MONTHLY';

type SnapshotShift = {
  employeeId: string;
  date: string;
  shiftType: string;
  startTime: string | null;
  endTime: string | null;
};

const SHIFT_COLORS: Record<string, string> = {
  FOLGA: 'bg-rose-100 text-rose-900 border-rose-300',
  ABERTURA: 'bg-sky-100 text-sky-900 border-sky-300',
  INTERMEDIARIO: 'bg-amber-100 text-amber-900 border-amber-300',
  FECHAMENTO: 'bg-indigo-100 text-indigo-900 border-indigo-300',
};

const DAY_NAMES = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sab'];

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

export default function ScheduleGrid({ schedule, employees, shifts, warnings, versions }: Props) {
  const [isPending, startTransition] = useTransition();
  const [filterEmp, setFilterEmp] = useState<string>('ALL');
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('WEEKLY');

  const uniqueDates = Array.from(new Set(shifts.map((s) => s.date))).sort();
  const [selectedDate, setSelectedDate] = useState<string>(uniqueDates[0] || '');
  const [baseVersion, setBaseVersion] = useState<number | null>(versions[0]?.versionNumber ?? null);
  const [compareVersion, setCompareVersion] = useState<number | null>(versions[1]?.versionNumber ?? null);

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
    startTransition(async () => {
      await updateShiftManualAction(shiftId, schedule.id, newType);
    });
  };

  const handlePublish = () => {
    setSuccessMessage(null);
    setErrorMessage(null);
    startTransition(async () => {
      try {
        const res = await publishScheduleAction(schedule.id);
        if (res?.success) {
          setSuccessMessage('Escala publicada com sucesso.');
        }
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : 'Falha ao publicar escala.');
      }
    });
  };

  const handleExportCSV = () => {
    const header = ['Funcionaria', 'Cargo', ...uniqueDates];
    const rows = employees.map((emp) => {
      const cols = uniqueDates.map((date) => {
        const s = shifts.find((x) => x.employeeId === emp.id && x.date === date);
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

  const monthlySummary = visibleEmployees.map((emp) => {
    const empShifts = shifts.filter((s) => s.employeeId === emp.id);
    return {
      emp,
      abertura: empShifts.filter((s) => s.shiftType === 'ABERTURA').length,
      intermediario: empShifts.filter((s) => s.shiftType === 'INTERMEDIARIO').length,
      fechamento: empShifts.filter((s) => s.shiftType === 'FECHAMENTO').length,
      folga: empShifts.filter((s) => s.shiftType === 'FOLGA').length,
    };
  });

  return (
    <div className="space-y-4">
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4 print:border-none print:shadow-none">
        <div>
          <h3 className="text-lg font-bold text-slate-900">{schedule.title}</h3>
          <p className="text-xs text-slate-500">
            Periodo: {schedule.startDate} a {schedule.endDate} • Modo: {schedule.seasonMode} • Status:{' '}
            <strong>{schedule.status}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <select
            value={filterEmp}
            onChange={(e) => setFilterEmp(e.target.value)}
            className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs"
          >
            <option value="ALL">Todas as funcionarias</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>

          <button
            onClick={() => setViewMode('DAILY')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
              viewMode === 'DAILY' ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            Diario
          </button>
          <button
            onClick={() => setViewMode('WEEKLY')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
              viewMode === 'WEEKLY' ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            Semanal
          </button>
          <button
            onClick={() => setViewMode('MONTHLY')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
              viewMode === 'MONTHLY' ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            Mensal
          </button>

          <button
            onClick={handleExportCSV}
            className="bg-emerald-600 text-white px-3 py-1.5 rounded-lg text-xs font-semibold hover:bg-emerald-700"
          >
            Exportar Excel (CSV)
          </button>

          <button
            onClick={() => window.print()}
            className="bg-slate-700 text-white px-3 py-1.5 rounded-lg text-xs font-semibold hover:bg-slate-800"
          >
            Imprimir / PDF
          </button>

          {schedule.status !== 'PUBLICADA' && (
            <button
              onClick={handlePublish}
              className="bg-indigo-600 text-white px-3 py-1.5 rounded-lg text-xs font-semibold hover:bg-indigo-700"
            >
              Publicar Escala
            </button>
          )}
        </div>
      </div>

      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm print:hidden">
        <h4 className="text-sm font-bold text-slate-800 mb-2">Comparacao visual de versoes</h4>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={baseVersion ?? ''}
            onChange={(e) => setBaseVersion(Number(e.target.value) || null)}
            className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs"
          >
            {versions.map((v) => (
              <option key={v.id} value={v.versionNumber}>
                Base v{v.versionNumber} ({v.status})
              </option>
            ))}
          </select>
          <select
            value={compareVersion ?? ''}
            onChange={(e) => setCompareVersion(Number(e.target.value) || null)}
            className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs"
          >
            {versions.map((v) => (
              <option key={v.id} value={v.versionNumber}>
                Comparar v{v.versionNumber} ({v.status})
              </option>
            ))}
          </select>
          <span className="text-xs text-slate-600">
            Celas destacadas em amarelo possuem diferencas entre versoes.
          </span>
        </div>
      </div>

      {successMessage && (
        <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-4 text-sm text-emerald-800 print:hidden">
          <strong>Sucesso:</strong> {successMessage}
        </div>
      )}

      {errorMessage && (
        <div className="bg-rose-50 border border-rose-300 rounded-xl p-4 text-sm text-rose-800 print:hidden">
          <strong>Erro:</strong> {errorMessage}
        </div>
      )}

      {warnings.length > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 space-y-1 print:hidden">
          <h4 className="text-sm font-bold text-amber-900">
            Alertas de Validacao ({warnings.length})
          </h4>
          <ul className="list-disc list-inside text-xs text-amber-800 space-y-0.5">
            {warnings.map((w, idx) => (
              <li key={idx}>
                <strong>[{w.date}]</strong> {w.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      {viewMode === 'DAILY' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 space-y-3">
          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold">Data:</label>
            <select
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs"
            >
              {uniqueDates.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {visibleEmployees.map((emp) => {
              const cell = shifts.find((s) => s.employeeId === emp.id && s.date === selectedDate);
              if (!cell) return null;
              const changed = comparisonChanges.has(`${emp.id}|${selectedDate}`);
              return (
                <div
                  key={emp.id}
                  className={`p-3 rounded-lg border ${SHIFT_COLORS[cell.shiftType] || 'bg-slate-100'} ${
                    changed ? 'ring-2 ring-amber-400' : ''
                  }`}
                >
                  <div className="text-xs font-semibold mb-1">{emp.name}</div>
                  <select
                    disabled={isPending}
                    value={cell.shiftType}
                    onChange={(e) => handleShiftChange(cell.id, e.target.value)}
                    className="w-full bg-transparent font-bold text-xs"
                  >
                    <option value="FOLGA">FOLGA</option>
                    <option value="ABERTURA">ABERTURA</option>
                    <option value="INTERMEDIARIO">INTERMEDIARIO</option>
                    <option value="FECHAMENTO">FECHAMENTO</option>
                  </select>
                  {cell.shiftType !== 'FOLGA' && (
                    <div className="text-[11px] mt-1">
                      {cell.startTime} - {cell.endTime}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {viewMode === 'WEEKLY' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                <th className="p-3 font-bold min-w-[160px]">Funcionaria</th>
                {uniqueDates.map((date) => {
                  const dow = new Date(`${date}T12:00:00`).getDay();
                  return (
                    <th key={date} className="p-2.5 text-center min-w-[130px]">
                      <div className="font-bold">{DAY_NAMES[dow]}</div>
                      <div className="text-[11px] font-normal text-slate-500">{date.slice(5)}</div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {visibleEmployees.map((emp) => (
                <tr key={emp.id} className="hover:bg-slate-50">
                  <td className="p-3 font-semibold text-slate-900">
                    <div>{emp.name}</div>
                    <div className="text-[10px] font-normal text-slate-500">{emp.role}</div>
                  </td>
                  {uniqueDates.map((date) => {
                    const cell = shifts.find((s) => s.employeeId === emp.id && s.date === date);
                    if (!cell) return <td key={date} className="p-2" />;
                    const changed = comparisonChanges.has(`${emp.id}|${date}`);
                    return (
                      <td key={date} className="p-2 align-top">
                        <div
                          className={`p-2 rounded-lg border ${
                            SHIFT_COLORS[cell.shiftType] || 'bg-slate-100'
                          } ${changed ? 'ring-2 ring-amber-400' : ''}`}
                        >
                          <select
                            disabled={isPending}
                            value={cell.shiftType}
                            onChange={(e) => handleShiftChange(cell.id, e.target.value)}
                            className="w-full bg-transparent font-bold text-[11px] focus:outline-none cursor-pointer"
                          >
                            <option value="FOLGA">FOLGA</option>
                            <option value="ABERTURA">ABERTURA</option>
                            <option value="INTERMEDIARIO">INTERMEDIARIO</option>
                            <option value="FECHAMENTO">FECHAMENTO</option>
                          </select>
                          {cell.shiftType !== 'FOLGA' && (
                            <div className="mt-1 text-[10px] opacity-90 leading-tight">
                              <div>
                                {cell.startTime} - {cell.endTime}
                              </div>
                              <div>
                                Int: {cell.breakStart}-{cell.breakEnd}
                              </div>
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
      )}

      {viewMode === 'MONTHLY' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-100 text-slate-700">
              <tr>
                <th className="p-3 text-left">Funcionaria</th>
                <th className="p-3 text-left">Abertura</th>
                <th className="p-3 text-left">Intermediario</th>
                <th className="p-3 text-left">Fechamento</th>
                <th className="p-3 text-left">Folga</th>
              </tr>
            </thead>
            <tbody>
              {monthlySummary.map((row) => (
                <tr key={row.emp.id} className="border-t border-slate-200">
                  <td className="p-3 font-medium">{row.emp.name}</td>
                  <td className="p-3">{row.abertura}</td>
                  <td className="p-3">{row.intermediario}</td>
                  <td className="p-3">{row.fechamento}</td>
                  <td className="p-3">{row.folga}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
