import './style.css';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import * as db from './db.js';
import { h, closeTopSheet } from './util.js';
import { initSettings } from './routine.js';
import { rescheduleAll, listen } from './notify.js';
import { renderHoje } from './hoje.js';
import { renderAgenda } from './agenda.js';
import { renderBiblioteca } from './biblioteca.js';
import { renderAprendizagem } from './aprendizagem.js';
import { renderEvolucao } from './evolucao.js';
import { readerIsOpen, closeReaderNow } from './reader.js';

const TABS = [['hoje', 'Hoje', renderHoje], ['agenda', 'Agenda', renderAgenda], ['biblioteca', 'Biblioteca', renderBiblioteca], ['aprendizagem', 'Aprendizagem', renderAprendizagem], ['evolucao', 'Evolução', renderEvolucao]];
let tab = 'hoje';
const view = document.getElementById('view'), nav = document.getElementById('tabs');
const app = { refresh: () => render(), go: (t) => { tab = t; render(true); } };

async function render(top) {
  clearInterval(window.__tick);
  const y = view.scrollTop;
  const fresh = document.createDocumentFragment();
  const holder = h('div', {});
  nav.replaceChildren(...TABS.map(([k, l]) => h('button', { class: k === tab ? 'on' : '', onclick: () => { if (tab !== k) { tab = k; render(true); } } }, l)));
  try { await TABS.find(([k]) => k === tab)[2](holder, app); }
  catch (e) { console.error(e); holder.append(h('p', { class: 'muted' }, 'Ocorreu um erro ao carregar este ecrã: ' + e.message)); }
  view.replaceChildren(holder); view.scrollTop = top ? 0 : y;
}

async function boot() {
  await db.askPersist();
  await initSettings();
  listen(() => { tab = 'hoje'; render(true); });
  await render(true);
  rescheduleAll();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !readerIsOpen()) { render(); rescheduleAll(); } });
  if (Capacitor.isNativePlatform()) {
    App.addListener('backButton', () => {
      if (closeTopSheet()) return;
      if (readerIsOpen()) return closeReaderNow();
      if (tab !== 'hoje') { tab = 'hoje'; return render(true); }
      App.minimizeApp();
    });
  }
}
boot();
