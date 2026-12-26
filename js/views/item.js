import { h, sheet, btn, icon, iconBtn, chips, field, img, toast, confirmSheet, pickFiles, guard } from '../ui.js';
import { S, put, putMany, uid, deleteItem, item } from '../store.js';
import { CATS, COLORS, OCCASIONS, SEASONS, PATTERNS, STATUS, WARMTH, FORMALITY, wornIndex, needsWash, shoppingCheck, daysBetween, iso } from '../logic.js';
import { process, cutout, trim, toBlob, load, canvas, colorsOf, resize } from '../image.js';
import { hasClaude, hasFal, cutoutHD, autoGarment } from '../ai.js';
import { swatch, money, spinner, strip, logWear, fmt } from './shared.js';
import { openEditor } from './editor.js';

const opts = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.label || v]));
const WASH = { mid: 4, bottom: 4 };
export const defaults = (cat) => ({
  top: { warmth: 2, formality: 2, washEvery: 1 }, mid: { warmth: 4, formality: 2, washEvery: WASH.mid }, outer: { warmth: 4, formality: 3, washEvery: 0 },
  bottom: { warmth: 3, formality: 2, washEvery: WASH.bottom }, dress: { warmth: 2, formality: 3, washEvery: 1 }, shoes: { warmth: 3, formality: 2, washEvery: 0 }, bag: { warmth: 1, formality: 2, washEvery: 0 }, acc: { warmth: 1, formality: 2, washEvery: 0 },
}[cat]);
const blank = (o) => ({ id: uid(), name: '', cat: 'top', pattern: 'liso', seasons: [], occasions: [], status: 'ok', rain: false, fav: false, price: '', createdAt: Date.now(), ...defaults('top'), ...o });

