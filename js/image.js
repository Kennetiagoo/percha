import { nearestColor, rgbToLab } from './logic.js';

export const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
export const toBlob = (c, type = 'image/png', q) => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('No se pudo procesar la imagen'))), type, q));
export async function load(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const im = new Image(); im.src = url;
    await im.decode().catch(() => { throw new Error('No se pudo abrir esa imagen'); });
    return im;
  } finally { setTimeout(() => URL.revokeObjectURL(url), 5000); }
}
export async function resize(blob, max) {
  const im = await load(blob), k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
  const c = canvas(im.naturalWidth * k, im.naturalHeight * k);
  c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
  return c;
}
export async function jpeg(blob, max = 1200, bg = '#fff') {
  const s = await resize(blob, max), c = canvas(s.width, s.height), x = c.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height); x.drawImage(s, 0, 0);
  return toBlob(c, 'image/jpeg', 0.86);
}
export function hasAlpha(c) {
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let n = 0; for (let i = 3; i < d.length; i += 4 * 7) if (d[i] < 20) n++;
  return n > (c.width * c.height) / 7 * 0.03;
}

/* Recorte local: inunda desde los bordes todo lo que se parece al fondo. */
export function cutout(src, tol = 14) {
  const w = src.width, h = src.height, N = w * h;
  const c = canvas(w, h), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(src, 0, 0);
  const im = x.getImageData(0, 0, w, h), d = im.data;
  const lab = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { const l = rgbToLab(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]); lab[i * 3] = l[0]; lab[i * 3 + 1] = l[1]; lab[i * 3 + 2] = l[2]; }
  const border = [];
  for (let i = 0; i < w; i++) border.push(i, (h - 1) * w + i);
  for (let j = 0; j < h; j++) border.push(j * w, j * w + w - 1);
  const med = [0, 1, 2].map((k) => { const a = border.map((p) => lab[p * 3 + k]).sort((p, q) => p - q); return a[a.length >> 1]; });
  const dist = (p, L, a, b) => Math.sqrt(0.45 * (lab[p * 3] - L) ** 2 + (lab[p * 3 + 1] - a) ** 2 + (lab[p * 3 + 2] - b) ** 2);
  const bgd = (p) => dist(p, med[0], med[1], med[2]);
  const bg = new Uint8Array(N), q = new Int32Array(N); let head = 0, tail = 0;
  for (const p of border) if (!bg[p] && bgd(p) < tol * 1.7) { bg[p] = 1; q[tail++] = p; }
  const step = Math.max(2.5, tol * 0.32);
  while (head < tail) {
    const p = q[head++], px = p % w, i = p * 3;
    const go = (n) => { if (!bg[n]) { const g = bgd(n); if (g < tol || (g < tol * 2.2 && dist(n, lab[i], lab[i + 1], lab[i + 2]) < step)) { bg[n] = 1; q[tail++] = n; } } };
    if (px) go(p - 1); if (px < w - 1) go(p + 1); if (p >= w) go(p - w); if (p < N - w) go(p + w);
  }
  // Quita islas pequeñas (motas, etiquetas, sombras sueltas).
  const lbl = new Int32Array(N), sizes = [0]; let id = 0;
  for (let s = 0; s < N; s++) {
    if (bg[s] || lbl[s]) continue;
    id++; head = 0; tail = 0; q[tail++] = s; lbl[s] = id;
    while (head < tail) {
      const p = q[head++], px = p % w;
      const go = (n) => { if (!bg[n] && !lbl[n]) { lbl[n] = id; q[tail++] = n; } };
      if (px) go(p - 1); if (px < w - 1) go(p + 1); if (p >= w) go(p - w); if (p < N - w) go(p + w);
    }
    sizes.push(tail);
  }
  const big = sizes.reduce((a, b) => Math.max(a, b), 0);
  let kept = 0;
  const m = new Float32Array(N);
  for (let i = 0; i < N; i++) if (!bg[i] && sizes[lbl[i]] > big * 0.06) { m[i] = 1; kept++; }
  const ok = kept / N > 0.03 && kept / N < 0.96;
  // Borde suave de 1 px hacia dentro para quitar el halo.
  for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) {
    const p = y * w + xx; let s = 0, n = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const X = xx + b, Y = y + a; if (X >= 0 && Y >= 0 && X < w && Y < h) { s += m[Y * w + X]; n++; } }
    d[p * 4 + 3] = m[p] ? Math.round(255 * Math.max(0, (s / n - 0.45) / 0.55)) : 0;
  }
  x.putImageData(im, 0, 0);
  return { canvas: c, ok };
}
export function trim(c, pad = 6) {
  const { width: w, height: h } = c, d = c.getContext('2d').getImageData(0, 0, w, h).data;
  let a = w, b = h, e = -1, f = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 24) { if (x < a) a = x; if (x > e) e = x; if (y < b) b = y; if (y > f) f = y; }
  if (e < 0) return c;
  a = Math.max(0, a - pad); b = Math.max(0, b - pad); e = Math.min(w, e + pad + 1); f = Math.min(h, f + pad + 1);
  const o = canvas(e - a, f - b); o.getContext('2d').drawImage(c, -a, -b); o.box = [a, b, o.width, o.height]; return o;
}
export function colorsOf(c) {
  const k = Math.min(1, 120 / Math.max(c.width, c.height)), s = canvas(c.width * k, c.height * k), x = s.getContext('2d');
  x.drawImage(c, 0, 0, s.width, s.height);
  const d = x.getImageData(0, 0, s.width, s.height).data, m = {}; let n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { const k2 = nearestColor(d[i], d[i + 1], d[i + 2]); m[k2] = (m[k2] || 0) + 1; n++; }
  const r = Object.entries(m).sort((a, b) => b[1] - a[1]);
  return r.filter(([, v], i) => i === 0 || v / n > 0.18).slice(0, 3).map((e) => e[0]);
}
/* Foto → { img recortada, orig, colors, cut } */
export async function process(file, tol) {
  const c = await resize(file, 900);
  if (hasAlpha(c)) { const t = trim(c), img = await toBlob(t); return { img, orig: img, box: [0, 0, t.width, t.height], colors: colorsOf(t), cut: true }; }
  const orig = await toBlob(c, 'image/jpeg', 0.88), r = cutout(c, tol);
  if (!r.ok) return { img: orig, orig, box: [0, 0, c.width, c.height], colors: colorsOf(c), cut: false };
  const t = trim(r.canvas);
  return { img: await toBlob(t), orig, box: t.box || [0, 0, t.width, t.height], colors: colorsOf(t), cut: true };
}

