import { h, btn, iconBtn, chips, icon, toast, empty, guard, sheet, field } from '../ui.js';
import { S, setKv, itemsOf, item } from '../store.js';
import { OCCASIONS, generate, iso, seasonOf, wornIndex, needsWash, pairKey, daysBetween } from '../logic.js';
import { dayWeather, refresh, searchCity, locate } from '../weather.js';
import { lookArt, strip, fmt, logWear, saveLook, pickItems } from './shared.js';
import { addFlow, openItem, editItem } from './item.js';
import { openTryOn } from './tryon.js';
import { openEditor } from './editor.js';

const st = { occ: null, locked: [], n: 0, looks: null, key: '', temp: null };
export const context = (date = iso()) => { const w = dayWeather(date); return { date, temp: w?.temp ?? S.kv.manualTemp ?? 20, rain: w?.rain ?? false, season: seasonOf(date, (S.kv.place?.lat ?? 1) < 0), feedback: S.kv.feedback || {} }; };

export function placeSheet(done) {
  let res = [];
  const q = h('input', { type: 'search', placeholder: 'Ciudad', enterKeyHint: 'search' });
  const set = async (p, close) => { await setKv('place', p); await refresh(true); close(); done?.(p); };
  sheet('Tu ciudad', (close, redraw) => {
    const go = async () => { if (q.value.trim().length < 2) return; res = await searchCity(q.value.trim()); if (!res.length) throw new Error('No encontré esa ciudad'); redraw(); };
    q.onkeydown = (e) => { if (e.key === 'Enter') guard(go)(e); };
    return [field('Buscar', q), h('div', { class: 'row wrap' }, btn('Buscar', go, 'primary', 'search'), btn('Usar mi ubicación', async () => set(await locate(), close))),
      h('div', { class: 'stack' }, res.map((r) => btn(`${r.name}, ${r.detail}`, () => set(r, close)))), h('p', { class: 'muted' }, 'Solo se envía la zona aproximada a Open-Meteo para leer el clima.')];
  });
}
const tempSheet = (render) => { const o = h('output', {}, `${S.kv.manualTemp ?? 20}°`), i = h('input', { type: 'range', min: -10, max: 40, value: S.kv.manualTemp ?? 20, oninput: () => { o.textContent = i.value + '°'; } }); sheet('Temperatura', (close) => [h('label', { class: 'field' }, h('span', {}, 'Hoy hace', o), i), btn('Usar', async () => { await setKv('manualTemp', +i.value); close(); }, 'primary'), btn('Poner mi ciudad', () => { close(); placeSheet(render); })], { small: true }); };

