import { Store, Calendar, Clock, Trash2 } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import {
  createOperatingTemplateAction,
  createShiftTemplateAction,
  createSpecialDayAction,
  deleteOperatingTemplateAction,
  deleteShiftTemplateAction,
  deleteSpecialDayAction,
} from '../actions';
import { requireRouteRole } from '@/lib/auth';
import { getActiveStoreId } from '@/lib/store-context';
import { formatDateBR, formatDateRangeBR } from '@/lib/date-br';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FieldLabel, Input, Select } from '@/components/ui/FormControls';
import { EmptyState } from '@/components/feedback/Feedback';
import { FormModalTrigger } from '@/components/ui/Modal';
import { PageGuide } from '@/components/ui/HelpTip';

export const dynamic = 'force-dynamic';

export default async function FuncionamentoPage() {
  await requireRouteRole('GERENTE');
  const activeStoreId = await getActiveStoreId();

  const [templates, hours, shiftTemplates, specialDays] = await Promise.all([
    prisma.operatingTemplate.findMany({
      where: { storeId: activeStoreId },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.operatingHour.findMany({
      where: { storeId: activeStoreId },
      orderBy: [{ dayOfWeek: 'asc' }],
    }),
    prisma.shiftTemplate.findMany({
      where: { storeId: activeStoreId },
      orderBy: [{ code: 'asc' }, { dayType: 'asc' }],
    }),
    prisma.specialDay.findMany({
      where: { storeId: activeStoreId },
      orderBy: { date: 'asc' },
    }),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold text-foreground tracking-tight">
            Funcionamento e turnos da unidade
          </h1>
          <p className="text-sm text-text-secondary mt-0.5">
            Configure horários de abertura, fechamento, modelos sazonais e turnos personalizados usados pelo motor.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <FormModalTrigger
            triggerLabel="Novo turno"
            triggerIcon={<Clock className="w-4 h-4" />}
            title="Novo modelo de turno"
            description="Defina horários exatos por tipo de turno e dia (ex.: Manhã Seg–Sex 10:00–19:24, FDS 09:00–18:24, Tarde 12:36–22:00)."
          >
            <form action={createShiftTemplateAction} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <FieldLabel htmlFor="st-name" required>Nome do turno</FieldLabel>
                <Input id="st-name" name="name" placeholder="Ex: Manhã Seg–Sex" required />
              </div>
              <div>
                <FieldLabel htmlFor="st-code" required>Categoria</FieldLabel>
                <Select id="st-code" name="code" defaultValue="ABERTURA">
                  <option value="ABERTURA">ABERTURA</option>
                  <option value="INTERMEDIARIO">INTERMEDIARIO</option>
                  <option value="FECHAMENTO">FECHAMENTO</option>
                </Select>
              </div>
              <div>
                <FieldLabel htmlFor="st-day">Aplicar em</FieldLabel>
                <Select id="st-day" name="dayType" defaultValue="ALL">
                  <option value="ALL">Todos os dias</option>
                  <option value="WEEKDAY">Segunda a Sexta</option>
                  <option value="WEEKEND_HOLIDAY">Sábado, Domingo e Feriado</option>
                </Select>
              </div>
              <div>
                <FieldLabel htmlFor="st-season">Sazonalidade</FieldLabel>
                <Select id="st-season" name="seasonMode" defaultValue="ALL">
                  <option value="ALL">Todas</option>
                  <option value="NORMAL">Normal</option>
                  <option value="VERAO">Verão</option>
                  <option value="INVERNO">Inverno</option>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <FieldLabel htmlFor="st-start" required>Início</FieldLabel>
                  <Input id="st-start" name="startTime" type="time" defaultValue="10:00" required />
                </div>
                <div>
                  <FieldLabel htmlFor="st-end" required>Término</FieldLabel>
                  <Input id="st-end" name="endTime" type="time" defaultValue="19:24" required />
                </div>
              </div>
              <div>
                <FieldLabel htmlFor="st-bstart">Início intervalo</FieldLabel>
                <Input id="st-bstart" name="breakStart" type="time" defaultValue="13:30" />
              </div>
              <div>
                <FieldLabel htmlFor="st-bend">Fim intervalo</FieldLabel>
                <Input id="st-bend" name="breakEnd" type="time" defaultValue="14:30" />
              </div>
              <div className="sm:col-span-2 pt-2">
                <Button type="submit" variant="primary" className="w-full">
                  <Clock className="w-4 h-4" />
                  <span>Adicionar modelo de turno</span>
                </Button>
              </div>
            </form>
          </FormModalTrigger>

          <FormModalTrigger
            triggerLabel="Novo modelo"
            triggerVariant="outline"
            triggerIcon={<Store className="w-4 h-4" />}
            title="Novo modelo operacional"
            description="Crie modelos para operação normal, verão, inverno ou datas sazonais."
          >
            <form action={createOperatingTemplateAction} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <FieldLabel htmlFor="op-name" required>Nome do modelo</FieldLabel>
                <Input id="op-name" name="name" placeholder="Ex: Verão 2027" required />
              </div>
              <div>
                <FieldLabel htmlFor="op-season">Sazonalidade</FieldLabel>
                <Select id="op-season" name="seasonMode">
                  <option value="NORMAL">NORMAL</option>
                  <option value="VERAO">VERÃO</option>
                  <option value="INVERNO">INVERNO</option>
                </Select>
              </div>
              <div className="flex items-center pt-5">
                <label className="inline-flex items-center gap-2 text-sm text-foreground cursor-pointer">
                  <input type="checkbox" name="isDefault" className="rounded border-border" />
                  <span>Modelo padrão</span>
                </label>
              </div>
              <div>
                <FieldLabel htmlFor="op-start">Início (opcional)</FieldLabel>
                <Input id="op-start" name="startDate" type="date" />
              </div>
              <div>
                <FieldLabel htmlFor="op-end">Fim (opcional)</FieldLabel>
                <Input id="op-end" name="endDate" type="date" />
              </div>
              <div className="sm:col-span-2 pt-2">
                <Button type="submit" variant="primary" className="w-full">
                  <Store className="w-4 h-4" />
                  <span>Criar modelo</span>
                </Button>
              </div>
            </form>
          </FormModalTrigger>

          <FormModalTrigger
            triggerLabel="Adicionar data especial"
            triggerVariant="outline"
            triggerIcon={<Calendar className="w-4 h-4" />}
            title="Adicionar data especial"
            description="Cadastre feriados nacionais, municipais, Natal, Ano Novo e eventos locais da unidade."
          >
            <form action={createSpecialDayAction} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <FieldLabel htmlFor="sd-date" required>Data</FieldLabel>
                <Input id="sd-date" name="date" type="date" required />
              </div>
              <div>
                <FieldLabel htmlFor="sd-type">Tipo</FieldLabel>
                <Select id="sd-type" name="type" defaultValue="FERIADO">
                  <option value="FERIADO">Feriado</option>
                  <option value="EVENTO">Evento local</option>
                  <option value="EXCECAO">Funcionamento especial</option>
                </Select>
              </div>
              <div className="sm:col-span-2">
                <FieldLabel htmlFor="sd-name" required>Nome</FieldLabel>
                <Input id="sd-name" name="name" placeholder="Ex: Natal / Feira na Praça" required />
              </div>
              <div className="sm:col-span-2 pt-2">
                <Button type="submit" variant="primary" className="w-full">
                  Adicionar data especial
                </Button>
              </div>
            </form>
          </FormModalTrigger>
        </div>
      </div>

      {/* Modelos de Turno Personalizados */}
      <PageGuide
        title="Funcionamento e Turnos"
        summary="Defina os horários exatos de abertura, fechamento e intervalos por dia da semana."
        tips={[
          'Cadastre turnos separados para Segunda a Sexta (ex: 10:00–19:24) e Sábados/Domingos/Feriados (ex: 09:00–18:24).',
          'Esses horários são carregados automaticamente ao gerar escalas ou ao trocar o turno de um colaborador na grade.',
          'Feriados e eventos cadastrados aqui orientam a operação e datas especiais da loja.',
        ]}
        links={[
          { label: 'Regras e Leis', href: '/regras' },
          { label: 'Cobertura Mínima', href: '/cobertura' },
          { label: 'Escalas', href: '/escalas' },
        ]}
      />

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-primary" />
            <div>
              <CardTitle>Modelos de turno personalizados</CardTitle>
              <CardDescription>
                Turnos cadastrados e utilizados pelo motor de escalas.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">

          {shiftTemplates.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2 border-t border-border">
              {shiftTemplates.map((st) => (
                <div
                  key={st.id}
                  className="p-3 rounded-xl border border-border bg-surface-secondary/40 flex items-start justify-between gap-2 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5">
                      <Badge variant="primary">{st.code}</Badge>
                      <span className="font-semibold text-foreground">{st.name}</span>
                    </div>
                    <p className="text-foreground tabular-nums font-medium">
                      {st.startTime} – {st.endTime}
                      {st.breakStart && st.breakEnd ? ` (Int. ${st.breakStart}–${st.breakEnd})` : ''}
                    </p>
                    <p className="text-[11px] text-text-muted">
                      {st.dayType === 'WEEKDAY'
                        ? 'Seg–Sex'
                        : st.dayType === 'WEEKEND_HOLIDAY'
                        ? 'Sáb/Dom/Fer'
                        : 'Todos os dias'}{' '}
                      • {st.seasonMode}
                    </p>
                  </div>
                  <form action={deleteShiftTemplateAction.bind(null, st.id)}>
                    <button
                      type="submit"
                      title="Remover turno"
                      aria-label="Remover turno"
                      className="p-1.5 rounded-lg text-text-muted hover:text-danger hover:bg-danger-bg transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </form>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Modelos cadastrados</CardTitle>
            <Badge variant="neutral">{templates.length}</Badge>
          </CardHeader>
          <CardContent>
            {templates.length === 0 ? (
              <EmptyState
                icon={<Calendar className="w-5 h-5" />}
                title="Nenhum modelo cadastrado"
                description="Crie um modelo operacional acima para organizar horários sazonais."
              />
            ) : (
              <div className="space-y-2.5">
                {templates.map((t) => (
                  <div
                    key={t.id}
                    className="p-3 rounded-xl border border-border bg-surface-secondary/40 flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-foreground">{t.name}</p>
                      <p className="text-text-secondary tabular-nums">
                        {t.startDate && t.endDate ? formatDateRangeBR(t.startDate, t.endDate) : 'Vigência contínua'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Badge variant="info">{t.seasonMode}</Badge>
                      {t.isDefault && <Badge variant="success">Padrão</Badge>}
                      <form action={deleteOperatingTemplateAction.bind(null, t.id)}>
                        <button type="submit" title="Excluir modelo de funcionamento" className="text-danger hover:opacity-75 p-1">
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

        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>Horários por dia da semana</CardTitle>
          </CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-surface-secondary text-text-secondary text-xs border-b border-border">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold">Dia</th>
                  <th className="px-4 py-3 text-left font-semibold">Abertura</th>
                  <th className="px-4 py-3 text-left font-semibold">Fechamento</th>
                  <th className="px-4 py-3 text-left font-semibold">Pico mín.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border tabular-nums">
                {hours.map((h) => (
                  <tr key={h.id} className="hover:bg-surface-secondary/40">
                    <td className="px-4 py-3 font-medium text-foreground">{h.dayName}</td>
                    <td className="px-4 py-3 text-text-secondary">{h.openTime}</td>
                    <td className="px-4 py-3 text-text-secondary">{h.closeTime}</td>
                    <td className="px-4 py-3">
                      <Badge variant="neutral">{h.minStaffPeak} pessoas</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {/* Calendário Operacional Anual (Feriados e Eventos) */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Calendário operacional (feriados e eventos)</CardTitle>
            <CardDescription>
              Cadastre feriados nacionais, municipais, Natal, Ano Novo e eventos locais da unidade.
            </CardDescription>
          </div>
          <Badge variant="neutral">{specialDays.length} data(s)</Badge>
        </CardHeader>
        <CardContent className="space-y-4">
          {specialDays.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {specialDays.map((sd) => (
                <div
                  key={sd.id}
                  className="p-3 rounded-xl border border-border bg-surface-secondary/40 flex items-center justify-between text-xs"
                >
                  <div>
                    <p className="font-semibold text-foreground">{sd.name}</p>
                    <p className="text-text-secondary tabular-nums">{formatDateBR(sd.date)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={sd.type === 'FERIADO' ? 'warning' : 'info'}>{sd.type}</Badge>
                    <form action={deleteSpecialDayAction.bind(null, sd.id)}>
                      <button type="submit" title="Excluir data especial" className="text-danger hover:opacity-75 p-1">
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
  );
}
