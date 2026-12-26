import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/logic.js';

const mk = (id, cat, o = {}) => ({ id, name: id, cat, colors: ['negro'], pattern: 'liso', warmth: 2, formality: 2, status: 'ok', seasons: [], occasions: [], ...o });
const closet = [
  mk('tee', 'top', { colors: ['blanco'], warmth: 1 }), mk('camisa', 'top', { colors: ['celeste'], formality: 4 }), mk('polo', 'top', { colors: ['verde'], formality: 3 }),
  mk('jean', 'bottom', { colors: ['denim'], warmth: 3 }), mk('pantalon', 'bottom', { colors: ['gris oscuro'], formality: 4, warmth: 3 }), mk('short', 'bottom', { colors: ['beige'], warmth: 1 }),
  mk('sueter', 'mid', { colors: ['gris'], warmth: 4 }), mk('parka', 'outer', { colors: ['oliva'], warmth: 5, rain: true }), mk('blazer', 'outer', { colors: ['marino'], warmth: 2, formality: 4 }),
  mk('tenis', 'shoes', { colors: ['blanco'] }), mk('botas', 'shoes', { colors: ['marron'], warmth: 4, rain: true, formality: 3 }), mk('vestido', 'dress', { colors: ['rojo'], warmth: 1, formality: 4 }),
];
const byId = (id) => closet.find((i) => i.id === id);
const opt = { date: '2026-12-26', rng: () => 0.5 };

test('cada look tiene base completa, un calzado y sin repetidos', () => {
  for (const temp of [-5, 5, 15, 22, 32]) for (const occasion of Object.keys(L.OCCASIONS)) {
    const looks = L.generate(closet, [], { ...opt, temp, occasion });
    assert.ok(looks.length);
    for (const l of looks) {
      const c = l.itemIds.map((i) => byId(i).cat);
      assert.equal(new Set(l.itemIds).size, l.itemIds.length);
      assert.ok(c.includes('dress') !== (c.includes('top') && c.includes('bottom')));
      assert.equal(c.filter((x) => x === 'shoes').length, 1);
      assert.ok(l.score >= 0 && l.score <= 100);
    }
  }
});
test('el frío suma capas y el calor las quita', () => {
  const cold = L.generate(closet, [], { ...opt, temp: 3, limit: 1 })[0].itemIds;
  const hot = L.generate(closet, [], { ...opt, temp: 32, limit: 1 })[0].itemIds;
  assert.ok(cold.includes('parka') && cold.includes('sueter'));
  assert.ok(!hot.some((i) => ['parka', 'sueter', 'blazer'].includes(i)));
});
test('con lluvia elige prendas impermeables', () => {
  const l = L.generate(closet, [], { ...opt, temp: 10, rain: true, limit: 1 })[0].itemIds;
  assert.ok(l.includes('parka') && l.includes('botas'));
});
test('respeta prendas fijadas y excluye lavado, prestadas y deseos', () => {
  for (const id of ['short', 'vestido', 'parka', 'botas'])
    assert.ok(L.generate(closet, [], { ...opt, temp: 25, locked: [id] }).every((l) => l.itemIds.includes(id)));
  const off = closet.map((i) => (i.id === 'tee' ? { ...i, status: 'lavar' } : i.id === 'polo' ? { ...i, status: 'prestada' } : i.id === 'vestido' ? { ...i, wish: true } : i));
  assert.ok(L.generate(off, [], { ...opt, temp: 25 }).every((l) => l.itemIds.includes('camisa')));
});
test('evita lo usado ayer', () => {
  const w = [{ date: '2026-12-25', status: 'worn', itemIds: ['tee', 'jean'], ts: 1 }];
  assert.ok(!L.generate(closet, w, { ...opt, temp: 24, limit: 1 })[0].itemIds.includes('tee'));
});
test('armario incompleto no falla', () => {
  assert.deepEqual(L.generate([], [], opt), []);
  assert.deepEqual(L.generate([byId('tee')], [], opt), []);
  assert.equal(L.generate([byId('tee'), byId('jean')], [], opt).length, 1);
});
test('lavado se deduce de los usos', () => {
  const it = { ...byId('tee'), washEvery: 2, lastWash: 5 };
  const w = (ts) => ({ date: '2026-12-20', status: 'worn', itemIds: ['tee'], ts });
  assert.equal(L.needsWash(it, L.wornIndex([w(1), w(6)])), false);
  assert.equal(L.needsWash(it, L.wornIndex([w(6), w(7)])), true);
});
test('maleta reutiliza pantalón y calzado', () => {
  const days = [0, 1, 2].map((n) => ({ date: L.addDays('2026-12-26', n), temp: 20 }));
  const p = L.packTrip(closet, [], days, opt);
  assert.ok(p.plan.every((d) => d.itemIds.length));
  const total = p.plan.reduce((n, d) => n + d.itemIds.length, 0);
  assert.ok(p.itemIds.length < total);
});
test('colores, fechas y estadísticas', () => {
  assert.equal(L.nearestColor(20, 20, 22), 'negro');
  assert.equal(L.nearestColor(250, 250, 250), 'blanco');
  assert.equal(L.nearestColor(200, 40, 40), 'rojo');
  assert.equal(L.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(L.daysBetween('2026-03-01', '2026-04-01'), 31);
  const s = L.stats([{ ...byId('tee'), price: 20, createdAt: 0 }], [{ date: '2026-12-25', status: 'worn', itemIds: ['tee'] }, { date: '2026-12-24', status: 'worn', itemIds: ['tee'] }], '2026-12-26');
  assert.equal(s.bestCpw[0].cpw, 10); assert.equal(s.usedPct, 100); assert.equal(s.idle.length, 0);
});
test('rápido con 200 prendas', () => {
  const cats = ['top', 'bottom', 'mid', 'outer', 'shoes', 'acc', 'bag', 'dress'];
  const many = Array.from({ length: 200 }, (_, i) => mk('x' + i, cats[i % 8], { colors: [Object.keys(L.COLORS)[i % 24]] }));
  const t = performance.now(); L.generate(many, [], opt);
  assert.ok(performance.now() - t < 800);
});
test('no propone bufanda con calor', () => {
  const c = [...closet, mk('bufanda', 'acc', { warmth: 4, colors: ['gris'] })];
  assert.ok(L.generate(c, [], { ...opt, temp: 24 }).every((l) => !l.itemIds.includes('bufanda')));
  assert.ok(L.generate(c, [], { ...opt, temp: 2 }).some((l) => l.itemIds.includes('bufanda')));
});
test('una semana planeada varía aunque un look guste mucho', () => {
  const c = [...closet, mk('negra', 'top', { warmth: 1 }), mk('gris', 'top', { colors: ['gris'] })], wears = [], feedback = {};
  const first = L.generate(c, [], { ...opt, temp: 20, limit: 1 })[0].itemIds;
  for (const a of first) for (const b of first) if (a < b) feedback[L.pairKey(a, b)] = 2;
  for (let i = 0; i < 7; i++) {
    const date = L.addDays('2026-12-26', i);
    wears.push({ date, status: 'worn', ts: 0, itemIds: L.generate(c, wears, { ...opt, date, temp: 20, feedback, limit: 1 })[0].itemIds });
  }
  const tops = wears.map((w) => w.itemIds[0]);
  assert.ok(new Set(tops).size >= 4, tops.join());
  tops.slice(1).forEach((t, i) => assert.notEqual(t, tops[i]));
});
