import * as db from './db.js';
import { h, toast, openSheet, form, confirmBox } from './util.js';
import { blocksOn, setStatus, clearStatus, planRecover, deleteExtra } from './routine.js';
import { nowParts, mins, addDays, today, fmtDatePT } from './time.js';
import { rescheduleAll } from './notify.js';

export const STATUS_PT = { feito: 'Feito', recuperado: 'Recuperado', justificado: 'Justificado', recuperar: 'A recuperar' };

export function dayList(date, c, after) {
  const np = nowParts();
  const blocks = blocksOn(date, c.versions, c.extras);
  if (!blocks.length) return h('p', { class: 'muted' }, 'Sem atividades neste dia.');
  return h('div', { class: 'list' }, blocks.map((b) => {
    const s = c.logs.get(b.key)?.status;
    const ended = date < np.date || (date === np.date && mins(b.end) <= np.h * 60 + np.m);
    const chip = !b.track ? null : s ? h('span', { class: 'chip ' + s }, STATUS_PT[s]) : ended ? h('span', { class: 'chip miss' }, 'Por registar') : null;
    return h('button', { class: 'row-item' + (b.track ? '' : ' dim'), onclick: () => b.track && blockSheet(b, c, after) },
      h('span', { class: 'time' }, `${b.start} – ${b.end}`), h('span', { class: 'ttl' }, b.title), chip);
  }));
}

export function blockSheet(b, c, after) {
  const cur = c.logs.get(b.key)?.status;
  const body = h('div', { class: 'stack' });
  const run = async (fn, msg = 'Registado') => { await fn(); close(); toast(msg); await rescheduleAll(); after(); };
  const btn = (label, fn, cls = '') => h('button', { class: 'btn wide ' + cls, style: 'margin-top:0', onclick: fn }, label);
  body.append(
    h('p', { class: 'muted' }, `${b.start} – ${b.end} · ${fmtDatePT(b.date)}`),
    btn('✓ Marcar como feito', () => run(() => setStatus(b, 'feito')), 'primary'),
    btn('↻ Recuperar noutro horário', async () => {
      close();
      const r = await form('Recuperar atividade', [
        { name: 'date', label: 'Dia', type: 'date', value: addDays(today(), 1) },
        { name: 'start', label: 'Início', type: 'time', value: b.start },
        { name: 'end', label: 'Fim', type: 'time', value: b.end }]);
      if (r && r.date && r.start && r.end && r.start < r.end) { await planRecover(b, r.date, r.start, r.end); await rescheduleAll(); toast('Recuperação agendada'); after(); }
      else if (r) toast('Verifica o dia e as horas');
    }),
    btn('✎ Justificar (não penaliza)', async () => {
      close();
      const r = await form('Justificar', [{ name: 'note', label: 'Motivo (opcional)' }]);
      if (r) { await setStatus(b, 'justificado', r.note); toast('Justificado'); after(); }
    }));
  if (cur) body.append(btn('Desfazer registo', () => run(() => clearStatus(b), 'Registo desfeito')));
  if (b.extra) body.append(btn('Eliminar este compromisso', async () => { if (await confirmBox('Eliminar este compromisso?', 'Eliminar')) { await deleteExtra(b); close(); await rescheduleAll(); after(); } }, 'danger'));
  const close = openSheet(b.title, body);
  return close;
}
