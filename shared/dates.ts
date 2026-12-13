/** Date-only values stay ISO internally. Display is always Brazilian, in the unit timezone. */
export const DEFAULT_TIMEZONE = 'America/Sao_Paulo';
const zones = new Map<string, string>();
export function safeTimezone(value: unknown = DEFAULT_TIMEZONE): string {
  const zone = typeof value === 'string' ? value : DEFAULT_TIMEZONE;
  const known = zones.get(zone);
  if (known) return known;
  try { new Intl.DateTimeFormat('pt-BR', { timeZone: zone }).format(0); zones.set(zone, zone); return zone; }
  catch { return DEFAULT_TIMEZONE; }
}
export function isISODate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T12:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
export function validDate(value: unknown): Date | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}(?:$|T)/.test(value) && !isISODate(value.slice(0,10))) return null;
  const date = value instanceof Date ? new Date(value.getTime()) : typeof value === 'number' ? new Date(value) : typeof value === 'string' ? new Date(value) : null;
  return date && Number.isFinite(date.getTime()) ? date : null;
}
export function businessDay(timezone: string = DEFAULT_TIMEZONE, now: Date | number = new Date()): string {
  const date = validDate(now);
  if (!date) return '';
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: safeTimezone(timezone), year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
  const part = (name: string) => parts.find(p => p.type === name)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}
export function formatDateBR(value: unknown, timezone = DEFAULT_TIMEZONE): string {
  if (isISODate(value)) return value.split('-').reverse().join('/');
  const date = validDate(value);
  return date ? new Intl.DateTimeFormat('pt-BR', { timeZone: safeTimezone(timezone), year: 'numeric', month: '2-digit', day: '2-digit' }).format(date) : value == null || value === '' ? '—' : 'Data inválida';
}
export function formatTimeBR(value: unknown, timezone = DEFAULT_TIMEZONE): string {
  const date = validDate(value);
  return date ? new Intl.DateTimeFormat('pt-BR', { timeZone: safeTimezone(timezone), hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date) : '—';
}
export function formatDateTimeBR(value: unknown, timezone = DEFAULT_TIMEZONE): string {
  return validDate(value) ? `${formatDateBR(value, timezone)} ${formatTimeBR(value, timezone)}` : value == null || value === '' ? '—' : 'Data inválida';
}
export function dateFromBR(value: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  if (!match) return null;
  const iso = `${match[3]}-${match[2]}-${match[1]}`;
  return isISODate(iso) ? iso : null;
}
export function addCalendarDays(value: string, amount: number): string {
  if (!isISODate(value) || !Number.isFinite(amount)) return '';
  const date = new Date(value + 'T12:00:00Z');
  date.setUTCDate(date.getUTCDate() + Math.trunc(amount));
  return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10) : '';
}
