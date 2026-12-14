// Base de dados local (IndexedDB). Nunca apagamos stores em atualizações: só acrescentamos.
const NAME = 'agenda10x';
const VERSION = 1;
const STORES = ['settings', 'logs', 'extras', 'books', 'files', 'sessions', 'marks'];
let dbp;

function open() {
  if (!dbp) {
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open(NAME, VERSION);
      r.onupgradeneeded = () => {
        const db = r.result;
        for (const s of STORES) {
          if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: s === 'settings' ? 'key' : 'id' });
        }
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  return dbp;
}
const rq = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const done = (t) => new Promise((res, rej) => { t.oncomplete = () => res(); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });

export async function get(store, key) { const db = await open(); return rq(db.transaction(store).objectStore(store).get(key)); }
export async function all(store) { const db = await open(); return rq(db.transaction(store).objectStore(store).getAll()); }
export async function put(store, val) { const db = await open(); const t = db.transaction(store, 'readwrite'); t.objectStore(store).put(val); return done(t); }
export async function del(store, key) { const db = await open(); const t = db.transaction(store, 'readwrite'); t.objectStore(store).delete(key); return done(t); }

export async function getSetting(key, def) { const r = await get('settings', key); return r ? r.value : def; }
export async function setSetting(key, value) { return put('settings', { key, value }); }

const BACKUP_STORES = ['settings', 'logs', 'extras', 'books', 'sessions', 'marks'];
export async function dumpAll() {
  const o = { app: 'agenda10x', version: 1, exportedAt: new Date().toISOString() };
  for (const s of BACKUP_STORES) o[s] = await all(s);
  return o;
}
export async function loadDump(o) {
  if (!o || o.app !== 'agenda10x') throw new Error('Ficheiro de backup inválido');
  for (const s of BACKUP_STORES) for (const r of o[s] || []) await put(s, r);
}
export async function askPersist() { try { await navigator.storage?.persist?.(); } catch {} }
