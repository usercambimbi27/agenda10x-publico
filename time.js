// Tudo em hora de Luanda (WAT, UTC+1, sem horário de verão).
const TZ = 'Africa/Luanda';
const fmt = new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', weekday: 'short' });
const WD = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
const DOW = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const MON = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const DOW_NAMES = DOW;
export const PROGRAM_START = '2026-12-01';
export const PROGRAM_END = '2036-11-30';

export function nowParts(d = new Date()) {
  const p = {};
  for (const x of fmt.formatToParts(d)) p[x.type] = x.value;
  return { date: `${p.year}-${p.month}-${p.day}`, h: +p.hour, m: +p.minute, s: +p.second, dow: WD[p.weekday] };
}
export const today = () => nowParts().date;
export const toDate = (date, hm) => new Date(`${date}T${hm}:00+01:00`);
export function addDays(date, n) { const d = new Date(date + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
export const dowOf = (date) => new Date(date + 'T12:00:00Z').getUTCDay();
export const mins = (hm) => { const [h, m] = hm.split(':').map(Number); return h * 60 + m; };
export const daysBetween = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
export function fmtDatePT(d) { const [y, m, dd] = d.split('-').map(Number); return `${DOW[dowOf(d)]}, ${dd} de ${MON[m - 1]} de ${y}`; }
export function fmtShort(d) { const [, m, dd] = d.split('-').map(Number); return `${dd} ${MON[m - 1].slice(0, 3)}`; }
export function monthLabel(key) { const [y, m] = key.split('-').map(Number); return `${MON[m - 1].slice(0, 3)} ${y}`; }
export function fmtCd(sec) {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  const p = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(s)}` : `${p(m)}:${p(s)}`;
}
// Ano 1 = dez 2026 a nov 2027, ... Ano 10 = dez 2035 a nov 2036
export function programIndex(date) { const [y, m] = date.split('-').map(Number); return (y - 2026) * 12 + (m - 12); }
export const programYear = (d) => Math.floor(programIndex(d) / 12) + 1;
export const programMonth = (d) => (((programIndex(d) % 12) + 12) % 12) + 1;
export function calMonth(year, month) { const t = 11 + (year - 1) * 12 + (month - 1); return `${2026 + Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`; }
export const monthKey = (d) => d.slice(0, 7);
export function nextMonthKey(k) { const [y, m] = k.split('-').map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`; }
