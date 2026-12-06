/* «Антиблок» — service worker: страница как приложение.
   Зачем это нужно именно здесь: если GitHub Pages окажется заблокирован
   или недоступен, установленное приложение всё равно откроется — из кэша —
   и покажет все инструкции, резервные списки прокси и встроенные способы
   обхода. Живые данные (proxies.json, status.json) всегда тянутся с сети,
   а при её отсутствии отдаётся последний удачный снимок. */

'use strict';

var VERSION = 'antiblock-v19';

// Оболочка приложения: всё, что нужно для полностью автономной работы.
var SHELL = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './services.js',
  './opener.js',
  './player.js',
  './crypto.js',
  './vendor/qrcode.js',
  './vendor/hls.min.js',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png'
];

// Данные: сеть важнее кэша, но без сети — последний снимок.
var DATA = ['proxies.json', 'status.json', 'instances.json'];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(VERSION).then(function (cache) {
      // Каждый файл отдельно: один недоступный файл не должен
      // мешать остальным упасть в кэш.
      return Promise.all(SHELL.map(function (url) {
        return cache.add(url).catch(function () { /* файл недоступен — пропускаем */ });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key !== VERSION) return caches.delete(key);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('message', function (event) {
  if (event.data && event.data.type === 'antiblock-skip-waiting') {
    self.skipWaiting();
  }
});

// Периодическая фоновая синхронизация (установленное приложение на Chromium):
// свежие прокси, статус и инстансы попадают в кэш, даже когда приложение закрыто.
self.addEventListener('periodicsync', function (event) {
  if (event.tag !== 'antiblock-data') return;
  event.waitUntil(
    caches.open(VERSION).then(function (cache) {
      return Promise.all(DATA.map(function (name) {
        return fetch(name, { cache: 'no-store' }).then(function (res) {
          if (res && res.ok) return cache.put(name, res);
        }).catch(function () { /* сети нет — останется прошлый снимок */ });
      }));
    })
  );
});

function isData(url) {
  return DATA.some(function (name) { return url.indexOf(name) !== -1; });
}

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;

  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // чужие запросы не трогаем

  // Живые данные: сеть → при неудаче кэш. В кэш кладём по адресу без
  // метки свежести (?ts=…), чтобы записи не накапливались и офлайн-ответ
  // находился для любого варианта запроса.
  if (isData(req.url)) {
    var plain = url.origin + url.pathname;
    event.respondWith(
      fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(VERSION).then(function (cache) { cache.put(plain, copy); }).catch(function () {});
        }
        return res;
      }).catch(function () {
        return caches.match(plain).then(function (cached) {
          return cached || Response.error();
        });
      })
    );
    return;
  }

  // Переходы по ссылкам (offline-открытие): сеть → кэшированная оболочка.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(function () {
        return caches.match('./index.html').then(function (cached) {
          return cached || Response.error();
        });
      })
    );
    return;
  }

  // Статика оболочки: кэш первым, в фоне обновляем (stale-while-revalidate).
  event.respondWith(
    caches.match(req).then(function (cached) {
      var network = fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(VERSION).then(function (cache) { cache.put(req, copy); }).catch(function () {});
        }
        return res;
      }).catch(function () { return cached; });
      return cached || network;
    })
  );
});