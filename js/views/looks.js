import { h, btn, iconBtn, chips, empty, toast, field, guard } from '../ui.js';
import { S, itemsOf } from '../store.js';
import { isUsable, wornIndex, OCCASIONS } from '../logic.js';
import { hasClaude, stylist } from '../ai.js';
import { lookArt, saveLook } from './shared.js';
import { openEditor } from './editor.js';
import { tryonGallery } from './tryon.js';
import { context } from './home.js';

const st = { tab: 'mis', res: null, q: '' };
export function looks(render) {
  const body = { mis, ia, probador: tryonGallery }[st.tab];
  return [h('header', { class: 'top' }, h('h1', {}, 'Looks', h('span', {}, `${S.outfits.length} guardados`)), iconBtn('Crear look', 'plus', () => openEditor({ itemIds: [] }), 'solid')),
    chips({ mis: 'Mis looks', ia: 'Estilista IA', probador: 'Probador' }, st.tab, (k) => { st.tab = k; render(); }), body(render)];
}
const mis = () => (S.outfits.length ? h('div', { class: 'grid two-col' }, [...S.outfits].reverse().map((o) => h('button', { type: 'button', class: 'cell tall', 'aria-label': o.name, onclick: () => openEditor(o) }, lookArt(o.itemIds, o.layout), h('span', {}, o.name)))) : empty('Guarda tu primer look', 'Hazlo desde Hoy o compón uno a mano en el lienzo.', btn('Crear look', () => openEditor({ itemIds: [] }), 'primary', 'plus')));
function ia(render) {
  if (!hasClaude()) return empty('Pídele looks a Claude', 'Escríbele «tengo una cena el viernes» y responderá con ropa de tu armario. Necesita una clave de la API de Claude.', h('a', { class: 'btn primary', href: '#mas' }, 'Ir a Ajustes'));
  const t = h('textarea', { rows: 3, placeholder: 'Tengo una boda de día al aire libre', value: st.q, oninput: (e) => { st.q = e.target.value; } });
  return [field('¿Para qué necesitas vestirte?', t),
    btn('Pedir looks', async () => {
      if (!st.q.trim()) throw new Error('Cuéntame la ocasión');
      const idx = wornIndex(S.wears), av = S.items.filter((i) => isUsable(i, idx) && !i.review); if (av.length < 3) throw new Error('Añade y revisa al menos 3 prendas');
      const c = context(); st.res = await stylist(st.q.trim(), av, `Fecha ${c.date}. Sensación ${c.temp}°C${c.rain ? ', lluvia probable' : ''}. Uso habitual: ${OCCASIONS[S.kv.occasion || 'casual'].label}.`); render();
    }, 'primary', 'spark'), h('p', { class: 'muted' }, 'Se envía la lista de tu ropa en texto, sin fotos.'),
    st.res && [h('p', { class: 'say' }, st.res.message), st.res.looks.map((l) => h('section', { class: 'look' }, h('h3', {}, l.name), lookArt(l.itemIds), h('ul', { class: 'why' }, l.reasons.map((r) => h('li', {}, r))), h('div', { class: 'row' }, btn('Guardar', async () => { await saveLook(l.itemIds, { name: l.name }); toast('Look guardado'); }, 'primary grow'), btn('Editar', () => openEditor({ name: l.name, itemIds: l.itemIds }), 'grow'))))]];
}
