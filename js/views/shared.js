import { h, img, sheet, btn, toast, icon, url } from '../ui.js';
import { S, put, item, itemsOf, uid } from '../store.js';
import { autoLayout } from '../image.js';
import { CATS, COLORS, fromIso, iso } from '../logic.js';

export const fmt = (d, o = { weekday: 'long', day: 'numeric', month: 'long' }) => { const t = fromIso(d).toLocaleDateString('es', o); return t[0].toUpperCase() + t.slice(1); };
export const money = (n) => `${S.kv.currency || '$'}${Number(n).toLocaleString('es', { maximumFractionDigits: n < 100 ? 2 : 0 })}`;
export const swatch = (c) => h('i', { class: 'sw', css: `background:${COLORS[c]?.[0] || '#999'}`, title: c });

export function lookArt(ids, layout, cls = '') {
  const its = itemsOf(ids), l = layout?.length ? layout : autoLayout(its);
  return h('div', { class: 'art ' + cls }, l.map((e) => {
    const it = item(e.itemId); if (!it) return null;
    const m = img(it.img, it.name);
    m.style.cssText = `width:${e.w * 100}%;height:${e.h * 100}%;left:${(e.x - e.w / 2) * 100}%;top:${(e.y - e.h / 2) * 100}%;transform:rotate(${e.r}deg) scale(${e.s})`;
    return m;
  }));
}
export const strip = (ids, onclick) => h('div', { class: 'strip' }, itemsOf(ids).map((i) => h('button', { type: 'button', class: 'mini', 'aria-label': i.name, onclick: () => onclick?.(i) }, img(i.img))));

export async function logWear(itemIds, date = iso(), status = 'worn', extra = {}) {
  const same = S.wears.find((w) => w.date === date && w.itemIds.length === itemIds.length && w.itemIds.every((i) => itemIds.includes(i)));
  return put('wears', { ...(same || { id: uid() }), itemIds: [...itemIds], date, status, ts: status === 'worn' ? same?.status === 'worn' ? same.ts : Date.now() : 0, ...extra });
}
export const saveLook = (itemIds, o = {}) => put('outfits', { id: uid(), name: 'Look ' + (S.outfits.length + 1), itemIds: [...itemIds], tags: [], createdAt: Date.now(), ...o });

export function pickItems(title, { selected = [], filter = () => true, single } = {}) {
  return new Promise((ok) => {
    let sel = new Set(selected), res = null, cat = '';
    sheet(title, (close, redraw) => {
      const list = S.items.filter((i) => !i.wish && filter(i) && (!cat || i.cat === cat));
      const cats = Object.entries(CATS).filter(([k]) => S.items.some((i) => !i.wish && filter(i) && i.cat === k));
      return [
        h('div', { class: 'chips scroll' }, [['', 'Todo'], ...cats].map(([k, t]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(cat === k), onclick: () => { cat = k; redraw(); } }, t))),
        h('div', { class: 'grid' }, list.map((i) => h('button', { type: 'button', class: 'cell', 'aria-pressed': String(sel.has(i.id)), 'aria-label': i.name, onclick: () => {
          if (single) { res = [i.id]; close(); return; }
          sel.has(i.id) ? sel.delete(i.id) : sel.add(i.id); redraw();
        } }, img(i.img), sel.has(i.id) && h('b', { class: 'tick' }, icon('check', 16))))),
        !list.length && h('p', { class: 'muted' }, 'No hay prendas aquí.'),
        !single && h('div', { class: 'dock' }, btn(`Usar ${sel.size} prendas`, () => { if (!sel.size) return toast('Elige al menos una prenda'); res = [...sel]; close(); }, 'primary')),
      ];
    }, { onclose: () => ok(res) });
  });
}
export const pickDate = (title, value = iso()) => new Promise((ok) => {
  let v = null; const inp = h('input', { type: 'date', value });
  sheet(title, (close) => [h('label', { class: 'field' }, h('span', {}, 'Fecha'), inp), btn('Guardar', () => { v = inp.value || null; close(); }, 'primary')], { small: true, onclose: () => ok(v) });
});

/* Giro 3D: la silueta apilada en capas con grosor. */
export function spinner(it) {
  const N = 16, box = h('div', { class: 'spin3d' });
  const front = url(it.img), back = url(it.back || it.img);
  for (let i = 0; i < N; i++) {
    const m = h('img', { src: i === 0 ? back : i === N - 1 ? front : front, alt: '', draggable: false });
    const z = (i - N / 2) * 1.3;
    m.style.transform = i === 0 ? `translateZ(${z}px) ${it.back ? 'rotateY(180deg)' : ''}` : `translateZ(${z}px)`;
    if (i > 0 && i < N - 1) m.style.filter = 'brightness(.72)';
    box.append(m);
  }
  let ry = -28, rx = 0, drag = null, v = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 0.45;
  const wrap = h('div', { class: 'stage3d', role: 'img', 'aria-label': `${it.name} en giro 3D. Arrastra para girar` }, box);
  wrap.onpointerdown = (e) => { drag = [e.clientX, e.clientY]; wrap.setPointerCapture(e.pointerId); };
  wrap.onpointermove = (e) => { if (!drag) return; v = (e.clientX - drag[0]) * 0.5; ry += v; rx = Math.max(-35, Math.min(35, rx - (e.clientY - drag[1]) * 0.4)); drag = [e.clientX, e.clientY]; };
  wrap.onpointerup = wrap.onpointercancel = () => { drag = null; };
  (function f() { if (!drag) { ry += v; if (Math.abs(v) > 0.45) v *= 0.95; } box.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg)`; if (wrap.isConnected || !f.on) { f.on = f.on || wrap.isConnected; requestAnimationFrame(f); } })();
  return wrap;
}
