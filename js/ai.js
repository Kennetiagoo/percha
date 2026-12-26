// Servicios opcionales de IA. Las claves viven solo en este dispositivo.
import { S, setKv, dataUrlToBlob } from './store.js';
import { CATS, COLORS, OCCASIONS, PATTERNS, SEASONS } from './logic.js';
import { jpeg, resize, hasAlpha, cutout, trim, toBlob, colorsOf } from './image.js';

export const MODELS = { 'claude-opus-5-6': 'Opus 5.6 (mejor criterio)', 'claude-sonnet-5-6': 'Sonnet 5.6 (la mitad de precio)', 'claude-haiku-5-5': 'Haiku 5.5 (el más barato)' };
export const hasClaude = () => !!S.kv.keyClaude;
export const hasFal = () => !!S.kv.keyFal;
export const TRYON_PRICE = 0.075;
const b64 = (b) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(b); });

async function claude(content, schema, system) {
  if (!hasClaude()) throw new Error('Añade tu clave de Claude en Más → Ajustes');
  if (!navigator.onLine) throw new Error('Necesitas conexión para usar la IA');
  const { default: Anthropic } = await import('../vendor/anthropic.js');
  const client = new Anthropic({ apiKey: S.kv.keyClaude, dangerouslyAllowBrowser: true, timeout: 120000 });
  const model = MODELS[S.kv.model] ? S.kv.model : 'claude-opus-5-6';
  const req = { model, max_tokens: 16000, system, messages: [{ role: 'user', content }], output_config: { effort: 'low', format: { type: 'json_schema', schema } } };
  // Si el filtro de seguridad rechaza por error, otro modelo responde. Haiku no lo admite.
  if (model !== 'claude-haiku-5-5') Object.assign(req, { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });
  let r;
  try { r = await client.beta.messages.create(req); } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new Error('La clave de Claude no es válida');
    if (e instanceof Anthropic.RateLimitError) throw new Error('Claude está al límite de uso. Prueba en un minuto');
    if (e instanceof Anthropic.APIConnectionError) throw new Error('No se pudo conectar con Claude');
    if (e instanceof Anthropic.APIError) throw new Error(/credit balance/i.test(e.message) ? 'Tu cuenta de la API de Claude no tiene saldo' : `Claude respondió con un error (${e.status})`);
    throw e;
  }
  if (r.stop_reason !== 'end_turn') throw new Error('Claude no pudo responder esta vez. Inténtalo de nuevo');
  return JSON.parse(r.content.filter((b) => b.type === 'text').map((b) => b.text).join(''));
}
const obj = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const en = (a) => ({ type: 'string', enum: a });
const arr = (items) => ({ type: 'array', items });
const lvl = { type: 'integer', enum: [1, 2, 3, 4, 5] };

const imageBlock = async (blob) => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: (await b64(await jpeg(blob, 900))).split(',')[1] } });
export async function tagItem(item) {
  const t = await claude([
    await imageBlock(item.orig || item.img),
    { type: 'text', text: 'Describe la prenda principal de la foto para un armario digital.' },
  ], obj({
    name: { type: 'string', description: 'Nombre corto en español, 2 a 4 palabras, p. ej. "Camisa lino celeste"' },
    cat: en(Object.keys(CATS)), colors: { ...arr(en(Object.keys(COLORS))), description: 'De 1 a 3, el dominante primero' }, pattern: en(PATTERNS),
    warmth: { ...lvl, description: '1 muy fresca, 5 muy abrigada' }, formality: { ...lvl, description: '1 deporte, 5 formal' },
    look: { type: 'string', description: 'Descripción visual exacta en inglés para reproducirla: tipo, corte, largo, cuello, mangas, cierres, bolsillos, costuras, tejido, color, dibujo, textos y logos con su posición. Solo lo que se ve.' },
    seasons: arr(en(Object.keys(SEASONS))), occasions: arr(en(Object.keys(OCCASIONS))), rain: { type: 'boolean', description: 'Aguanta lluvia' },
  }), 'Clasificas ropa. Categorías: top = camiseta, camisa, blusa; mid = suéter, sudadera, cárdigan; outer = chaqueta, blazer, abrigo; bottom = pantalón, falda, short; dress = vestido o mono; shoes; bag; acc = cinturón, gorra, bufanda, joyas, gafas.');
  t.colors = [...new Set(t.colors)].slice(0, 3); if (!t.colors.length) delete t.colors;
  return t;
}

