import * as db from './db.js';
import { today, dowOf, addDays, mins, nowParts } from './time.js';
import { uid } from './util.js';

export const DEFAULT_ROUTINE = [
  { id: 'b1', start: '06:00', end: '07:00', title: 'Leitura de livros', kind: 'leitura' },
  { id: 'b2', start: '07:00', end: '08:00', title: 'Estudo', kind: 'estudo' },
  { id: 'b3', start: '08:00', end: '08:30', title: 'Intervalo', kind: 'intervalo' },
  { id: 'b4', start: '08:30', end: '09:30', title: 'Estudo', kind: 'estudo' },
  { id: 'b5', start: '09:30', end: '10:30', title: 'Estudo', kind: 'estudo' },
  { id: 'b6', start: '10:30', end: '10:45', title: 'Intervalo', kind: 'intervalo' },
  { id: 'b7', start: '10:45', end: '11:45', title: 'Estudo', kind: 'estudo' },
  { id: 'b8', start: '21:30', end: '22:00', title: 'Podcast', kind: 'podcast' }
];
export const KINDS = [['leitura', 'Leitura'], ['estudo', 'Estudo'], ['intervalo', 'Intervalo'], ['podcast', 'Podcast'], ['outro', 'Outro']];

export async function initSettings() {
  const v = await db.getSetting('versions', null);
  if (!v) {
    const start = today();
    await db.setSetting('startDate', start);
    // dayOff 0 = domingo; no dia de folga só ficam leitura e podcast
    await db.setSetting('versions', [{ from: start, routine: DEFAULT_ROUTINE, dayOff: 0, keep: ['leitura', 'podcast'] }]);
  }
}
export const pick = (versions, date) => { let v = versions[0]; for (const x of versions) if (x.from <= date) v = x; return v; };

// A rotina é guardada como REGRA (não como 3650 linhas). Só o que acontece fica registado em "logs".
export function blocksOn(date, versions, extras) {
  const v = pick(versions, date);
  const off = v.dayOff >= 0 && dowOf(date) === v.dayOff;
  const list = [];
  for (const b of v.routine) {
    if (off && !v.keep.includes(b.kind)) continue;
    list.push({ ...b, key: `${date}|${b.id}`, date, extra: false, track: b.kind !== 'intervalo', off });
  }
  for (const x of extras || []) {
    if (x.date !== date) continue;
    list.push({ id: x.id, key: `x|${x.id}`, date, title: x.title, kind: x.kind || 'extra', start: x.start, end: x.end, extra: true, track: true, alarm: x.alarm !== false, recovers: x.recovers, off: false });
  }
  return list.sort((a, b) => a.start.localeCompare(b.start));
}

export async function saveVersion(patch) {
  const versions = await db.getSetting('versions', []);
  const nv = { ...pick(versions, today()), ...patch, from: today() };
  const last = versions[versions.length - 1];
  if (last && last.from === nv.from) versions[versions.length - 1] = nv; else versions.push(nv);
  await db.setSetting('versions', versions);
}

export async function setStatus(b, status, note = '') {
  await db.put('logs', { id: b.key, date: b.date, status, note, at: Date.now() });
  if (status === 'feito' && b.extra && b.recovers) {
    const o = await db.get('logs', b.recovers);
    if (o) await db.put('logs', { ...o, status: 'recuperado', at: Date.now() });
  }
}
export async function clearStatus(b) {
  await db.del('logs', b.key);
  if (b.extra && b.recovers) {
    const o = await db.get('logs', b.recovers);
    if (o && o.status === 'recuperado') await db.put('logs', { ...o, status: 'recuperar' });
  }
}
export async function planRecover(b, date, start, end) {
  const orig = b.recovers || b.key;
  const x = { id: uid(), date, start, end, title: '↻ ' + b.title.replace(/^↻ /, ''), kind: b.kind, recovers: orig, alarm: true };
  await db.put('extras', x);
  const origLog = await db.get('logs', orig);
  await db.put('logs', { id: orig, date: origLog?.date || b.date, status: 'recuperar', recoverId: x.id, at: Date.now() });
  if (b.key !== orig) await db.put('logs', { id: b.key, date: b.date, status: 'justificado', note: 'Reagendada', at: Date.now() });
}
export async function deleteExtra(b) {
  await db.del('extras', b.id);
  await db.del('logs', b.key);
  if (b.recovers) { const o = await db.get('logs', b.recovers); if (o && (o.status === 'recuperar' || o.status === 'recuperado')) await db.del('logs', b.recovers); }
}

// Atividades já terminadas e sem registo (últimos N dias).
export function missedList(c, days = 21) {
  const np = nowParts(); const out = [];
  for (let i = 0; i < days; i++) {
    const d = addDays(np.date, -i);
    if (d < c.start) break;
    for (const b of blocksOn(d, c.versions, c.extras)) {
      if (!b.track || c.logs.has(b.key)) continue;
      if (d === np.date && mins(b.end) > np.h * 60 + np.m) continue;
      out.push(b);
    }
  }
  return out;
}
