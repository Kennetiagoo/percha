// Lógica pura (sin DOM): catálogo, recomendador, maleta y estadísticas.

export const CATS = {
  top: 'Arriba', mid: 'Capa media', outer: 'Abrigo', bottom: 'Abajo',
  dress: 'Vestido o mono', shoes: 'Calzado', bag: 'Bolso', acc: 'Accesorio',
};
export const OCCASIONS = {
  casual: { label: 'Casual', formality: 2 }, trabajo: { label: 'Trabajo', formality: 3.5 },
  cita: { label: 'Cita', formality: 3.3 }, fiesta: { label: 'Fiesta', formality: 3.7 },
  formal: { label: 'Formal', formality: 5 }, deporte: { label: 'Deporte', formality: 1 },
  casa: { label: 'Casa', formality: 1 },
};
export const SEASONS = { primavera: 'Primavera', verano: 'Verano', otono: 'Otoño', invierno: 'Invierno' };
export const PATTERNS = ['liso', 'rayas', 'cuadros', 'flores', 'lunares', 'estampado', 'logo', 'textura'];
export const STATUS = { ok: 'Disponible', lavar: 'Para lavar', prestada: 'Prestada', guardada: 'Guardada' };
export const WARMTH = ['', 'Muy fresca', 'Fresca', 'Media', 'Abrigada', 'Muy abrigada'];
export const FORMALITY = ['', 'Deporte / casa', 'Casual', 'Casual arreglado', 'Arreglado', 'Formal'];

// neutral: combina con casi todo
export const COLORS = {
  negro: ['#1b1b1d', 1], blanco: ['#f7f7f5', 1], gris: ['#9a9c9e', 1], 'gris oscuro': ['#4b4e52', 1],
  crema: ['#ece3cf', 1], beige: ['#cdb898', 1], camel: ['#b5824c', 1], marron: ['#5f4030', 1],
  marino: ['#1f2b47', 1], denim: ['#56718f', 1], azul: ['#2559b8', 0], celeste: ['#a3c8e6', 0],
  turquesa: ['#2f9c9c', 0], verde: ['#2f7a48', 0], oliva: ['#6a6b3c', 1], amarillo: ['#f0d04a', 0],
  mostaza: ['#c7952a', 0], naranja: ['#e0752f', 0], rojo: ['#c22f30', 0], burdeos: ['#6b2233', 0],
  rosa: ['#eaa9b8', 0], fucsia: ['#c93b83', 0], morado: ['#6c4793', 0], lila: ['#b9a4d6', 0],
};