export function addFlow(wish = false) {
  const take = async (files, close) => {
    if (!files.length) return;
    const items = [];
    for (let n = 0; n < files.length; n++) {
      toast(files.length > 1 ? `Recortando ${n + 1} de ${files.length}…` : 'Recortando el fondo…');
      try { items.push(blank({ ...(await process(files[n])), wish, review: true })); } catch (e) { toast(`Foto ${n + 1}: ${e.message}`, true); }
      await new Promise((r) => setTimeout(r)); // deja respirar a la interfaz
    }
    if (!items.length) return;
    close();
    const auto = canAuto() && S.kv.autoTag !== false;
    if (auto) items.forEach((i) => { i.todo = true; }); // si se cierra la app, se puede retomar
    if (items.length === 1) { if (auto) { await put('items', items[0]); await autoOne(items[0]); } else editItem(items[0], true); return; }
    await putMany('items', items);
    if (auto) await tagMany(items); else toast(`${items.length} prendas añadidas. Revísalas en el Armario`);
  };
  sheet(wish ? 'Añadir a deseos' : 'Añadir prendas', (close) => [
    h('p', { class: 'muted' }, hasFal() ? 'Haz la foto como quieras: la IA aísla la prenda y crea su render. Puedes elegir muchas a la vez.' : 'Extiende la prenda sobre un fondo liso que contraste. Puedes elegir muchas fotos de una vez.'),
    !hasFal() && h('a', { class: 'notice', href: '#mas/ajustes', onclick: close }, h('span', {}, 'Activa el render automático con IA'), icon('next')),
    hasFal() && S.kv.autoTag !== false && h('p', { class: 'muted' }, 'Cada foto se envía a fal.ai' + (hasClaude() ? ' y a Claude' : '') + ' y gasta saldo de tu cuenta. Si el render no es fiel, se repite una vez.'),
    h('div', { class: 'stack' },
      btn('Elegir fotos', async () => take(await pickFiles({ multiple: true }), close), 'primary'),
      btn('Usar la cámara', async () => take(await pickFiles({ capture: 'environment' }), close), '', 'camera'),
      btn('Pegar imagen', async () => {
        if (!navigator.clipboard?.read) throw new Error('Este navegador no permite pegar imágenes');
        let got; try { got = await navigator.clipboard.read(); } catch { throw new Error('No se pudo leer el portapapeles'); }
        for (const c of got) { const t = c.types.find((x) => x.startsWith('image/')); if (t) return take([await c.getType(t)], close); }
        throw new Error('No hay ninguna imagen copiada');
      })),
    !hasFal() && h('p', { class: 'note' }, h('b', {}, 'Recorte perfecto en iPhone: '), 'en Fotos, mantén pulsada la prenda, toca Copiar y vuelve aquí a Pegar imagen.'),
  ]);
}
export const canAuto = () => hasClaude() || hasFal();
const applyAuto = async (it, onStep, signal) => {
  const { out, error } = await autoGarment(it, onStep, signal), cur = item(it.id);
  if (signal?.aborted) throw new DOMException('Cancelado', 'AbortError');
  if (!cur) return { error };
  const next = { ...cur, ...out, ...(out.cat ? { washEvery: defaults(out.cat).washEvery } : {}) };
  if (!error) delete next.todo;
  await put('items', next);
  return { error, next };
};
/* Una prenda: progreso y, al terminar, la ficha ya rellena. */
export function autoOne(it) {
  let step = 'Preparando la foto'; const ab = new AbortController(); let closed = false;
  const s = sheet('Creando tu prenda', (close) => [
    h('div', { class: 'preview big working' }, img(it.orig, 'Tu foto')), h('p', { class: 'center say', role: 'status' }, `${step}…`),
    h('p', { class: 'muted center' }, 'Suele tardar menos de un minuto. No cierres la app.'), btn('Seguir sin IA', close)],
  { onclose: () => { closed = true; ab.abort(); } });
  return (async () => {
    let r = {};
    try { r = await Promise.race([applyAuto(it, (t) => { step = t; if (!closed) s.redraw(); }, ab.signal), new Promise((_, no) => ab.signal.addEventListener('abort', () => no(new DOMException('Cancelado', 'AbortError'))))]); } catch (e) { if (e.name !== 'AbortError') r = { error: e }; }
    if (!closed) s.close();
    const cur = item(it.id); if (!cur) return;
    editItem(cur);
    if (r.error) toast(r.error.message, true); else if (cur.doubt) toast('El render no salió fiel: dejé el recorte de tu foto', true);
  })();
}
export async function tagMany(items) {
  let done = 0, err, last; const q = [...items];
  toast(`Procesando ${items.length} prendas. No cierres la app…`);
  await Promise.all([1, 2].map(async () => {
    while (q.length && !err) { const it = q.shift(); try { const r = await applyAuto(it); if (r.error) throw r.error; toast(`Listas ${++done} de ${items.length}`); } catch (e) { last = e; if (/clave|saldo|conect|conexión|límite|espacio/i.test(e.message)) err = e; } }
  }));
  if (err) throw err; // un fallo de cuenta o de red detiene el lote; uno suelto, no
  if (last) throw new Error(`Listas ${done} de ${items.length}. Las demás conservan su foto y puedes reintentarlas`);
}

