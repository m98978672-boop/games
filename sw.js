/* MiniForge shell cache. Keep unrelated application/model caches untouched. */
const CACHE_NAME = 'miniforge-shell-v3';
const PRECACHE = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './games.json',
  './manifest.webmanifest',
  './favicon.svg',
  './presence.js',
  './i18n.js',
  './ratmes/src/engine/cloud-hub.mjs',
  './studio/index.html',
  './studio/studio.css',
  './studio/studio.js',
  './worlds/index.html',
  './worlds/worlds.css',
  './worlds/worlds.js',
  './ai-modeller/vendor/three.module.js',
  './assets/covers/miniforge-worlds.svg',
  './shared/telegram-webapp.js',
  './site/site.css',
  './site/games-data.js',
  './site/game-antivirus.js',
  './site/portal.js',
  './site/games-tabs.js',
  './site/user-games.js',
  './site/community-games.js',
  './site/telegram-auth.js',
  './site/community-games.json',
  './site/site.webmanifest',
  './site/assets/icon.svg',
  './opensearch.xml',
];
const CACHEABLE_PATHS = new Set(PRECACHE.map(path => new URL(path, self.registration.scope).pathname));

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(PRECACHE).catch(() => Promise.all(PRECACHE.map(path => cache.add(path).catch(() => {})))) )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key.startsWith('miniforge-shell-') && key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.includes('/ratmes/') || url.pathname.includes('/news/')) return;

  const isHtml = request.mode === 'navigate' || url.pathname.endsWith('/index.html') || url.pathname.endsWith('/');
  if (isHtml) {
    event.respondWith(fetch(request).then(response => {
      if (response.ok && response.type === 'basic') caches.open(CACHE_NAME).then(cache => cache.put(request, response.clone()).catch(() => {}));
      return response;
    }).catch(() => caches.match(request)));
    return;
  }

  if (!CACHEABLE_PATHS.has(url.pathname)) return;
  event.respondWith(caches.open(CACHE_NAME).then(cache => cache.match(request).then(cached => {
    const update = fetch(request).then(response => {
      if (response.ok && response.type === 'basic') cache.put(request, response.clone()).catch(() => {});
      return response;
    }).catch(() => cached);
    return cached || update;
  })));
});
