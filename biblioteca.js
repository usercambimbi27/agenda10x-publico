import * as db from './db.js';
import { h, toast, openSheet, form, confirmBox, uid } from './util.js';
import { YEARS, pct, statusOf, STATUS_PT, fmtHM, bookMonthKey, perDayGoal } from './books.js';
import { calMonth, monthLabel, today, programYear, programMonth, fmtShort } from './time.js';
import { pdfjsLib } from './pdfjs.js';
import { openReader } from './reader.js';

let q = '', filter = 'todos', cat = '';
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const yearOpts = YEARS.map((t, i) => [i + 1, `Ano ${i + 1} — ${t}`]);
const monthOpts = Array.from({ length: 12 }, (_, i) => [i + 1, `Mês ${i + 1} (${monthLabel(calMonth(1, i + 1)).split(' ')[0]})`]);
const norm = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export async function renderBiblioteca(root, app) {
  const books = await db.all('books');
  const cats = [...new Set(books.map((b) => b.category).filter(Boolean))].sort();
  const list = books.filter((b) => (filter === 'todos' || statusOf(b) === filter) && (!cat || b.category === cat) && (!q || norm(b.title + ' ' + b.author).includes(norm(q))));

  const search = h('input', { type: 'search', placeholder: 'Pesquisar por título ou autor', value: q, oninput: (e) => { q = e.target.value; } });
  search.addEventListener('keydown', (e) => { if (e.key === 'Enter') app.refresh(); });
  search.addEventListener('search', () => app.refresh());
  const done = books.filter((b) => b.done).length;
  root.append(h('div', { class: 'head' }, h('div', {}, h('h1', {}, 'Biblioteca'), h('p', { class: 'muted small' }, `${books.length} livros na biblioteca, ${done} concluídos, meta de 120`)),
    h('button', { class: 'btn primary', onclick: () => addBook(app.refresh) }, '+ Livro')),
    h('div', { style: 'margin-top:12px' }, search),
    h('div', { class: 'chips' }, [['todos', 'Todos'], ['andamento', 'Em andamento'], ['pendente', 'Pendentes'], ['concluido', 'Concluídos']].map(([k, l]) => h('button', { class: 'chip' + (filter === k ? ' on' : ''), onclick: () => { filter = k; app.refresh(); } }, l))));
  if (cats.length) root.append(h('div', { class: 'chips' }, h('button', { class: 'chip' + (!cat ? ' on' : ''), onclick: () => { cat = ''; app.refresh(); } }, 'Todas as categorias'), cats.map((k) => h('button', { class: 'chip' + (cat === k ? ' on' : ''), onclick: () => { cat = k; app.refresh(); } }, k))));

  const cy = clamp(programYear(today()), 1, 10);
  for (let y = 1; y <= 10; y++) {
    const yb = list.filter((b) => b.year === y).sort((a, b) => a.month - b.month);
    const all = books.filter((b) => b.year === y);
    if ((q || cat || filter !== 'todos') && !yb.length) continue;
    const d = h('details', { open: y === cy || !!q || yb.length > 0 && (q || cat || filter !== 'todos') },
      h('summary', {}, h('span', {}, `Ano ${y} — ${YEARS[y - 1]}`), h('span', { class: 'muted small' }, `${all.filter((b) => b.done).length}/12`)),
      yb.length ? yb.map((b) => bookRow(b, app)) : h('p', { class: 'muted small' }, 'Ainda sem livros neste ano.'));
    root.append(d);
  }
}

function bookRow(b, app) {
  const st = statusOf(b);
  return h('button', { class: 'book', onclick: () => bookSheet(b.id, app) },
    h('div', { class: 'cover' }, 'M' + b.month),
    h('div', { class: 'meta' }, h('div', { class: 't' }, b.title), h('div', { class: 'muted small' }, `${b.author || 'Autor não indicado'} · ${monthLabel(bookMonthKey(b))}`),
      h('div', { class: 'bar' }, h('i', { style: `width:${pct(b)}%` })), h('span', { class: 'chip ' + st, style: 'margin-top:6px' }, STATUS_PT[st])),
    h('div', { class: 'pct' }, pct(b) + '%'));
}

async function bookFields(b, cats) {
  return [
    { name: 'title', label: 'Título', value: b.title }, { name: 'author', label: 'Autor', value: b.author },
    { name: 'year', label: 'Ano de aprendizagem', type: 'select', options: yearOpts, value: b.year },
    { name: 'month', label: 'Mês de leitura', type: 'select', options: monthOpts, value: b.month },
    { name: 'category', label: 'Categoria', value: b.category, list: cats },
    { name: 'collection', label: 'Coleção personalizada (opcional)', value: b.collection }];
}