export function editItem(orig, isNew) {
  let d = { ...orig }, cutting = false;
  const inp = (k, o = {}) => h('input', { type: 'text', autocomplete: 'off', ...o, value: d[k] ?? '', oninput: (e) => { d[k] = o.type === 'number' ? (e.target.value === '' ? '' : Math.max(0, +e.target.value)) : e.target.value; } });
  const toggle = (k, v) => { d[k] = d[k].includes(v) ? d[k].filter((x) => x !== v) : [...d[k], v]; };
  const setCut = async (c) => { const t = trim(c); d.img = await toBlob(t); d.box = t.box || [0, 0, t.width, t.height]; d.colors = colorsOf(t); d.cut = true; if (d.kind !== 'render') { d.kind = 'cut'; d.cutImg = d.img; d.cutBox = d.box; } else d.render = d.img; };
  const use = (kind) => { d.kind = kind; if (kind === 'render') { d.img = d.render; d.box = null; } else if (kind === 'cut') { d.img = d.cutImg; d.box = d.cutBox; } else { d.img = d.orig; d.box = null; } delete d.doubt; };
  if (!d.kind) { d.kind = d.cut === false ? 'orig' : 'cut'; if (d.kind === 'cut') { d.cutImg = d.img; d.cutBox = d.box; } }
  sheet(isNew ? 'Nueva prenda' : 'Editar prenda', (close, redraw) => {
    const range = (k, names) => { const out = h('output', {}, names[d[k]]); return h('label', { class: 'field' }, h('span', {}, k === 'warmth' ? 'Abrigo' : 'Formalidad', out), h('input', { type: 'range', min: 1, max: 5, step: 1, value: d[k], oninput: (e) => { d[k] = +e.target.value; out.textContent = names[d[k]]; } })); };
    const tol = h('input', { type: 'range', min: 4, max: 34, step: 2, value: d.tol || 14, 'aria-label': 'Fuerza del recorte', onchange: guard(async (e) => {
      d.tol = +e.target.value; const r = cutout(await resize(d.orig, 900), d.tol);
      if (!r.ok) throw new Error('Con esa fuerza no queda prenda. Prueba otra'); await setCut(r.canvas); redraw();
    }) });
    return [
      h('div', { class: 'preview' }, img(d.img, 'Vista previa')),
      d.doubt && h('p', { class: 'note' }, 'Claude vio diferencias entre el render y tu foto. Compáralos antes de elegirlo.'),
      (d.render || (d.cutImg && d.cutImg.size !== d.orig.size)) && chips({ ...(d.render ? { render: 'Render' } : {}), ...(d.cutImg ? { cut: 'Recorte' } : {}), orig: 'Foto' }, d.kind, (k) => { use(k); redraw(); }, { label: 'Imagen de la prenda' }),
      h('div', { class: 'row wrap' }, canAuto() && btn(!hasFal() ? 'Completar con IA' : d.render ? 'Repetir render' : 'Crear render con IA', async () => {
        toast('Trabajando en la prenda, tarda menos de un minuto…');
        const { out, error } = await autoGarment(d, (t) => toast(t + '…')), keep = d.name.trim() && !d.review; // no pisa una ficha ya escrita
        const pic = ['render', 'cutImg', 'cutBox', 'img', 'box', 'kind', 'doubt', 'look'];
        if (out.kind === 'render') delete d.doubt;
        Object.assign(d, keep ? Object.fromEntries(Object.entries(out).filter(([k]) => pic.includes(k))) : { ...out, ...(out.cat ? { washEvery: defaults(out.cat).washEvery } : {}) });
        redraw(); if (error) throw error; toast(out.doubt ? 'El render no salió fiel. Puedes compararlo' : 'Listo');
      }, d.render ? '' : 'primary', 'spark'), btn(cutting ? 'Cerrar ajustes' : 'Ajustar imagen', () => { cutting = !cutting; redraw(); })),
      cutting && h('div', { class: 'panel' },
        d.kind === 'cut' && field('Fuerza del recorte', tol),
        h('div', { class: 'row wrap' }, btn('Retocar a mano', () => retouch(d, async (c) => { await setCut(c); redraw(); }), 'grow'),
          hasFal() && btn('Recorte HD', async () => { d.kind = 'cut'; await setCut(await resize(await cutoutHD(d.orig), 900)); redraw(); }, '', 'spark'))),
      field('Nombre', inp('name', { placeholder: 'Camisa de lino celeste' })),
      h('h3', {}, 'Tipo'), chips(CATS, d.cat, (k) => { const df = defaults(k); d.cat = k; if (isNew || d.review) Object.assign(d, df); redraw(); }),
      h('h3', {}, 'Colores ', h('small', {}, 'el primero es el principal')),
      h('div', { class: 'swatches' }, Object.keys(COLORS).map((c) => { const n = d.colors.indexOf(c); return h('button', { type: 'button', class: 'swb', 'aria-pressed': String(n >= 0), 'aria-label': c, css: `--c:${COLORS[c][0]}`, onclick: () => { if (n >= 0) { if (d.colors.length > 1) d.colors = d.colors.filter((x) => x !== c); } else d.colors = [...d.colors, c].slice(-3); redraw(); } }, n >= 0 ? n + 1 : ''); })),
      h('h3', {}, 'Dibujo'), chips(Object.fromEntries(PATTERNS.map((p) => [p, p[0].toUpperCase() + p.slice(1)])), d.pattern, (k) => { d.pattern = k; redraw(); }),
      range('warmth', WARMTH), range('formality', FORMALITY),
      h('h3', {}, 'Ocasiones ', h('small', {}, 'vacío = cualquiera')), chips(opts(OCCASIONS), d.occasions, (k) => { toggle('occasions', k); redraw(); }, { multi: true }),
      h('h3', {}, 'Temporadas ', h('small', {}, 'vacío = todas')), chips(SEASONS, d.seasons, (k) => { toggle('seasons', k); redraw(); }, { multi: true }),
      h('label', { class: 'switch' }, h('span', {}, 'Aguanta la lluvia'), h('input', { type: 'checkbox', checked: d.rain, onchange: (e) => { d.rain = e.target.checked; } })),
      h('details', {}, h('summary', {}, 'Compra, talla y cuidado'),
        h('div', { class: 'two' }, field('Marca', inp('brand')), field('Talla', inp('size')), field('Precio', inp('price', { type: 'number', inputMode: 'decimal', min: 0, step: 'any' })), field('Fecha de compra', inp('bought', { type: 'date' }))),
        field('Lavar cada', inp('washEvery', { type: 'number', inputMode: 'numeric', min: 0, step: 1 }), 'Número de usos. 0 = no avisar'),
        field('Enlace de la tienda', inp('link', { type: 'url', inputMode: 'url' })),
        field('Notas', h('textarea', { rows: 3, value: d.notes || '', oninput: (e) => { d.notes = e.target.value; } })),
        h('div', { class: 'row wrap' }, btn(d.back ? 'Cambiar foto de la espalda' : 'Añadir foto de la espalda', async () => { const [f] = await pickFiles(); if (f) { d.back = (await process(f)).img; redraw(); } }), d.back && img(d.back, 'Espalda', 'backthumb'))),
      h('div', { class: 'dock' }, btn('Guardar prenda', async () => {
        d.name = d.name.trim() || `${CATS[d.cat]} (${d.colors[0]})`; delete d.review; delete d.todo; delete d.doubt;
        await put('items', d); close(); toast('Prenda guardada');
        const next = S.items.find((i) => i.review); if (next && !isNew && orig.review) editItem(next);
      }, 'primary')),
    ];
  });
}