export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}
export function rgbToLab(r, g, b) {
  const f = (c) => { c /= 255; return c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92; };
  const R = f(r), G = f(g), B = f(b);
  const t = (v) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
  const x = t((R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047);
  const y = t(R * 0.2126 + G * 0.7152 + B * 0.0722);
  const z = t((R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const LABS = Object.entries(COLORS).map(([name, [hex]]) => [name, rgbToLab(...hexToRgb(hex))]);
export function nearestColor(r, g, b) {
  const [L, A, B] = rgbToLab(r, g, b);
  let best = 'gris', d = Infinity;
  for (const [name, [l, a, bb]] of LABS) {
    // La luz varía entre fotos: pesa menos que el tono.
    const dd = 0.6 * (L - l) ** 2 + (A - a) ** 2 + (B - bb) ** 2;
    if (dd < d) { d = dd; best = name; }
  }
  return best;
}
function hue(name) {
  const [, a, b] = rgbToLab(...hexToRgb((COLORS[name] || COLORS.gris)[0]));
  return ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
}
const mainColor = (i) => (i.colors && i.colors[0]) || 'gris';
const isNeutral = (c) => !!(COLORS[c] || [0, 1])[1];

export function harmony(a, b) {
  const x = mainColor(a), y = mainColor(b);
  let s;
  const clash = [['negro', 'marino'], ['negro', 'marron'], ['marino', 'marron']];
  if (clash.some(([p, q]) => (x === p && y === q) || (x === q && y === p))) s = 0.5;
  else if (isNeutral(x) && isNeutral(y)) s = x === y ? 0.72 : 0.85;
  else if (isNeutral(x) || isNeutral(y)) s = 0.92;
  else {
    let d = Math.abs(hue(x) - hue(y)); if (d > 180) d = 360 - d;
    s = d < 25 ? 0.7 : d < 70 ? 0.45 : d < 140 ? 0.35 : 0.6;
  }
  const pat = (i) => i.pattern && i.pattern !== 'liso' && i.pattern !== 'textura' && i.pattern !== 'logo';
  if (pat(a) && pat(b)) s -= 0.35;
  return Math.max(0, s);
}

/* ---------- fechas ---------- */
export const iso = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const fromIso = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = fromIso(s); d.setDate(d.getDate() + n); return iso(d); };
export const daysBetween = (a, b) => Math.round((fromIso(b) - fromIso(a)) / 864e5);

/* ---------- uso y lavado ---------- */
export function wornIndex(wears) {
  const m = new Map();
  for (const w of wears) {
    if (w.status !== 'worn') continue;
    for (const id of w.itemIds) {
      const e = m.get(id) || { count: 0, last: '', ts: [] };
      e.count++; e.ts.push(w.ts || 0); if (w.date > e.last) e.last = w.date;
      m.set(id, e);
    }
  }
  return m;
}
export function needsWash(item, idx) {
  if (item.status === 'lavar') return true;
  if (!item.washEvery) return false;
  const e = idx.get(item.id);
  return !!e && e.ts.filter((t) => t > (item.lastWash || 0)).length >= item.washEvery;
}
export const isUsable = (i, idx) => !i.wish && (i.status || 'ok') === 'ok' && !needsWash(i, idx);

/* ---------- recomendador ---------- */
// Abrigo total deseado para el torso (suma de capas) según sensación térmica.
export function targetWarmth(t) {
  const pts = [[0, 11], [6, 9], [12, 6.5], [17, 4.5], [22, 2.5], [27, 1.3], [35, 1]];
  if (t <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    if (t <= pts[i][0]) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      return y0 + ((t - x0) / (x1 - x0)) * (y1 - y0);
    }
  }
  return 1;
}
const liking = (n) => (n > 0 ? Math.min(0.12, n * 0.06) : Math.max(-0.6, n * 0.2));
export const pairKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);

function itemScore(i, ctx, idx) {
  const occ = OCCASIONS[ctx.occasion] || OCCASIONS.casual;
  let s = 0;
  if (i.occasions?.length) s += i.occasions.includes(ctx.occasion) ? 0.35 : -0.35;
  s -= Math.abs((i.formality || 2) - occ.formality) * 0.22;
  if (i.seasons?.length && ctx.season) s += i.seasons.includes(ctx.season) ? 0.1 : -0.25;
  if (i.fav) s += 0.12;
  const e = idx.get(i.id);
  if (!e) s += 0.12;
  else {
    const days = daysBetween(e.last, ctx.date);
    const quick = i.cat === 'shoes' || i.cat === 'outer' || i.cat === 'bag' || i.cat === 'acc';
    if (days >= 0 && days < 7) s -= (quick ? 0.08 : 0.4) * (1 - days / 7);
    else s += Math.min(0.15, days / 400);
  }
  if (ctx.boost?.has(i.id)) s += 0.3;
  if (i.cat === 'bottom' || i.cat === 'dress' || i.cat === 'shoes') {
    const want = ctx.temp >= 26 ? 1.5 : ctx.temp >= 19 ? 2.4 : ctx.temp >= 11 ? 3.2 : 4;
    s -= Math.max(0, Math.abs((i.warmth || 3) - want) - 0.6) * 0.16;
  }
  if (i.cat === 'acc') s -= Math.max(0, (i.warmth || 1) - (ctx.temp >= 18 ? 1 : ctx.temp >= 10 ? 3 : 5)) * 0.4;
  if (ctx.rain) {
    if (i.cat === 'shoes') s += i.rain ? 0.3 : -0.2;
    if (i.cat === 'outer') s += i.rain ? 0.4 : -0.15;
  }
  return s;
}

export function seasonOf(date, south = false) {
  const m = fromIso(date).getMonth();
  const k = m < 2 || m === 11 ? 0 : m < 5 ? 1 : m < 8 ? 2 : 3;
  return ['invierno', 'primavera', 'verano', 'otono'][south ? (k + 2) % 4 : k];
}

export function generate(items, wears, options = {}) {
  const ctx = { occasion: 'casual', temp: 20, rain: false, date: iso(), locked: [], feedback: {}, limit: 6, rng: Math.random, ...options };
  const idx = wornIndex(wears);
  const locked = new Set(ctx.locked), banned = new Set(ctx.exclude || []);
  const pool = items.filter((i) => locked.has(i.id) || (isUsable(i, idx) && !banned.has(i.id)));
  const base = new Map(pool.map((i) => [i.id, itemScore(i, ctx, idx) + ctx.rng() * 0.12]));
  const byCat = {};
  for (const c of Object.keys(CATS)) {
    const all = pool.filter((i) => i.cat === c).sort((a, b) => base.get(b.id) - base.get(a.id));
    const fixed = all.filter((i) => locked.has(i.id));
    byCat[c] = { list: (fixed.length ? fixed : all).slice(0, c === 'top' || c === 'bottom' ? 18 : 8), fixed: fixed.length > 0 };
  }
  const pair = (a, b) => harmony(a, b) - 0.65 + liking(ctx.feedback[pairKey(a.id, b.id)] || 0);
  const mean = (arr) => (arr.length ? arr.reduce((x, y) => x + y, 0) / arr.length : 0);
  const pairs = (list) => { const o = []; for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) o.push(pair(list[i], list[j])); return o; };
  // Repetir lo de hace poco resta sobre el look entero: se nota más arriba que en el calzado.
  const REPEAT = { top: 0.6, dress: 0.7, mid: 0.25, bottom: 0.25, outer: 0.05, shoes: 0.05 };
  const repeat = new Map(pool.map((i) => {
    const e = idx.get(i.id), d = e ? daysBetween(e.last, ctx.date) : 99;
    return [i.id, d >= 0 && d < 7 && !locked.has(i.id) ? (REPEAT[i.cat] || 0) * (1 - d / 7) : 0];
  }));
  const quality = (list) => mean(list.map((i) => base.get(i.id))) + 1.3 * mean(pairs(list)) - list.reduce((n, i) => n + repeat.get(i.id), 0);

  let bases = [];
  const sepLocked = byCat.top.fixed || byCat.bottom.fixed;
  if (!byCat.dress.fixed) for (const t of byCat.top.list) for (const b of byCat.bottom.list) bases.push([t, b]);
  if (!sepLocked) for (const d of byCat.dress.list) bases.push([d]);
  if (!bases.length) return [];
  bases = bases.map((l) => [l, quality(l)]).sort((a, b) => b[1] - a[1]).slice(0, 60).map((x) => x[0]);

  const opt = (c) => (byCat[c].fixed ? byCat[c].list : [null, ...byCat[c].list.slice(0, 6)]);
  const target = targetWarmth(ctx.temp);
  const shoes = byCat.shoes.list.length ? byCat.shoes.list : [null];
  const out = [];
  for (const b of bases) for (const m of opt('mid')) for (const o of opt('outer')) for (const s of shoes) {
    const list = [...b, m, o, s].filter(Boolean);
    const upper = [b[0], m, o].filter(Boolean).reduce((x, i) => x + (i.warmth || 2), 0);
    const diff = upper - target;
    let score = quality(list) - Math.abs(diff) * (diff > 0 ? 0.16 : 0.13);
    if (ctx.rain && ctx.temp < 24 && o?.rain) score += 0.15;
    out.push({ list, score, upper });
  }
  out.sort((a, b) => b.score - a.score);

  // Variedad: penaliza repetir prendas entre propuestas.
  const picked = [], seen = new Map();
  const cand = out.slice(0, 1500);
  while (picked.length < ctx.limit && cand.length) {
    let bi = -1, bs = -Infinity;
    cand.forEach((c, i) => {
      const rep = c.list.reduce((n, it) => n + (locked.has(it.id) ? 0 : (seen.get(it.id) || 0) * (it.cat === 'shoes' || it.cat === 'outer' ? 0.05 : 0.16)), 0);
      if (c.score - rep > bs) { bs = c.score - rep; bi = i; }
    });
    const c = cand.splice(bi, 1)[0];
    for (const it of c.list) seen.set(it.id, (seen.get(it.id) || 0) + 1);
    for (const cat of ['bag', 'acc']) {
      if (byCat[cat].fixed) c.list.push(...byCat[cat].list);
      else {
        const best = byCat[cat].list.map((x) => [x, base.get(x.id) + mean(c.list.map((l) => pair(l, x)))]).sort((x, y) => y[1] - x[1])[0];
        if (best && best[1] > 0.1) c.list.push(best[0]);
      }
    }
    picked.push({ itemIds: c.list.map((i) => i.id), score: Math.max(0, Math.min(100, Math.round(62 + c.score * 38))), reasons: explain(c, ctx, idx, target) });
  }
  return picked;
}

