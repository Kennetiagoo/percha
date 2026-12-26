export function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k === 'css') e.style.cssText = v;
    else if (k in e && !k.startsWith('aria') && k !== 'list') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(3).filter((x) => x != null && x !== false));
  return e;
}
const P = {
  sun: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M19 5l-1.4 1.4M6.4 17.6L5 19',
  closet: 'M12 8V7a2 2 0 112-2M12 8l9 7a1.5 1.5 0 01-1 2.7H4A1.5 1.5 0 013 15l9-7z',
  looks: 'M8 3l4 2 4-2 5 4-2.5 3.5L16 9v12H8V9l-2.5 1.5L3 7z', cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', more: 'M5 12h.01M12 12h.01M19 12h.01',
  plus: 'M12 5v14M5 12h14', back: 'M15 5l-7 7 7 7', x: 'M6 6l12 12M18 6L6 18', heart: 'M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0112 7.5 4.3 4.3 0 0119.5 10c0 5.4-7.5 10-7.5 10z',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 017 0v3', spark: 'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z', camera: 'M4 7h4l1.5-2.5h5L16 7h4v12H4zM12 10a3 3 0 100 6 3 3 0 000-6z',
  share: 'M12 15V3M8 7l4-4 4 4M6 11H5v10h14V11h-1', trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13', next: 'M9 5l7 7-7 7', shuffle: 'M4 7h3l9 10h4M4 17h3l2.5-2.8M13.5 9.8L16 7h4M18 5l2 2-2 2M18 15l2 2-2 2', cube: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12L4 7.5M12 12v9',
  check: 'M5 12.5l4.5 4.5L19 7.5', down: 'M7 11V20H4v-9zM7 19h9.5l2.5-8h-6l1-5.5L11 4z', edit: 'M4 20l1-4L16 5l3 3L8 19z', search: 'M11 5a6 6 0 100 12 6 6 0 000-12zM15.5 15.5L20 20',
};
export function icon(n, size = 22) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': n === 'more' ? 3 : 1.7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) s.setAttribute(k, v);
  p.setAttribute('d', P[n]); s.append(p); return s;
}
export const btn = (label, onclick, cls = '', ic) => h('button', { type: 'button', class: 'btn ' + cls, onclick: guard(onclick) }, ic && icon(ic, 19), h('span', {}, label));
export const iconBtn = (label, ic, onclick, cls = '') => h('button', { type: 'button', class: 'ib ' + cls, 'aria-label': label, onclick: guard(onclick) }, icon(ic));

// Evita dobles toques y muestra los errores.
export function guard(fn) {
  return async function (ev) {
    const b = ev?.currentTarget; if (b?.dataset?.busy) return;
    try {
      const r = fn?.call(this, ev);
      if (r instanceof Promise) { if (b?.dataset) { b.dataset.busy = 1; b.setAttribute('aria-busy', 'true'); } await r; }
    } catch (e) { if (e?.name !== 'AbortError') { console.error(e); toast(e?.message || 'Algo salió mal', true); } } finally { if (b?.dataset) { delete b.dataset.busy; b.removeAttribute('aria-busy'); } }
  };
}
let tt;
export function toast(msg, bad) {
  document.querySelector('.toast')?.remove();
  const t = h('div', { class: 'toast' + (bad ? ' bad' : ''), role: 'status' }, msg);
  ([...document.querySelectorAll('dialog[open]')].pop() || document.body).append(t);
  clearTimeout(tt); tt = setTimeout(() => t.remove(), bad ? 5500 : 2600);
}
/* Hoja a pantalla (dialog nativo). build(close, redraw) devuelve nodos. */
export function sheet(title, build, { actions, onclose, small } = {}) {
  const body = h('div', { class: 'sheet-body' });
  const d = h('dialog', { class: 'sheet' + (small ? ' small' : ''), 'aria-label': title });
  const close = () => d.close();
  const redraw = () => { const y = body.scrollTop; body.replaceChildren(...[build(close, redraw)].flat(3).filter(Boolean)); body.scrollTop = y; };
  d.append(h('header', { class: 'sheet-head' }, iconBtn('Cerrar', 'x', close), h('h2', {}, title), h('div', { class: 'row' }, actions?.(close) || [])), body);
  d.addEventListener('close', () => { d.remove(); onclose?.(); });
  d.addEventListener('click', (e) => { if (e.target === d) close(); });
  document.body.append(d); redraw(); d.showModal();
  return { close, redraw, body };
}
export const confirmSheet = (title, text, yes, danger) => new Promise((ok) => {
  let v = false;
  sheet(title, (close) => [h('p', {}, text), h('div', { class: 'stack' }, btn(yes, () => { v = true; close(); }, danger ? 'danger' : 'primary'), btn('Cancelar', close))], { small: true, onclose: () => ok(v) });
});
const urls = new Map();
export function url(blob) { // un objectURL por Blob vivo
  if (!blob) return '';
  let u = urls.get(blob); if (!u) { u = URL.createObjectURL(blob); urls.set(blob, u); if (urls.size > 600) { const [k, v] = urls.entries().next().value; URL.revokeObjectURL(v); urls.delete(k); } }
  return u;
}
export const img = (blob, alt = '', cls = '') => h('img', { src: url(blob), alt, class: cls, decoding: 'async', draggable: false });
export function chips(options, value, onpick, { multi, label } = {}) {
  const on = (k) => (multi ? value.includes(k) : value === k);
  return h('div', { class: 'chips', role: 'group', 'aria-label': label }, Object.entries(options).map(([k, t]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(on(k)), onclick: guard(() => onpick(k)) }, t)));
}
export const field = (label, input, hint) => h('label', { class: 'field' }, h('span', {}, label), input, hint && h('small', {}, hint));
export const empty = (title, text, ...a) => h('div', { class: 'empty' }, icon('closet', 46), h('h3', {}, title), h('p', {}, text), a);
export async function share(blob, name, title) {
  const f = new File([blob], name, { type: blob.type });
  if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f], title }); return true; } catch (e) { if (e.name === 'AbortError') return false; } }
  const a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return true;
}
export function pickFiles({ multiple, capture, accept = 'image/*' } = {}) {
  return new Promise((ok) => {
    const i = h('input', { type: 'file', accept, multiple, hidden: true }); if (capture) i.setAttribute('capture', capture);
    i.onchange = () => { ok([...i.files]); i.remove(); }; i.oncancel = () => { ok([]); i.remove(); };
    document.body.append(i); i.click();
  });
}
