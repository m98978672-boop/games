/* MiniForge — лёгкий Service Worker для мгновенного старта и офлайн-витрины. */
const CACHE_NAME = 'miniforge-v2';
// Кэш той самой витрины (archive/full-games-2026-12-10) в этот CACHE_NAME не попадает:
// префикс другой, а activate чистит всё, кроме PRESERVED_CACHES.
// Кэш живой Квени нельзя сносить: там её модель на ~400 МБ.
const PRESERVED_CACHES = new Set([CACHE_NAME, 'transformers-cache', 'most-shell-v2']);
const PRECACHE = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './games.json',
  './manifest.webmanifest',
  './favicon.svg',
  './presence.js',
  './ratmes/src/engine/cloud-hub.mjs',
  './studio/index.html',
  './studio/studio.css',
  './studio/studio.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE).catch((err) => err))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => !PRESERVED_CACHES.has(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes('/ratmes/') || url.pathname.includes('/kvenya/')) return;

  const isHtmlDoc =
    req.mode === 'navigate' ||
    url.pathname.endsWith('/index.html') ||
    url.pathname.endsWith('/');

  // Network-First для HTML — свежие версии подтягиваются с первого открытия
  if (isHtmlDoc) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy).catch((err) => err));
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  // Stale-While-Revalidate для статических ресурсов витрины
  event.respondWith(
    caches.open(CACHE_NAME).then((cache) =>
      cache.match(req).then((cached) => {
        const fetched = fetch(req)
          .then((res) => {
            if (res && res.ok && res.type === 'basic') {
              cache.put(req, res.clone()).catch((err) => err);
            }
            return res;
          })
          .catch(() => cached);
        return cached || fetched;
      })
    )
  );
});
