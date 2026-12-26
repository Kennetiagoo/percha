// Prendas dibujadas para probar la app sin fotos.
import { putMany, uid } from './store.js';
import { canvas, toBlob, trim } from './image.js';
import { COLORS } from './logic.js';
import { defaults } from './views/item.js';
const A = {
  tee: 'M35 20 L20 28 L8 52 L24 60 L28 52 L28 118 L92 118 L92 52 L96 60 L112 52 L100 28 L85 20 Q60 38 35 20Z',
  shirt: 'M42 14 L20 26 L6 92 L20 96 L30 56 L28 122 L92 122 L90 56 L100 96 L114 92 L100 26 L78 14 L60 30Z',
  jacket: 'M42 12 L18 24 L4 96 L22 100 L28 62 L24 128 L58 128 L58 42 L62 42 L62 128 L96 128 L92 62 L98 100 L116 96 L102 24 L78 12 L60 38Z',
  pants: 'M34 8 L86 8 L94 136 L68 136 L60 44 L52 136 L26 136Z', shorts: 'M30 8 L90 8 L100 66 L64 70 L60 38 L56 70 L20 66Z', skirt: 'M38 8 L82 8 L106 88 Q60 100 14 88Z',
  dress: 'M42 8 L46 34 L38 56 L16 134 Q60 146 104 134 L82 56 L74 34 L78 8 L68 8 Q60 26 52 8Z', shoe: 'M8 40 Q22 44 34 26 L50 30 Q64 52 100 54 Q112 58 110 72 L8 72Z M8 76 L110 76 L108 82 L10 82Z',
  bag: 'M38 46 Q38 14 60 14 Q82 14 82 46 L74 46 Q74 24 60 24 Q46 24 46 46Z M16 46 L104 46 L98 116 L22 116Z', scarf: 'M44 6 L70 6 L74 84 L78 132 L56 132 L52 84Z',
};
const D = [['Camiseta blanca', 'top', 'tee', 'blanco', { warmth: 1 }], ['Camiseta negra', 'top', 'tee', 'negro', { warmth: 1 }], ['Camisa celeste', 'top', 'shirt', 'celeste', { formality: 4 }], ['Camisa oliva', 'top', 'shirt', 'oliva', { formality: 3 }], ['Suéter gris', 'mid', 'shirt', 'gris'], ['Cárdigan mostaza', 'mid', 'jacket', 'mostaza', { warmth: 3 }],
  ['Blazer marino', 'outer', 'jacket', 'marino', { warmth: 3, formality: 4 }], ['Impermeable', 'outer', 'jacket', 'verde', { warmth: 3, rain: true, formality: 2 }], ['Jean', 'bottom', 'pants', 'denim'], ['Pantalón gris', 'bottom', 'pants', 'gris oscuro', { formality: 4 }], ['Pantalón camel', 'bottom', 'pants', 'camel', { formality: 3 }], ['Short beige', 'bottom', 'shorts', 'beige', { warmth: 1 }],
  ['Vestido burdeos', 'dress', 'dress', 'burdeos', { formality: 4 }], ['Tenis blancos', 'shoes', 'shoe', 'blanco'], ['Botas marrones', 'shoes', 'shoe', 'marron', { warmth: 4, rain: true, formality: 3 }], ['Bolso negro', 'bag', 'bag', 'negro', { formality: 3 }], ['Bufanda roja', 'acc', 'scarf', 'rojo', { warmth: 4, seasons: ['invierno'] }]];
export async function loadDemo() {
  const out = [];
  for (const [name, cat, shape, color, o] of D) {
    const c = canvas(360, 440), x = c.getContext('2d'); x.scale(3, 3); const p = new Path2D(A[shape]);
    x.fillStyle = COLORS[color][0]; x.fill(p); x.strokeStyle = 'rgba(0,0,0,.28)'; x.lineWidth = 0.9; x.lineJoin = 'round'; x.stroke(p);
    const t = trim(c), img = await toBlob(t);
    out.push({ id: uid(), name, cat, colors: [color], pattern: 'liso', seasons: [], occasions: [], status: 'ok', rain: false, fav: false, price: '', createdAt: Date.now() + out.length, demo: true, ...defaults(cat), ...o, img, orig: img, box: [0, 0, t.width, t.height] });
  }
  await putMany('items', out);
}
