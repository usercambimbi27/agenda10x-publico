import { h, clamp } from './util.js';
import { ctx } from './stats.js';
import { blocksOn, pick, missedList, setStatus } from './routine.js';
import { nowParts, mins, fmtDatePT, fmtCd, daysBetween, programYear, dowOf, PROGRAM_START, PROGRAM_END } from './time.js';
import { dayList, blockSheet } from './daylist.js';
import { bookOfMonth, pct, perDayGoal } from './books.js';
import { openReader } from './reader.js';
import { openSettings } from './settings.js';
import { rescheduleAll } from './notify.js';

export async function renderHoje(root, app) {
  const c = await ctx(); const np = nowParts(); const date = np.date;
  const blocks = blocksOn(date, c.versions, c.extras);
  const v = pick(c.versions, date);
  const nowMin = np.h * 60 + np.m + np.s / 60;
  const cur = blocks.find((b) => mins(b.start) <= nowMin && nowMin < mins(b.end));
  const next = blocks.find((b) => mins(b.start) > nowMin);
  const dayN = daysBetween(PROGRAM_START, date) + 1, total = daysBetween(PROGRAM_START, PROGRAM_END) + 1;
  const off = v.dayOff >= 0 && dowOf(date) === v.dayOff;
  const book = bookOfMonth(c.books, date);

  root.append(
    h('div', { class: 'head' },
      h('div', {}, h('div', { class: 'muted small' }, fmtDatePT(date)), h('h1', {}, 'Hoje')),
      h('button', { class: 'icon big', onclick: () => openSettings(app.refresh), 'aria-label': 'Definições' }, '⚙')),
    h('p', { class: 'muted small' }, `Dia ${dayN} de ${total}, ano ${clamp(programYear(date), 1, 10)} de 10${off ? '. Folga: só leitura e podcast.' : ''}`));

  // Agora
  const now = h('div', { class: 'card now' });
  if (cur) {
    now.append(h('div', { class: 'muted small' }, 'Agora'), h('h2', {}, cur.title), h('div', { class: 'muted' }, `${cur.start} – ${cur.end}`),
      h('div', { class: 'cd', id: 'cd-now' }, '--:--'), h('div', { class: 'bar' }, h('i', { id: 'bar-now' })));
    if (cur.track) {
      const s = c.logs.get(cur.key)?.status;
      now.append(h('div', { class: 'row gap', style: 'margin-top:14px' },
        s ? h('span', { class: 'chip ' + s }, s === 'feito' ? 'Feito' : s) : h('button', { class: 'btn primary', style: 'flex:1', onclick: async () => { await setStatus(cur, 'feito'); app.refresh(); } }, '✓ Feito'),
        h('button', { class: 'btn', onclick: () => blockSheet(cur, c, app.refresh) }, 'Mais')));
    }
  } else now.append(h('div', { class: 'muted small' }, 'Agora'), h('h2', {}, 'Sem atividade neste momento'));
  root.append(now);

  // A seguir
  if (next) root.append(h('div', { class: 'card' }, h('div', { class: 'muted small' }, 'A seguir'),
    h('div', { class: 'row between' }, h('h2', {}, next.title), h('span', { class: 'muted' }, `${next.start} – ${next.end}`)),
    h('div', { class: 'muted small', style: 'margin-top:6px' }, 'Começa em'), h('div', { class: 'cd sm', id: 'cd-next' }, '--:--')));

  // Leitura
  const rd = h('div', { class: 'card' }, h('div', { class: 'muted small' }, 'Livro do mês'));
  if (book) {
    const goal = perDayGoal(book, date);
    rd.append(h('h2', {}, book.title), h('div', { class: 'muted' }, book.author || 'Autor não indicado'),
      h('div', { class: 'row between small', style: 'margin-top:10px' }, h('span', {}, `Página ${book.lastPage || 1} de ${book.pages}`), h('span', { style: 'color:var(--ac2)' }, pct(book) + '%')),
      h('div', { class: 'bar thick' }, h('i', { style: `width:${pct(book)}%` })),
      goal ? h('p', { class: 'muted small' }, `Para terminar este mês: cerca de ${goal} páginas por dia.`) : null,
      h('button', { class: 'btn primary wide', onclick: () => { const rb = blocks.find((b) => b.kind === 'leitura' && !b.extra); openReader(book.id, { fromBlock: rb, onClose: app.refresh }); } }, book.maxPage ? 'Continuar leitura' : 'Começar a ler'));
  } else rd.append(h('p', {}, 'Ainda não há livro para este mês.'), h('button', { class: 'btn wide', onclick: () => app.go('biblioteca') }, 'Abrir biblioteca'));
  root.append(rd);

  // Por registar
  const missed = missedList(c, 14);
  if (missed.length) root.append(h('div', { class: 'card warn' }, h('div', { class: 'row between' }, h('span', {}, `${missed.length} atividade(s) por registar`), h('button', { class: 'btn sm', onclick: () => app.go('agenda') }, 'Resolver'))));

  // Lista de hoje
  const tr = blocks.filter((b) => b.track); const dn = tr.filter((b) => ['feito', 'recuperado'].includes(c.logs.get(b.key)?.status)).length;
  root.append(h('h3', {}, `Programa de hoje (${dn} de ${tr.length})`), dayList(date, c, app.refresh));

  // Contagem regressiva
  const tick = () => {
    const n = nowParts(); if (n.date !== date) return app.refresh();
    const sec = n.h * 3600 + n.m * 60 + n.s;
    if (cur) {
      const e = mins(cur.end) * 60 - sec, dur = (mins(cur.end) - mins(cur.start)) * 60;
      if (e <= 0) return app.refresh();
      const a = document.getElementById('cd-now'), b = document.getElementById('bar-now');
      if (a) a.textContent = fmtCd(e); if (b) b.style.width = ((dur - e) / dur) * 100 + '%';
    } else if (next && mins(next.start) * 60 - sec <= 0) return app.refresh();
    if (next) { const a = document.getElementById('cd-next'); if (a) a.textContent = fmtCd(mins(next.start) * 60 - sec); }
  };
  window.__tick = setInterval(tick, 1000); tick();
  rescheduleAll();
}
