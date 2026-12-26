import { h, btn, chips, field, toast, confirmSheet, pickFiles, share, sheet, img, guard } from '../ui.js';
import { S, setKv, exportBackup, importBackup, wipe, deleteItem } from '../store.js';
import { stats, CATS, COLORS, iso, daysBetween } from '../logic.js';
import { MODELS } from '../ai.js';
import { money, swatch } from './shared.js';
import { openItem } from './item.js';
import { placeSheet } from './home.js';

const st = { tab: 'datos', space: '' };
export function more(render, sub) {
  if (sub === 'ajustes') { st.tab = 'ajustes'; history.replaceState(null, '', '#mas'); }
  return [h('header', { class: 'top' }, h('h1', {}, 'Más')), chips({ datos: 'Estadísticas', ajustes: 'Ajustes' }, st.tab, (k) => { st.tab = k; render(); }), st.tab === 'datos' ? data() : settings(render)];
}
const bars = (rows, label, color) => { const max = rows[0]?.[1] || 1; return h('div', { class: 'bars' }, rows.map(([k, n]) => h('div', { class: 'bar' }, h('span', {}, label(k)), h('i', {}, h('b', { css: `width:${(n / max) * 100}%;${color ? `background:${color(k)}` : ''}` })), h('em', {}, n)))); };
const rank = (rows, val) => h('div', { class: 'rank' }, rows.map((r) => h('button', { type: 'button', onclick: () => openItem(r.item.id) }, img(r.item.img), h('span', {}, r.item.name), h('em', {}, val(r)))));
function data() {
  const s = stats(S.items, S.wears); if (!s.total) return h('p', { class: 'muted' }, 'Cuando añadas ropa verás aquí qué usas y qué no.');
  const tile = (v, t) => h('div', { class: 'tile' }, h('b', {}, v), h('span', {}, t));
  return [h('div', { class: 'tiles' }, tile(s.total, 'prendas'), tile(`${s.usedPct}%`, 'usadas en 90 días'), tile(s.daysLogged, 'días anotados'), s.value > 0 && tile(money(s.value), 'valor del armario')),
    s.top.length > 0 && [h('h3', {}, 'Las que más usas'), rank(s.top, (r) => `${r.count} ${r.count === 1 ? 'uso' : 'usos'}`)],
    s.idle.length > 0 && [h('h3', {}, 'Más de 90 días sin usar'), h('p', { class: 'muted' }, 'Combínalas esta semana, véndelas o dónalas.'), rank(s.idle.slice(0, 8), (r) => (r.last ? `${daysBetween(r.last, iso())} días` : 'nunca'))],
    s.bestCpw.length > 0 && [h('h3', {}, 'Mejor costo por uso'), rank(s.bestCpw, (r) => money(r.cpw))], s.worstCpw.length > 0 && [h('h3', {}, 'Por amortizar'), rank(s.worstCpw, (r) => money(r.cpw))],
    h('h3', {}, 'Por tipo'), bars(s.byCat, (k) => CATS[k]), h('h3', {}, 'Por color'), bars(s.byColor, (k) => [swatch(k), k])];
}
function settings(render) {
  if (!st.space) { st.space = '…'; navigator.storage?.estimate?.().then(async (e) => { const p = await navigator.storage.persisted?.(); st.space = `${(e.usage / 1048576).toFixed(0)} MB usados${p ? ', almacenamiento protegido' : ''}`; render(); }).catch(() => {}); }
  const key = (id, name, ph) => { const i = h('input', { type: 'password', autocomplete: 'off', autocapitalize: 'off', spellcheck: false, placeholder: S.kv[id] ? 'Clave guardada' : ph }); return [field(name, i), h('div', { class: 'row' }, btn('Guardar clave', async () => { const v = i.value.trim(); if (!v) throw new Error('Pega la clave primero'); await setKv(id, v); toast('Clave guardada en este dispositivo'); }), S.kv[id] && btn('Quitar', async () => { await setKv(id, ''); toast('Clave quitada'); }, 'ghost'))]; };
  const demo = S.items.filter((i) => i.demo);
  return [
    h('section', { class: 'panel' }, h('h3', {}, 'Copia de seguridad'), h('p', {}, 'Todo vive solo en este dispositivo. Si borras la app o los datos de Safari, se pierde. Guarda una copia en Archivos o iCloud.'),
      h('div', { class: 'row wrap' }, btn('Exportar', async () => { toast('Preparando la copia…'); st.blob = await exportBackup(); render(); // iOS exige un toque nuevo para compartir
      }, 'primary'), btn('Importar', async () => { const [f] = await pickFiles({ accept: '.json,application/json' }); if (!f) return; if (S.items.length && !(await confirmSheet('Importar copia', 'Se suma a lo que tienes. Las prendas repetidas se reemplazan por las de la copia.', 'Importar'))) return; const n = await importBackup(f); toast(`${n} registros importados`); })),
      st.blob && btn(`Guardar archivo (${(st.blob.size / 1048576).toFixed(1)} MB)`, async () => { if (await share(st.blob, `percha-${iso()}.json`, 'Copia de Percha')) { st.blob = null; await setKv('lastBackup', Date.now()); toast('Copia guardada'); } }, 'primary', 'share'),
      h('p', { class: 'muted' }, S.kv.lastBackup ? `Última: ${new Date(S.kv.lastBackup).toLocaleDateString('es')}. ${st.space}` : st.space)),
    h('section', { class: 'panel' }, h('h3', {}, 'Clima'), h('p', {}, S.kv.place ? S.kv.place.name : 'Sin ciudad'), btn(S.kv.place ? 'Cambiar ciudad' : 'Poner ciudad', () => placeSheet())),
    h('section', { class: 'panel' }, h('h3', {}, 'Claude'), h('p', {}, 'Mira cada foto, rellena la ficha, revisa que el render sea fiel y propone looks. No genera imágenes: de eso se encarga fal.ai. Se paga por uso con tu cuenta de la API, aparte de claude.ai.'),
      key('keyClaude', 'Clave de la API de Claude', 'sk-ant-…'), S.kv.keyClaude && [field('Modelo', h('select', { onchange: (e) => setKv('model', e.target.value) }, Object.entries(MODELS).map(([k, v]) => h('option', { value: k, selected: (S.kv.model || 'claude-opus-5-6') === k }, v)))), ], h('a', { href: 'https://platform.claude.com/settings/keys', target: '_blank', rel: 'noopener noreferrer' }, 'Crear una clave de Claude')),
    h('section', { class: 'panel' }, h('h3', {}, 'fal.ai'), h('p', {}, 'Aísla la prenda y crea su render (Nano Banana 3), y hace el probador (FASHN, unos US$0.075 por prenda). También se paga por uso.'), key('keyFal', 'Clave de fal.ai', 'xxxx:xxxx'), S.kv.renders && h('p', { class: 'muted' }, `Renders creados aquí: ${S.kv.renders.n}, unos US$${S.kv.renders.usd.toFixed(2)} a precio de lista.`), h('a', { href: 'https://fal.ai/dashboard/keys', target: '_blank', rel: 'noopener noreferrer' }, 'Crear una clave de fal.ai')),
    (S.kv.keyFal || S.kv.keyClaude) && h('label', { class: 'switch panel' }, h('span', {}, 'Procesar con IA al añadir fotos'), h('input', { type: 'checkbox', checked: S.kv.autoTag !== false, onchange: (e) => setKv('autoTag', e.target.checked) })),
    h('p', { class: 'muted' }, 'Pon un límite de gasto en ambas cuentas. Las claves se guardan sin cifrar en este dispositivo y no se incluyen en las copias.'),
    h('section', { class: 'panel' }, h('h3', {}, 'Preferencias'), h('h4', {}, 'Tema'), chips({ auto: 'Automático', light: 'Claro', dark: 'Oscuro' }, S.kv.theme || 'auto', (k) => setKv('theme', k)), field('Símbolo de moneda', h('input', { type: 'text', maxLength: 4, value: S.kv.currency || '$', onchange: (e) => setKv('currency', e.target.value.trim() || '$') })),
      S.kv.feedback && Object.keys(S.kv.feedback).length > 0 && btn('Olvidar mis gustos aprendidos', async () => { await setKv('feedback', {}); toast('Listo'); }, 'ghost')),
    demo.length > 0 && btn('Quitar prendas de ejemplo', async () => { for (const i of demo) await deleteItem(i.id); toast('Ejemplos eliminados'); }),
    btn('Borrar todos los datos', async () => { if (await confirmSheet('Borrar todo', 'Se eliminan prendas, looks, fotos, claves y calendario de este dispositivo. No se puede deshacer.', 'Borrar todo', true)) { await wipe(); st.blob = null; toast('Datos borrados'); } }, 'danger ghost', 'trash'),
  ];
}