export function home(render) {
  const today = iso(), w = dayWeather(today), ctx = context(), own = S.items.filter((i) => !i.wish);
  const occ = st.occ || S.kv.occasion || 'casual';
  st.locked = st.locked.filter(item);
  const key = JSON.stringify([today, occ, ctx.temp, ctx.rain, st.locked, S.items.map((i) => [i.id, i.cat, i.status, i.lastWash, i.wish, i.warmth, i.colors[0]]), S.wears.length]);
  if (key !== st.key || !st.looks) { st.looks = generate(S.items, S.wears.filter((x) => x.date <= today), { ...ctx, occasion: occ, locked: st.locked, limit: 8 }); st.n = 0; st.key = key; }
  const look = st.looks[st.n], done = S.wears.find((x) => x.date === today && x.status === 'worn'), plan = S.wears.find((x) => x.date === today && x.status === 'planned');
  const idx = wornIndex(S.wears), dirty = own.filter((i) => needsWash(i, idx)).length, review = S.items.filter((i) => i.review);
  const next = () => { if (st.n < st.looks.length - 1) st.n++; else { st.looks = null; } render(); };
  const dislike = async () => {
    const f = { ...(S.kv.feedback || {}) }, l = itemsOf(look.itemIds).filter((i) => ['top', 'bottom', 'dress', 'mid', 'outer', 'shoes'].includes(i.cat));
    l.forEach((a, i) => l.slice(i + 1).forEach((b) => { const k = pairKey(a.id, b.id); f[k] = Math.max(-3, (f[k] || 0) - 1); }));
    await setKv('feedback', f, true); toast('Anotado: la propondré menos'); next();
  };
  const like = async () => {
    const f = { ...(S.kv.feedback || {}) }, l = look.itemIds;
    l.forEach((a, i) => l.slice(i + 1).forEach((b) => { const k = pairKey(a, b); f[k] = Math.min(2, (f[k] || 0) + 1); })); await setKv('feedback', f, true);
  };
  const last = S.kv.lastBackup, stale = own.length >= 5 && (!last || Date.now() - last > 14 * 864e5);

  return [
    h('header', { class: 'top' }, h('h1', {}, fmt(today, { weekday: 'long' }), h('span', {}, fmt(today, { day: 'numeric', month: 'long' }))),
      h('button', { type: 'button', class: 'wx', 'aria-label': 'Cambiar clima', onclick: () => (S.kv.place ? placeSheet(render) : tempSheet(render)) }, h('b', {}, `${ctx.temp}°`), h('span', {}, w ? `${w.text}${w.prob >= 30 ? `, ${w.prob}% lluvia` : ''}` : S.kv.place ? 'Sin pronóstico' : 'Poner clima'), S.kv.place && h('small', {}, S.kv.place.name))),
    !own.length ? [empty('Tu armario está vacío', 'Con 15 prendas ya tendrás combinaciones para toda la semana.', btn('Añadir prendas', () => addFlow(), 'primary', 'plus'), btn('Probar con ejemplos', async () => { const m = await import('../demo.js'); await m.loadDemo(); }))] : [
      review.length > 0 && h('button', { type: 'button', class: 'notice', onclick: () => editItem(review[0]) }, h('span', {}, `${review.length} ${review.length === 1 ? 'prenda' : 'prendas'} por revisar`), icon('next')),
      done && h('section', { class: 'panel' }, h('h3', {}, 'Hoy llevas'), strip(done.itemIds, (i) => openItem(i.id))),
      !done && plan && h('section', { class: 'panel' }, h('h3', {}, 'Tenías planeado'), strip(plan.itemIds, (i) => openItem(i.id)), btn('Me lo pongo', async () => { await logWear(plan.itemIds); toast('Anotado'); }, 'primary')),
      chips(Object.fromEntries(Object.entries(OCCASIONS).map(([k, v]) => [k, v.label])), occ, (k) => { st.occ = k; setKv('occasion', k, true); render(); }, { label: 'Ocasión' }),
      look ? h('section', { class: 'look' },
        h('div', { class: 'art-wrap' }, lookArt(look.itemIds), iconBtn('No me gusta esta combinación', 'down', dislike, 'nope'), h('span', { class: 'count' }, `${st.n + 1} / ${st.looks.length}`)),
        h('ul', { class: 'why' }, look.reasons.map((r) => h('li', {}, r))),
        h('div', { class: 'row' }, btn('Me lo pongo', async () => { await like(); await logWear(look.itemIds); toast('Anotado en el calendario'); }, 'primary grow'), btn('Otra', next, 'grow', 'shuffle')),
        h('div', { class: 'trio' }, btn('Guardar', async () => { await like(); await saveLook(look.itemIds, { tags: [occ] }); toast('Look guardado'); }, '', 'heart'), btn('Editar', () => openEditor({ itemIds: look.itemIds }), '', 'edit'), btn('Probármelo', () => openTryOn(look.itemIds), '', 'spark')),
        h('h3', {}, 'Fijar prendas ', h('small', {}, 'toca las que quieras mantener')),
        h('div', { class: 'strip' }, itemsOf(look.itemIds).map((i) => { const on = st.locked.includes(i.id), b = strip([i.id], () => { st.locked = on ? st.locked.filter((x) => x !== i.id) : [...st.locked, i.id]; render(); }).firstChild; b.setAttribute('aria-pressed', String(on)); if (on) b.append(h('i', { class: 'lk' }, icon('lock', 14))); return b; }),
          h('button', { type: 'button', class: 'mini plus', 'aria-label': 'Fijar otra prenda', onclick: async () => { const p = await pickItems('Partir de una prenda', { single: true }); if (p) { st.locked = [...new Set([...st.locked.filter((x) => item(x).cat !== item(p[0]).cat), ...p])]; render(); } } }, icon('plus'))),
      ) : empty('No me salen combinaciones', dirty ? 'Hay ropa para lavar o no disponible. Revisa el Armario.' : 'Hace falta al menos algo de arriba y algo de abajo, o un vestido.', st.locked.length > 0 && btn('Soltar prendas fijadas', () => { st.locked = []; render(); }), btn('Añadir prendas', () => addFlow(), 'primary', 'plus')),
      dirty > 0 && h('a', { class: 'notice', href: '#armario/lavar' }, h('span', {}, `${dirty} para lavar`), icon('next')),
      stale && h('a', { class: 'notice', href: '#mas' }, h('span', {}, last ? `Última copia hace ${daysBetween(iso(new Date(last)), today)} días` : 'Aún no tienes copia de seguridad'), icon('next')),
    ],
  ];
}
