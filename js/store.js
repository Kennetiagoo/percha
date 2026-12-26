// Datos en IndexedDB, solo en este dispositivo. Copia en memoria para pintar rápido.
const STORES = ['items', 'outfits', 'wears', 'trips', 'photos', 'tryons', 'kv'];
let db;
export const S = { items: [], outfits: [], wears: [], trips: [], photos: [], tryons: [], kv: {} };
const listeners = new Set();
export const onChange = (f) => listeners.add(f);
export const emit = () => listeners.forEach((f) => f());
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

const wrap = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
export async function open(name = 'percha') {
  const req = indexedDB.open(name, 1);
  req.onupgradeneeded = () => STORES.forEach((s) => req.result.createObjectStore(s, { keyPath: 'id' }));
  db = await wrap(req);
  for (const s of STORES) {
    const all = await wrap(db.transaction(s).objectStore(s).getAll());
    if (s === 'kv') all.forEach((x) => { S.kv[x.id] = x.v; }); else S[s] = all;
  }
}
function commit(store, fn) {
  return new Promise((ok, no) => {
    const tx = db.transaction(store, 'readwrite');
    fn(tx.objectStore(store));
    tx.oncomplete = ok;
    tx.onerror = tx.onabort = () => no(tx.error?.name === 'QuotaExceededError' ? new Error('No queda espacio en el iPhone para guardar') : tx.error || new Error('No se pudo guardar'));
  });
}
export async function putMany(store, objs, silent) {
  await commit(store, (s) => objs.forEach((o) => s.put(o)));
  for (const o of objs) {
    const i = S[store].findIndex((x) => x.id === o.id);
    if (i < 0) S[store].push(o); else S[store][i] = o;
  }
  if (!silent) emit();
}
export const put = async (store, o, silent) => { await putMany(store, [o], silent); return o; };
export async function del(store, ids) {
  ids = [].concat(ids);
  await commit(store, (s) => ids.forEach((i) => s.delete(i)));
  S[store] = S[store].filter((x) => !ids.includes(x.id));
  emit();
}
export async function setKv(id, v, silent) {
  await commit('kv', (s) => s.put({ id, v })); S.kv[id] = v; if (!silent) emit();
}
export async function wipe() {
  for (const s of STORES) { await commit(s, (o) => o.clear()); S[s] = s === 'kv' ? {} : []; }
  emit();
}
export const item = (id) => S.items.find((i) => i.id === id);
export const itemsOf = (ids) => ids.map(item).filter(Boolean);

export async function deleteItem(id) {
  const strip = (l) => l.filter((o) => o.itemIds.includes(id)).map((o) => ({ ...o, itemIds: o.itemIds.filter((x) => x !== id), layout: o.layout?.filter((e) => e.itemId !== id) }));
  await putMany('outfits', strip(S.outfits), true);
  await putMany('wears', strip(S.wears), true);
  const trips = S.trips.filter((t) => t.itemIds.includes(id)).map((t) => ({ ...t, itemIds: t.itemIds.filter((x) => x !== id), plan: t.plan.map((p) => ({ ...p, itemIds: p.itemIds.filter((x) => x !== id) })) }));
  await putMany('trips', trips, true);
  await del('items', id);
}

/* ---------- copia de seguridad: una línea JSON por registro ---------- */
const SECRET = new Set(['keyClaude', 'keyFal']);
const toUrl = (b) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(b); });
export function dataUrlToBlob(u) {
  const m = /^data:([^;,]*)[^,]*;base64,(.*)$/s.exec(u);
  if (!m) throw new Error('Imagen no válida');
  const bin = atob(m[2]), a = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
  return new Blob([a], { type: /^image\/(png|jpeg|webp)$/.test(m[1]) ? m[1] : 'image/png' });
}
export async function exportBackup() {
  const parts = [new Blob([JSON.stringify({ app: 'percha', version: 1, date: new Date().toISOString() }) + '\n'])];
  for (const s of STORES) {
    const rows = s === 'kv' ? Object.entries(S.kv).filter(([k]) => !SECRET.has(k)).map(([id, v]) => ({ id, v })) : S[s];
    for (const row of rows) {
      const o = {};
      for (const [k, v] of Object.entries(row)) o[k] = v instanceof Blob ? { $blob: await toUrl(v) } : v;
      parts.push(new Blob([JSON.stringify({ s, o }) + '\n'])); // cada línea pasa a Blob: no se acumula en memoria
    }
  }
  return new Blob(parts, { type: 'application/json' });
}
export async function importBackup(file) {
  let head = null, n = 0, buf = '';
  const batch = {}; STORES.forEach((s) => { batch[s] = []; });
  const line = (t) => {
    if (!t.trim()) return;
    let j; try { j = JSON.parse(t); } catch { throw new Error('La copia está dañada o incompleta. No se cambió nada.'); }
    if (!head) { if (j.app !== 'percha' || j.version !== 1) throw new Error('Este archivo no es una copia de Percha'); head = j; return; }
    if (!STORES.includes(j.s) || typeof j.o?.id !== 'string') throw new Error('La copia tiene datos no válidos. No se cambió nada.');
    for (const k in j.o) if (j.o[k]?.$blob) j.o[k] = dataUrlToBlob(j.o[k].$blob);
    if (j.s === 'kv' && SECRET.has(j.o.id)) return;
    if (['outfits', 'wears', 'trips'].includes(j.s) && !Array.isArray(j.o.itemIds)) throw new Error('La copia tiene datos no válidos. No se cambió nada.');
    batch[j.s].push(j.o); n++;
  };
  const CH = 4 * 1024 * 1024, dec = new TextDecoder();
  for (let p = 0; p < file.size; p += CH) {
    buf += dec.decode(await file.slice(p, p + CH).arrayBuffer(), { stream: true });
    const ls = buf.split('\n'); buf = ls.pop(); ls.forEach(line);
  }
  line(buf);
  if (!head) throw new Error('El archivo está vacío');
  for (const s of STORES) {
    if (!batch[s].length) continue;
    if (s === 'kv') { for (const r of batch.kv) await setKv(r.id, r.v, true); } else await putMany(s, batch[s], true);
  }
  emit();
  return n;
}
