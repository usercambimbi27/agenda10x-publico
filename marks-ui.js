import * as db from './db.js';
import { h, form, confirmBox, toast } from './util.js';
import { fmtShort } from './time.js';

export const COLORS = { amarelo: '#ffd54a', verde: '#7bd88f', rosa: '#ff8fb1', azul: '#79b8ff' };
export const KIND = { destaque: 'Destaque', citacao: 'Citação', nota: 'Nota', marcador: 'Marcador', favorita: 'Página favorita' };

export function markCard(m, bookTitle, { onOpen, onChange }) {
  const date = new Date(m.createdAt).toISOString().slice(0, 10);
  return h('div', { class: 'mark', style: `border-left-color:${COLORS[m.color] || 'var(--ac)'}` },
    m.text ? h('q', {}, m.text) : h('q', { class: 'muted' }, `${KIND[m.kind]} na página ${m.page}`),
    m.note ? h('div', { class: 'note' }, m.note) : null,
    h('div', { class: 'foot' },
      h('span', {}, `${bookTitle ? bookTitle + ' · ' : ''}pág. ${m.page} · ${KIND[m.kind]} · ${fmtShort(date)}`),
      h('div', { class: 'acts' },
        h('button', { class: 'btn sm', onclick: () => onOpen(m) }, 'Abrir'),
        h('button', { class: 'btn sm', onclick: async () => { const r = await form('Nota', [{ name: 'note', label: 'Comentário', type: 'textarea', value: m.note || '' }]); if (r) { m.note = r.note; await db.put('marks', m); onChange(); } } }, 'Nota'),
        h('button', { class: 'btn sm danger', onclick: async () => { if (await confirmBox('Eliminar este item?', 'Eliminar')) { await db.del('marks', m.id); toast('Eliminado'); onChange(); } } }, '✕'))));
}
