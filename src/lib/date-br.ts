/**
 * Formata uma data ISO (`YYYY-MM-DD`, ISO timestamp ou `Date`) para o padrão brasileiro `DD/MM/YYYY`.
 * Retorna o valor original caso não seja uma data reconhecida (ex.: `'Semana'`).
 */
export function formatDateBR(value: string | Date | null | undefined): string {
  if (!value) return '—';
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return '—';
    return value.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  }
  const isoDateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (isoDateMatch) {
    const [, year, month, day] = isoDateMatch;
    return `${day}/${month}/${year}`;
  }
  const parsed = new Date(value);
  if (!Number.isNaN(parsed.getTime()) && value.includes('-')) {
    return parsed.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  }
  return value;
}

/**
 * Formata um intervalo de datas para `DD/MM/YYYY até DD/MM/YYYY`.
 */
export function formatDateRangeBR(
  start: string | Date | null | undefined,
  end: string | Date | null | undefined,
  separator = 'até'
): string {
  return `${formatDateBR(start)} ${separator} ${formatDateBR(end)}`;
}