async function addBook(after) {
  const inp = h('input', { type: 'file', accept: 'application/pdf,.pdf' });
  inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return;
    toast('A ler o PDF…');
    let pages = 0, info = {};
    try {
      const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise;
      pages = pdf.numPages; info = (await pdf.getMetadata().catch(() => null))?.info || {}; pdf.destroy();
    } catch (e) { return toast('Este ficheiro não é um PDF válido'); }
    const t = today();
    const cats = [...new Set((await db.all('books')).map((x) => x.category).filter(Boolean))];
    const base = { title: (info.Title || f.name.replace(/\.pdf$/i, '').replace(/[_]+/g, ' ')).trim(), author: info.Author || '', year: clamp(programYear(t), 1, 10), month: programYear(t) > 10 ? 12 : programMonth(t), category: '', collection: '' };
    const r = await form('Novo livro', await bookFields(base, cats), 'Adicionar à biblioteca');
    if (!r) return;
    const id = uid();
    await db.put('files', { id, blob: f });
    await db.put('books', { id, title: r.title.trim() || base.title, author: r.author.trim(), year: +r.year, month: +r.month, category: r.category.trim(), collection: r.collection.trim(), pages, addedAt: Date.now(), lastPage: 0, maxPage: 0, seconds: 0, done: false, doneAt: null, updatedAt: 0 });
    toast('Livro adicionado'); after();
  };
  inp.click();
}

async function bookSheet(id, app) {
  const b = await db.get('books', id); if (!b) return;
  const sessions = (await db.all('sessions')).filter((s) => s.bookId === id).sort((a, c) => c.startedAt - a.startedAt);
  const marks = (await db.all('marks')).filter((m) => m.bookId === id).length;
  const st = statusOf(b); const goal = perDayGoal(b, today());
  const body = h('div', { class: 'stack' },
    h('div', { class: 'muted' }, b.author || 'Autor não indicado'),
    h('div', {}, h('span', { class: 'chip ' + st }, STATUS_PT[st])),
    h('div', {}, h('div', { class: 'row between' }, h('span', {}, `${pct(b)}% lido`), h('span', { class: 'muted' }, `${Math.max(0, b.pages - (b.maxPage || 0))} páginas restantes`)), h('div', { class: 'bar thick' }, h('i', { style: `width:${pct(b)}%` }))),
    h('p', { class: 'muted small' }, `Ano ${b.year}: ${YEARS[b.year - 1]}. Leitura prevista em ${monthLabel(bookMonthKey(b))}. ${b.pages} páginas.${b.category ? ' Categoria: ' + b.category + '.' : ''}${b.collection ? ' Coleção: ' + b.collection + '.' : ''}`),
    goal ? h('p', { class: 'small', style: 'color:var(--ac2)' }, `Meta deste mês: cerca de ${goal} páginas por dia.`) : null,
    h('p', { class: 'muted small' }, `Tempo total de leitura: ${fmtHM(b.seconds || 0)}. Itens em Insights: ${marks}.`),
    h('button', { class: 'btn primary wide', onclick: () => { close(); openReader(id, { onClose: app.refresh }); } }, b.maxPage ? `Continuar na página ${b.lastPage || 1}` : 'Começar a ler'),
    h('button', { class: 'btn wide', onclick: async () => { b.done = !b.done; b.doneAt = b.done ? today() : null; if (b.done) b.maxPage = Math.max(b.maxPage || 0, b.pages); await db.put('books', b); close(); app.refresh(); } }, b.done ? 'Reabrir como em andamento' : 'Marcar como concluído'),
    h('button', { class: 'btn wide', onclick: async () => {
      close(); const cats = [...new Set((await db.all('books')).map((x) => x.category).filter(Boolean))];
      const r = await form('Editar livro', await bookFields(b, cats)); if (!r) return;
      Object.assign(b, { title: r.title.trim() || b.title, author: r.author.trim(), year: +r.year, month: +r.month, category: r.category.trim(), collection: r.collection.trim() });
      await db.put('books', b); app.refresh();
    } }, 'Editar informações'),
    h('button', { class: 'btn wide danger', onclick: async () => {
      if (!(await confirmBox(`Remover "${b.title}" e as suas notas e destaques?`, 'Remover'))) return;
      await db.del('books', id); await db.del('files', id);
      for (const s of await db.all('sessions')) if (s.bookId === id) await db.del('sessions', s.id);
      for (const m of await db.all('marks')) if (m.bookId === id) await db.del('marks', m.id);
      close(); app.refresh();
    } }, 'Remover livro'));
  if (sessions.length) body.append(h('h3', {}, 'Histórico de leitura'), h('div', { class: 'list' }, sessions.slice(0, 8).map((s) => h('div', { class: 'row-item' }, h('span', { class: 'time' }, fmtShort(s.date)), h('span', { class: 'ttl' }, `${fmtHM(s.seconds)}, págs. ${s.fromPage} a ${s.toPage}`)))));
  const close = openSheet(b.title, body, { full: true });
}
