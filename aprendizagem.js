import * as db from './db.js';
import { h } from './util.js';
import { markCard, KIND } from './marks-ui.js';
import { openReader } from './reader.js';

let kind = 'todos', bookId = '', q = '';
const norm = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export async function renderAprendizagem(root, app) {
  const [marks, books] = await Promise.all([db.all('marks'), db.all('books')]);
  const byId = new Map(books.map((b) => [b.id, b]));
  const list = marks.filter((m) => byId.has(m.bookId) && (kind === 'todos' || m.kind === kind) && (!bookId || m.bookId === bookId) && (!q || norm(m.text + ' ' + m.note).includes(norm(q))))
    .sort((a, b) => b.createdAt - a.createdAt);
  const search = h('input', { type: 'search', placeholder: 'Pesquisar nos teus insights', value: q, oninput: (e) => { q = e.target.value; } });
  search.addEventListener('keydown', (e) => { if (e.key === 'Enter') app.refresh(); });
  search.addEventListener('search', () => app.refresh());
  const sel = h('select', { onchange: (e) => { bookId = e.target.value; app.refresh(); } }, h('option', { value: '' }, 'Todos os livros'), books.sort((a, b) => a.title.localeCompare(b.title)).map((b) => h('option', { value: b.id, selected: b.id === bookId }, b.title)));
  root.append(h('h1', {}, 'Aprendizagem'), h('p', { class: 'muted small' }, 'Tudo o que sublinhas, destacas e anotas nos livros fica reunido aqui.'),
    h('div', { style: 'margin-top:12px' }, search), h('div', { style: 'margin-top:10px' }, sel),
    h('div', { class: 'chips' }, [['todos', 'Todos'], ...Object.entries(KIND)].map(([k, l]) => h('button', { class: 'chip' + (kind === k ? ' on' : ''), onclick: () => { kind = k; app.refresh(); } }, k === 'todos' ? l : l + 's'))));
  if (!list.length) return root.append(h('p', { class: 'muted' }, marks.length ? 'Nada corresponde a este filtro.' : 'Ainda não tens insights. Abre um livro, seleciona uma passagem e escolhe uma cor para destacar.'));
  root.append(h('p', { class: 'muted small' }, `${list.length} item(ns)`));
  for (const m of list) root.append(markCard(m, byId.get(m.bookId).title, { onOpen: (x) => openReader(x.bookId, { goto: x.page, flash: x.id, onClose: app.refresh }), onChange: app.refresh }));
}
