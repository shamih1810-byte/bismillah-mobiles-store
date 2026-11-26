const cacheName = 'bismillah-offline-v1';
const offlinePath = '/offline.txt';
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.add(offlinePath)));
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.mode !== 'navigate' || url.origin !== self.location.origin || !['/', '/index.html', '/shop.html'].includes(url.pathname)) return;
  event.respondWith(fetch(event.request).catch(() => caches.match(offlinePath)));
});
