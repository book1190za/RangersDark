const CACHE_PREFIX = 'rangers-dark-pwa-';
const LEGACY_CACHE_PREFIX = 'ranger-epic-pwa-';
const CACHE_NAME = CACHE_PREFIX + 'v2';
const APP_ROOT = new URL('./', self.location.href);
const APP_ENTRY = new URL('./', self.location.href).href;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll([APP_ENTRY, new URL('manifest.webmanifest', APP_ROOT).href, new URL('pwa-icon.svg', APP_ROOT).href]);
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => (key.startsWith(CACHE_PREFIX) || key.startsWith(LEGACY_CACHE_PREFIX)) && key !== CACHE_NAME).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(new Request(request, { cache: 'no-store' }));
        if (response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(APP_ENTRY, response.clone());
        }
        return response;
      } catch {
        return (await caches.match(request)) || (await caches.match(APP_ENTRY));
      }
    })());
    return;
  }
  if (url.pathname.includes('/assets/')) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    })());
  }
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});
