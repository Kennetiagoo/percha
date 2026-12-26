// Generado en parte por tools/stamp.mjs: ejecútalo tras cambiar archivos.
const VERSION = '62745bf719';
const FILES = ["./","css/app.css","icons/icon-180.png","icons/icon-192.png","icons/icon-512.png","index.html","js/ai.js","js/demo.js","js/image.js","js/logic.js","js/main.js","js/store.js","js/ui.js","js/views/closet.js","js/views/editor.js","js/views/home.js","js/views/item.js","js/views/looks.js","js/views/more.js","js/views/plan.js","js/views/shared.js","js/views/tryon.js","js/weather.js","manifest.webmanifest","vendor/anthropic.js"];
self.addEventListener('install', (e) => e.waitUntil(caches.open('percha-' + VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('percha-') && n !== 'percha-' + VERSION).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open('percha-' + VERSION).then(async (c) => (await c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })) || fetch(e.request)));
});
