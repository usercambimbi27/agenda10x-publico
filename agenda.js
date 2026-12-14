import { h, toast, openSheet, form, uid } from './util.js';
import * as db from './db.js';
import { ctx } from './stats.js';
import { addDays, today, fmtDatePT, nowParts } from './time.js';
import { dayList, blockSheet } from './daylist.js';
import { missedList, KINDS, saveVersion, pick } from './routine.js';
import { rescheduleAll } from './notify.js';

let viewDate = null;

export async function renderAgenda(root, app) {
  const c = await ctx(); viewDate = viewDate || today();
  const go = (d) => { viewDate = d; app.refresh(); };
  const dateInp = h('input', { type: 'date', value: viewDate, style: 'width:auto;flex:1', onchange: (e) => e.target.value && go(e.target.value) });
  root.append(h('h1', {}, 'Agenda'),
    h('div', { class: 'row gap', style: 'margin:14px 0 4px' },
      h('button', { class: 'btn', onclick: () => go(addDays(viewDate, -1)) }, '‹'), dateInp,
      h('button', { class: 'btn', onclick: () => go(addDays(viewDate, 1)) }, '›'),
      h('button', { class: 'btn', onclick: () => go(today()) }, 'Hoje')),
    h('p', { class: 'muted small' }, fmtDatePT(viewDate)),
    dayList(viewDate, c, app.refresh),
    h('button', { class: 'btn wide', onclick: async () => {
      const r = await form('Compromisso extraordinário', [
        { name: 'title', label: 'O quê' }, { name: 'date', label: 'Dia', type: 'date', value: viewDate },
        { name: 'start', label: 'Início', type: 'time', value: '14:00' }, { name: 'end', label: 'Fim', type: 'time', value: '15:00' },
        { name: 'alarm', label: 'Tocar alarme', type: 'checkbox', value: true }]);
      if (!r) return;
      if (!r.title.trim() || !r.date || !r.start || !r.end || r.start >= r.end) return toast('Preenche o título e horas válidas');
      await db.put('extras', { id: uid(), title: r.title.trim(), date: r.date, start: r.start, end: r.end, kind: 'extra', alarm: r.alarm });
      await rescheduleAll(); toast('Compromisso adicionado'); app.refresh();
    } }, '+ Compromisso extraordinário'),
    h('button', { class: 'btn wide', onclick: () => routineEditor(app.refresh) }, 'Editar rotina diária'));

  const missed = missedList(c, 21);
  root.append(h('h3', {}, 'Rotina por registar (últimos 21 dias)'));
  if (!missed.length) root.append(h('p', { class: 'muted' }, 'Tudo registado. Bom trabalho.'));
  else root.append(h('div', { class: 'list' }, missed.slice(0, 40).map((b) =>
    h('button', { class: 'row-item', onclick: () => blockSheet(b, c, app.refresh) },
      h('span', { class: 'time' }, b.date.slice(5).split('-').reverse().join('/') + ' ' + b.start), h('span', { class: 'ttl' }, b.title), h('span', { class: 'chip miss' }, 'Resolver')))));
}

export async function routineEditor(after) {
  const versions = await db.getSetting('versions', []); const v = pick(versions, today());
  const rows = []; const box = h('div', {});
  const addRow = (b = { id: 'b' + uid(), start: '12:00', end: '13:00', title: 'Nova atividade', kind: 'outro' }) => {
    const r = { id: b.id, start: h('input', { type: 'time', value: b.start }), end: h('input', { type: 'time', value: b.end }), title: h('input', { value: b.title }), kind: h('select', {}, KINDS.map(([k, l]) => h('option', { value: k, selected: k === b.kind }, l))) };
    const wrap = h('div', { class: 'card', style: 'margin-top:10px;padding:12px' },
      h('div', { class: 'row gap' }, r.start, r.end), h('div', { class: 'row gap', style: 'margin-top:8px' }, r.title),
      h('div', { class: 'row gap', style: 'margin-top:8px' }, r.kind, h('button', { class: 'btn danger', onclick: () => { rows.splice(rows.indexOf(r), 1); wrap.remove(); } }, 'Remover')));
    rows.push(r); box.append(wrap);
  };
  v.routine.forEach(addRow);
  const body = h('div', {}, h('p', { class: 'muted small' }, 'A alteração vale a partir de hoje. O histórico anterior não é alterado.'), box,
    h('button', { class: 'btn wide', onclick: () => addRow() }, '+ Adicionar atividade'),
    h('button', { class: 'btn primary wide', onclick: async () => {
      const routine = rows.map((r) => ({ id: r.id, start: r.start.value, end: r.end.value, title: r.title.value.trim() || 'Atividade', kind: r.kind.value }));
      if (routine.some((b) => !b.start || !b.end || b.start >= b.end)) return toast('Há horas inválidas');
      routine.sort((a, b) => a.start.localeCompare(b.start));
      await saveVersion({ routine }); await rescheduleAll(); close(); toast('Rotina atualizada'); after();
    } }, 'Guardar rotina'));
  const close = openSheet('Rotina diária', body, { full: true });
}
