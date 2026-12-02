// Локальное хранилище: IndexedDB (с запасным вариантом в памяти).
// Все данные держим в памяти для мгновенной аналитики и пишем на диск сразу.

const DB_NAME = 'tiyn';
const STORES = ['transactions', 'categories', 'items', 'files', 'meta'];
let idb = null;
const mem = Object.fromEntries(STORES.map((s) => [s, new Map()]));

function req(r) {
  return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}

export async function openDB() {
  try {
    idb = await new Promise((res, rej) => {
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        for (const s of STORES) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: s === 'meta' || s === 'files' ? 'key' : 'id' });
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    try { navigator.storage?.persist?.(); } catch { /* not critical */ }
  } catch (e) {
    console.warn('IndexedDB недоступен, данные только в памяти', e);
    idb = null;
  }
}

export async function getAll(store) {
  if (!idb) return [...mem[store].values()];
  return req(idb.transaction(store).objectStore(store).getAll());
}

export async function get(store, key) {
  if (!idb) return mem[store].get(key);
  return req(idb.transaction(store).objectStore(store).get(key));
}

export async function put(store, value) {
  if (!idb) { mem[store].set(value.id ?? value.key, value); return; }
  return req(idb.transaction(store, 'readwrite').objectStore(store).put(value));
}

export async function putMany(store, values) {
  if (!values.length) return;
  if (!idb) { values.forEach((v) => mem[store].set(v.id ?? v.key, v)); return; }
  await new Promise((res, rej) => {
    const tx = idb.transaction(store, 'readwrite');
    const os = tx.objectStore(store);
    values.forEach((v) => os.put(v));
    tx.oncomplete = res; tx.onerror = () => rej(tx.error);
  });
}

export async function del(store, key) {
  if (!idb) { mem[store].delete(key); return; }
  return req(idb.transaction(store, 'readwrite').objectStore(store).delete(key));
}

export async function clearAll() {
  for (const s of STORES) {
    mem[s].clear();
    if (idb) await req(idb.transaction(s, 'readwrite').objectStore(s).clear());
  }
}

export async function getMeta(key, fallback = null) {
  const r = await get('meta', key);
  return r ? r.value : fallback;
}
export const setMeta = (key, value) => put('meta', { key, value });
