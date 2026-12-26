import { h, sheet, btn, iconBtn, field, img, toast, share, confirmSheet, url } from '../ui.js';
import { S, put, del, uid, item, itemsOf } from '../store.js';
import { autoLayout, renderLook, load } from '../image.js';
import { iso } from '../logic.js';
import { pickItems, pickDate, logWear } from './shared.js';
import { openTryOn } from './tryon.js';

/* Lienzo táctil: arrastra con un dedo, escala y gira con dos. */
export async function openEditor(look, { photo } = {}) {
  let o = { name: '', tags: [], ...look }, sel = null;
  o.layout = (o.layout?.length ? o.layout : autoLayout(itemsOf(o.itemIds))).filter((e) => item(e.itemId)).map((e) => ({ ...e }));
  let ratio = 4 / 3;
  if (photo) { const p = await load(photo); ratio = p.naturalHeight / p.naturalWidth; }
  const board = h('div', { class: 'board' }); board.style.aspectRatio = `1 / ${ratio}`; board.style.width = `min(100%, ${60 / ratio}vh)`;
  if (photo) board.style.backgroundImage = `url(${url(photo)})`;
  const pts = new Map(); let g0;
  const paint = () => board.replaceChildren(...o.layout.map((e) => {
    const m = img(item(e.itemId).img, item(e.itemId).name, sel === e ? 'sel' : '');
    m.style.cssText = `width:${e.w * 100}%;height:${e.h * 100}%;left:${(e.x - e.w / 2) * 100}%;top:${(e.y - e.h / 2) * 100}%;transform:rotate(${e.r}deg) scale(${e.s})`; m._e = e; return m;
  }));
  const geom = () => { const [a, b] = [...pts.values()]; return b ? { d: Math.hypot(a[0] - b[0], a[1] - b[1]), a: Math.atan2(b[1] - a[1], b[0] - a[0]) * 57.2958, c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] } : { c: a }; };
  board.onpointerdown = (e) => {
    board.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 1) { sel = document.elementsFromPoint(e.clientX, e.clientY).find((n) => n._e && board.contains(n))?._e || null; paint(); sync(); }
    if (sel) g0 = { ...geom(), e: { ...sel } };
  };
  board.onpointermove = (e) => {
    if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (!sel || !g0) return;
    const g = geom(), r = board.getBoundingClientRect();
    sel.x = Math.max(0, Math.min(1, g0.e.x + (g.c[0] - g0.c[0]) / r.width)); sel.y = Math.max(0, Math.min(1, g0.e.y + (g.c[1] - g0.c[1]) / r.height));
    if (g.d && g0.d) { sel.s = Math.max(0.2, Math.min(4, (g0.e.s * g.d) / g0.d)); sel.r = Math.round(g0.e.r + g.a - g0.a); }
    paint(); sync();
  };
  board.onpointerup = board.onpointercancel = (e) => { pts.delete(e.pointerId); g0 = sel && pts.size ? { ...geom(), e: { ...sel } } : null; };
  const size = h('input', { type: 'range', min: 0.2, max: 3, step: 0.02, 'aria-label': 'Tamaño', oninput: (e) => { if (sel) { sel.s = +e.target.value; paint(); } } });
  const rot = h('input', { type: 'range', min: -180, max: 180, step: 1, 'aria-label': 'Giro', oninput: (e) => { if (sel) { sel.r = +e.target.value; paint(); } } });
  const tools = h('div', { class: 'tools' }, field('Tamaño', size), field('Giro', rot), h('div', { class: 'row' },
    btn('Al frente', () => { o.layout = [...o.layout.filter((e) => e !== sel), sel]; paint(); }), btn('Al fondo', () => { o.layout = [sel, ...o.layout.filter((e) => e !== sel)]; paint(); }),
    iconBtn('Quitar del look', 'trash', () => { o.layout = o.layout.filter((e) => e !== sel); sel = null; paint(); sync(); })));
  const hint = h('p', { class: 'muted center' }, 'Arrastra una prenda. Con dos dedos la escalas y giras.');
  const sync = () => { tools.hidden = !sel; hint.hidden = !!sel; if (sel) { size.value = sel.s; rot.value = ((sel.r + 540) % 360) - 180; } };
  const ids = () => o.layout.map((e) => e.itemId);
  const name = h('input', { type: 'text', value: o.name, placeholder: 'Nombre del look', 'aria-label': 'Nombre del look' });
  const image = () => renderLook(S.items, o.layout, { photo, width: 1000 });
  const save = async () => {
    if (!ids().length) throw new Error('Añade al menos una prenda');
    if (photo) { await put('tryons', { id: uid(), img: await image(), itemIds: ids(), manual: true, createdAt: Date.now() }); toast('Guardada en el Probador'); return; }
    o = { id: uid(), createdAt: Date.now(), ...o, name: name.value.trim() || `Look ${S.outfits.length + 1}`, itemIds: ids() };
    await put('outfits', o); toast('Look guardado');
  };
  sheet(photo ? 'Probador manual' : look.id ? 'Editar look' : 'Crear look', (close, redraw) => {
    paint(); sync();
    return [!photo && name, board, hint, tools,
      h('div', { class: 'row wrap' }, btn('Prendas', async () => {
        const p = await pickItems('Elegir prendas', { selected: ids() }); if (!p) return;
        const auto = autoLayout(itemsOf(p)); o.layout = [...o.layout.filter((e) => p.includes(e.itemId)), ...auto.filter((e) => !ids().includes(e.itemId))]; sel = null; paint(); sync();
      }, '', 'plus'), btn('Ordenar', () => { o.layout = autoLayout(itemsOf(ids())); sel = null; paint(); sync(); }, '', 'shuffle'), btn('Compartir', async () => share(await image(), 'look.jpg', name.value || 'Mi look'), '', 'share')),
      !photo && h('div', { class: 'row wrap' }, btn('Me lo pongo hoy', async () => { if (!ids().length) throw new Error('Añade al menos una prenda'); await logWear(ids()); toast('Anotado en el calendario'); }), btn('Planear', async () => { if (!ids().length) throw new Error('Añade al menos una prenda'); const d = await pickDate('Planear look'); if (d) { await logWear(ids(), d, d < iso() ? 'worn' : 'planned'); toast('Añadido al calendario'); } }, '', 'cal'), btn('Probármelo', () => { close(); openTryOn(ids()); }, '', 'spark')),
      h('div', { class: 'dock' }, btn('Guardar', async () => { await save(); close(); }, 'primary')),
      look.id && btn('Eliminar look', async () => { if (await confirmSheet('Eliminar look', 'Las prendas siguen en tu armario.', 'Eliminar', true)) { await del('outfits', look.id); close(); } }, 'danger ghost', 'trash')];
  });
}
