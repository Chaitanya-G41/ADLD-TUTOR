// AdLD Tutor PWA Service Worker
// Caches key simulator and lesson assets for offline use.

const CACHE_NAME = 'adld-tutor-v1';
const PRECACHE_URLS = [
  '/',
  '/simulators/cpu',
  '/simulators/kmap',
  '/simulators/icbench',
  '/simulators/counters',
  '/simulators/cache',
  '/manifest.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(PRECACHE_URLS);
    })
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) return cachedResponse;

      return fetch(event.request).then((networkResponse) => {
        // Don't cache non-GET or non-200 responses
        if (!networkResponse || networkResponse.status !== 200 || networkResponse.type !== 'basic') {
          return networkResponse;
        }

        // Clone the response so we can cache it and stream it
        const responseToCache = networkResponse.clone();

        caches.open(CACHE_NAME).then((cache) => {
          cache.put(event.request, responseToCache).catch(() => {
            // Cache may fail in offline-only scenarios; ignore.
          });
        });

        return networkResponse;
      });
    })
  );
});

self.addEventListener('activate', (event) => {
  const currentCachename = CACHE_NAME;
  event.waitUntil(
    caches.keys().then((keyList) => {
      return Promise.all(keyList.map((key) => {
        if (key !== currentCachename) {
          return caches.delete(key);
        }
      }));
    })
  );
});