async function retouch(d, done) {
  const o = await load(d.kind === 'render' ? d.render : d.orig), w = o.naturalWidth, H = o.naturalHeight, cur = await load(d.img);
  const c = canvas(w, H), x = c.getContext('2d'), b = d.box || [0, 0, w, H]; x.drawImage(cur, b[0], b[1], b[2], b[3]);
  c.className = 'retouch'; let erase = true, size = 34, undo = [];
  const at = (e) => { const r = c.getBoundingClientRect(); return [((e.clientX - r.left) * w) / r.width, ((e.clientY - r.top) * H) / r.height]; };
  let last;
  const dab = (p) => {
    const n = Math.max(1, Math.ceil(Math.hypot(p[0] - last[0], p[1] - last[1]) / (size / 4)));
    for (let i = 1; i <= n; i++) {
      const X = last[0] + ((p[0] - last[0]) * i) / n, Y = last[1] + ((p[1] - last[1]) * i) / n;
      x.save(); x.beginPath(); x.arc(X, Y, size / 2, 0, 7);
      if (erase) { x.globalCompositeOperation = 'destination-out'; x.fill(); } else { x.clip(); x.drawImage(o, 0, 0); } x.restore();
    }
    last = p;
  };
  c.onpointerdown = (e) => { undo.push(x.getImageData(0, 0, w, H)); if (undo.length > 6) undo.shift(); c.setPointerCapture(e.pointerId); last = at(e); dab(last); };
  c.onpointermove = (e) => { if (last) dab(at(e)); };
  c.onpointerup = c.onpointercancel = () => { last = null; };
  sheet('Retocar recorte', (close, redraw) => [
    h('div', { class: 'checker' }, c),
    chips({ 1: 'Borrar', 0: 'Recuperar' }, erase ? '1' : '0', (k) => { erase = k === '1'; redraw(); }),
    field('Grosor', h('input', { type: 'range', min: 8, max: 110, value: size, oninput: (e) => { size = +e.target.value; } })),
    h('div', { class: 'row' }, btn('Deshacer', () => { const u = undo.pop(); if (u) x.putImageData(u, 0, 0); }), btn('Aplicar', async () => { await done(c); close(); }, 'primary')),
  ]);
}

