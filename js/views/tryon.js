import { h, sheet, btn, img, toast, share, confirmSheet, pickFiles, empty } from '../ui.js';
import { S, put, del, uid, itemsOf } from '../store.js';
import { jpeg } from '../image.js';
import { hasFal, tryOn, tryable, TRYON_PRICE } from '../ai.js';
import { pickItems, strip } from './shared.js';
import { openEditor } from './editor.js';

export async function addPhoto() {
  const [f] = await pickFiles(); if (!f) return null;
  return put('photos', { id: uid(), img: await jpeg(f, 1500), createdAt: Date.now() });
}
export function openTryOn(ids = []) {
  let ph = S.photos.at(-1), ab = null, prog = '';
  sheet('Probador', (close, redraw) => {
    const its = itemsOf(ids), can = tryable(its), skip = its.filter((i) => !can.includes(i)), cost = can.length * TRYON_PRICE;
    return [
      h('h3', {}, 'Tu foto'),
      h('div', { class: 'photos' }, S.photos.map((p) => h('button', { type: 'button', class: 'ph', 'aria-label': 'Usar esta foto', 'aria-pressed': String(ph?.id === p.id), onclick: () => { ph = p; redraw(); } }, img(p.img))), h('button', { type: 'button', class: 'ph add', onclick: async () => { try { const p = await addPhoto(); if (p) { ph = p; redraw(); } } catch (e) { toast(e.message, true); } } }, S.photos.length ? 'Otra' : 'Añadir foto')),
      h('p', { class: 'muted' }, 'Una foto tuya de cuerpo entero, de frente, con buena luz y ropa ajustada.'),
      h('h3', {}, 'Prendas'), its.length ? strip(ids) : h('p', { class: 'muted' }, 'Aún no elegiste ninguna.'),
      btn(its.length ? 'Cambiar prendas' : 'Elegir prendas', async () => { const p = await pickItems('Elegir prendas', { selected: ids }); if (p) { ids = p; redraw(); } }),
      h('div', { class: 'panel' }, h('h3', {}, 'Con IA'),
        !hasFal() ? h('p', {}, 'Genera una foto realista de ti con la ropa. Necesita una clave de fal.ai, que se añade en Más → Ajustes.') : [
          h('p', {}, can.length ? `${can.length} ${can.length === 1 ? 'imagen' : 'imágenes'}, unos US$${cost.toFixed(2)}. Tu foto y las prendas se envían a fal.ai.` : 'Elige ropa para el torso o las piernas.'),
          skip.length > 0 && h('p', { class: 'muted' }, `No se prueba: ${skip.map((i) => i.name).join(', ')} (calzado y accesorios no funcionan con este modelo).`),
          prog && h('p', { role: 'status' }, prog),
          btn('Generar prueba', async () => {
            if (!ph) throw new Error('Añade primero una foto tuya'); if (!can.length) throw new Error('Elige alguna prenda de ropa');
            ab = new AbortController(); prog = 'Preparando…'; redraw();
            try {
              const out = await tryOn(ph.img, can, (t) => { prog = t; redraw(); }, ab.signal);
              const t = await put('tryons', { id: uid(), img: out, itemIds: can.map((i) => i.id), createdAt: Date.now() }); close(); openResult(t);
            } finally { prog = ''; ab = null; redraw(); }
          }, 'primary' + (prog ? ' off' : ''), 'spark')],
        h('p', { class: 'muted' }, 'Muestra apariencia, no talla: no indica si te quedará bien.')),
      h('div', { class: 'panel' }, h('h3', {}, 'A mano'), h('p', {}, 'Coloca las prendas recortadas sobre tu foto. Gratis y sin conexión.'), btn('Abrir probador manual', () => { if (!ph) throw new Error('Añade primero una foto tuya'); close(); return openEditor({ itemIds: ids }, { photo: ph.img }); })),
      ph && btn('Eliminar la foto elegida', async () => { if (await confirmSheet('Eliminar foto', 'Se borrará de este iPhone.', 'Eliminar', true)) { await del('photos', ph.id); ph = S.photos.at(-1); redraw(); } }, 'danger ghost', 'trash'),
    ];
  }, { onclose: () => ab?.abort() });
}
export function openResult(t) {
  sheet('Prueba', (close) => [h('div', { class: 'result' }, img(t.img, 'Resultado de la prueba')), strip(t.itemIds),
    h('div', { class: 'stack' }, btn('Compartir', () => share(t.img, 'prueba.jpg', 'Mi prueba'), 'primary', 'share'), btn('Probar otra combinación', () => { close(); openTryOn(t.itemIds); }), btn('Eliminar', async () => { await del('tryons', t.id); close(); }, 'danger ghost', 'trash'))]);
}
export const tryonGallery = () => [
  btn('Probarme algo', () => openTryOn(), 'primary', 'spark'),
  S.tryons.length ? h('div', { class: 'grid two-col' }, [...S.tryons].reverse().map((t) => h('button', { type: 'button', class: 'cell tall', 'aria-label': 'Ver prueba', onclick: () => openResult(t) }, img(t.img)))) : empty('Sin pruebas todavía', 'Tus fotos con la ropa puesta aparecerán aquí.'),
];
