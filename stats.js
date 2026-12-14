import * as db from './db.js';
import { blocksOn } from './routine.js';
import { nowParts, addDays, mins, monthKey } from './time.js';

export async function ctx() {
  const [versions, logsArr, extras, books, sessions, marks, start] = await Promise.all([
    db.getSetting('versions', []), db.all('logs'), db.all('extras'), db.all('books'), db.all('sessions'), db.all('marks'), db.getSetting('startDate', null)
  ]);
  return { versions, logs: new Map(logsArr.map((l) => [l.id, l])), extras, books, sessions, marks, start: start || nowParts().date };
}

const blank = () => ({ done: 0, rec: 0, just: 0, miss: 0, studyMin: 0, readSec: 0, booksDone: 0 });
// Série mensal: um único percurso pelos dias desde o início até hoje.
export function monthly(c) {
  const np = nowParts(); const M = new Map();
  const get = (k) => { if (!M.has(k)) M.set(k, blank()); return M.get(k); };
  for (let d = c.start; d <= np.date; d = addDays(d, 1)) {
    const m = get(monthKey(d));
    for (const b of blocksOn(d, c.versions, [])) {
      if (!b.track) continue;
      if (d === np.date && mins(b.end) > np.h * 60 + np.m) continue;
      const s = c.logs.get(b.key)?.status; const dur = mins(b.end) - mins(b.start);
      if (s === 'feito') { m.done++; if (b.kind === 'estudo') m.studyMin += dur; }
      else if (s === 'recuperado') { m.rec++; if (b.kind === 'estudo') m.studyMin += dur; }
      else if (s === 'justificado') m.just++;
      else m.miss++;
    }
  }
  for (const s of c.sessions) get(monthKey(s.date)).readSec += s.seconds || 0;
  for (const b of c.books) if (b.done && b.doneAt) get(monthKey(b.doneAt)).booksDone++;
  return M;
}
export function sum(M, keys) {
  const t = blank();
  for (const k of keys) { const m = M.get(k); if (!m) continue; for (const f of Object.keys(t)) t[f] += m[f]; }
  return t;
}
export const compPct = (t) => { const tot = t.done + t.rec + t.miss; return tot ? Math.round(((t.done + t.rec) / tot) * 100) : null; };
