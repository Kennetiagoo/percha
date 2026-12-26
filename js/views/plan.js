import { h, btn, iconBtn, chips, empty, toast, field, sheet, img, confirmSheet, guard } from '../ui.js';
import { S, put, del, uid, itemsOf, item } from '../store.js';
import { iso, fromIso, addDays, daysBetween, OCCASIONS, generate, packTrip, tripExtras, seasonOf } from '../logic.js';
import { forecast, searchCity, dayWeather } from '../weather.js';
import { lookArt, strip, fmt, logWear, pickItems } from './shared.js';
import { context } from './home.js';
import { openItem } from './item.js';
import { openTryOn } from './tryon.js';

const st = { tab: 'cal', month: null, day: null };
export function plan(render) {
  return [h('header', { class: 'top' }, h('h1', {}, 'Plan'), st.tab === 'viajes' && iconBtn('Nuevo viaje', 'plus', () => newTrip(render), 'solid')),
    chips({ cal: 'Calendario', viajes: 'Maletas' }, st.tab, (k) => { st.tab = k; render(); }), st.tab === 'cal' ? cal(render) : trips(render)];
}
function cal(render) {
  const today = iso(); st.day ||= today; st.month ||= today.slice(0, 7) + '-01';
  const m = fromIso(st.month), lead = (m.getDay() + 6) % 7, n = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
  const move = (d) => { const x = new Date(m.getFullYear(), m.getMonth() + d, 1); st.month = iso(x); st.day = iso(x).slice(0, 7) === today.slice(0, 7) ? today : iso(x); render(); };
  const by = {}; S.wears.forEach((w) => { (by[w.date] ||= []).push(w); });
  const cells = Array.from({ length: n }, (_, i) => { const d = addDays(st.month, i), w = by[d]?.find((x) => x.itemIds.length), lead1 = w && itemsOf(w.itemIds).sort((a, b) => 'dress,top,outer,mid'.indexOf(a.cat) < 0 ? 1 : 'dress,top,outer,mid'.indexOf(b.cat) < 0 ? -1 : 0)[0];
    return h('button', { type: 'button', class: `day ${d === today ? 'today' : ''} ${w?.status === 'planned' ? 'pl' : ''}`, 'aria-pressed': String(d === st.day), 'aria-label': fmt(d) + (w ? ', con look' : ''), onclick: () => { st.day = d; render(); } }, h('span', {}, i + 1), lead1 && img(lead1.img)); });
  const list = by[st.day] || [], w = dayWeather(st.day), past = st.day <= today, status = past ? 'worn' : 'planned';
  return [
    h('div', { class: 'row between' }, iconBtn('Mes anterior', 'back', () => move(-1)), h('h2', {}, fmt(st.month, { month: 'long', year: 'numeric' })), iconBtn('Mes siguiente', 'next', () => move(1))),
    h('div', { class: 'cal' }, ['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => h('i', {}, d)), Array.from({ length: lead }, () => h('b', {})), cells),
    h('section', {}, h('h3', {}, fmt(st.day), w && h('small', {}, ` ${w.min}° a ${w.max}°, ${w.text.toLowerCase()}`)),
      list.map((x) => h('div', { class: 'panel' }, h('div', { class: 'row between' }, h('b', {}, x.status === 'planned' ? 'Planeado' : 'Usado'), iconBtn('Quitar del día', 'trash', () => del('wears', x.id))), strip(x.itemIds, (i) => openItem(i.id)),
        x.photo && img(x.photo, 'Foto del día', 'dayphoto'), x.note && h('p', {}, x.note),
        h('div', { class: 'row wrap' }, x.status === 'planned' && past && btn('Lo usé', () => put('wears', { ...x, status: 'worn', ts: Date.now() }), 'primary'), btn(x.note ? 'Editar nota' : 'Nota', () => { const t = h('textarea', { rows: 3, value: x.note || '', placeholder: 'Pasé frío, muchos cumplidos…' }); sheet('Nota del día', (c) => [field('Nota', t), btn('Guardar', async () => { await put('wears', { ...x, note: t.value.trim() }); c(); }, 'primary')], { small: true }); }),
          btn('Foto del espejo', async () => { const { pickFiles } = await import('../ui.js'), { jpeg } = await import('../image.js'); const [f] = await pickFiles(); if (f) await put('wears', { ...x, photo: await jpeg(f, 1000) }); }, '', 'camera')))),
      h('div', { class: 'row wrap' }, btn('Look guardado', () => pickLook((o) => logWear(o.itemIds, st.day, status))), btn('Elegir prendas', async () => { const p = await pickItems(fmt(st.day)); if (p) await logWear(p, st.day, status); }, '', 'plus'),
        !past && btn('Proponer', async () => { const g = generate(S.items, S.wears.map((x) => ({ ...x, status: 'worn' })), { ...context(st.day), occasion: S.kv.occasion || 'casual', limit: 1 })[0]; if (!g) throw new Error('No hay prendas suficientes'); await logWear(g.itemIds, st.day, 'planned'); }, '', 'shuffle')),
      btn('Planear los próximos 7 días', async () => {
        let c = 0; for (let i = 0; i < 7; i++) { const d = addDays(today, i); if (S.wears.some((x) => x.date === d)) continue;
          const g = generate(S.items, S.wears.map((x) => ({ ...x, status: 'worn' })), { ...context(d), occasion: S.kv.occasion || 'casual', limit: 1 })[0]; if (g) { await logWear(g.itemIds, d, 'planned'); c++; } }
        toast(c ? `${c} días planeados` : 'La semana ya está planeada');
      }, '', 'cal')),
  ];
}
function pickLook(fn) {
  if (!S.outfits.length) throw new Error('Aún no tienes looks guardados');
  sheet('Elegir look', (close) => h('div', { class: 'grid two-col' }, S.outfits.map((o) => h('button', { type: 'button', class: 'cell tall', 'aria-label': o.name, onclick: guard(async () => { await fn(o); close(); }) }, lookArt(o.itemIds, o.layout), h('span', {}, o.name)))));
}
const trips = (render) => (S.trips.length ? h('div', { class: 'stack' }, [...S.trips].sort((a, b) => (a.from < b.from ? 1 : -1)).map((t) => { const tot = t.itemIds.length + t.extras.length; return h('button', { type: 'button', class: 'trip', onclick: () => openTrip(t.id) }, h('b', {}, t.name), h('span', {}, `${fmt(t.from, { day: 'numeric', month: 'short' })} a ${fmt(t.to, { day: 'numeric', month: 'short' })}`), h('small', {}, `${t.packed.length} de ${tot} en la maleta`)); }))
  : empty('Prepara una maleta', 'Pon destino y fechas. Percha mira el clima y elige pocas prendas que combinen entre sí.', btn('Nuevo viaje', () => newTrip(render), 'primary', 'plus')));
function newTrip() {
  const d = { city: '', from: addDays(iso(), 7), to: addDays(iso(), 10), temp: 20, occ: 'casual' };
  sheet('Nuevo viaje', (close, redraw) => { const inp = (k, o) => h('input', { ...o, value: d[k], onchange: (e) => { d[k] = e.target.value; if (k !== 'city') redraw(); } }); const far = d.from && daysBetween(iso(), d.to) > 15; return [
    field('Destino', inp('city', { type: 'text', placeholder: 'Lisboa' })), h('div', { class: 'two' }, field('Salida', inp('from', { type: 'date', min: iso() })), field('Regreso', inp('to', { type: 'date', min: d.from }))),
    field(`Temperatura que esperas: ${d.temp}°`, inp('temp', { type: 'range', min: -10, max: 40 }), far ? 'El pronóstico solo llega a 16 días. Se usará este valor en los demás.' : 'Se usa si no hay pronóstico.'),
    h('h3', {}, 'Plan principal'), chips(Object.fromEntries(Object.entries(OCCASIONS).map(([k, v]) => [k, v.label])), d.occ, (k) => { d.occ = k; redraw(); }),
    h('div', { class: 'dock' }, btn('Hacer la maleta', async () => {
      if (!d.city.trim()) throw new Error('Escribe el destino'); const n = daysBetween(d.from, d.to) + 1; if (!(n > 0)) throw new Error('El regreso debe ser después de la salida'); if (n > 60) throw new Error('Máximo 60 días');
      let fc = [], place = null, warn = '';
      try { [place] = await searchCity(d.city.trim()); if (place) fc = await forecast(place); else warn = 'No encontré la ciudad: usé tu temperatura'; } catch { warn = 'Sin pronóstico: usé tu temperatura'; }
      const days = Array.from({ length: n }, (_, i) => { const date = addDays(d.from, i), w = fc.find((x) => x.date === date); return { date, temp: w?.temp ?? +d.temp, rain: !!w?.rain, known: !!w }; });
      const r = packTrip(S.items.map((i) => (i.status === 'lavar' ? { ...i, status: 'ok', washEvery: 0 } : { ...i, washEvery: 0 })), S.wears, days, { occasion: d.occ, feedback: S.kv.feedback || {}, season: null });
      if (!r.itemIds.length) throw new Error('No hay prendas suficientes para este viaje');
      const t = await put('trips', { id: uid(), name: d.city.trim(), from: d.from, to: d.to, occ: d.occ, ...r, packed: [], extras: tripExtras(n, { rain: days.some((x) => x.rain), cold: days.some((x) => x.temp < 8), hot: days.some((x) => x.temp > 25) }), createdAt: Date.now() });
      close(); if (warn) toast(warn); openTrip(t.id);
    }, 'primary'))]; });
}
function openTrip(id) {
  const get = () => S.trips.find((t) => t.id === id);
  sheet(get().name, (close, redraw) => {
    const t = get(), save = async (o) => { await put('trips', { ...t, ...o }); redraw(); }, tick = (k) => save({ packed: t.packed.includes(k) ? t.packed.filter((x) => x !== k) : [...t.packed, k] });
    const row = (k, label, im) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: t.packed.includes(k), onchange: guard(() => tick(k)) }), im && img(im), h('span', {}, label));
    const extra = h('input', { type: 'text', placeholder: 'Añadir algo más', 'aria-label': 'Añadir algo más' });
    return [h('p', { class: 'muted' }, `${t.itemIds.length} prendas para ${t.plan.length} ${t.plan.length === 1 ? 'día' : 'días'}`),
      h('h3', {}, 'Ropa'), itemsOf(t.itemIds).map((i) => row(i.id, i.name, i.img)), btn('Cambiar prendas', async () => { const p = await pickItems('Prendas de la maleta', { selected: t.itemIds }); if (p) await save({ itemIds: p }); }),
      h('h3', {}, 'Lo demás'), t.extras.map((x) => row(x, x)), h('div', { class: 'row' }, extra, btn('Añadir', async () => { const v = extra.value.trim(); if (v && !t.extras.includes(v)) await save({ extras: [...t.extras, v] }); })),
      h('h3', {}, 'Día a día'), t.plan.map((p) => h('div', { class: 'panel' }, h('b', {}, `${fmt(p.date, { weekday: 'short', day: 'numeric', month: 'short' })}, ${p.temp}°${p.rain ? ', lluvia' : ''}${p.known ? '' : ' (estimado)'}`), p.itemIds.length ? strip(p.itemIds) : h('p', { class: 'muted' }, 'Sin propuesta'))),
      btn('Pasar al calendario', async () => { for (const p of t.plan) if (p.itemIds.length) await logWear(p.itemIds, p.date, 'planned'); toast('Añadido al calendario'); }, '', 'cal'),
      btn('Eliminar viaje', async () => { if (await confirmSheet('Eliminar viaje', 'La ropa sigue en tu armario.', 'Eliminar', true)) { await del('trips', id); close(); } }, 'danger ghost', 'trash')];
  });
}