export async function stylist(request, items, ctx) {
  const ref = new Map(items.map((i, n) => ['p' + (n + 1), i]));
  const list = [...ref].map(([k, i]) => `${k}: ${i.name} | ${CATS[i.cat]} | ${(i.colors || []).join(', ')} | ${i.pattern || 'liso'} | abrigo ${i.warmth}/5 | formalidad ${i.formality}/5${i.rain ? ' | impermeable' : ''}`).join('\n');
  const r = await claude(`<armario>\n${list}\n</armario>\n<contexto>${ctx}</contexto>\n<peticion>${request}</peticion>\n\nPropón hasta 3 looks distintos usando solo prendas del armario.`, obj({
    message: { type: 'string', description: 'Respuesta breve en español, máximo 2 frases. Di con franqueza si falta algo en el armario.' },
    looks: arr(obj({ name: { type: 'string' }, items: arr({ type: 'string', description: 'Identificador, p. ej. p3' }), why: { type: 'string', description: 'Una frase' } })),
  }), 'Eres estilista personal: práctico, sincero y concreto. Cada look lleva arriba y abajo (o vestido), calzado si hay, y capas según el clima.');
  return { message: r.message, looks: r.looks.map((l) => ({ name: l.name, reasons: [l.why], itemIds: [...new Set(l.items.map((k) => ref.get(k)?.id).filter(Boolean))] })).filter((l) => l.itemIds.length > 1) };
}

// Claude compara el render con la foto: un modelo de imagen puede inventar detalles.
const checkRender = async (orig, render) => claude([
  { type: 'text', text: 'Foto original:' }, await imageBlock(orig), { type: 'text', text: 'Render:' }, await imageBlock(render),
  { type: 'text', text: '¿El render muestra la misma prenda, completa y sola?' },
], obj({ ok: { type: 'boolean' }, fix: { type: 'string', description: 'Si ok es false, qué corregir, en inglés y en una frase. Si es true, vacío.' } }),
'Verificas renders de ropa para un armario digital. Rechaza solo por diferencias claras: otro color, dibujo, logo, texto, corte o largo; partes cortadas o inventadas; restos de persona, percha o fondo; más de una prenda. Ignora arrugas, luz, sombras y ángulo.');

