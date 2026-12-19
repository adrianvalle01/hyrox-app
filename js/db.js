// Minimal promise wrapper around IndexedDB. All user data lives here.
const DB_NAME = 'hyrox-training', DB_VERSION = 1;
export const STORES = ['workouts', 'runs', 'body', 'kv'];
let dbp = null;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    if (!('indexedDB' in self)) return reject(new Error('IndexedDB is not available in this browser.'));
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('workouts')) { const s = db.createObjectStore('workouts', { keyPath: 'id' }); s.createIndex('week', 'week'); }
      if (!db.objectStoreNames.contains('runs')) { const s = db.createObjectStore('runs', { keyPath: 'id' }); s.createIndex('date', 'date'); }
      if (!db.objectStoreNames.contains('body')) { const s = db.createObjectStore('body', { keyPath: 'id' }); s.createIndex('date', 'date'); }
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv', { keyPath: 'k' });
    };
    req.onsuccess = () => { const db = req.result; db.onversionchange = () => db.close(); resolve(db); };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('Database upgrade blocked — close other tabs of this app.'));
  });
  return dbp;
}
const tx = async (store, mode, fn) => {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode); const s = t.objectStore(store);
    let out; const r = fn(s); if (r && 'onsuccess' in r) r.onsuccess = () => { out = r.result; };
    t.oncomplete = () => resolve(out); t.onerror = () => reject(t.error); t.onabort = () => reject(t.error || new Error('Transaction aborted'));
  });
};
export const db = {
  get: (store, key) => tx(store, 'readonly', (s) => s.get(key)),
  all: (store) => tx(store, 'readonly', (s) => s.getAll()),
  put: (store, val) => tx(store, 'readwrite', (s) => s.put(val)),
  del: (store, key) => tx(store, 'readwrite', (s) => s.delete(key)),
  clear: (store) => tx(store, 'readwrite', (s) => s.clear()),
  async kvGet(k, def = null) { const r = await this.get('kv', k); return r ? r.v : def; },
  kvSet(k, v) { return this.put('kv', { k, v }); },
  async exportAll() {
    const out = { app: 'hyrox-training', version: 1, exportedAt: new Date().toISOString(), data: {} };
    for (const s of STORES) out.data[s] = await this.all(s);
    return out;
  },
  async importAll(json, mode = 'merge') {
    if (!json || json.app !== 'hyrox-training' || !json.data) throw new Error('This file is not a HYROX Training backup.');
    for (const s of STORES) if (json.data[s] && !Array.isArray(json.data[s])) throw new Error(`Backup is malformed (${s}).`);
    const db0 = await open();
    await new Promise((resolve, reject) => {
      const t = db0.transaction(STORES, 'readwrite');
      for (const s of STORES) {
        const st = t.objectStore(s); if (mode === 'replace') st.clear();
        for (const row of json.data[s] || []) st.put(row);
      }
      t.oncomplete = resolve; t.onerror = () => reject(t.error);
    });
    let n = 0; for (const s of STORES) n += (json.data[s] || []).length; return n;
  },
  async wipe() { for (const s of STORES) await this.clear(s); },
  async persist() { try { return navigator.storage && navigator.storage.persist ? await navigator.storage.persist() : false; } catch { return false; } },
};
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
