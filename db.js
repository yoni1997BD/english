// The only persistence boundary: IndexedDB "english-iphone-study" with three stores.
// reviews and reports are only ever added to. Nothing in the app or the service worker deletes or clears them.
// A layout change may only add stores or fields (bump DB_VERSION, add to onupgradeneeded, never delete).
const DB_NAME = "english-iphone-study";
const DB_VERSION = 1;

let dbPromise;
function open() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const name of ["reviews", "reports"]) if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: "id" });
      if (!db.objectStoreNames.contains("meta")) db.createObjectStore("meta");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

const tx = async (store, mode, fn) => {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const result = fn(t.objectStore(store));
    t.oncomplete = () => resolve(result?.result ?? result);
    t.onerror = t.onabort = () => reject(t.error);
  });
};

export const all = (store) => tx(store, "readonly", (s) => s.getAll());
export const add = (store, record) => tx(store, "readwrite", (s) => { s.add(record); });

/** Adds records whose id is new; existing ids are left untouched. Returns how many were added. */
export const addMany = (store, records) => tx(store, "readwrite", (s) => {
  const counter = { added: 0 };
  for (const r of records) {
    const req = s.add(r);
    req.onsuccess = () => counter.added++;
    req.onerror = (e) => { e.preventDefault(); e.stopPropagation(); }; // ConstraintError: id already there
  }
  return { get result() { return counter.added; } };
});

export const getMeta = () => tx("meta", "readonly", (s) => {
  const out = {};
  const req = s.openCursor();
  req.onsuccess = () => { const c = req.result; if (c) { out[c.key] = c.value; c.continue(); } };
  return out;
});
export const setMeta = (key, value) => tx("meta", "readwrite", (s) => { s.put(value, key); });

/** First launch: device id, created date, and one request for persistent storage. */
export async function initMeta() {
  const meta = await getMeta();
  if (!meta.deviceId) {
    await setMeta("schemaVersion", DB_VERSION);
    await setMeta("deviceId", crypto.randomUUID?.() ?? Math.random().toString(36).slice(2));
    await setMeta("createdAt", new Date().toISOString());
  }
  if (meta.persisted !== true && navigator.storage?.persist) {
    try { await setMeta("persisted", await navigator.storage.persist()); } catch { /* not supported */ }
  }
  return getMeta();
}
