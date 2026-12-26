import { S, open, onChange } from './store.js';
import { h, icon, toast, guard } from './ui.js';
import { refresh } from './weather.js';
import { home } from './views/home.js';
import { closet } from './views/closet.js';
import { looks } from './views/looks.js';
import { plan } from './views/plan.js';
import { more } from './views/more.js';

const TABS = { hoy: ['Hoy', 'sun', home], armario: ['Armario', 'closet', closet], looks: ['Looks', 'looks', looks], plan: ['Plan', 'cal', plan], mas: ['Más', 'more', more] };
const main = document.getElementById('app'), nav = document.getElementById('nav');
let cur = '', queued = false;
const route = () => { const [t, sub] = location.hash.slice(1).split('/'); return [TABS[t] ? t : 'hoy', sub]; };
function render() {
  const [t, sub] = route(), y = t === cur ? scrollY : 0;
  main.replaceChildren(...[TABS[t][2](render, sub)].flat(4).filter(Boolean));
  if (t !== cur) { cur = t; [...nav.children].forEach((a) => (a.hash === '#' + t ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'))); }
  scrollTo(0, y);
  const th = S.kv.theme; if (th && th !== 'auto') document.documentElement.dataset.theme = th; else delete document.documentElement.dataset.theme;
}
async function start() {
  nav.append(...Object.entries(TABS).map(([k, [t, i]]) => h('a', { href: '#' + k }, icon(i, 24), h('span', {}, t))));
  try { await open(); } catch (e) { console.error(e); main.replaceChildren(h('div', { class: 'empty' }, h('h3', {}, 'No se puede guardar aquí'), h('p', {}, 'Percha necesita almacenamiento local. Sal de la navegación privada y vuelve a abrirla.'))); return; }
  onChange(() => { if (queued) return; queued = true; queueMicrotask(() => { queued = false; render(); }); });
  addEventListener('hashchange', render); render();
  const wx = () => refresh().catch((e) => console.warn('Clima:', e.message)); wx();
  let day = new Date().toDateString();
  document.addEventListener('visibilitychange', () => { if (document.hidden) return; wx(); if (new Date().toDateString() !== day) { day = new Date().toDateString(); render(); } });
  navigator.storage?.persist?.();
  if ('serviceWorker' in navigator) {
    const had = !!navigator.serviceWorker.controller; navigator.serviceWorker.register('sw.js').catch((e) => console.warn(e));
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) toast('Percha se actualizó. Ciérrala y ábrela para ver los cambios'); });
  }
}
guard(start)();
