import { calMonth, monthKey } from './time.js';
export const YEARS = ['Mentalidade, ambição e resiliência', 'Empreendedorismo e criação de negócios', 'Vendas e negociação', 'Finanças e investimentos', 'Marketing e posicionamento', 'Administração e operações', 'Liderança e gestão de pessoas', 'Estratégia e concorrência', 'Expansão e internacionalização', 'Alta gestão e grupos empresariais'];
export const pct = (b) => {
  if (b.done) return 100;
  if (!b.pages || !b.maxPage) return 0;
  if (b.pages === 1) return 100;
  return Math.max(0, Math.min(100, Math.round(((b.maxPage - 1) / (b.pages - 1)) * 100)));
};
export const statusOf = (b) => (b.done ? 'concluido' : b.maxPage > 0 ? 'andamento' : 'pendente');
export const STATUS_PT = { concluido: 'Concluído', andamento: 'Em andamento', pendente: 'Pendente' };
export const bookMonthKey = (b) => calMonth(b.year, b.month);
export function bookOfMonth(books, date) {
  const k = monthKey(date);
  const mine = books.filter((b) => bookMonthKey(b) === k);
  return mine.find((b) => !b.done) || mine[0] || books.filter((b) => statusOf(b) === 'andamento').sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0] || null;
}
export function perDayGoal(b, date) {
  if (b.done || bookMonthKey(b) !== monthKey(date)) return null;
  const [y, m, d] = date.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const left = last - d + 1;
  return Math.ceil(Math.max(0, b.pages - (b.maxPage || 0)) / left);
}
export const fmtHM = (sec) => { const m = Math.round(sec / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min` : `${m} min`; };
export const hours = (sec) => (sec / 3600).toFixed(1).replace('.', ',') + ' h';
