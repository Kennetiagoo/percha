import { h, btn, iconBtn, chips, img, empty, sheet, toast, icon } from '../ui.js';
import { S, putMany } from '../store.js';
import { CATS, COLORS, OCCASIONS, SEASONS, iso, needsWash, wornIndex } from '../logic.js';
import { swatch } from './shared.js';
import { addFlow, openItem, tagMany, canAuto } from './item.js';
import { hasFal } from '../ai.js';

const f = { q: '', cat: '', view: 'mio', color: '', occ: '', season: '', fav: false, sort: 'new' };
const VIEWS = { mio: 'Armario', lavar: 'Para lavar', prestada: 'Prestadas', guardada: 'Guardadas', wish: 'Deseos' };
const norm = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function closet(render, sub) {
  if (sub && VIEWS[sub]) { f.view = sub; history.replaceState(null, '', '#armario'); }
  const idx = wornIndex(S.wears);
  const inView = (i) => (f.view === 'wish' ? i.wish : !i.wish && (f.view === 'mio' ? i.status !== 'guardada' : f.view === 'lavar' ? needsWash(i, idx) : i.status === f.view));
  const base = S.items.filter(inView);
  const sorts = { new: (a, b) => b.createdAt - a.createdAt, name: (a, b) => a.name.localeCompare(b.name, 'es'), most: (a, b) => (idx.get(b.id)?.count || 0) - (idx.get(a.id)?.count || 0), idle: (a, b) => (idx.get(a.id)?.last || '').localeCompare(idx.get(b.id)?.last || '') };
  const list = () => base.filter((i) => (!f.cat || i.cat === f.cat) && (!f.color || i.colors.includes(f.color)) && (!f.occ || !i.occasions.length || i.occasions.includes(f.occ)) && (!f.season || !i.seasons.length || i.seasons.includes(f.season)) && (!f.fav || i.fav) && (!f.q || norm([i.name, i.brand, i.notes, CATS[i.cat], ...i.colors].join(' ')).includes(norm(f.q)))).sort(sorts[f.sort]);
  const grid = h('div', {});
  const draw = () => { const l = list(); grid.replaceChildren(l.length ? h('div', { class: 'grid' }, l.map((i) => h('button', { type: 'button', class: 'cell', 'aria-label': i.name || 'Prenda sin revisar', onclick: () => openItem(i.id) }, img(i.img), i.fav && h('b', { class: 'fv' }, icon('heart', 14)), i.review ? h('em', {}, 'Revisar') : needsWash(i, idx) && f.view !== 'lavar' ? h('em', {}, 'Lavar') : i.status === 'prestada' && h('em', {}, i.lent || 'Prestada'), h('span', {}, i.name)))) : base.length ? empty('Nada con esos filtros', 'Prueba a quitar alguno.', btn('Quitar filtros', () => { Object.assign(f, { q: '', cat: '', color: '', occ: '', season: '', fav: false }); render(); })) : empty({ mio: 'Añade tu primera prenda', lavar: 'Todo limpio', prestada: 'Nada prestado', guardada: 'Nada guardado', wish: 'Sin deseos' }[f.view], { mio: 'Haz fotos de tu ropa y Percha recorta el fondo.', lavar: 'Las prendas llegan aquí solas según sus usos.', prestada: 'Marca una prenda como prestada para no perderla de vista.', guardada: 'Guarda aquí lo de otra temporada: no se propone en los looks.', wish: 'Añade algo que quieras comprar y verás con cuánto de tu ropa combina.' }[f.view], ['mio', 'wish'].includes(f.view) && btn('Añadir', () => addFlow(f.view === 'wish'), 'primary', 'plus'))); };
  draw();
  const nf = [f.color, f.occ, f.season, f.fav].filter(Boolean).length, todo = S.items.filter((i) => i.todo || (i.review && hasFal() && !i.render));
  const cats = { '': 'Todo', ...Object.fromEntries(Object.entries(CATS).filter(([k]) => base.some((i) => i.cat === k))) };
  return [
    h('header', { class: 'top' }, h('h1', {}, VIEWS[f.view], h('span', {}, `${base.length} ${base.length === 1 ? 'prenda' : 'prendas'}`)), iconBtn('Añadir prendas', 'plus', () => addFlow(f.view === 'wish'), 'solid')),
    chips(VIEWS, f.view, (k) => { f.view = k; f.cat = ''; render(); }, { label: 'Sección' }),
    base.length > 0 && [h('div', { class: 'row' }, h('input', { type: 'search', class: 'grow', placeholder: 'Buscar', 'aria-label': 'Buscar prendas', value: f.q, oninput: (e) => { f.q = e.target.value; draw(); } }), btn(nf ? `Filtros (${nf})` : 'Filtros', () => filters(render))),
      h('div', { class: 'chips scroll' }, Object.entries(cats).map(([k, t]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(f.cat === k), onclick: () => { f.cat = k; render(); } }, t)))],
    f.view === 'lavar' && base.length > 0 && btn('Marcar todo como limpio', async () => { await putMany('items', base.map((i) => ({ ...i, status: i.status === 'lavar' ? 'ok' : i.status, lastWash: Date.now() }))); toast('Todo limpio'); }, 'primary', 'check'),
    f.view === 'mio' && todo.length > 0 && canAuto() && btn(`Procesar ${todo.length} con IA`, () => tagMany(todo), '', 'spark'),
    grid,
  ];
}
function filters(render) {
  const all = (o) => ({ '': 'Todas', ...o });
  sheet('Filtros', (close, redraw) => { const set = (k) => (v) => { f[k] = v; redraw(); }; return [
    h('h3', {}, 'Ordenar'), chips({ new: 'Recientes', name: 'Nombre', most: 'Más usadas', idle: 'Más olvidadas' }, f.sort, set('sort')),
    h('h3', {}, 'Color'), h('div', { class: 'chips' }, Object.keys(COLORS).filter((c) => S.items.some((i) => i.colors.includes(c))).map((c) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(f.color === c), onclick: () => set('color')(f.color === c ? '' : c) }, swatch(c), c))),
    h('h3', {}, 'Ocasión'), chips(all(Object.fromEntries(Object.entries(OCCASIONS).map(([k, v]) => [k, v.label]))), f.occ, set('occ')), h('h3', {}, 'Temporada'), chips(all(SEASONS), f.season, set('season')),
    h('label', { class: 'switch' }, h('span', {}, 'Solo favoritas'), h('input', { type: 'checkbox', checked: f.fav, onchange: (e) => { f.fav = e.target.checked; } })),
    h('div', { class: 'dock row' }, btn('Limpiar', () => { Object.assign(f, { color: '', occ: '', season: '', fav: false }); redraw(); }, 'grow'), btn('Ver prendas', close, 'primary grow'))]; }, { onclose: render });
}