/* ---------- composición de looks ---------- */
const SLOT = { // centro x, centro y, ancho y alto máximos (fracción del lienzo 3:4)
  outer: [0.27, 0.27, 0.46, 0.46], mid: [0.7, 0.24, 0.42, 0.38], top: [0.5, 0.25, 0.5, 0.42], dress: [0.5, 0.4, 0.56, 0.72],
  bottom: [0.5, 0.65, 0.44, 0.5], shoes: [0.76, 0.87, 0.3, 0.2], bag: [0.2, 0.8, 0.28, 0.26], acc: [0.84, 0.56, 0.2, 0.2],
};
const Z = { bottom: 1, dress: 1, top: 2, mid: 3, outer: 3, bag: 4, shoes: 5, acc: 6 };
export function autoLayout(items) {
  const cats = items.map((i) => i.cat), layered = cats.includes('outer') || cats.includes('mid'), seen = {};
  return items.map((it) => {
    let [x, y, w, h] = SLOT[it.cat] || SLOT.acc;
    if (it.cat === 'top' && layered) { x = cats.includes('outer') && cats.includes('mid') ? 0.5 : cats.includes('outer') ? 0.68 : 0.32; w = 0.44; h = 0.38; if (cats.includes('outer') && cats.includes('mid')) { y = 0.3; w = 0.36; } }
    if (it.cat === 'dress' && layered) { x = 0.66; w = 0.5; }
    if (it.cat === 'bottom' && layered) y = 0.69;
    const n = seen[it.cat] = (seen[it.cat] || 0) + 1;
    if (n > 1) { x = Math.min(0.88, x + 0.1 * (n - 1)); y = Math.min(0.92, y - 0.12 * (n - 1)); }
    return { itemId: it.id, x, y, w, h, s: 1, r: 0, z: Z[it.cat] || 1 };
  }).sort((a, b) => a.z - b.z);
}
export async function renderLook(items, layout, { width = 900, bg = '#eef1ef', photo } = {}) {
  let H = Math.round((width * 4) / 3), im;
  if (photo) { im = await load(photo); H = Math.round((width * im.naturalHeight) / im.naturalWidth); }
  const c = canvas(width, H), x = c.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height);
  if (im) x.drawImage(im, 0, 0, c.width, c.height);
  for (const e of layout) {
    const it = items.find((i) => i.id === e.itemId); if (!it) continue;
    const g = await load(it.img), k = Math.min((e.w * width) / g.naturalWidth, (e.h * H) / g.naturalHeight) * e.s;
    x.save(); x.translate(e.x * width, e.y * H); x.rotate((e.r * Math.PI) / 180);
    x.drawImage(g, (-g.naturalWidth * k) / 2, (-g.naturalHeight * k) / 2, g.naturalWidth * k, g.naturalHeight * k); x.restore();
  }
  return toBlob(c, 'image/jpeg', 0.9);
}
