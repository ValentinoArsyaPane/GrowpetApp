const C = 'growpet-v2';
const A = ['./', 'index.html', 'css/style.css', 'js/app.js', 'js/data.js', 'js/scanner.js', 'js/photos.js', 'data/plant_types.json', 'data/pest_guides.json', 'data/config.json', 'manifest.webmanifest', 'icons/icon.svg'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(A))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x))))));
// Network-first agar perubahan kode langsung terlihat; cache dipakai saat offline
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(C).then(c => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request)));
});
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(clients.openWindow('./')); });
