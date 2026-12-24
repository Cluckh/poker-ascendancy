// Спершу мережа, щоб нові роздачі з'являлись одразу; без інтернету працює збережена копія.
// Під час кожного випуску збільшуй номер: встановлений додаток тоді сам перезавантажиться.
const NAME = 'trainer-4';
const FILES = ['./', 'app.css', 'engine.js', 'spots.js', 'feel.js', 'sizing.js', 'app.js', 'sync.js', 'manifest.webmanifest', 'icon-180.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('trainer-') && n !== NAME).map(n => caches.delete(n)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const own = new URL(e.request.url).origin === location.origin;
  e.respondWith(fetch(e.request, own ? { cache: 'no-cache' } : {}).then(r => { if (r.ok || r.type === 'opaque') { const c = r.clone(); caches.open(NAME).then(x => x.put(e.request, c)).catch(() => {}); } return r; }).catch(() => caches.open(NAME).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || Response.error())));
});