/* ---------- fal.ai ---------- */
async function fal(model, input, onStatus, signal) {
  if (!hasFal()) throw new Error('Añade tu clave de fal.ai en Más → Ajustes');
  if (!navigator.onLine) throw new Error('Necesitas conexión para usar la IA');
  const headers = { Authorization: `Key ${S.kv.keyFal}` };
  const call = async (url, o = {}) => {
    if (new URL(url).origin !== 'https://queue.fal.run') throw new Error('Respuesta inesperada de fal.ai'); // la clave solo va a fal
    let r; try { r = await fetch(url, { ...o, headers: { ...headers, ...o.headers }, signal }); } catch (e) { if (e.name === 'AbortError') throw e; throw new Error('No se pudo conectar con fal.ai'); }
    if (r.status === 401) throw new Error('La clave de fal.ai no es válida');
    if (r.status === 403) throw new Error('fal.ai rechazó la petición: revisa el saldo y los permisos de tu clave');
    if (r.status === 422) throw new Error('fal.ai no pudo usar esa foto. Prueba con otra más clara');
    if (!r.ok) throw new Error(`fal.ai respondió con un error (${r.status})`);
    return r.json();
  };
  const job = await call(`https://queue.fal.run/${model}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
  for (let n = 0; n < 150; n++) {
    await new Promise((r) => setTimeout(r, 1500));
    const s = await call(job.status_url);
    if (s.status === 'COMPLETED') return call(job.response_url);
    onStatus?.(s.status === 'IN_QUEUE' ? 'En cola' : 'Generando');
  }
  throw new Error('fal.ai tardó demasiado. Inténtalo más tarde');
}
const fetchImage = async (u) => { if (u.startsWith('data:')) return dataUrlToBlob(u); const r = await fetch(u); if (!r.ok) throw new Error('No se pudo descargar el resultado'); return r.blob(); };

export async function cutoutHD(orig) {
  const r = await fal('fal-ai/birefnet/v2', { image_url: await b64(orig), sync_mode: true, output_format: 'png' });
  return fetchImage(r.image.url);
}
const RENDER = 'google/nano-banana-3/edit';
const renderPrompt = (look, fix) => `Create a professional e-commerce product image of the main garment or accessory in the photo.
Show only that single item, complete and uncropped, front view, centered, laid out neatly and symmetrically as a ghost-mannequin or flat-lay catalog shot. For shoes, show the pair from the side at a slight angle.
Remove any person, hanger, hand, furniture, other clothing and background. Complete parts hidden by folds in the simplest way consistent with what is visible.
Keep it faithful: exact same color, fabric texture, pattern, logos, text, buttons, seams, cut and length. Do not add, restyle or improve anything. Smooth out wrinkles. Even, soft studio light, no cast shadow, transparent background.${look ? `\nThe item: ${look}` : ''}${fix ? `\nA previous attempt was wrong. Fix this: ${fix}` : ''}`;

/* Foto → render de catálogo con fondo transparente. Claude revisa y se reintenta una vez. */
export async function renderGarment(orig, look, onStep, signal) {
  const photo = await b64(await jpeg(orig, 1400));
  let fix = '';
  for (let n = 0; n < 2; n++) {
    onStep?.(n ? 'Corrigiendo el render' : 'Creando el render');
    const r = await fal(RENDER, { prompt: renderPrompt(look, fix), image_urls: [photo], aspect_ratio: '1:1', resolution: '1K', background: 'transparent', output_format: 'png', num_images: 1, sync_mode: true }, null, signal);
    if (!r.images?.[0]) throw new Error('El motor no devolvió ninguna imagen');
    const u = S.kv.renders || { n: 0, usd: 0 }; await setKv('renders', { n: u.n + 1, usd: u.usd + (Number(r.usage?.cost) || 0) }, true);
    let c = await resize(await fetchImage(r.images[0].url), 1000);
    if (!hasAlpha(c)) { const k = cutout(c, 8); c = k.ok ? k.canvas : await resize(await cutoutHD(await toBlob(c)), 1000); }
    const t = trim(c), img = await toBlob(t);
    if (!hasClaude()) return { img, colors: colorsOf(t), ok: true, checked: false };
    onStep?.('Claude revisa el resultado');
    let v; try { v = await checkRender(orig, img); } catch { return { img, colors: colorsOf(t), ok: true, checked: false }; }
    if (v.ok || n) return { img, colors: colorsOf(t), ok: v.ok, checked: true };
    fix = v.fix;
  }
}

/* Todo el proceso de una prenda. Devuelve los campos que cambian; nunca pierde la foto. */
export async function autoGarment(it, onStep, signal) {
  const out = {}, errors = [];
  if (hasClaude()) { onStep?.('Claude mira la prenda'); try { const { look, ...t } = await tagItem(it); Object.assign(out, t, { look }); } catch (e) { errors.push(e); } }
  if (hasFal()) {
    try {
      const r = await renderGarment(it.orig, out.look || it.look, onStep, signal);
      Object.assign(out, { render: r.img, cutImg: it.cutImg || it.img, cutBox: it.cutBox || it.box });
      if (r.ok) Object.assign(out, { img: r.img, box: null, kind: 'render' }); // si no es fiel, queda guardado pero no se usa
      else out.doubt = true;
      if (!out.colors) out.colors = r.colors;
    } catch (e) { if (e.name === 'AbortError') throw e; errors.push(e); }
  }
  delete out.todo;
  return { out, error: errors[0] };
}
const TRY = { top: 'tops', mid: 'tops', outer: 'tops', bottom: 'bottoms', dress: 'one-pieces' };
const ORDER = ['dress', 'bottom', 'top', 'mid', 'outer'];
export const tryable = (items) => items.filter((i) => TRY[i.cat]).sort((a, b) => ORDER.indexOf(a.cat) - ORDER.indexOf(b.cat));
export async function tryOn(photo, items, onStep, signal) {
  let cur = await jpeg(photo, 1296);
  const list = tryable(items);
  for (let n = 0; n < list.length; n++) {
    const it = list[n], say = (t) => onStep?.(`${it.name} (${n + 1} de ${list.length}): ${t.toLowerCase()}`);
    say('Enviando');
    const r = await fal('fal-ai/fashn/tryon/v1.6', { model_image: await b64(cur), garment_image: await b64(await jpeg(it.img, 1200)), category: TRY[it.cat], garment_photo_type: 'flat-lay', moderation_level: 'conservative', mode: 'balanced', output_format: 'jpeg', sync_mode: true }, say, signal);
    if (!r.images?.[0]) throw new Error('fal.ai no devolvió ninguna imagen');
    cur = await fetchImage(r.images[0].url);
  }
  return cur;
}
