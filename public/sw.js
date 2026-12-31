const CACHE_NAME = 'synapse-cache-v7';
const ASSETS = [
  '/offline.html', '/css/style.css?v=2.6', '/js/theme.js',
  '/css/papers.css?v=1', '/js/catalog.js?v=2', '/js/main.js?v=13', '/js/ai-explain.js?v=2'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.add('/offline.html');
    await Promise.allSettled(ASSETS.slice(1).map(path => cache.add(path)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('synapse-cache-') && key !== CACHE_NAME)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).catch(async () =>
      (await caches.match('/offline.html')) || Response.error()));
  } else if (ASSETS.includes(url.pathname + url.search)) {
    event.respondWith(fetch(req).catch(async () =>
      (await caches.match(req)) || Response.error()));
  }
});
