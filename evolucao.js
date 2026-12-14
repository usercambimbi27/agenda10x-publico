import { h, clamp } from './util.js';
import { ctx, monthly, sum, compPct } from './stats.js';
import { today, daysBetween, programYear, calMonth, monthLabel, PROGRAM_START, PROGRAM_END } from './time.js';
import { statusOf, hours, YEARS } from './books.js';

export async function renderEvolucao(root) {
  const c = await ctx(); const M = monthly(c); const t = today();
  const keys = [...M.keys()]; const g = sum(M, keys);
  const total = daysBetween(PROGRAM_START, PROGRAM_END) + 1, dayN = clamp(daysBetween(PROGRAM_START, t) + 1, 0, total);
  const n = (s) => c.books.filter((b) => statusOf(b) === s).length;
  const stat = (v, l) => h('div', { class: 'stat' }, h('b', {}, v), h('span', {}, l));
  const gp = compPct(g);
  root.append(h('h1', {}, 'Evolução'),
    h('div', { class: 'card' }, h('div', { class: 'row between' }, h('span', {}, 'Dez anos'), h('span', { class: 'muted' }, `dia ${dayN} de ${total}`)), h('div', { class: 'bar thick' }, h('i', { style: `width:${(dayN / total) * 100}%` }))),
    h('div', { class: 'grid' },
      stat(`${n('concluido')} / 120`, 'Livros concluídos (meta)'), stat(n('andamento'), 'Em andamento'),
      stat(n('pendente'), 'Pendentes na biblioteca'), stat(c.books.length, 'Livros na biblioteca'),
      stat(hours(g.readSec), 'Horas de leitura'), stat(hours(g.studyMin * 60), 'Horas de estudo'),
      stat(gp == null ? '–' : gp + '%', 'Cumprimento da agenda'), stat(g.just, 'Atividades justificadas')),
    h('p', { class: 'muted small', style: 'margin-top:14px' }, `Cumpridas ${g.done}, recuperadas ${g.rec}, justificadas ${g.just}, em falta ${g.miss}. As justificadas não entram na percentagem.`),
    h('h3', {}, 'Por ano'));
  const cy = programYear(t);
  for (let y = 1; y <= 10; y++) {
    const ks = Array.from({ length: 12 }, (_, i) => calMonth(y, i + 1)); const s = sum(M, ks); const p = compPct(s);
    const started = ks[0] <= t.slice(0, 7);
    const done = c.books.filter((b) => b.year === y && b.done).length;
    root.append(h('details', { open: y === cy },
      h('summary', {}, h('span', {}, `Ano ${y}`), h('span', { class: 'muted small' }, started ? `${p == null ? '–' : p + '%'} · ${done}/12 livros` : 'por começar')),
      h('p', { class: 'muted small' }, YEARS[y - 1] + `. Leitura ${hours(s.readSec)}, estudo ${hours(s.studyMin * 60)}.`),
      ks.map((k) => { const m = M.get(k); const mp = m ? compPct(m) : null; const fut = k > t.slice(0, 7);
        return h('div', { class: 'mrow' + (fut ? ' future' : '') }, h('span', {}, monthLabel(k)), h('div', { class: 'bar thick ok' }, h('i', { style: `width:${mp || 0}%` })), h('span', { class: 'muted' }, m ? `${mp == null ? '–' : mp + '%'} · ${m.booksDone} liv.` : '–')); })));
  }
}
