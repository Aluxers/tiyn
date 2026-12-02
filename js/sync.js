// Синхронизация с Supabase: офлайн-первым, «последняя запись побеждает».
import * as db from './db.js';

const SB_CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';

const FIELDS = {
  transactions: ['id', 'kind', 'amount', 'category_id', 'merchant', 'note', 'occurred_at', 'source', 'account', 'receipt_path', 'fiscal', 'hash', 'deleted'],
  categories: ['id', 'name', 'icon', 'color', 'kind', 'budget', 'sort', 'deleted'],
  items: ['id', 'transaction_id', 'name', 'norm', 'qty', 'unit', 'price', 'total', 'merchant', 'occurred_at', 'deleted'],
};

export const cloud = { sb: null, user: null, url: null, key: null, syncing: false, lastError: null };

export async function initCloud(url, key) {
  cloud.sb = null; cloud.user = null; cloud.url = url; cloud.key = key;
  if (!url || !key) return false;
  const { createClient } = await import(SB_CDN);
  cloud.sb = createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'tiyn-auth' } });
  const { data } = await cloud.sb.auth.getSession();
  cloud.user = data.session?.user ?? null;
  cloud.sb.auth.onAuthStateChange((_e, s) => { cloud.user = s?.user ?? null; });
  return true;
}

export async function signIn(email, password) {
  const { data, error } = await cloud.sb.auth.signInWithPassword({ email, password });
  if (error) throw error;
  cloud.user = data.user;
}
export async function signUp(email, password) {
  const { data, error } = await cloud.sb.auth.signUp({ email, password });
  if (error) throw error;
  cloud.user = data.session ? data.user : null;
  return !!data.session;
}
export async function signOut() { await cloud.sb?.auth.signOut(); cloud.user = null; }

export async function getIngestToken() {
  const { data, error } = await cloud.sb.from('profiles').select('ingest_token').single();
  if (error) throw error;
  return data.ingest_token;
}
export async function rotateIngestToken() {
  const { data, error } = await cloud.sb.rpc('rotate_ingest_token');
  if (error) throw error;
  return data;
}

const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k] ?? null]));

// state: { transactions:[], categories:[], items:[] } — живые массивы приложения
export async function syncNow(state, onChange) {
  if (!cloud.sb || !cloud.user || cloud.syncing) return { skipped: true };
  cloud.syncing = true; cloud.lastError = null;
  const uid = cloud.user.id;
  let pulled = 0, pushed = 0;
  try {
    await uploadReceipts(state, uid);
    for (const table of ['categories', 'transactions', 'items']) {
      // 1) отправка изменённых
      const dirty = state[table].filter((r) => r._dirty);
      for (let i = 0; i < dirty.length; i += 400) {
        const chunk = dirty.slice(i, i + 400);
        const revs = chunk.map((r) => r._rev);
        const payload = chunk.map((r) => ({ ...pick(r, FIELDS[table]), user_id: uid }));
        const { error } = await cloud.sb.from(table).upsert(payload, { onConflict: table === 'categories' ? 'user_id,id' : 'id' });
        if (error) throw error;
        chunk.forEach((r, k) => { if (r._rev === revs[k]) r._dirty = 0; });
        await db.putMany(table, chunk);
        pushed += chunk.length;
      }
      // 2) загрузка новых с сервера
      const since = await db.getMeta('pull_' + table + '_' + uid, '1970-01-01T00:00:00Z');
      const sinceSafe = new Date(new Date(since).getTime() - 120000).toISOString();
      let from = 0, maxTs = since;
      for (;;) {
        const { data, error } = await cloud.sb.from(table).select('*').gt('updated_at', sinceSafe).order('updated_at').range(from, from + 999);
        if (error) throw error;
        if (!data.length) break;
        const index = new Map(state[table].map((r) => [r.id, r]));
        const changed = [];
        for (const row of data) {
          const local = index.get(row.id);
          if (local && local._dirty) continue; // локальные правки отправим в следующий раз
          const rec = { ...(local || {}), ...normalize(table, row), _dirty: 0, _rev: local?._rev ?? 0 };
          if (local) Object.assign(local, rec); else state[table].push(rec);
          changed.push(local || rec);
          if (row.updated_at > maxTs) maxTs = row.updated_at;
        }
        await db.putMany(table, changed);
        pulled += changed.length;
        if (data.length < 1000) break;
        from += 1000;
      }
      await db.setMeta('pull_' + table + '_' + uid, maxTs);
    }
    await db.setMeta('last_sync', new Date().toISOString());
    if (pulled && onChange) onChange();
    return { pulled, pushed };
  } catch (e) {
    cloud.lastError = e.message || String(e);
    throw e;
  } finally { cloud.syncing = false; }
}

function normalize(table, row) {
  const r = { ...row };
  delete r.user_id; delete r.updated_at;
  for (const k of ['amount', 'budget', 'qty', 'price', 'total']) if (r[k] != null) r[k] = Number(r[k]);
  return r;
}

async function uploadReceipts(state, uid) {
  for (const t of state.transactions) {
    if (!t._hasFile || t.receipt_path || t.deleted) continue;
    const f = await db.get('files', t.id);
    if (!f?.blob) continue;
    const path = `${uid}/${t.id}.jpg`;
    const { error } = await cloud.sb.storage.from('receipts').upload(path, f.blob, { upsert: true, contentType: 'image/jpeg' });
    if (error) throw error;
    t.receipt_path = path; t._dirty = 1; t._rev = (t._rev || 0) + 1;
    await db.put('transactions', t);
  }
}

export async function receiptUrl(path) {
  if (!cloud.sb || !cloud.user || !path) return null;
  const { data, error } = await cloud.sb.storage.from('receipts').createSignedUrl(path, 3600);
  return error ? null : data.signedUrl;
}

export async function fetchOfd(qr) {
  if (!cloud.sb || !cloud.user) return null;
  const { data, error } = await cloud.sb.functions.invoke('ofd-receipt', { body: { qr } });
  if (error) throw error;
  return data;
}

export async function normalizeNames(names) {
  if (!cloud.sb || !cloud.user) throw new Error('Нужно войти в аккаунт (Ещё → Облако)');
  const { data, error } = await cloud.sb.functions.invoke('normalize-items', { body: { names } });
  if (error) throw new Error('Функция normalize-items не отвечает. Проверь, что она добавлена в Supabase.');
  if (!data?.ok) throw new Error(data?.error || 'ИИ не вернул ответ');
  return data.items;
}