function explain(c, ctx, idx, target) {
  const r = [];
  const diff = c.upper - target;
  if (diff < -2) r.push(`Puede quedarte corto de abrigo para ${Math.round(ctx.temp)}°`);
  else if (diff > 2) r.push(`Algo abrigado para ${Math.round(ctx.temp)}°`);
  else r.push(`Abrigo adecuado para ${Math.round(ctx.temp)}°`);
  if (ctx.rain) r.push(c.list.some((i) => i.rain) ? 'Incluye algo que aguanta la lluvia' : 'Lleva paraguas: nada aquí es impermeable');
  const cols = [...new Set(c.list.map(mainColor))];
  const chrom = cols.filter((x) => !isNeutral(x));
  if (!chrom.length) r.push('Base neutra');
  else if (chrom.length === 1) r.push(`Acento ${chrom[0]} sobre neutros`);
  const idle = c.list.map((i) => [i, idx.get(i.id)]).filter(([, e]) => !e || daysBetween(e.last, ctx.date) > 30)[0];
  if (idle && idx.size) r.push(idle[1] ? `${idle[0].name}: ${daysBetween(idle[1].last, ctx.date)} días sin usar` : `${idle[0].name}: aún sin estrenar`);
  return r.slice(0, 3);
}

/* ---------- maleta ---------- */
export function packTrip(items, wears, days, opts = {}) {
  const boost = new Set(), plan = [], usedTops = new Set();
  for (const d of days) {
    const gen = (exclude) => generate(items, wears, { ...opts, ...d, boost, exclude, limit: 1 })[0];
    const look = gen([...usedTops]) || gen([]);
    if (!look) { plan.push({ ...d, itemIds: [] }); continue; }
    for (const id of look.itemIds) {
      const it = items.find((i) => i.id === id);
      if (it.cat === 'top' || it.cat === 'dress') usedTops.add(id); else boost.add(id);
    }
    plan.push({ ...d, itemIds: look.itemIds });
  }
  return { plan, itemIds: [...new Set(plan.flatMap((p) => p.itemIds))] };
}
export function tripExtras(n, { rain, cold, hot }) {
  const x = [`Ropa interior × ${Math.min(n + 1, 9)}`, `Calcetines × ${Math.min(n + 1, 9)}`, 'Pijama', 'Neceser', 'Cargador', 'Documentos', 'Medicinas'];
  if (rain) x.push('Paraguas');
  if (cold) x.push('Gorro y guantes');
  if (hot) x.push('Protector solar', 'Gafas de sol');
  if (n > 5) x.push('Bolsa para ropa sucia');
  return x;
}

