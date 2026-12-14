import * as db from './db.js';
import { h, toast, openSheet, form, confirmBox, uid, clamp } from './util.js';
import { pdfjsLib, TextLayer } from './pdfjs.js';
import { today } from './time.js';
import { pct } from './books.js';
import { setStatus } from './routine.js';
import { COLORS, markCard } from './marks-ui.js';

let S = null;
const el = () => document.getElementById('reader');
const norm = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const THEMES = ['claro', 'sepia', 'escuro'];

export const readerIsOpen = () => !!S;
export const closeReaderNow = () => S && S.close();

export async function openReader(bookId, opts = {}) {
  if (S) return;
  const book = await db.get('books', bookId), file = await db.get('files', bookId);
  if (!book || !file) return toast('Ficheiro do livro não encontrado');
  const prefs = await db.getSetting('readerPrefs', { mode: 'cont', theme: 'claro', zoom: 1 });
  let pdf;
  try { pdf = await pdfjsLib.getDocument({ data: new Uint8Array(await file.blob.arrayBuffer()) }).promise; }
  catch (e) { return toast('Não foi possível abrir o PDF'); }

  const N = pdf.numPages;
  const first = await pdf.getPage(1); const dim = first.getViewport({ scale: 1 });
  const allMarks = (await db.all('marks')).filter((m) => m.bookId === bookId);
  S = { book, pdf, N, prefs, marks: allMarks, cur: clamp(opts.goto || book.lastPage || 1, 1, N), pages: [], sel: null, text: {}, flash: opts.flash || null,
    sess: { id: uid(), bookId, date: today(), startedAt: Date.now(), seconds: 0, flushed: 0, fromPage: clamp(book.lastPage || 1, 1, N), toPage: 1 }, opts };

  const root = el(); root.replaceChildren(); root.className = 'open t-' + prefs.theme;
  const scroller = h('div', { class: 'rd-scroll' });
  const title = h('div', { class: 'ttl' }, book.title);
  const info = h('span', {}); const slider = h('input', { type: 'range', min: 1, max: N, value: S.cur });
  const bFav = h('button', { class: 'icon', onclick: () => togglePageMark('favorita') }, '★');
  const bMark = h('button', { class: 'icon', onclick: () => togglePageMark('marcador') }, '🔖');
  const top = h('div', { class: 'rd-top' }, h('button', { class: 'icon', onclick: () => close(), 'aria-label': 'Fechar' }, '✕'), title,
    h('button', { class: 'icon', onclick: searchSheet, 'aria-label': 'Pesquisar' }, '🔍'), h('button', { class: 'icon', onclick: notesSheet, 'aria-label': 'Notas' }, '📝'));
  const bot = h('div', { class: 'rd-bot' }, h('div', { class: 'rd-info' }, h('button', { class: 'icon', onclick: () => goTo(S.cur - 1) }, '‹'), info, h('button', { class: 'icon', onclick: () => goTo(S.cur + 1) }, '›')), slider,
    h('div', { class: 'tools' },
      h('button', { class: 'icon', onclick: () => zoom(1 / 1.2) }, 'A−'), h('button', { class: 'icon', onclick: () => zoom(1.2) }, 'A+'),
      h('button', { class: 'icon', onclick: cycleTheme }, '◐'), h('button', { class: 'icon', onclick: toggleMode }, '▤'), bFav, bMark,
      h('button', { class: 'icon', onclick: immersive }, '⛶')));
  const mk = (c, k) => h('button', { class: 'dot', style: `background:${COLORS[c]}`, onpointerdown: (e) => e.preventDefault(), onclick: () => saveMark(k, c), 'aria-label': 'Destacar ' + c });
  const tools = h('div', { class: 'seltools' }, mk('amarelo', 'destaque'), mk('verde', 'destaque'), mk('rosa', 'destaque'),
    h('button', { class: 'txt', onpointerdown: (e) => e.preventDefault(), onclick: () => saveMark('citacao', 'azul') }, 'Citação'),
    h('button', { class: 'txt', onpointerdown: (e) => e.preventDefault(), onclick: () => saveMark('nota', 'amarelo') }, 'Nota'));
  root.append(scroller, top, bot, tools);

  // páginas (apenas contentores; o desenho é preguiçoso)
  for (let n = 1; n <= N; n++) {
    const pg = h('div', { class: 'page', 'data-n': n }); const canvas = h('canvas'); const hl = h('div', { class: 'hl-layer' }); const tl = h('div', { class: 'textLayer' });
    pg.append(canvas, hl, tl); S.pages.push({ n, el: pg, canvas, hl, tl, w: dim.width, h: dim.height, busy: false, again: false }); scroller.append(pg);
  }
  const scale = (w) => Math.max(0.2, ((scroller.clientWidth - 16) / w) * S.prefs.zoom);
  const resizeAll = () => { for (const p of S.pages) { const s = scale(p.w); p.el.style.width = p.w * s + 'px'; p.el.style.height = p.h * s + 'px'; } };

  async function renderPage(p) {
    if (p.busy) { p.again = true; return; }
    p.busy = true;
    try {
      const page = await pdf.getPage(p.n); const base = page.getViewport({ scale: 1 });
      p.w = base.width; p.h = base.height;
      const vp = page.getViewport({ scale: scale(base.width) }); const dpr = Math.min(window.devicePixelRatio || 1, 2);
      p.el.style.width = vp.width + 'px'; p.el.style.height = vp.height + 'px';
      p.el.style.setProperty('--scale-factor', vp.scale); p.el.style.setProperty('--total-scale-factor', vp.scale);
      p.canvas.width = Math.floor(vp.width * dpr); p.canvas.height = Math.floor(vp.height * dpr);
      p.canvas.style.width = vp.width + 'px'; p.canvas.style.height = vp.height + 'px';
      p.task = page.render({ canvasContext: p.canvas.getContext('2d'), viewport: vp, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined });
      await p.task.promise;
      p.tl.replaceChildren(); p.tl.style.width = vp.width + 'px'; p.tl.style.height = vp.height + 'px';
      if (TextLayer) await new TextLayer({ textContentSource: page.streamTextContent(), container: p.tl, viewport: vp }).render();
      drawMarks(p);
    } catch (e) { if (e && e.name !== 'RenderingCancelledException') console.warn(e); }
    finally { p.busy = false; if (p.again) { p.again = false; renderPage(p); } }
  }
  const release = (p) => { if (p.busy) return; p.canvas.width = 1; p.canvas.height = 1; p.tl.replaceChildren(); };
  function drawMarks(p) {
    p.hl.replaceChildren();
    for (const m of S.marks) {
      if (m.page !== p.n || !m.rects) continue;
      for (const r of m.rects) p.hl.append(h('i', { class: m.id === S.flash ? 'flash' : '', style: `left:${r.x * 100}%;top:${r.y * 100}%;width:${r.w * 100}%;height:${r.h * 100}%;background:${COLORS[m.color] || COLORS.amarelo}` }));
    }
  }
  const io = new IntersectionObserver((es) => { for (const e of es) { const p = S.pages[+e.target.dataset.n - 1]; if (e.isIntersecting) renderPage(p); else release(p); } }, { root: scroller, rootMargin: '120% 0px' });
  S.io = io;

  function applyView() {
    scroller.className = 'rd-scroll' + (S.prefs.mode === 'single' ? ' single' : '');
    for (const p of S.pages) p.el.style.display = S.prefs.mode === 'single' && p.n !== S.cur ? 'none' : '';
  }
  function relayout() {
    io.disconnect(); resizeAll();
    for (const p of S.pages) { if (p.busy) { p.task && p.task.cancel(); p.again = true; } else release(p); }
    applyView(); goTo(S.cur, true); S.pages.forEach((p) => io.observe(p.el));
  }
  function goTo(n, silent) {
    n = clamp(n, 1, N); S.cur = n; applyView();
    if (S.prefs.mode === 'single') scroller.scrollTop = 0; else scroller.scrollTop = S.pages[n - 1].el.offsetTop - 8;
    ui(); if (!silent) scheduleSave();
  }
  function ui() {
    const b = { ...S.book, maxPage: Math.max(S.book.maxPage || 0, S.cur) };
    info.textContent = `Página ${S.cur} de ${N}, ${pct(b)}% lido, faltam ${N - S.cur}`; slider.value = S.cur;
    bFav.classList.toggle('on', S.marks.some((m) => m.kind === 'favorita' && m.page === S.cur));
    bMark.classList.toggle('on', S.marks.some((m) => m.kind === 'marcador' && m.page === S.cur));
  }
  slider.oninput = () => { info.textContent = `Página ${slider.value} de ${N}`; };
  slider.onchange = () => goTo(+slider.value);
  let raf = 0;
  scroller.addEventListener('scroll', () => {
    if (S.prefs.mode === 'single' || raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0; const y = scroller.scrollTop + scroller.clientHeight * 0.35; let lo = 0, hi = N - 1;
      while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (S.pages[mid].el.offsetTop <= y) lo = mid; else hi = mid - 1; }
      if (S.cur !== lo + 1) { S.cur = lo + 1; ui(); scheduleSave(); }
    });
  });
  scroller.addEventListener('click', (e) => {
    const s = getSelection(); if (s && !s.isCollapsed) return;
    const w = scroller.clientWidth, x = e.clientX;
    if (S.prefs.mode === 'single' && x < w * 0.22) return goTo(S.cur - 1);
    if (S.prefs.mode === 'single' && x > w * 0.78) return goTo(S.cur + 1);
    immersive();
  });

  // preferências
  const savePrefs = () => db.setSetting('readerPrefs', S.prefs);
  function zoom(f) { S.prefs.zoom = clamp(S.prefs.zoom * f, 0.6, 3.5); savePrefs(); relayout(); }
  function cycleTheme() { S.prefs.theme = THEMES[(THEMES.indexOf(S.prefs.theme) + 1) % 3]; root.className = 'open t-' + S.prefs.theme + (root.classList.contains('immersive') ? ' immersive' : ''); savePrefs(); toast('Tema: ' + S.prefs.theme); }
  function toggleMode() { S.prefs.mode = S.prefs.mode === 'single' ? 'cont' : 'single'; savePrefs(); relayout(); toast(S.prefs.mode === 'single' ? 'Página única' : 'Leitura contínua'); }
  function immersive() { const on = root.classList.toggle('immersive'); try { if (on) document.documentElement.requestFullscreen?.(); else if (document.fullscreenElement) document.exitFullscreen(); } catch {} }

  // marcadores e favoritas
  async function togglePageMark(kind) {
    const ex = S.marks.find((m) => m.kind === kind && m.page === S.cur);
    if (ex) { await db.del('marks', ex.id); S.marks = S.marks.filter((m) => m !== ex); toast('Removido'); }
    else { const m = { id: uid(), bookId, kind, color: 'amarelo', page: S.cur, text: '', rects: null, note: '', createdAt: Date.now() }; await db.put('marks', m); S.marks.push(m); toast(kind === 'favorita' ? 'Página favorita' : 'Marcador criado'); }
    ui();
  }
  // seleção de texto → destaques / citações / notas
  const onSel = () => {
    if (!S) return; const sel = getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) { S.sel = null; tools.classList.remove('on'); return; }
    const a = sel.anchorNode && (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement);
    const pgEl = a && a.closest && a.closest('.page');
    const text = sel.toString().replace(/\s+/g, ' ').trim();
    if (!pgEl || !scroller.contains(pgEl) || !text) { S.sel = null; tools.classList.remove('on'); return; }
    const box = pgEl.getBoundingClientRect();
    const rects = [...sel.getRangeAt(0).getClientRects()].filter((q) => q.width > 2 && q.height > 2 && q.top + q.height / 2 >= box.top && q.top + q.height / 2 <= box.bottom)
      .map((q) => ({ x: (q.left - box.left) / box.width, y: (q.top - box.top) / box.height, w: q.width / box.width, h: q.height / box.height }));
    S.sel = { page: +pgEl.dataset.n, text, rects }; tools.classList.add('on');
  };
  document.addEventListener('selectionchange', onSel); S.onSel = onSel;
  async function saveMark(kind, color) {
    const sel = S.sel; if (!sel) return; let note = '';
    if (kind === 'nota') { const r = await form('Nota sobre a passagem', [{ name: 'note', label: 'O teu comentário', type: 'textarea' }]); if (!r) return; note = r.note; }
    const m = { id: uid(), bookId, kind, color, page: sel.page, text: sel.text, rects: sel.rects, note, createdAt: Date.now() };
    await db.put('marks', m); S.marks.push(m); drawMarks(S.pages[m.page - 1]);
    try { getSelection().removeAllRanges(); } catch {} S.sel = null; tools.classList.remove('on'); toast('Guardado em Insights');
  }

  // pesquisa no livro
  async function pageText(n) {
    if (!S.text[n]) { const tc = await (await pdf.getPage(n)).getTextContent(); const raw = tc.items.map((i) => i.str).join(' '); S.text[n] = { raw, n: norm(raw) }; }
    return S.text[n];
  }
  function searchSheet() {
    const inp = h('input', { type: 'search', placeholder: 'Palavra ou expressão' }); const out = h('div', { class: 'list' }); const msg = h('p', { class: 'muted small' }); let token = 0;
    const run = async () => {
      const qy = norm(inp.value.trim()); const my = ++token; out.replaceChildren(); msg.textContent = '';
      if (qy.length < 2) return; let found = 0;
      for (let n = 1; n <= N && found < 300; n++) {
        if (my !== token || !S) return; if (n % 8 === 1) msg.textContent = `A pesquisar… ${n}/${N}`;
        const t = await pageText(n); const i = t.n.indexOf(qy);
        if (i >= 0) { found++; const s = t.raw.slice(Math.max(0, i - 40), i + qy.length + 60).replace(/\s+/g, ' ');
          out.append(h('button', { class: 'row-item', onclick: () => { close(); goTo(n); } }, h('span', { class: 'time', style: 'min-width:64px' }, 'Pág. ' + n), h('span', { class: 'ttl small' }, '…' + s + '…'))); }
      }
      msg.textContent = found ? `${found} página(s) com resultados` : 'Sem resultados.';
    };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); });
    const close = openSheet('Pesquisar no livro', h('div', {}, inp, h('button', { class: 'btn primary wide', onclick: run }, 'Pesquisar'), msg, out), { full: true, onClose: () => { token++; } });
  }
  function notesSheet() {
    const box = h('div', {});
    const draw = () => {
      box.replaceChildren(); const ms = [...S.marks].sort((a, b) => a.page - b.page || a.createdAt - b.createdAt);
      if (!ms.length) box.append(h('p', { class: 'muted' }, 'Ainda não há destaques, notas ou marcadores neste livro. Seleciona texto na página para começar.'));
      for (const m of ms) box.append(markCard(m, '', { onOpen: (x) => { close(); goTo(x.page); }, onChange: async () => { S.marks = (await db.all('marks')).filter((x) => x.bookId === bookId); S.pages.forEach(drawMarks); ui(); draw(); } }));
    };
    draw(); const close = openSheet('Notas deste livro', box, { full: true });
  }

  // progresso e sessões
  let saveT = 0;
  function scheduleSave() { clearTimeout(saveT); saveT = setTimeout(saveProgress, 800); }
  async function saveProgress() {
    const b = S.book; b.lastPage = S.cur; b.maxPage = Math.max(b.maxPage || 0, S.cur); b.updatedAt = Date.now();
    if (b.maxPage >= N && !b.done) { b.done = true; b.doneAt = today(); toast('Livro concluído. Parabéns!'); }
    S.sess.toPage = S.cur; await db.put('books', b);
  }
  async function flush() {
    const s = S.sess; if (s.seconds < 10) return; const d = s.seconds - s.flushed; s.toPage = S.cur;
    if (d > 0) { S.book.seconds = (S.book.seconds || 0) + d; s.flushed = s.seconds; await db.put('books', S.book); }
    await db.put('sessions', s);
  }
  const tickT = setInterval(() => { if (!S) return; if (document.visibilityState === 'visible') S.sess.seconds++; if (S.sess.seconds % 20 === 0) flush(); }, 1000);
  const onVis = () => { if (document.visibilityState === 'hidden' && S) { saveProgress(); flush(); } };
  document.addEventListener('visibilitychange', onVis);

  async function close() {
    const s = S; if (!s) return;
    clearInterval(tickT); clearTimeout(saveT); io.disconnect(); document.removeEventListener('selectionchange', onSel); document.removeEventListener('visibilitychange', onVis);
    await saveProgress(); await flush();
    try { if (document.fullscreenElement) document.exitFullscreen(); } catch {}
    try { pdf.destroy(); } catch {}
    root.className = ''; root.replaceChildren(); S = null;
    const fb = s.opts.fromBlock;
    if (fb && s.sess.seconds >= 60) {
      const cur = await db.get('logs', fb.key);
      if (!cur || cur.status !== 'feito') { if (await confirmBox(`Leste ${Math.round(s.sess.seconds / 60)} min. Marcar a leitura de hoje como feita?`, 'Marcar como feita')) await setStatus(fb, 'feito'); }
    }
    s.opts.onClose && s.opts.onClose();
  }
  S.close = close;

  resizeAll(); applyView(); ui();
  S.pages.forEach((p) => io.observe(p.el));
  requestAnimationFrame(() => goTo(S.cur, true));
  if (S.flash) setTimeout(() => { S.flash = null; }, 4000);
}