export function openItem(id) {
  let three = false;
  const s = sheet(item(id).name || 'Prenda', (close, redraw) => {
    const it = item(id); if (!it) { queueMicrotask(close); return []; }
    const save = async (o, msg) => { await put('items', { ...it, ...o }); if (msg) toast(msg); redraw(); };
    const idx = wornIndex(S.wears), e = idx.get(id), wash = needsWash(it, idx);
    const looks = S.outfits.filter((o) => o.itemIds.includes(id)), chk = it.wish && shoppingCheck(it, S.items, S.wears);
    const row = (k, v) => v && h('div', { class: 'kv' }, h('dt', {}, k), h('dd', {}, v));
    let link; try { const u = new URL(it.link); if (/^https?:$/.test(u.protocol)) link = u; } catch { /* sin enlace */ }
    return [
      three ? spinner(it) : h('div', { class: 'preview big' }, img(it.img, it.name)),
      three && !it.back && h('p', { class: 'muted center' }, 'La parte de atrás repite el frente. Añade una foto de la espalda al editar.'),
      h('div', { class: 'row between' }, h('div', { class: 'row' }, iconBtn(it.fav ? 'Quitar de favoritas' : 'Marcar favorita', 'heart', () => save({ fav: !it.fav }), it.fav ? 'on' : ''), iconBtn(three ? 'Ver foto' : 'Girar en 3D', 'cube', () => { three = !three; redraw(); }, three ? 'on' : '')), btn('Editar', () => { close(); editItem(it); }, '', 'edit')),
      chk && h('div', { class: 'panel' }, h('h3', {}, chk.verdict),
        h('p', {}, `Combina con ${chk.mates.length} de tus prendas y se parece a ${chk.similar.length}.`),
        chk.mates.length > 0 && strip(chk.mates.slice(0, 12).map((m) => m.id)),
        chk.similar.length > 0 && [h('h4', {}, 'Parecidas que ya tienes'), strip(chk.similar.map((m) => m.id))],
        btn('Ya la compré', () => save({ wish: false, bought: iso(), createdAt: Date.now() }, 'Pasó a tu armario'), 'primary')),
      h('dl', { class: 'facts' },
        row('Tipo', CATS[it.cat]), row('Colores', h('span', { class: 'row' }, it.colors.map((c) => [swatch(c), c]))), row('Abrigo', WARMTH[it.warmth]), row('Formalidad', FORMALITY[it.formality]),
        row('Marca', it.brand), row('Talla', it.size), row('Precio', it.price && money(it.price)),
        !it.wish && row('Usos', e ? `${e.count}, último ${daysBetween(e.last, iso()) === 0 ? 'hoy' : fmt(e.last, { day: 'numeric', month: 'short', year: 'numeric' })}` : 'Sin estrenar en la app'),
        !it.wish && it.price && e && row('Costo por uso', money(it.price / e.count)), row('Notas', it.notes), link && row('Tienda', h('a', { href: link.href, target: '_blank', rel: 'noopener noreferrer' }, link.hostname))),
      !it.wish && [h('h3', {}, 'Estado'), chips(STATUS, wash ? 'lavar' : it.status, async (k) => {
        const o = { status: k }; if (k !== 'lavar' && wash) o.lastWash = Date.now();
        await save(o);
        if (k === 'prestada') sheet('¿A quién se la prestaste?', (cl) => { const i = h('input', { type: 'text', value: it.lent || '' }); return [field('Nombre', i), btn('Guardar', async () => { await save({ status: k, lent: i.value.trim() }); cl(); }, 'primary')]; }, { small: true });
      }), it.status === 'prestada' && it.lent && h('p', { class: 'muted' }, `La tiene ${it.lent}`),
      h('div', { class: 'stack' }, btn('La uso hoy', async () => { const t = S.wears.find((w) => w.date === iso() && w.status === 'worn'); if (t) { if (!t.itemIds.includes(id)) await put('wears', { ...t, itemIds: [...t.itemIds, id] }); } else await logWear([id]); toast('Uso anotado'); redraw(); }, 'primary'), btn('Crear look con ella', () => { close(); openEditor({ itemIds: [id] }); })),
      looks.length > 0 && [h('h3', {}, 'En tus looks'), h('div', { class: 'stack' }, looks.map((l) => btn(l.name, () => { close(); openEditor(l); })))]],
      btn('Eliminar prenda', async () => { if (await confirmSheet('Eliminar prenda', `«${it.name}» se borrará también de looks y calendario. No se puede deshacer.`, 'Eliminar', true)) { await deleteItem(id); close(); toast('Prenda eliminada'); } }, 'danger ghost', 'trash'),
    ];
  });
  return s;
}
