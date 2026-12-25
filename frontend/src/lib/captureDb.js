/**
 * Lightweight IndexedDB wrapper storing pending/failed mobile camera shots
 * so no photos are lost on weak wedding venue Wi-Fi.
 */
const DB_NAME = 'snapmemories_capture_db';
const DB_VERSION = 1;
const STORE_NAME = 'shots';

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('tokenKey', 'tokenKey', { unique: false });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function runTx(mode, fn) {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, mode);
        const store = tx.objectStore(STORE_NAME);
        const req = fn(store);
        if (req) {
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        } else {
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        }
      })
  );
}

export async function saveShot(record) {
  return runTx('readwrite', (store) => store.put(record));
}

export async function listShotsByToken(tokenKey) {
  const all = await runTx('readonly', (store) => store.getAll());
  return (all || [])
    .filter((item) => item.tokenKey === tokenKey)
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function updateShot(id, patch) {
  const existing = await runTx('readonly', (store) => store.get(id));
  if (!existing) return null;
  const updated = { ...existing, ...patch };
  await runTx('readwrite', (store) => store.put(updated));
  return updated;
}

export async function deleteShot(id) {
  return runTx('readwrite', (store) => store.delete(id));
}

export async function clearUploadedShots(tokenKey) {
  const list = await listShotsByToken(tokenKey);
  const uploadedIds = list.filter((s) => s.status === 'uploaded').map((s) => s.id);
  await Promise.all(uploadedIds.map((id) => deleteShot(id)));
}
