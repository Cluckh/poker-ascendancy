// Спершу мережа, щоб нові роздачі з'являлись одразу; без інтернету працює збережена копія.
const NAME = 'trainer-1';
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(NAME).then(c => c.addAll(['./', 'app.css', 'engine.js', 'spots.js', 'app.js', 'manifest.webmanifest', 'icon-180.png']))); });
self.addEventListener('activate', e => e.waitUntil(clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(NAME).then(x => x.put(e.request, c)).catch(() => {}); return r; }).catch(() => caches.open(NAME).then(c => c.match(e.request, { ignoreSearch: true }))));
});