/* ---------- compra ---------- */
export function shoppingCheck(item, items, wears) {
  const own = items.filter((i) => !i.wish && i.id !== item.id).map((i) => ({ ...i, status: 'ok', washEvery: 0 }));
  const similar = own.filter((i) => i.cat === item.cat && mainColor(i) === mainColor(item));
  const mates = own.filter((i) => {
    const need = item.cat === 'dress' ? ['shoes', 'outer', 'mid'] : item.cat === 'bottom' ? ['top', 'mid', 'shoes'] : ['bottom', ...(item.cat === 'shoes' ? ['dress', 'top'] : ['shoes'])];
    return need.includes(i.cat) && harmony(i, item) >= 0.7 && Math.abs((i.formality || 2) - (item.formality || 2)) <= 1.5;
  });
  const verdict = similar.length >= 2 ? 'Ya tienes prendas muy parecidas' : mates.length >= 5 ? 'Combina bien con lo que tienes' : mates.length >= 2 ? 'Combina con algunas prendas' : 'Combina con muy poco de tu armario';
  return { similar, mates, verdict };
}

/* ---------- estadísticas ---------- */
export function stats(items, wears, today = iso()) {
  const own = items.filter((i) => !i.wish), idx = wornIndex(wears);
  const rows = own.map((i) => {
    const e = idx.get(i.id) || { count: 0, last: '' };
    return { item: i, count: e.count, last: e.last, cpw: i.price && e.count ? i.price / e.count : null };
  });
  const tally = (f) => Object.entries(own.reduce((m, i) => { const k = f(i); if (k) m[k] = (m[k] || 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]);
  const cutoff = addDays(today, -90);
  return {
    total: own.length,
    value: own.reduce((s, i) => s + (Number(i.price) || 0), 0),
    usedPct: own.length ? Math.round((rows.filter((r) => r.last >= cutoff && r.last).length / own.length) * 100) : 0,
    daysLogged: new Set(wears.filter((w) => w.status === 'worn').map((w) => w.date)).size,
    byCat: tally((i) => i.cat), byColor: tally(mainColor),
    top: rows.filter((r) => r.count).sort((a, b) => b.count - a.count).slice(0, 5),
    idle: rows.filter((r) => (r.last || iso(new Date(r.item.createdAt || 0))) < cutoff).sort((a, b) => (a.last < b.last ? -1 : 1)),
    bestCpw: rows.filter((r) => r.cpw).sort((a, b) => a.cpw - b.cpw).slice(0, 5),
    worstCpw: rows.filter((r) => r.item.price).map((r) => ({ ...r, cpw: r.item.price / Math.max(1, r.count) })).sort((a, b) => b.cpw - a.cpw).slice(0, 5),
  };
}
