import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import * as db from './db.js';
import { h, openSheet, toast, confirmBox } from './util.js';
import { alarmStatus, enableAlarms, testAlarm, rescheduleAll } from './notify.js';
import { saveVersion, pick } from './routine.js';
import { today, DOW_NAMES, fmtShort } from './time.js';
import { routineEditor } from './agenda.js';
import { KIND } from './marks-ui.js';

async function shareText(name, text, mime) {
  if (Capacitor.isNativePlatform()) {
    await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
    const { uri } = await Filesystem.getUri({ path: name, directory: Directory.Cache });
    await Share.share({ title: name, files: [uri] });
  } else {
    const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: mime })), download: name }); document.body.append(a); a.click(); a.remove();
  }
}

export async function openSettings(after) {
  const versions = await db.getSetting('versions', []); const v = pick(versions, today());
  const st = await alarmStatus(); const body = h('div', { class: 'stack' });
  const sec = (t) => body.append(h('h3', {}, t));

  sec('Alarmes');
  body.append(h('p', { class: 'muted small' }, !st.native ? 'Os alarmes só funcionam na aplicação Android instalada.' : st.notif !== 'granted' ? 'Alarmes desativados. Toca em "Ativar alarmes".' : st.exact !== 'granted' ? 'Falta permitir alarmes exatos nas definições do Android.' : 'Alarmes ativos para os próximos 30 dias. São renovados sempre que abres a aplicação.'),
    h('button', { class: 'btn wide primary', onclick: async () => { toast((await enableAlarms()) ? 'Alarmes ativados' : 'Permissão em falta'); } }, 'Ativar alarmes'),
    h('button', { class: 'btn wide', onclick: async () => { await enableAlarms(); toast((await testAlarm()) ? 'O alarme toca dentro de 10 segundos' : 'Só no Android'); } }, 'Testar alarme (10 s)'),
    h('p', { class: 'muted small' }, 'Para o alarme tocar sempre: Definições do Android, Aplicações, AGENDA 10X, Bateria, e escolhe "Sem restrições".'));

  sec('Dia de folga');
  const sel = h('select', {}, [[-1, 'Sem folga'], ...DOW_NAMES.map((n, i) => [i, n])].map(([k, l]) => h('option', { value: k, selected: k === v.dayOff }, l)));
  const keeps = ['leitura', 'estudo', 'podcast'].map((k) => { const i = h('input', { type: 'checkbox' }); i.checked = v.keep.includes(k); return [k, i]; });
  body.append(sel, h('p', { class: 'muted small' }, 'Atividades que se mantêm no dia de folga:'), ...keeps.map(([k, i]) => h('label', { class: 'field row' }, i, h('span', {}, k[0].toUpperCase() + k.slice(1)))),
    h('button', { class: 'btn wide', onclick: async () => { await saveVersion({ dayOff: +sel.value, keep: keeps.filter(([, i]) => i.checked).map(([k]) => k) }); await rescheduleAll(); toast('Folga atualizada'); close(); after(); } }, 'Guardar folga'),
    h('button', { class: 'btn wide', onclick: () => { close(); routineEditor(after); } }, 'Editar rotina diária'));

  sec('Cópias de segurança');
  body.append(h('p', { class: 'muted small' }, 'O backup guarda agenda, histórico, notas e destaques. Os PDFs ficam fora (são grandes): volta a carregá-los se mudares de telemóvel.'),
    h('button', { class: 'btn wide', onclick: async () => { try { await shareText(`agenda10x-backup-${today()}.json`, JSON.stringify(await db.dumpAll()), 'application/json'); } catch (e) { toast('Exportação cancelada'); } } }, 'Exportar backup'),
    h('button', { class: 'btn wide', onclick: () => {
      const inp = h('input', { type: 'file', accept: '.json,application/json' });
      inp.onchange = async () => { const f = inp.files[0]; if (!f) return; try { const o = JSON.parse(await f.text()); if (!(await confirmBox('Importar este backup? Os dados com o mesmo identificador são substituídos.', 'Importar'))) return; await db.loadDump(o); await rescheduleAll(); toast('Backup importado'); close(); after(); } catch (e) { toast('Backup inválido'); } };
      inp.click();
    } }, 'Importar backup'),
    h('button', { class: 'btn wide', onclick: async () => {
      const [marks, books] = await Promise.all([db.all('marks'), db.all('books')]); const by = new Map(books.map((b) => [b.id, b])); let out = '# Insights AGENDA 10X\n';
      for (const b of books.sort((a, c) => a.year - c.year || a.month - c.month)) { const ms = marks.filter((m) => m.bookId === b.id).sort((a, c) => a.page - c.page); if (!ms.length) continue; out += `\n## ${b.title}${b.author ? ' (' + b.author + ')' : ''}\n`; for (const m of ms) out += `- p. ${m.page} [${KIND[m.kind]}]${m.text ? ' "' + m.text + '"' : ''}${m.note ? ' → ' + m.note : ''}\n`; }
      try { await shareText(`insights-${today()}.md`, out, 'text/markdown'); } catch { toast('Exportação cancelada'); }
    } }, 'Exportar insights (texto)'));

  sec('Sobre');
  body.append(h('p', { class: 'muted small' }, 'Fuso horário: Africa/Luanda. Funciona 100% offline. Dados guardados só neste telemóvel.'));
  const close = openSheet('Definições', body, { full: true });
}
