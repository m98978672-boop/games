/* Шифрование данных страницы «покою» (WebCrypto AES-GCM-256).
   Что шифруем: настройки, свои сервисы, введённые пользователем MTProto-ссылки,
   кэш инстансов и автопрокси — всё, что страница хранит в localStorage.
   Ключ: AES-GCM 256 бит, НЕИЗВЛЕКАЕМЫЙ (extractable=false), лежит в IndexedDB
   только этого браузера; наружу не экспортируется и никуда не отправляется.
   Формат в localStorage: 'enc:v1:' + base64(iv || ciphertext).
   Честная граница: это защита данных, сохранённых на устройстве (случайный
   взгляд в localStorage, бэкапы профиля, общие ПК). От чужого скрипта на
   этом же origin и от кого-то с доступом к разблокированному браузеру
   шифрование на диске не спасает — для этого существует раздел «Свой VPN».
   Если браузера с WebCrypto/IndexedDB нет (приватный режим, старый браузер,
   тестовая среда) — доступный флаг остаётся false и страница продолжает
   работать как раньше (данные открытым текстом, но только на устройстве). */
(function () {
  'use strict';
  var PREFIX = 'enc:v1:';
  var DB_NAME = 'antiblock-crypto';
  var DB_VERSION = 1;
  var STORE = 'keys';
  var KEY_ID = 'device';

  var key = null;
  var available = false;
  var initPromise = null;

  function toB64(bytes) {
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }
  function fromB64(str) {
    var bin = atob(str);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function idbOpen() {
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) { resolve(null); return; }
      var req;
      try { req = window.indexedDB.open(DB_NAME, DB_VERSION); } catch (err) { resolve(null); return; }
      req.onupgradeneeded = function () {
        try { req.result.createObjectStore(STORE); } catch (err) { /* уже есть */ }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { resolve(null); };
      req.onblocked = function () { resolve(null); };
    });
  }
  function idbGetKey(db) {
    return new Promise(function (resolve) {
      if (!db) { resolve(null); return; }
      try {
        var tx = db.transaction(STORE, 'readonly');
        var req = tx.objectStore(STORE).get(KEY_ID);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { resolve(null); };
      } catch (err) { resolve(null); }
    });
  }
  function idbPutKey(db, cryptoKey) {
    return new Promise(function (resolve) {
      if (!db) { resolve(false); return; }
      try {
        var tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).put(cryptoKey, KEY_ID);
        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { resolve(false); };
        tx.onabort = function () { resolve(false); };
      } catch (err) { resolve(false); }
    });
  }

  function init() {
    if (initPromise) return initPromise;
    initPromise = (async function () {
      try {
        if (!window.crypto || !window.crypto.subtle || !window.indexedDB) return false;
        var db = await idbOpen();
        if (!db) return false;
        var existing = await idbGetKey(db);
        if (existing && existing.algorithm && existing.algorithm.name === 'AES-GCM') {
          key = existing;
        } else {
          key = await window.crypto.subtle.generateKey(
            { name: 'AES-GCM', length: 256 },
            false, // неизвлекаемый — ключ не покидает браузер даже как байты
            ['encrypt', 'decrypt']
          );
          var put = await idbPutKey(db, key);
          if (!put) { key = null; return false; }
        }
        available = true;
        return true;
      } catch (err) {
        available = false;
        key = null;
        return false;
      }
    })();
    return initPromise;
  }

  function isEncrypted(stored) {
    return typeof stored === 'string' && stored.indexOf(PREFIX) === 0;
  }

  async function encryptText(str) {
    if (!available || !key) return str; // честный фолбэк: как было раньше
    var iv = window.crypto.getRandomValues(new Uint8Array(12));
    var ct = await window.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: iv },
      key,
      new TextEncoder().encode(str)
    );
    var merged = new Uint8Array(iv.length + ct.byteLength);
    merged.set(iv, 0);
    merged.set(new Uint8Array(ct), iv.length);
    return PREFIX + toB64(merged);
  }

  async function decryptText(stored) {
    if (!available || !key || !isEncrypted(stored)) return stored;
    var raw = fromB64(stored.slice(PREFIX.length));
    var iv = raw.slice(0, 12);
    var ct = raw.slice(12);
    var plain = await window.crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv }, key, ct);
    return new TextDecoder().decode(plain);
  }

  window.SecureStore = {
    init: init,
    encryptText: encryptText,
    decryptText: decryptText,
    isEncrypted: isEncrypted,
    isAvailable: function () { return available; },
    prefix: PREFIX,
  };
})();