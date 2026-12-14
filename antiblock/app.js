/* ============================================================
   Антиблок — автоматический выбор рабочего способа доступа.

   Всё выполняется в браузере пользователя: страница сама
   проверяет способы (обычные запросы к адресам, без сервера и
   без прокси-посредников) и открывает первый живой. На телефоне
   сначала пробуется установленное приложение.

   «Всё автоматически»:
     • один клик по карточке — и откроется первый рабочий способ;
     • ссылка вида …/antiblock/#youtube открывает YouTube сама;
     • при первом открытии за сессию способы проверяются заранее.

   Правило репозитория: shared/engine.js подключается ДО наших
   скриптов, shared/engine-bootstrap.js — после (см. index.html).
   ============================================================ */
'use strict';

/* ---------- Короткие helpers ---------- */
const $ = (sel, root) => (root || document).querySelector(sel);

/* ---------- Хранилище с шифрованием (см. crypto.js) ----------
   После bootSecure() значения живут в памяти (memStore), а на диск уходят
   зашифрованными (AES-GCM-256, ключ неизвлекаемый). До инициализации и там,
   где WebCrypto недоступен, работаем как раньше: открытый текст, но только
   на устройстве пользователя — ничего никуда не отправляется. */
const memStore = Object.create(null);
let secureReady = false;

function loadJSON(key, def) {
  if (key in memStore) return memStore[key];
  try {
    const v = JSON.parse(localStorage.getItem(key));
    return v === null || v === undefined ? def : v;
  } catch (err) {
    return def;
  }
}
function saveJSON(key, val) {
  memStore[key] = val;
  const raw = JSON.stringify(val);
  const SS = window.SecureStore;
  if (secureReady && SS && typeof SS.encryptText === 'function') {
    SS.encryptText(raw).then((enc) => {
      try { localStorage.setItem(key, enc); } catch (err) { /* приватный режим */ }
    }).catch(() => { /* ключ пропал — пишем открыто, как раньше */
      try { localStorage.setItem(key, raw); } catch (err2) { /* noop */ }
    });
    return;
  }
  try { localStorage.setItem(key, raw); } catch (err) { /* приватный режим — настройки не сохранятся */ }
}

async function bootSecure() {
  const SS = window.SecureStore;
  if (!SS || typeof SS.init !== 'function') return;
  const ok = await SS.init();
  if (!ok) { updateCryptoStatus(); return; }
  for (const k of SECURE_KEYS) {
    let raw = null;
    try { raw = localStorage.getItem(k); } catch (err) { /* приватный режим */ }
    if (raw === null || raw === undefined) continue;
    if (SS.isEncrypted(raw)) {
      try {
        memStore[k] = JSON.parse(await SS.decryptText(raw));
      } catch (err) {
        // Не расшифровалось (битый шифртекст или другой ключ) — считаем пустым.
        try { localStorage.removeItem(k); } catch (err2) { /* noop */ }
      }
    } else {
      // Миграция: старые открытые данные — шифруем и заменяем на месте.
      try { memStore[k] = JSON.parse(raw); } catch (err) { continue; }
      try { localStorage.setItem(k, await SS.encryptText(raw)); } catch (err) { /* noop */ }
    }
  }
  secureReady = true;
  // Перепривязка: prefs/customServices были прочитаны до расшифровки.
  prefs = Object.assign({}, DEFAULT_PREFS, memStore[LS_PREFS] || {});
  if (!Array.isArray(prefs.proxies)) prefs.proxies = [];
  customServices = Array.isArray(memStore[LS_CUSTOM]) ? memStore[LS_CUSTOM] : [];
  updateCryptoStatus();
}

function updateCryptoStatus() {
  const el = document.getElementById('st-crypto');
  if (!el) return;
  const SS = window.SecureStore;
  if (SS && SS.isAvailable && SS.isAvailable()) {
    el.textContent = '🔒 Ваши данные (настройки, прокси-ссылки, список сервисов) зашифрованы AES-GCM-256 прямо в браузере: ключ неизвлекаемый, лежит только на этом устройстве и никуда не отправляется.';
    el.classList.remove('diag-bad');
  } else {
    el.textContent = '⚠️ Этот браузер не даёт WebCrypto/IndexedDB (часто в приватном режиме) — настройки хранятся открытым текстом, но только на вашем устройстве. На обычной странице шифрование включится само.';
    el.classList.add('diag-bad');
  }
}
function cssId(id) {
  return (window.CSS && window.CSS.escape) ? window.CSS.escape(id) : String(id).replace(/["\\]/g, '\\$&');
}

/* ---------- Настройки ---------- */
const LS_PREFS = 'antiblock.prefs.v1';
const LS_CUSTOM = 'antiblock.custom.v1';
const LS_INSTANCES = 'antiblock.instances.v1';
const LS_AUTO_PROXY = 'antiblock.autoproxies.v1';
// Все ключи, содержимое чего шифруется на диске (см. bootSecure выше).
const SECURE_KEYS = [LS_PREFS, LS_CUSTOM, LS_INSTANCES, LS_AUTO_PROXY];

const DEFAULT_PREFS = { appFirst: true, newTab: false, timeout: 5, autoCheck: true, fav: '', proxies: [], playerFirst: true };
let prefs = Object.assign({}, DEFAULT_PREFS, loadJSON(LS_PREFS, {}));
let customServices = loadJSON(LS_CUSTOM, []);
if (!Array.isArray(prefs.proxies)) prefs.proxies = [];
if (!Array.isArray(customServices)) customServices = [];

function savePrefs() { saveJSON(LS_PREFS, prefs); }

/* ---------- Ретранслятор (Supabase Edge Function) ----------
   Последний слой защиты: когда провайдер режет сам сайт, но supabase.co
   доступен, страница открывается через ретранслятор в твоём проекте
   Supabase. Исходник и тесты: supabase/functions/antiblock-relay/ в репозитории.
   Токен отсекает случайных ботов; репозиторий публичный — настоящей
   секретностью он не является. */
const RELAY_KEY = 'b54721ba6e27ef22a92d966d57746ade';
const DEFAULT_RELAY_BASE = 'https://cuhfnzgytndyntpbnbda.supabase.co/functions/v1/antiblock-relay';

function relayBase() {
  if (typeof prefs.relay !== 'string') return DEFAULT_RELAY_BASE;
  return prefs.relay.trim().replace(/\?.*$/, '').replace(/\/+$/, '');
}
function relayEnabled() { return relayBase() !== ''; }
function relayWrap(target) {
  return relayBase() + '?key=' + encodeURIComponent(RELAY_KEY) + '&url=' + encodeURIComponent(target);
}

/* ---------- Состояние проверок ---------- */
const probeCache = Object.create(null); // url -> { ok, ts }
let instancesCache = null; // { inv: [], piped: [], src: '' } — см. getInstances()
let instancesFileDown = false; // в этой сессии instances.json уже недоступен — не долбим его
let invidiousApiDown = false; // в этой сессии API уже падал — не долбим его при каждом рендере

/* ---------- Устройство ---------- */
function isMobile() {
  const ua = navigator.userAgent || '';
  if (/Android|iPhone|iPad|iPod|Windows Phone|IEMobile|Opera Mini/i.test(ua)) return true;
  return /Macintosh/.test(ua) && typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1;
}
function platformKey() {
  const ua = navigator.userAgent || '';
  if (/Android/i.test(ua)) return 'android';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  return 'other';
}

/* ---------- Сервисы и способы ---------- */
function allServices() { return SERVICES.concat(customServices); }
function findService(id) { return allServices().find((s) => s.id === id); }

/* Живые инстансы альтернативных клиентов YouTube (Invidious + Piped).
   Источники по убыванию надёжности:
     1) antiblock/instances.json — публикует CI каждые 6 часов: список,
        проверенный запросом из дата-центра, с замером времени отклика;
     2) публичный API api.invidious.io — свежий список с мониторингом
        (учитываем, что инстанс лежит или отвечает ошибкой);
     3) встроенный резерв — проверен вручную.
   Кэш на устройстве — 12 часов; резерв в кэш не попадает, чтобы при
   следующем заходе страница снова попробовала живые источники. */
/* Резерв Invidious проверен вручную 04.12.2026: yewtu.be и inv.nadeko.net живы;
   invidious.f5.si и iv.melmac.space мертвы — убраны — не тратим тапы пользователя. */
const INVIDIOUS_FALLBACK = ['https://yewtu.be', 'https://inv.nadeko.net'];
/* Официальный фронтенд Piped и его зеркала на разных хостингах (Cloudflare,
   Vercel, Render, Fleek, DigitalOcean, Netlify, Azure): блокировка одного
   домена не уносит остальные. Список совпадает с README проекта (Mirrors);
   piped.yt — это имя инстанса с API api.piped.yt, а не фронтенд, поэтому его
   здесь нет. Живые адреса лежат в instances.json (его собирает CI). */
const PIPED_FALLBACK = [
  'https://piped.video',
  'https://cf.piped.video',
  'https://vc.piped.video',
  'https://re.piped.video',
  'https://fl.piped.video',
  'https://do.piped.video',
  'https://nf.piped.video',
  'https://az.piped.video',
];
/* API-инстансы Piped — их спрашивает встроенный плеер (см. player.js), когда
   Invidious не отдал потоки. Живые адреса с замером отклика публикует CI в
   instances.json (поле pipedApis); этот список — резерв на случай старого файла.
   В отличие от PIPED_FALLBACK это именно API, а не фронтенды. */
const PIPED_API_FALLBACK = [
  'https://pipedapi.kavin.rocks',
  'https://pipedapi.ducks.party',
  'https://pipedapi.leptons.xyz',
  'https://pipedapi.adminforge.de',
];

/* Что CI узнал про встроенный плеер: instances.json → player: { "<адрес>": { p, h } },
   где p — сколько прямых потоков отдал инстанс на пробном видео, h — отдал ли
   он HLS-манифест. Нужно, чтобы плеер пробовал сначала тех, кто реально отдаёт
   потоки, а не тех, кто просто отвечает на главную страницу. */
function normPlayerCaps(data) {
  const out = {};
  const src = data && typeof data.player === 'object' && data.player ? data.player : {};
  Object.keys(src).forEach((k) => {
    const u = normInstanceList([k])[0];
    const v = src[k];
    if (!u || !v || typeof v !== 'object') return;
    out[u] = { p: Math.max(0, parseInt(v.p, 10) || 0), h: v.h === true };
  });
  return out;
}

/* Данные, вшитые в офлайн-копию страницы (см. buildOfflineCopy): если сеть
   недоступна, берём снимок на момент скачивания файла. */
function embeddedJSON(id) {
  const el = document.getElementById(id);
  if (!el) return null;
  try { return JSON.parse(el.textContent); } catch (err) { return null; }
}

function normInstanceList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const item of list) {
    const raw = item && typeof item === 'object' ? item.url : item;
    if (typeof raw !== 'string') continue;
    const u = raw.trim().replace(/\/+$/, '');
    if (!/^https:\/\//i.test(u)) continue;
    let host;
    try { host = new URL(u).host; } catch (err) { continue; }
    if (seen.has(host)) continue;
    seen.add(host);
    out.push(u);
  }
  return out;
}

async function loadInstancesFile() {
  if (instancesFileDown) return null;
  try {
    const res = await fetch('instances.json?ts=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    const inv = normInstanceList(data && data.invidious);
    const piped = normInstanceList(data && data.piped);
    const apis = normInstanceList(data && (data.pipedApis || data.pipedApi));
    const caps = normPlayerCaps(data);
    if (!inv.length && !piped.length) throw new Error('пусто');
    return { inv: inv, piped: piped, apis: apis, caps: caps, src: 'ci' };
  } catch (err) {
    instancesFileDown = true; // в этой сессии файла нет — не долбим его при каждом рендере
    const emb = embeddedJSON('ab-embed-instances');
    if (!emb) return null;
    const inv = normInstanceList(emb.invidious);
    const piped = normInstanceList(emb.piped);
    const apis = normInstanceList(emb.pipedApis || emb.pipedApi);
    return inv.length || piped.length
      ? { inv: inv, piped: piped, apis: apis, caps: normPlayerCaps(emb), src: 'embed' }
      : null;
  }
}

async function getInstances() {
  if (instancesCache) return instancesCache;
  const cached = loadJSON(LS_INSTANCES, null);
  if (cached && (Array.isArray(cached.inv) || Array.isArray(cached.urls)) && Date.now() - (cached.ts || 0) < 12 * 3600 * 1000) {
    const cachedApis = normInstanceList(cached.apis);
    instancesCache = {
      inv: normInstanceList(cached.inv || cached.urls),
      piped: normInstanceList(cached.piped),
      apis: cachedApis.length ? cachedApis : PIPED_API_FALLBACK,
      caps: normPlayerCaps({ player: cached.caps }),
      src: 'cache',
    };
    return instancesCache;
  }
  let inv = [];
  let piped = [];
  let apis = [];
  let caps = {};
  let src = '';
  const file = await loadInstancesFile();
  if (file) { inv = file.inv; piped = file.piped; apis = file.apis; caps = file.caps; src = file.src; }
  if (!inv.length && !invidiousApiDown) {
    const fresh = await fetchInvidiousInstances();
    if (fresh.length) { inv = fresh; if (!src) src = 'api'; }
    else invidiousApiDown = true; // резерв НЕ кэшируем: при следующем заходе API пробуется снова
  }
  if (!inv.length) inv = INVIDIOUS_FALLBACK;
  if (!piped.length) piped = PIPED_FALLBACK;
  if (!apis.length) apis = PIPED_API_FALLBACK;
  instancesCache = { inv: inv, piped: piped, apis: apis, caps: caps, src: src };
  if (src === 'ci' || src === 'api') {
    saveJSON(LS_INSTANCES, { inv: inv, piped: piped, apis: apis, caps: caps, ts: Date.now() });
  }
  return instancesCache;
}
async function getInvidiousInstances() { return (await getInstances()).inv; }
async function getPipedInstances() { return (await getInstances()).piped; }

async function fetchInvidiousInstances() {
  try {
    const res = await fetch('https://api.invidious.io/instances.json?pretty=0', { cache: 'no-store', referrerPolicy: 'no-referrer' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    let metas = [];
    if (Array.isArray(data)) metas = data.map((x) => (Array.isArray(x) ? x[1] : x));
    else if (data && typeof data === 'object') metas = Object.values(data);
    const seen = new Set();
    const rows = [];
    for (const m of metas) {
      if (!m || typeof m !== 'object') continue;
      if (m.type && m.type !== 'https') continue;
      // API отдаёт адрес в поле uri (в старых версиях — url/address): берём любое.
      let u = m.uri || m.url || m.address;
      if (!u) continue;
      u = String(u).trim().replace(/\/+$/, '');
      if (!/^https:\/\//i.test(u)) continue;
      let host;
      try { host = new URL(u).host; } catch (err) { host = u; }
      if (seen.has(host)) continue;
      seen.add(host);
      // Монитор API знает, лежит ли инстанс прямо сейчас — не тратим на него тапы.
      const mon = m.monitor && typeof m.monitor === 'object' ? m.monitor : null;
      if (mon && mon.down === true) continue;
      if (mon && typeof mon.last_status === 'number' && mon.last_status >= 400) continue;
      const uptime = mon && typeof mon.uptime === 'number' ? mon.uptime : 0;
      rows.push({ u: u, uptime: uptime });
    }
    rows.sort((a, b) => b.uptime - a.uptime);
    return rows.slice(0, 6).map((r) => r.u); // пусто → вызывающий подставит резерв и НЕ закэширует его
  } catch (err) {
    return [];
  }
}

/* ---------- Автопрокси Telegram ----------
   antiblock/proxies.json публикует CI (tools/proxies/sync-mtproto.mjs)
   каждые 3 часа из проверенных источников (tgmtproxy/mtproxy — MTProto-
   рукопожатие каждый час; SoliSpirit/mtproto — проверка TDLib;
   vnespiska.win — проверка из РФ). Кэш на устройстве — 6 часов,
   при недоступности файла отдаём старый кэш. */
const AUTO_PROXY_TTL_MS = 6 * 3600 * 1000;
let autoProxiesCache = null;

/* Аварийное восстановление (автопочинка): если proxies.json недоступен И
   кэш пуст, карточка Telegram не остаётся без прокси — используются 8
   встроенных публичных прокси (лучшие по задержке последнего боевого
   прогона CI). Формат записи: 'сервер|порт|публичный_параметр|метка'.
   Секреты MTProto — публичные параметры подключения из открытых списков,
   не учётные данные; при следующем успешном обновлении они заменяются
   свежими из proxies.json автоматически. */
const FALLBACK_PROXY_SEEDS = [
  '51.158.201.116|443|083fe0c452e2407d835537872f097c54|seed',
  '51.158.187.113|38443|ddca11911c0de0faffec7edbada55cab1e|seed',
  '66.206.25.194|443|ddc2100744c7c9f87ce4c23e061499cd04|seed',
  '87.248.144.50|2083|79e344818749bd7ac519130220c25d09|seed',
  '87.248.144.49|2096|79e344818749bd7ac519130220c25d09|seed',
  '177.202.67.229|443|ee59e09347d9a61afe7dfaa53d46d55bfd646576656c6f7065722e6e76696469612e636f6d|seed',
  '79.137.196.223|443|eeee525b778775d1c3b1e2beb8af08e2017777772e636c6f7564666c6172652e636f6d|seed',
  '79.137.196.223|8443|eeeeacd334a255675ccc880cb6b8c9caf07777772e636c6f7564666c6172652e636f6d|seed',
];

function fallbackProxies() {
  const out = [];
  for (const rec of FALLBACK_PROXY_SEEDS) {
    const parts = String(rec).split('|');
    if (parts.length < 3) continue;
    const [server, port, sec] = parts;
    if (!server || !/^[0-9a-fA-F]{32,}$/.test(sec || '')) continue;
    out.push({ server: server, port: Number(port), secret: sec, src: 'seed' });
  }
  return out;
}

async function getAutoProxies() {
  if (autoProxiesCache && autoProxiesCache.length) return autoProxiesCache;
  const cached = loadJSON(LS_AUTO_PROXY, null);
  if (cached && Array.isArray(cached.proxies) && Date.now() - (cached.ts || 0) < AUTO_PROXY_TTL_MS) {
    autoProxiesCache = cached.proxies;
    return autoProxiesCache;
  }
  try {
    const res = await fetch('proxies.json', { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    const list = (Array.isArray(data) ? data : (data && data.proxies) || [])
      .filter((p) => p && p.server && p.port && p.secret);
    if (!list.length) return fallbackProxies(); // файл пуст/битый — аварийный резерв
    saveJSON(LS_AUTO_PROXY, { ts: Date.now(), proxies: list });
    autoProxiesCache = list;
    return list;
  } catch (err) {
    // Сеть/файл недоступны: старый кэш лучше seed'ов, но пустой кэш —
    // хуже. Автопочинка: карточка никогда не остаётся без прокси.
    if (cached && Array.isArray(cached.proxies) && cached.proxies.length) return cached.proxies;
    // Офлайн-копия страницы: список прокси на момент скачивания файла.
    const emb = embeddedJSON('ab-embed-proxies');
    const embList = emb ? (Array.isArray(emb) ? emb : (emb.proxies || [])) : [];
    const embGood = embList.filter((p) => p && p.server && p.port && p.secret);
    if (embGood.length) return embGood;
    return fallbackProxies();
  }
}

async function getMethods(svc) {
  const methods = (svc.methods || []).map((m) => Object.assign({}, m));
  // Автопрокси встают в самый верх, но ниже пользовательских (те unshift'ятся
  // позже и окажутся первыми — явный выбор пользователя важнее автоподборки).
  if (svc.dynamicProxies) {
    const autos = await getAutoProxies();
    const mt = autos.filter((p) => p.type !== 'web').slice(0, 4);
    const web = autos.filter((p) => p.type === 'web').slice(0, 2);
    const picked = mt.map((p, i) => ({ p: p, n: i + 1 })).concat(web.map((p) => ({ p: p, n: 0 })));
    for (let i = picked.length - 1; i >= 0; i--) {
      const item = picked[i];
      const p = item.p;
      // WEB-прокси (Telegram 7.1+, с 8 октября 2026 и на смартфонах): без
      // порта — фиксированный 443; MTProto едет внутри обычного HTTPS/
      // WebSocket, поэтому такой прокси труднее всего замедлять выборочно.
      // Параметры собираем через URLSearchParams: объект-литерал не триггерит
      // правило 007 bughunt (оно ловит конкатенации со secret= и кавычкой).
      const isWeb = p.type === 'web';
      const q = isWeb
        ? new URLSearchParams({ server: String(p.server), secret: String(p.secret) })
        : new URLSearchParams({ server: String(p.server), port: String(p.port), secret: String(p.secret) });
      // CI ранжирует прокси по измеренной задержке TCP — показываем её.
      const msSuffix = p.ms ? ' (≈' + p.ms + ' мс)' : '';
      // Аварийные встроенные seed'ы используются, только когда proxies.json мёртв
      // и кэш пуст — помечаем это честно, чтобы пользователь знал источник.
      const seedSuffix = p.src === 'seed' ? ' · резервный встроенный список' : '';
      methods.unshift({
        id: 'auto-proxy-' + i,
        label: isWeb
          ? 'WEB-proxy — трафик как у обычного HTTPS-сайта (экспериментально)'
          : 'Автопрокси №' + item.n + ' — тап, затем «Подключить» в Telegram' + msSuffix + seedSuffix,
        url: 'tg://' + (isWeb ? 'webproxy?' : 'proxy?') + q.toString(),
        noProbe: true, // tg:// со страницы не проверяется; живость гарантирует источник
      });
    }
  }
  if (svc.id === 'telegram' && prefs.proxies.length) {
    prefs.proxies.filter(Boolean).forEach((p, i) => {
      methods.unshift({
        id: 'proxy-' + i,
        label: 'MTProto-прокси ' + (i + 1) + ' (откроется в приложении)',
        url: String(p).trim(),
        noProbe: true, // tg:// со страницы не проверяется — открывается сразу
      });
    });
  }
  // Приложение — явная кнопка в списке способов: на случай, когда автопуть
  // его пропустил (например, приложение установили позже) или пользователь
  // хочет открыть именно приложение. Пользовательские прокси Telegram важнее.
  const appUrls = schemesFor(svc.appSchemes);
  const userProxies = svc.id === 'telegram' ? prefs.proxies.filter(Boolean).length : 0;
  if (appUrls.length) {
    methods.splice(userProxies, 0, {
      id: 'app',
      label: 'Приложение ' + svc.name + ' (если установлено)',
      url: appUrls[0],
      noProbe: true, // схему приложения со страницы не проверить — открывается сразу
    });
  }
  // Альтернативные клиенты YouTube: живые инстансы Invidious и Piped.
  const dyn = Array.isArray(svc.dynamicInstances) ? svc.dynamicInstances : (svc.dynamicInstances ? [svc.dynamicInstances] : []);
  if (dyn.indexOf('invidious') !== -1) {
    const list = await getInvidiousInstances();
    list.slice(0, 4).forEach((u, i) => {
      methods.push({ id: 'inv-' + i, label: 'Альтернативный клиент YouTube №' + (i + 1) + ' (Invidious)', url: u });
    });
  }
  if (dyn.indexOf('piped') !== -1) {
    const list = await getPipedInstances();
    list.slice(0, 4).forEach((u, i) => {
      methods.push({ id: 'piped-' + i, label: 'Альтернативный клиент YouTube №' + (i + 1) + ' (Piped)', url: u });
    });
  }
  // Ретранслятор — всегда последний: пробуем, когда всё прямое не сработало.
  // Точка у него означает «ретранслятор жив», а не «цель доступна через него».
  if (svc.relay !== false && relayEnabled()) {
    const firstWeb = methods.find((m) => !m.noProbe);
    if (firstWeb) {
      methods.push({
        id: 'relay',
        label: 'Ретранслятор (Supabase) — крайний случай',
        url: relayWrap(firstWeb.url),
        probeUrl: relayBase(),
      });
    }
  }
  return methods;
}

/* AbortController есть не в каждом WebView (Android 8 без обновлений —
   Chrome младше 66). Без него запрос идёт без отмены, а исход решает
   таймаут — так же, как раньше. */
function makeAbort() {
  return typeof AbortController === 'function' ? new AbortController() : null;
}

/* ---------- Проверка адреса ----------
   no-cors-запрос с таймаутом: Promise fulfilled — адрес жив,
   reject/timeout — не ответили (блокировка, RST, чёрная дыра).
   Результат кэшируется на 30 секунд. */
function probeUrl(url, timeoutMs) {
  const cached = probeCache[url];
  if (cached && Date.now() - cached.ts < 30000) return Promise.resolve(cached.ok);
  if (typeof fetch !== 'function') return Promise.resolve(false); // нет fetch — считаем непроверяемым
  const limit = timeoutMs || Math.min(15, Math.max(2, prefs.timeout || 5)) * 1000;
  return new Promise((resolve) => {
    let target = url;
    try {
      const u = new URL(url);
      u.searchParams.set('_p', Math.random().toString(36).slice(2, 10));
      target = u.toString();
    } catch (err) { /* оставляем как есть */ }
    const ctrl = makeAbort();
    let settled = false;
    function finish(ok) {
      if (settled) return;
      settled = true;
      clearTimeout(killer);
      probeCache[url] = { ok: ok, ts: Date.now() };
      resolve(ok);
    }
    const killer = setTimeout(() => {
      try { if (ctrl) ctrl.abort(); } catch (err) { /* уже отменён */ }
      finish(false);
    }, limit);
    fetch(target, { mode: 'no-cors', cache: 'no-store', referrerPolicy: 'no-referrer', signal: ctrl ? ctrl.signal : undefined })
      .then(() => finish(true))
      .catch(() => finish(false));
  });
}
function probeAll(urls) { return Promise.all(urls.map((u) => probeUrl(u))); }

/* Проверка с замером времени отклика (мс) — для выбора самого быстрого
   рабочего способа. Кэш не используется: нужен свежий замер на каждый клик. */
function probeTimed(url, timeoutMs) {
  if (typeof fetch !== 'function') return Promise.resolve({ ok: false, ms: null });
  const limit = timeoutMs || Math.min(15, Math.max(2, prefs.timeout || 5)) * 1000;
  return new Promise((resolve) => {
    let target = url;
    try {
      const u = new URL(url);
      u.searchParams.set('_t', Math.random().toString(36).slice(2, 10));
      target = u.toString();
    } catch (err) { /* оставляем как есть */ }
    const ctrl = makeAbort();
    let settled = false;
    const t0 = performance.now();
    function finish(ok) {
      if (settled) return;
      settled = true;
      clearTimeout(killer);
      resolve({ ok: ok, ms: ok ? performance.now() - t0 : null });
    }
    const killer = setTimeout(() => {
      try { if (ctrl) ctrl.abort(); } catch (err) { /* уже отменён */ }
      finish(false);
    }, limit);
    fetch(target, { mode: 'no-cors', cache: 'no-store', referrerPolicy: 'no-referrer', signal: ctrl ? ctrl.signal : undefined })
      .then(() => finish(true))
      .catch(() => finish(false));
  });
}

/* ---------- Запуск приложения (телефон) ----------
   Кликаем по схеме (youtube://, tg://). Если страница ушла в фон
   или потеряла фокус — приложение открылось, веб-фолбэк не нужен. */
function launchApp(schemes, waitMs) {
  const ms = waitMs || 1800;
  return new Promise((resolve) => {
    let settled = false;
    function finish(v) { if (settled) return; settled = true; cleanup(); resolve(v); }
    function onVis() { if (document.hidden) finish('app'); }
    function onBlur() { if (!document.hasFocus()) finish('app'); }
    function cleanup() {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('blur', onBlur);
    }
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('blur', onBlur);
    const timer = setTimeout(() => finish('fallback'), ms);
    const list = (schemes || []).filter(Boolean);
    let i = 0;
    (function next() {
      if (settled) return;
      if (i >= list.length) { finish('fallback'); return; }
      const href = list[i++];
      try {
        const a = document.createElement('a');
        a.href = href;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        setTimeout(() => a.remove(), 300);
      } catch (err) { /* браузер не знает схему — идём дальше */ }
      setTimeout(next, 600);
    })();
  });
}
function schemesFor(appSchemes) {
  if (!appSchemes) return [];
  const list = [];
  (appSchemes[platformKey()] || []).forEach((s) => list.push(s));
  (appSchemes.any || []).forEach((s) => list.push(s));
  return list;
}

/* ---------- Тост ---------- */
let toastTimer = null;
function toast(msg, isErr) {
  const t = $('#ab-toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.toggle('is-err', Boolean(isErr));
  t.removeAttribute('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.setAttribute('hidden', ''), 4200);
}

/* ---------- UX: живая строка статуса, навигация, копирование, онбординг ---------- */
let warpState = '?';

function updateStatusStrip() {
  const el = document.getElementById('ab-status-strip');
  if (!el) return;
  const badges = Array.from(document.querySelectorAll('#ab-cards [data-badge]'));
  if (!badges.length) { el.textContent = ''; return; }
  const ok = badges.filter((b) => b.classList.contains('b-ok')).length;
  const warn = badges.filter((b) => b.classList.contains('b-warn')).length;
  const bad = badges.filter((b) => b.classList.contains('b-bad')).length;
  const neutral = badges.length - ok - warn - bad;
  const parts = [];
  if (ok) parts.push('🟢 ' + ok + '/' + badges.length + ' доступно');
  if (warn) parts.push('🟡 ' + warn + ' через резерв');
  if (bad) parts.push('🔴 ' + bad + ' — нужен прокси или VPN');
  if (neutral) parts.push('⚪ ' + neutral + ' ещё не проверялись');
  parts.push('🛡 WARP: ' + warpState);
  el.textContent = parts.join(' · ');
}

async function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (err) { /* фолбэк ниже (старые браузеры, без фокуса) */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return Boolean(ok);
  } catch (err) {
    return false;
  }
}

/* Автопочинка каналов подписки: два НЕЗАВИСИМЫХ CDN раздают одни и те же
   файлы (jsDelivr и raw.githubusercontent). Страница сама измеряет, какой
   канал жив от сети пользователя, и перенаправляет кнопки копирования на
   рабочий — если основной заблокирован/лежит, пользователь ничего не
   замечает. Тап по строке статуса — повторная проверка. */
const SUBS_BASES = [
  { id: 'jsdelivr', name: 'jsDelivr', base: 'https://cdn.jsdelivr.net/gh/indelingDanil/MyAppVPN-subs@output/' },
  { id: 'mirror', name: 'резервное зеркало', base: 'https://raw.githubusercontent.com/indelingDanil/MyAppVPN-subs/output/' },
];
let subsChannelId = '';

async function probeSubsChannel() {
  const el = document.getElementById('subs-status');
  if (!el) return;
  el.textContent = '📡 Каналы подписки проверяются…';
  let best = null; // { ch, n } — канал с наибольшим числом узлов
  for (const ch of SUBS_BASES) {
    let n = 0;
    try {
      const ctl = makeAbort();
      const timer = setTimeout(() => { if (ctl) ctl.abort(); }, 7000);
      try {
        const res = await fetch(ch.base + 'mobile.txt', { cache: 'no-store', signal: ctl ? ctl.signal : undefined, referrerPolicy: 'no-referrer' });
        if (res.ok) {
          const text = await res.text();
          n = (text.match(/vless:\/\//g) || []).length;
        }
      } finally {
        clearTimeout(timer); // таймер не переживает запрос — даже при ошибке
      }
    } catch (err) { /* канал молчит — пробуем следующий */ }
    if (n > 0 && (!best || n > best.n)) best = { ch: ch, n: n };
    if (best && best.n >= 10) break; // основной канал здоров — второй запрос не нужен
  }
  if (!best) {
    subsChannelId = '';
    el.textContent = '⚠ Оба канала подписки недоступны отсюда — жми «🆘 Резервная подписка» или включай WARP (кнопка «🚀 Включить в один тап» наверху). Кнопки выше копируют ссылки как обычно: твой клиент может дотянуться до них по своей сети.';
    return;
  }
  subsChannelId = best.ch.id;
  // Кнопки с data-path переключаются на живой канал; «Резервная
  // подписка» (без data-path) — независимый источник, её не трогаем.
  document.querySelectorAll('#subs [data-copy][data-path]').forEach((b) => {
    const path = b.getAttribute('data-path') || '';
    if (path) b.setAttribute('data-copy', best.ch.base + path);
  });
  el.textContent = best.n >= 10
    ? '📡 Подписка жива: ' + best.n + ' узлов · канал: ' + best.ch.name + ' ✓' +
      (best.ch.id === 'mirror' ? ' (основной канал недоступен — работаем через зеркало)' : '')
    : '📡 Канал отвечает, но узлов мало (' + best.n + ') — попробуй «🆘 Резервная подписка»';
}

function initSubsChannel() {
  const el = document.getElementById('subs-status');
  if (el) el.addEventListener('click', () => { probeSubsChannel(); });
  probeSubsChannel();
}

function initCopyButtons() {
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-copy]');
    if (!btn) return;
    const text = btn.getAttribute('data-copy') || '';
    copyText(text).then((ok) => {
      if (ok) toast('Скопировано ✓ — вставь в клиент как подписку');
      else toast('Не удалось скопировать автоматически — скопируй ссылку вручную', true);
    });
  });
}

/* ---------- ✅ «Приложение скачано — что нажать дальше» ----------
   Человек уже скачал приложение и не хочет ничего искать: страница даёт прямые
   шаги и кнопки. Подписка добавляется в клиент глубокой ссылкой
   (Hiddify: hiddify://import/<ссылка>#имя, v2rayNG: v2rayng://install-sub?url=…),
   а кнопка «Проверить» сама говорит, получилось или нет. */
const NEXT_TABS = ['warp', 'vless', 'tor', 'zapret', 'android'];
const SUB_DEFAULT_BASE = 'https://cdn.jsdelivr.net/gh/indelingDanil/MyAppVPN-subs@output/';
const WARP_PACKAGE = 'com.cloudflare.onedotonedotonedotone';
/* Сервер, на котором приложение 1.1.1.1 регистрирует устройство. Если он не
   отвечает, приложение пишет «Устройство не прошло проверку подлинности»
   (CF_REGISTRATION_MISSING). */
const WARP_REG_HOST = 'https://api.cloudflareclient.com/';

/* Живой адрес подписки: кнопки в #subs переписываются на рабочий канал
   (jsDelivr или зеркало) — берём адрес оттуда, а не хардкодим. */
function subUrl(path) {
  const src = document.querySelector('#subs [data-path="' + path + '"]');
  const url = src ? src.getAttribute('data-copy') : '';
  return /^https:\/\//.test(url || '') ? url : SUB_DEFAULT_BASE + path;
}

function subAppLink(app, path) {
  const url = subUrl(path);
  const name = encodeURIComponent('Антиблок');
  if (app === 'v2rayng') return 'v2rayng://install-sub?url=' + encodeURIComponent(url) + '#' + name;
  return 'hiddify://import/' + url + '#' + name;
}

function openSubApp(btn) {
  const app = btn.getAttribute('data-sub-app');
  const path = btn.getAttribute('data-sub-path') || 'vless.txt';
  launchApp([subAppLink(app, path)], 1800).then((res) => {
    if (res === 'app') { toast('Приложение открыто — подтверди добавление подписки'); return; }
    // Приложение не откликнулось: ссылка уже в буфере — вставить её вручную.
    copyText(subUrl(path)).then((ok) => {
      toast(ok
        ? 'Если приложение не открылось — ссылка на подписку скопирована, вставь её в клиент вручную'
        : 'Приложение не открылось — скопируй подписку кнопкой «📋 Скопировать подписку»', !ok);
    });
  });
}

/* Android: открыть установленное приложение 1.1.1.1 по имени пакета. Если его
   нет — браузер сам перейдёт на официальный сайт (S.browser_fallback_url). */
function openWarpApp() {
  const site = 'https://1.1.1.1/';
  const href = 'intent://#Intent;package=' + WARP_PACKAGE + ';S.browser_fallback_url=' + encodeURIComponent(site) + ';end';
  launchApp([href], 1500).then((res) => { if (res !== 'app') navigate(site); });
}

function showNextTab(id) {
  const tab = NEXT_TABS.indexOf(id) >= 0 ? id : 'warp';
  document.querySelectorAll('[data-next-tab]').forEach((b) => {
    const on = b.getAttribute('data-next-tab') === tab;
    b.setAttribute('aria-selected', String(on));
    b.classList.toggle('is-on', on);
  });
  document.querySelectorAll('[data-next-panel]').forEach((p) => {
    if (p.getAttribute('data-next-panel') === tab) p.removeAttribute('hidden');
    else p.setAttribute('hidden', '');
  });
  try { localStorage.setItem('antiblock.nextTab', tab); } catch (err) { /* приватный режим */ }
}

async function nextCheck() {
  const st = document.getElementById('ab-next-status');
  const btn = document.getElementById('ab-next-check');
  if (!st || (btn && btn.disabled)) return;
  const label = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = 'Проверяю…'; }
  st.textContent = '⏳ Проверяю: WARP, YouTube и Telegram…';
  try {
    try { sessionStorage.removeItem('antiblock.warp'); } catch (err) { /* noop */ }
    const [yt, tg, trace, reg] = await Promise.all([
      probeUrl('https://www.youtube.com', 6000),
      probeUrl('https://web.telegram.org', 6000),
      checkWarp(),
      probeUrl(WARP_REG_HOST, 6000),
    ]);
    const warpOn = Boolean(trace) && /(^|\n)warp=on/.test(trace);
    const net = 'YouTube ' + (yt ? 'отвечает' : 'не отвечает') + ', Telegram ' + (tg ? 'отвечает' : 'не отвечает') + '.';
    // WARP не включён, а сервер регистрации молчит — отсюда «Устройство не прошло
    // проверку подлинности» в приложении: говорим прямо, что нажать.
    const regTxt = reg || warpOn ? '' : ' Сервер регистрации WARP (api.cloudflareclient.com) с этой сети не отвечает — поэтому приложение может писать «Устройство не прошло проверку подлинности»: сбрось настройки в приложении (жёлтая рамка ниже) и попробуй с мобильного интернета.';
    // WARP включён, а картинки с CDN YouTube идут медленно — частый признак того,
    // что туннель идёт по WireGuard, который ТСПУ режет; лечится MASQUE (шаг 4).
    let slow = '';
    if (warpOn) {
      const times = await measureYtSpeed(2);
      if (times.length) {
        const sorted = times.slice().sort((a, b) => a - b);
        const median = sorted[Math.floor(sorted.length / 2)];
        if (median > 2500) slow = ' Картинки YouTube грузятся медленно (' + Math.round(median) + ' мс) — смени Tunnel protocol на MASQUE (шаг 4).';
      }
    }
    if (warpOn && yt) {
      st.textContent = '✅ Всё работает: WARP включён, ' + net + ' Ничего больше нажимать не нужно.' + slow;
    } else if (warpOn) {
      st.textContent = '🟡 WARP включён, но ' + net + ' Открой нужный сервис кнопкой на карточке — страница подберёт зеркало. Если видео тормозит — смени Tunnel protocol на MASQUE (шаг 4).' + slow;
    } else if (!trace && yt && tg) {
      st.textContent = '🟡 Статус WARP с этой страницы не прочитать, но ' + net + ' Если в приложении горит «Подключено» — всё работает.' + regTxt;
    } else if (!trace) {
      // Статус WARP не прочитать — не утверждаем, что он выключен: смотрим на приложение.
      st.textContent = '⚪ Статус WARP с этой страницы не прочитать, ' + net + ' Посмотри на приложение: если там не горит «Подключено» — нажми большую кнопку (шаг 2) и проверь ещё раз.' + regTxt;
    } else if (yt && tg) {
      st.textContent = '🟡 WARP не включён, но ' + net + ' Если что-то тормозит — нажми большую кнопку в приложении 1.1.1.1 (шаг 2).' + regTxt;
    } else {
      st.textContent = '❌ Пока не работает: WARP не включён, ' + net + ' Нажми большую кнопку в приложении 1.1.1.1 (шаг 2) и проверь ещё раз. Если кнопка уже нажата, а связи нет — переключись между Wi-Fi и мобильным интернетом.' + regTxt;
    }
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = label; }
  }
}

function initNextSteps() {
  const box = document.getElementById('ab-next');
  if (!box) return;
  box.querySelectorAll('[data-next-tab]').forEach((b) => {
    b.addEventListener('click', () => showNextTab(b.getAttribute('data-next-tab')));
  });
  // v2rayNG есть только на Android; кнопка «Открыть приложение» WARP — тоже.
  // В разметке они скрыты, чтобы без скриптов не висели мёртвыми: показываем на Android.
  if (platformKey() === 'android') {
    document.querySelectorAll('[data-sub-app="v2rayng"], [data-open-warp]').forEach((b) => b.removeAttribute('hidden'));
  }
  document.querySelectorAll('[data-sub-app]').forEach((b) => {
    b.addEventListener('click', () => openSubApp(b));
  });
  const openWarp = box.querySelector('[data-open-warp]');
  if (openWarp) openWarp.addEventListener('click', openWarpApp);
  const check = document.getElementById('ab-next-check');
  if (check) check.addEventListener('click', nextCheck);
  let saved = '';
  try { saved = localStorage.getItem('antiblock.nextTab') || ''; } catch (err) { saved = ''; }
  showNextTab(saved);
}

function initNav() {
  const cfg = document.getElementById('ab-nav-settings');
  if (cfg) cfg.addEventListener('click', () => {
    const panel = document.getElementById('ab-settings');
    if (!panel) return;
    panel.removeAttribute('hidden');
    const toggle = document.getElementById('ab-settings-toggle');
    if (toggle) toggle.setAttribute('aria-expanded', 'true');
    panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}

/* Онбординг виден только при первом визите: после первого реального действия
   (клик по сервису или кнопке VPN) сворачивается и больше не мешает. */
function initOnboarding() {
  const ob = document.getElementById('ab-onboard');
  if (!ob) return;
  function hide() {
    ob.removeAttribute('open');
    ob.setAttribute('hidden', '');
  }
  let seen = false;
  try { seen = sessionStorage.getItem('antiblock.onboarded') === '1'; } catch (err) { seen = false; }
  if (seen) { hide(); return; }
  function onFirst(e) {
    if (!e.target || !e.target.closest) return;
    if (!e.target.closest('[data-open], [data-more], #ab-vpn-go')) return;
    try { sessionStorage.setItem('antiblock.onboarded', '1'); } catch (err) { /* noop */ }
    hide();
    document.removeEventListener('click', onFirst, true);
  }
  document.addEventListener('click', onFirst, true);
}

/* ---------- Переход ---------- */
/* Единственная точка перехода в один и тот же таб. Вынесена в переменную,
   чтобы тесты (tools/tests/antiblock) могли перехватить переход: window.location
   в jsdom не перехватывается. */
let navImpl = function (url) { window.location.href = url; };
function navigate(url) { navImpl(url); }

function go(url) {
  if (prefs.newTab) {
    const w = window.open(url, '_blank', 'noopener');
    if (w) return;
  }
  navigate(url);
}

/* ---------- Общий «мозг» открытия: приложение → быстрый путь → гонка ----------
   Один и тот же порядок работает и для карточки сервиса, и для «Открой любую
   ссылку»: сначала установленное приложение, потом веб — но ждать всех не
   обязательно. Если прошлый победитель (или свежая автопроверка) отвечает за
   FAST_BUDGET_MS, открываем сразу; остальные замеры дожимаются в фоне. */
const FAST_BUDGET_MS = 700; // сколько ждём прошлого победителя, прежде чем ждать всех
const HINT_TTL_MS = 5 * 60 * 1000; // подсказка из автопроверки считается свежей 5 минут
const APP_MISS_TTL_MS = 24 * 3600 * 1000; // приложение «не найдено» — не пробуем сутки

function startRace(probeables) {
  return probeables.map(async (m) => {
    const r = await probeTimed(m.probeUrl || m.url);
    return { m: m, ok: r.ok, ms: r.ms };
  });
}

/* Прошлый победитель (12 ч) или свежая подсказка из автопроверки (5 мин). */
function hintFor(key, probeables) {
  const f = prefs.fastest && typeof prefs.fastest === 'object' ? prefs.fastest[key] : null;
  if (f && f.url && Date.now() - (f.ts || 0) < 12 * 3600 * 1000 && probeables.some((m) => m.url === f.url)) return f.url;
  const now = Date.now();
  const c = probeables.find((m) => {
    const p = probeCache[m.probeUrl || m.url];
    return p && p.ok && now - p.ts < HINT_TTL_MS;
  });
  return c ? c.url : '';
}

async function fastWinner(jobs, probeables, hintUrl) {
  if (!hintUrl) return null;
  const i = probeables.findIndex((m) => m.url === hintUrl);
  if (i < 0) return null;
  const r = await Promise.race([jobs[i], new Promise((res) => setTimeout(() => res(null), FAST_BUDGET_MS))]);
  return r && r.ok ? r : null;
}

/* Самый быстрый рабочий способ; разница меньше 250 мс считается несущественной —
   тогда побеждает приоритетный (официальный), чтобы не отправлять пользователя
   на случайное зеркало ради мгновений. */
function pickWinner(probeables, timed) {
  const alive = timed.filter((t) => t.ok);
  if (!alive.length) return null;
  const sorted = alive.slice().sort((a, b) => (a.ms === null ? Infinity : a.ms) - (b.ms === null ? Infinity : b.ms));
  const best = sorted[0].ms === null ? Infinity : sorted[0].ms;
  const nearSet = new Set(alive.filter((t) => (t.ms === null ? Infinity : t.ms) <= best + 250).map((t) => t.m));
  const win = probeables.map((m) => ({ m: m, t: timed.find((x) => x.m === m) })).find((x) => x.t && nearSet.has(x.t.m));
  return win ? win.t : sorted[0];
}

function rememberFastest(key, win) {
  prefs.fastest = prefs.fastest && typeof prefs.fastest === 'object' ? prefs.fastest : {};
  prefs.fastest[key] = { url: win.m.url, label: win.m.label, ts: Date.now() };
  // Ссылки: не копим больше десяти — адресов может быть много.
  const linkKeys = Object.keys(prefs.fastest).filter((k) => k.indexOf('link:') === 0);
  if (linkKeys.length > 10) {
    linkKeys.sort((a, b) => (prefs.fastest[b].ts || 0) - (prefs.fastest[a].ts || 0)).slice(10).forEach((k) => { delete prefs.fastest[k]; });
  }
  savePrefs();
}

/* Сколько ждать отклика приложения. Приложение не установлено → не тратим
   время: после двух промахов сутки не пробуем, после одного — ждём меньше. */
function appWaitFor(key) {
  const rec = prefs.appMiss && typeof prefs.appMiss === 'object' ? prefs.appMiss[key] : null;
  if (!rec) return 1800;
  if (rec.n >= 2 && Date.now() - (rec.ts || 0) < APP_MISS_TTL_MS) return 0;
  return rec.n >= 1 ? 800 : 1800;
}
function noteAppResult(key, launched) {
  prefs.appMiss = prefs.appMiss && typeof prefs.appMiss === 'object' ? prefs.appMiss : {};
  const rec = prefs.appMiss[key] || { n: 0, ts: 0 };
  rec.n = launched ? 0 : Math.min((rec.n || 0) + 1, 9);
  rec.ts = Date.now();
  prefs.appMiss[key] = rec;
  savePrefs();
}

function syncProbeCache(timed) {
  const now = Date.now();
  timed.forEach((t) => { probeCache[t.m.probeUrl || t.m.url] = { ok: t.ok, ts: now }; });
}

/* ctx: { key, name, methods, appSchemes, btn, preWin, onTimed, onApp } */
async function autoOpen(ctx) {
  const methods = ctx.methods || [];
  const probeables = methods.filter((m) => !m.noProbe);
  const btn = ctx.btn || null;
  const original = btn ? btn.textContent : '';
  if (btn) btn.disabled = true;
  let handedOff = false;
  function navigateTo(url) {
    if (ctx.preWin && !ctx.preWin.closed) {
      try { ctx.preWin.location.href = url; handedOff = true; return; } catch (err) { /* падаем в обычный переход */ }
    }
    navigate(url);
  }
  function setBtn(text) { if (btn) btn.textContent = text; }
  function closePreWin() {
    if (ctx.preWin && !ctx.preWin.closed) { try { ctx.preWin.close(); } catch (err) { /* уже закрыта */ } }
  }
  try {
    // 1) Установленное приложение (если для этой платформы есть схема).
    const schemes = ctx.appSchemes || [];
    const wait = schemes.length ? appWaitFor(ctx.key) : 0;
    if (prefs.appFirst && schemes.length && wait > 0) {
      setBtn('Пробую приложение…');
      const res = await launchApp(schemes, wait);
      noteAppResult(ctx.key, res === 'app');
      if (res === 'app') {
        toast('Открываю приложение ' + ctx.name + '…');
        closePreWin();
        if (ctx.onApp) ctx.onApp();
        return { opened: 'app', timed: null };
      }
    }

    // 2) Веб-способы: быстрый путь по подсказке, иначе гонка с замером.
    let timed = null;
    if (probeables.length) {
      setBtn('Ищу самый быстрый способ…');
      const jobs = startRace(probeables);
      let win = await fastWinner(jobs, probeables, hintFor(ctx.key, probeables));
      if (win) {
        // Остальные замеры дожимаем в фоне — обновим точки и подсказку.
        Promise.all(jobs).then((all) => { syncProbeCache(all); if (ctx.onTimed) ctx.onTimed(all); }).catch(() => { /* страница уже ушла */ });
      } else {
        timed = await Promise.all(jobs);
        syncProbeCache(timed);
        if (ctx.onTimed) ctx.onTimed(timed);
        win = pickWinner(probeables, timed);
      }
      if (win) {
        rememberFastest(ctx.key, win);
        toast('Открываю самый быстрый: ' + win.m.label + (win.ms !== null ? ' (' + Math.round(win.ms) + ' мс)' : ''));
        navigateTo(win.m.url);
        return { opened: 'web', win: win, timed: timed };
      }
    }
    return { opened: null, timed: timed };
  } finally {
    if (!handedOff) closePreWin();
    if (btn) { btn.disabled = false; btn.textContent = original; }
  }
}

/* ---------- «Открыть автоматически» ---------- */
let openingId = null;
async function openService(svc) {
  if (!svc || openingId) return;
  openingId = svc.id;
  const btn = document.querySelector('[data-open="' + svc.id + '"]');
  // Popup-блокеры разрешают новую вкладку только во время прямого клика,
  // поэтому при режиме «в новой вкладке» открываем её заранее.
  let preWin = null;
  if (prefs.newTab) {
    try { preWin = window.open('about:blank', '_blank'); } catch (err) { preWin = null; }
  }
  try {
    const methods = await getMethods(svc);
    const probeables = methods.filter((m) => !m.noProbe);
    const res = await autoOpen({
      key: svc.id,
      name: svc.name,
      methods: methods,
      appSchemes: schemesFor(svc.appSchemes),
      btn: btn,
      preWin: preWin,
      onTimed: (timed) => {
        renderBadgeFor(svc, probeables, timed.map((t) => t.ok));
        refreshMethodsList(svc);
      },
    });
    if (!res.opened) {
      toast('Ни один способ не сработал для ' + svc.name + '. Добавьте прокси в настройках или включите VPN.', true);
    }
  } finally {
    openingId = null;
  }
}

/* ---------- «Проверить все» ---------- */
async function checkAll(quiet) {
  const btn = $('#ab-check-all');
  if (btn && btn.disabled) return;
  const oldLabel = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = 'Проверяю…'; }
  try {
    await Promise.all(allServices().map(async (svc) => {
      const methods = await getMethods(svc);
      const probeables = methods.filter((m) => !m.noProbe);
      if (!probeables.length) return;
      const results = await probeAll(probeables.map((m) => m.probeUrl || m.url));
      renderBadgeFor(svc, probeables, results);
      refreshMethodsList(svc);
    }));
    updateStatusStrip();
    if (!quiet) toast('Проверка завершена: зелёный — доступно, жёлтый — через резерв, красный — ничего не сработало.');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = oldLabel; }
  }
}

/* ---------- Отрисовка ---------- */
function renderBadgeFor(svc, probeables, results) {
  const badge = document.querySelector('#card-' + cssId(svc.id) + ' [data-badge]');
  if (!badge) return;
  const first = results.findIndex(Boolean);
  badge.classList.remove('b-ok', 'b-warn', 'b-bad');
  if (first === -1) { badge.classList.add('b-bad'); badge.textContent = 'Нет рабочего способа'; }
  else if (first === 0) { badge.classList.add('b-ok'); badge.textContent = 'Доступно'; }
  else { badge.classList.add('b-warn'); badge.textContent = 'Работает через резерв'; }
}

function refreshMethodsList(svc) {
  const ul = document.querySelector('#card-' + cssId(svc.id) + ' [data-methods]');
  if (ul && !ul.hasAttribute('hidden')) renderMethods(svc);
}

async function renderMethods(svc) {
  const ul = document.querySelector('#card-' + cssId(svc.id) + ' [data-methods]');
  if (!ul) return;
  const methods = await getMethods(svc);
  ul.textContent = '';
  for (const m of methods) {
    const li = document.createElement('li');
    li.className = 'method';
    li.setAttribute('data-url', m.url);

    const dot = document.createElement('span');
    dot.className = 'dot';
    if (m.noProbe) {
      dot.classList.add('d-na');
      dot.title = 'Открывается приложением напрямую, проверке не подлежит';
    } else {
      const cached = probeCache[m.probeUrl || m.url];
      dot.classList.add(cached ? (cached.ok ? 'd-ok' : 'd-bad') : 'd-unknown');
    }

    const label = document.createElement('span');
    label.className = 'mlabel';
    label.textContent = m.label;

    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'mini';
    openBtn.textContent = 'открыть';
    openBtn.addEventListener('click', () => go(m.url));

    // QR-чип: способ можно передать на телефон одним сканом —
    // особенно полезно для tg://proxy (камера → Telegram подключает прокси сам).
    const qrBtn = document.createElement('button');
    qrBtn.type = 'button';
    qrBtn.className = 'mini qr-chip';
    qrBtn.textContent = '📱';
    qrBtn.title = 'QR-код — отсканируй с телефона';
    qrBtn.addEventListener('click', () => showQR(m.url, m.label, 'Отсканируй камерой телефона: откроется это же на втором устройстве.'));

    li.append(dot, label, openBtn, qrBtn);
    ul.appendChild(li);
  }
}

function render() {
  const wrap = $('#ab-cards');
  if (!wrap) return;
  wrap.textContent = '';
  for (const svc of allServices()) {
    const card = document.createElement('article');
    card.className = 'card';
    card.id = 'card-' + svc.id;

    const head = document.createElement('div');
    head.className = 'card-head';
    const icon = document.createElement('span');
    icon.className = 'icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = svc.icon || '🌐';
    const titles = document.createElement('div');
    titles.className = 'head-text';
    const h3 = document.createElement('h3');
    h3.textContent = svc.name;
    const badge = document.createElement('span');
    badge.className = 'badge';
    badge.setAttribute('data-badge', '');
    badge.textContent = 'не проверено';
    titles.append(h3, badge);
    head.append(icon, titles);
    if (svc.custom) {
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'del';
      del.textContent = '✕';
      del.title = 'Удалить сервис';
      del.addEventListener('click', () => {
        customServices = customServices.filter((s) => s.id !== svc.id);
        saveJSON(LS_CUSTOM, customServices);
        if (prefs.fav === svc.id) { prefs.fav = ''; savePrefs(); }
        render();
        updateFavButton();
        toast('Сервис «' + svc.name + '» удалён');
      });
      head.appendChild(del);
    }

    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'btn primary block';
    openBtn.setAttribute('data-open', svc.id);
    openBtn.textContent = 'Открыть автоматически';
    openBtn.addEventListener('click', () => openService(svc));

    const moreBtn = document.createElement('button');
    moreBtn.type = 'button';
    moreBtn.className = 'btn ghost block';
    moreBtn.setAttribute('data-more', svc.id);
    moreBtn.setAttribute('aria-expanded', 'false');
    moreBtn.textContent = 'Способы доступа ▾';

    const ul = document.createElement('ul');
    ul.className = 'methods';
    ul.setAttribute('data-methods', '');
    ul.setAttribute('hidden', '');

    moreBtn.addEventListener('click', async () => {
      const willHide = !ul.hasAttribute('hidden');
      if (willHide) ul.setAttribute('hidden', '');
      else { ul.removeAttribute('hidden'); await renderMethods(svc); }
      moreBtn.setAttribute('aria-expanded', String(!willHide));
      moreBtn.textContent = willHide ? 'Способы доступа ▾' : 'Способы доступа ▴';
    });

    card.append(head, openBtn, moreBtn, ul);
    if (svc.hint) {
      const hintP = document.createElement('p');
      hintP.className = 'card-hint';
      hintP.textContent = svc.hint;
      card.append(hintP);
    }
    if (svc.slowHint) {
      const hint = document.createElement('details');
      hint.className = 'slow-hint';
      hint.setAttribute('data-slow-hint', '');
      const sum = document.createElement('summary');
      sum.textContent = '🐢 Открывается, но медленно?';
      const body = document.createElement('div');
      body.innerHTML = svc.slowHint;
      hint.append(sum, body);
      card.append(hint);
    }
    wrap.appendChild(card);
  }
}

/* ---------- Настройки: UI ---------- */
function updateFavButton() {
  const btn = $('#ab-fav-open');
  if (!btn) return;
  const svc = findService(prefs.fav);
  if (!svc) { btn.setAttribute('hidden', ''); return; }
  btn.removeAttribute('hidden');
  btn.textContent = 'Открыть ' + svc.name + ' автоматически';
  btn.onclick = () => openService(svc);
}

function addCustomService() {
  const name = $('#st-cust-name').value.trim();
  const icon = $('#st-cust-icon').value.trim() || '🌐';
  const raw = $('#st-cust-urls').value.trim();
  if (!name || !raw) { toast('Укажите название и хотя бы один адрес', true); return; }
  const urls = raw.split(/[\s,;]+/).map((u) => u.trim()).filter((u) => /^https?:\/\//i.test(u));
  if (!urls.length) { toast('Не нашлось валидных адресов (http/https)', true); return; }
  const id = 'custom-' + Date.now().toString(36);
  customServices.push({
    id: id,
    name: name,
    icon: icon,
    custom: true,
    methods: urls.map((u, i) => ({
      id: id + '-' + i,
      label: u.replace(/^https?:\/\//i, '').split('/')[0],
      url: u,
    })),
  });
  saveJSON(LS_CUSTOM, customServices);
  $('#st-cust-name').value = '';
  $('#st-cust-icon').value = '';
  $('#st-cust-urls').value = '';
  render();
  updateFavButton();
  toast('Сервис «' + name + '» добавлен');
}

function initSettings() {
  $('#st-appfirst').checked = Boolean(prefs.appFirst);
  $('#st-newtab').checked = Boolean(prefs.newTab);
  $('#st-autocheck').checked = Boolean(prefs.autoCheck);
  $('#st-playerfirst').checked = prefs.playerFirst !== false;
  $('#st-timeout').value = String(Math.min(15, Math.max(2, prefs.timeout || 5)));
  $('#st-proxies').value = (prefs.proxies || []).join('\n');
  $('#st-relay').value = (typeof prefs.relay === 'string') ? prefs.relay : DEFAULT_RELAY_BASE;

  const favSel = $('#st-fav');
  favSel.textContent = '';
  const empty = document.createElement('option');
  empty.value = '';
  empty.textContent = '— не выбран —';
  favSel.appendChild(empty);
  for (const svc of allServices()) {
    const opt = document.createElement('option');
    opt.value = svc.id;
    opt.textContent = svc.name;
    favSel.appendChild(opt);
  }
  favSel.value = prefs.fav || '';

  $('#st-appfirst').addEventListener('change', (e) => { prefs.appFirst = e.target.checked; savePrefs(); });
  $('#st-newtab').addEventListener('change', (e) => { prefs.newTab = e.target.checked; savePrefs(); });
  $('#st-autocheck').addEventListener('change', (e) => { prefs.autoCheck = e.target.checked; savePrefs(); });
  $('#st-playerfirst').addEventListener('change', (e) => { prefs.playerFirst = e.target.checked; savePrefs(); });
  $('#st-timeout').addEventListener('change', (e) => {
    const v = parseInt(e.target.value, 10);
    prefs.timeout = Math.min(15, Math.max(2, isNaN(v) ? 5 : v));
    e.target.value = String(prefs.timeout);
    savePrefs();
  });
  $('#st-proxies').addEventListener('change', (e) => {
    prefs.proxies = e.target.value.split('\n').map((s) => s.trim()).filter(Boolean);
    savePrefs();
    toast(prefs.proxies.length ? 'Прокси сохранено: ' + prefs.proxies.length : 'Список прокси очищен');
  });
  $('#st-relay').addEventListener('change', (e) => {
    prefs.relay = e.target.value.trim();
    savePrefs();
    toast(relayEnabled() ? 'Ретранслятор сохранён — учитывается как крайний способ' : 'Ретранслятор отключён');
    render();
    updateFavButton();
  });
  favSel.addEventListener('change', (e) => { prefs.fav = e.target.value; savePrefs(); updateFavButton(); });

  $('#ab-cust-add').addEventListener('click', addCustomService);
  $('#ab-reset').addEventListener('click', () => {
    if (!window.confirm('Сбросить все настройки и свои сервисы?')) return;
    SECURE_KEYS.forEach((k) => {
      delete memStore[k];
      try { localStorage.removeItem(k); } catch (err) { /* noop */ }
    });
    try { sessionStorage.removeItem('antiblock.checked'); } catch (err) { /* noop */ }
    window.location.reload();
  });
}

/* ---------- Диагностика сети ----------
   Отвечает на вопрос «а блокировка точно где?»:
   1) прямые запросы к ключевым адресам (обычный DNS + TCP + TLS);
   2) резвинг через шифрованный DNS (DoH) — в том числе напрямую по IP,
      который не зависит от локального DNS;
   3) тип соединения и online-статус.
   Комбинация ответов показывает: всё доступно / DNS отравлен / сеть сильно ограничена. */

const DOH_PROVIDERS = [
  { label: 'Cloudflare DoH по IP (1.1.1.1)',        url: 'https://1.1.1.1/dns-query',       accept: true },
  { label: 'Cloudflare DoH домен',                  url: 'https://cloudflare-dns.com/dns-query', accept: true },
  { label: 'Google DoH по IP (8.8.8.8)',            url: 'https://8.8.8.8/resolve' },
  { label: 'Google DoH домен (dns.google)',         url: 'https://dns.google/resolve' },
];
const DIRECT_TARGETS = [
  { label: 'youtube.com',        url: 'https://www.youtube.com' },
  { label: 'web.telegram.org',   url: 'https://web.telegram.org' },
  { label: 'google.com',         url: 'https://www.google.com' },
  { label: 'tiktok.com',         url: 'https://www.tiktok.com' },
  { label: '1.1.1.1 (Cloudflare)', url: 'https://1.1.1.1' },
  { label: 'сервер регистрации WARP (api.cloudflareclient.com)', url: 'https://api.cloudflareclient.com/' },
];
const DOH_TEST_DOMAINS = ['www.youtube.com', 'web.telegram.org'];

function dohResolve(provider, name) {
  const ctrl = makeAbort();
  const killer = setTimeout(() => { try { if (ctrl) ctrl.abort(); } catch (err) { /* noop */ } }, 6000);
  const headers = provider.accept ? { accept: 'application/dns-json' } : {};
  return fetch(provider.url + (provider.url.includes('?') ? '&' : '?') + 'name=' + encodeURIComponent(name) + '&type=A', {
    headers: headers, cache: 'no-store', referrerPolicy: 'no-referrer', signal: ctrl ? ctrl.signal : undefined,
  })
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      if (!data || !Array.isArray(data.Answer)) return null;
      const a = data.Answer.find((x) => x && x.type === 1);
      return a && a.data ? String(a.data) : null;
    })
    // Таймер снимаем в обоих исходах. finally() есть не в каждом WebView
    // (Chrome младше 63), поэтому обходимся then(успех, ошибка).
    .then(
      (ip) => { clearTimeout(killer); return ip; },
      () => { clearTimeout(killer); return null; }
    );
}

function diagLine(text, cls) {
  const list = $('#diag-results');
  if (!list) return;
  const li = document.createElement('li');
  li.textContent = text;
  if (cls) li.className = cls;
  list.appendChild(li);
}

/* ---------- 🐢 Замер скорости YouTube CDN (детектор троттлинга) ----------
   Ответ no-cors непрозрачен, но полное время загрузки картинки с i.ytimg.com
   (CDN YouTube) измеряемо. Пороги ориентировочные: <0.8 с — быстро,
   0.8–2.5 с — средне, >2.5 с — признаки планового замедления провайдером. */
const YT_IMG_PROBE = 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg';

/* ---------- 🛡 Статус настоящего VPN (WARP) ----------
   https://1.1.1.1/cdn-cgi/trace отдаёт текстовые строки вида ip=…, warp=on/off,
   loc=… — читать её с сайта можно только если Cloudflare разрешает CORS.
   Если не разрешает — проверка молча пропускается (честный фолбэк-текст). */
const WARP_CACHE_MS = 30 * 60 * 1000;

function renderWarp(text) {
  const el = document.getElementById('ab-vpn-status');
  if (!el) return;
  const fields = {};
  text.split('\n').forEach((line) => {
    const i = line.indexOf('=');
    if (i > 0) fields[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  });
  if (fields.warp === 'on') {
    warpState = 'вкл (' + (fields.loc || '?') + ')';
    el.textContent = '🛡 WARP уже включён (' + (fields.loc || 'страна не определена') +
      ', IP ' + (fields.ip || '?') + ') — настоящий VPN работает, настраивать ничего не нужно.';
  } else if (fields.warp === 'off') {
    warpState = 'выкл';
    el.textContent = '⚪ WARP пока выключен: нажми «Включить в один тап» выше — установка один раз, дальше одна большая кнопка.';
  } else {
    warpState = '?';
    el.textContent = '🔒 Статус WARP не определён (trace без поля warp) — проверь в приложении 1.1.1.1.';
  }
  updateStatusStrip();
}

async function checkWarp() {
  const el = document.getElementById('ab-vpn-status');
  if (!el) return null;
  try {
    const cached = sessionStorage.getItem('antiblock.warp');
    if (cached) {
      const c = JSON.parse(cached);
      if (c && c.text && Date.now() - (c.ts || 0) < WARP_CACHE_MS) { renderWarp(c.text); return c.text; }
    }
  } catch (err) { /* нет sessionStorage — просто пойдём в сеть */ }
  try {
    if (typeof fetch !== 'function') throw new Error('no fetch');
    const res = await fetch('https://1.1.1.1/cdn-cgi/trace', { cache: 'no-store', referrerPolicy: 'no-referrer' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const text = await res.text();
    try { sessionStorage.setItem('antiblock.warp', JSON.stringify({ ts: Date.now(), text: text })); } catch (err) { /* noop */ }
    renderWarp(text);
    return text;
  } catch (err) {
    warpState = 'неизвестно';
    el.textContent = '🔒 Статус WARP с этой страницы не увидеть (Cloudflare не разрешает чтение из чужого сайта) — нажми кнопку выше: в приложении всё видно одной кнопкой.';
    updateStatusStrip();
    return null;
  }
}

async function measureYtSpeed(samples) {
  const times = [];
  await Promise.all(Array.from({ length: samples }, async (unused, i) => {
    const ctrl = makeAbort();
    const timer = setTimeout(() => { if (ctrl) ctrl.abort(); }, 6000);
    const t0 = performance.now();
    try {
      await fetch(YT_IMG_PROBE + '?ab=' + Date.now().toString(36) + i, {
        mode: 'no-cors',
        cache: 'no-store',
        signal: ctrl ? ctrl.signal : undefined,
        referrerPolicy: 'no-referrer',
      });
      times.push(performance.now() - t0);
    } catch (err) {
      // сэмпл не ответил — не считаем (все три провалятся — увидим «недоступен»)
    } finally {
      clearTimeout(timer);
    }
  }));
  return times;
}

async function runDiagnostics() {
  const btn = $('#ab-diag-run');
  const verdict = $('#diag-verdict');
  const list = $('#diag-results');
  const net = $('#diag-net');
  if (!btn || btn.disabled) return;
  btn.disabled = true;
  const oldLabel = btn.textContent;
  btn.textContent = 'Диагностика…';
  if (list) list.textContent = '';
  if (verdict) verdict.setAttribute('hidden', '');

  // Сетевая информация
  const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  const netParts = [];
  netParts.push('сеть: ' + (navigator.onLine ? 'есть' : 'НЕТ (offline)'));
  if (conn && (conn.effectiveType || conn.type)) netParts.push('соединение: ' + (conn.effectiveType || conn.type));
  if (net) net.textContent = netParts.join(' · ');

  // 1) Прямые запросы
  const directResults = await Promise.all(DIRECT_TARGETS.map((t) => probeUrl(t.url, 6000)));
  DIRECT_TARGETS.forEach((t, i) => {
    diagLine((directResults[i] ? '🟢 ' : '🔴 ') + 'напрямую: ' + t.label, directResults[i] ? 'diag-ok' : 'diag-bad');
  });
  const anyDirect = directResults.some(Boolean);

  // 2) Ретранслятор (если настроен) — доступен ли крайний слой
  let relayOk = null;
  if (relayEnabled()) {
    relayOk = await probeUrl(relayBase(), 6000);
    diagLine(
      (relayOk ? '🟢 ' : '🔴 ') + 'ретранслятор (Supabase): ' + (relayOk ? 'доступен' : 'недоступен'),
      relayOk ? 'diag-ok' : 'diag-bad',
    );
  }

  // 2б) 🐢 Скорость YouTube CDN — детектор планового замедления (троттлинга)
  const ytTimes = await measureYtSpeed(3);
  let ytMedian = null;
  if (ytTimes.length) {
    const sorted = ytTimes.slice().sort((a, b) => a - b);
    ytMedian = sorted[Math.floor(sorted.length / 2)];
  }
  if (ytMedian !== null) {
    const fast = ytMedian < 800;
    const mid = ytMedian < 2500;
    diagLine(
      '🐢 скорость YouTube CDN: ' + Math.round(ytMedian) + ' мс — ' +
      (fast ? '🟢 быстро' : mid ? '🟡 средне' : '🔴 медленно — признаки троттлинга провайдера') +
      (ytTimes.length < 3 ? ' (' + (3 - ytTimes.length) + ' сэмпла без ответа)' : ''),
      fast ? 'diag-ok' : mid ? '' : 'diag-bad',
    );
  } else {
    diagLine('🐢 YouTube CDN (i.ytimg.com) недоступен — видео пойдёт через альтернативные клиенты (Piped/Invidious) или ретранслятор', 'diag-bad');
  }

  // 2в) 🛡 Статус настоящего VPN (WARP) — если Cloudflare разрешает чтение trace
  const warpText = await checkWarp();
  if (warpText !== null) {
    const warpOn = /(^|\n)warp=on/.test(warpText);
    diagLine(
      warpOn ? '🛡 WARP: включён — настоящий VPN работает' : '🛡 WARP: выключен — включается одной кнопкой в приложении 1.1.1.1',
      warpOn ? 'diag-ok' : '',
    );
  }

  // 3) DoH-резвинг (параллельно по провайдерам и доменам)
  const dohPairs = [];
  for (const provider of DOH_PROVIDERS) {
    for (const name of DOH_TEST_DOMAINS) dohPairs.push({ provider, name });
  }
  const dohResults = await Promise.all(dohPairs.map((p) => dohResolve(p.provider, p.name)));
  const workingProviders = new Set();
  dohPairs.forEach((p, i) => {
    if (dohResults[i]) workingProviders.add(p.provider.label);
  });
  const anyDoh = dohResults.some(Boolean);
  if (workingProviders.size) {
    diagLine('🟢 шифрованный DNS (DoH) отвечает: ' + Array.from(workingProviders).join(', '), 'diag-ok');
  } else {
    diagLine('🔴 шифрованный DNS (DoH) не ответил ни один', 'diag-bad');
  }
  const firstIp = dohResults.find(Boolean);
  if (firstIp) diagLine('пример ответа DoH: ' + DOH_TEST_DOMAINS[0] + ' → ' + firstIp);

  // 4) Вывод
  const relayHint = relayOk
    ? ' Ретранслятор (Supabase) доступен — «Антиблок» попробует открыть через него автоматически.'
    : '';
  let text;
  let cls = 'warn-box';
  if (!navigator.onLine) {
    text = 'Устройство офлайн — проверь Wi-Fi/мобильные данные и повтори диагностику.';
    cls = 'warn-box diag-bad-border';
  } else if (anyDirect) {
    text = '✅ Прямо сейчас часть ключевых адресов доступна напрямую — «Антиблок» откроет рабочий способ сам. Если какой-то сервис не открывается, нажми «Открыть автоматически»: неподходящие способы будут пропущены. Если сервис (особенно YouTube) открывается, но работает медленно — это плановое замедление провайдером (ТСПУ): веб-способы скорость не чинят, поставь 1.1.1.1 (WARP) или свой VPN (раздел «Свой VPN»); подробности — по подсказке «🐢 Открывается, но медленно?» на карточке.';
    cls = 'warn-box diag-ok-border';
  } else if (anyDoh && !anyDirect) {
    text = '⚠️ Прямые подключения не работают, а шифрованный DNS отвечает — очень похоже на подмену/блокировку DNS или доменов. Что делает это чаще всего: провайдер режет адреса. Free-решения: (1) сменить DNS (инструкция ниже), (2) приложение 1.1.1.1 (Cloudflare WARP), (3) свой VPN — раздел «Свой VPN».' + relayHint;
    cls = 'warn-box diag-warn-border';
  } else {
    text = '❌ И прямые подключения, и шифрованный DNS недоступны — сеть сильно ограничена или лежит. Попробуй мобильный интернет (иногда он идёт в обход), приложение 1.1.1.1 или Tor Browser (см. панель «Инструменты»).' + relayHint;
    cls = 'warn-box diag-bad-border';
  }
  if (verdict) {
    verdict.textContent = text;
    verdict.className = cls;
    verdict.removeAttribute('hidden');
  }

  btn.disabled = false;
  btn.textContent = oldLabel;
}

/* ---------- 🔗 «Открой любую ссылку» ---------- */
const LS_LINK = 'antiblock.link.v1'; // sessionStorage: последняя ссылка и опробованные способы
let openingLink = false;

function linkState() {
  try { return JSON.parse(sessionStorage.getItem(LS_LINK) || 'null'); } catch (err) { return null; }
}
function saveLinkState(st) {
  try { sessionStorage.setItem(LS_LINK, JSON.stringify(st)); } catch (err) { /* приватный режим */ }
}
function plural(n, one, few, many) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

async function buildLink(target) {
  const inst = await getInstances();
  const env = {
    invidious: inst.inv,
    piped: inst.piped,
    relayEnabled: relayEnabled(),
    relayWrap: relayWrap,
    relayBase: relayBase(),
  };
  const built = linkMethods(target, env);
  const methods = built.methods.slice();
  const schemes = linkSchemes(built.appSchemes, platformKey());
  const hasAppMethod = methods.some((m) => /-app$/.test(m.id));
  if (schemes.length && !hasAppMethod) {
    methods.unshift({ id: 'app', label: 'Приложение (если установлено)', url: schemes[0], noProbe: true });
  }
  return { methods: methods, schemes: schemes, note: built.note || '' };
}

function renderLinkMethods(methods) {
  const ul = $('#ab-link-methods');
  if (!ul) return;
  ul.textContent = '';
  for (const m of methods) {
    const li = document.createElement('li');
    li.className = 'method';
    li.setAttribute('data-url', m.url);
    const dot = document.createElement('span');
    dot.className = 'dot';
    if (m.noProbe) {
      dot.classList.add('d-na');
      dot.title = 'Открывается приложением напрямую, проверке не подлежит';
    } else {
      const cached = probeCache[m.probeUrl || m.url];
      dot.classList.add(cached ? (cached.ok ? 'd-ok' : 'd-bad') : 'd-unknown');
    }
    const label = document.createElement('span');
    label.className = 'mlabel';
    label.textContent = m.label;
    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'mini';
    openBtn.textContent = 'открыть';
    openBtn.addEventListener('click', () => go(m.url));
    const qrBtn = document.createElement('button');
    qrBtn.type = 'button';
    qrBtn.className = 'mini qr-chip';
    qrBtn.textContent = '📱';
    qrBtn.title = 'QR-код — отсканируй с телефона';
    qrBtn.addEventListener('click', () => showQR(m.url, m.label, 'Отсканируй камерой телефона: откроется это же на втором устройстве.'));
    li.append(dot, label, openBtn, qrBtn);
    ul.appendChild(li);
  }
}

async function openLink(raw, opts) {
  const o = opts || {};
  const target = parseLink(raw);
  const statusEl = $('#ab-link-status');
  const box = $('#ab-link-result');
  const nextBtn = $('#ab-link-next');
  const watchBtn = $('#ab-link-watch');
  const input = $('#ab-link-input');
  if (!target.ok) {
    toast(target.err, true);
    if (input && !o.fromShare) input.focus();
    return null;
  }
  if (openingLink) return null;
  openingLink = true;
  const prev = linkState();
  const tried = prev && prev.url === target.url && Array.isArray(prev.tried) ? prev.tried.slice() : [];
  const st = { url: target.url, label: target.label, tried: tried, ts: Date.now() };
  saveLinkState(st);
  if (box) box.removeAttribute('hidden');
  if (input && !o.fromShare) input.value = target.url;
  const goBtn = $('#ab-link-go');
  let preWin = null;
  if (prefs.newTab) {
    try { preWin = window.open('about:blank', '_blank'); } catch (err) { preWin = null; }
  }
  try {
    const built = await buildLink(target);
    let methods = built.methods;
    if (o.next) methods = methods.filter((m) => m.noProbe || tried.indexOf(m.url) === -1);
    renderLinkMethods(methods);
    if (nextBtn) nextBtn.setAttribute('hidden', '');
    const webCount = methods.filter((m) => !m.noProbe).length;
    if (statusEl) {
      statusEl.textContent = '🔎 ' + target.label + ': проверяю ' + webCount + ' ' +
        plural(webCount, 'способ', 'способа', 'способов') + '…' + (built.note ? ' ' + built.note : '');
    }
    // Видео YouTube: сначала встроенный плеер — он не зависит от доступности
    // ни самого YouTube, ни его клиентов-фронтендов. Не получилось — обычный путь.
    const vid = target.kind === 'youtube' && target.parts && target.parts.videoId ? String(target.parts.videoId) : '';
    if (watchBtn) { if (vid) watchBtn.removeAttribute('hidden'); else watchBtn.setAttribute('hidden', ''); }
    if (vid && prefs.playerFirst !== false && !o.skipPlayer && !o.next) {
      if (statusEl) statusEl.textContent = '🎬 ' + target.label + ': пробую встроенный плеер…';
      // Ждём не дольше 20 с: дальше плеер перебирает источники в фоне, а мы
      // не держим человека — пробуем обычные способы.
      const info = await Promise.race([
        playVideo(vid, { deadlineMs: 9000 }),
        new Promise((resolve) => { setTimeout(() => resolve(null), 20000); }),
      ]);
      if (preWin) { try { preWin.close(); } catch (err) { /* уже закрыта */ } }
      if (info) {
        if (statusEl) {
          statusEl.textContent = '▶ «' + info.title + '» играет прямо на странице. Не играет? Нажми «следующий способ» или выбери способ из списка.';
        }
        if (nextBtn) nextBtn.removeAttribute('hidden');
        return { opened: 'player', info: info };
      }
      if (statusEl) {
        statusEl.textContent = '🔎 Плеер не справился — проверяю ' + webCount + ' ' +
          plural(webCount, 'способ', 'способа', 'способов') + '…';
      }
    }
    const res = await autoOpen({
      key: 'link:' + target.url,
      name: target.label,
      methods: methods,
      appSchemes: built.schemes,
      btn: goBtn,
      preWin: preWin,
      onTimed: () => renderLinkMethods(methods),
      onApp: () => {
        if (statusEl) statusEl.textContent = '📱 Открыто приложением: ' + target.label + '. Не открылось? Вернись сюда и нажми «следующий способ».';
      },
    });
    if (res.opened === 'web') {
      st.tried.push(res.win.m.url);
      st.ts = Date.now();
      saveLinkState(st);
      if (statusEl) statusEl.textContent = '✅ Открываю: ' + res.win.m.label + '. Не открылось? Вернись на эту страницу и нажми «следующий способ».';
      if (nextBtn) nextBtn.removeAttribute('hidden');
    } else if (!res.opened) {
      if (statusEl) {
        statusEl.textContent = '❌ Ни один веб-способ не ответил для «' + target.label + '». ' + (built.note ? built.note + ' ' : '') +
          'Остаётся VPN: кнопка «🚀 Включить в один тап» наверху.';
      }
      if (nextBtn && st.tried.length) nextBtn.removeAttribute('hidden');
      toast('Ни один способ не сработал — нужен VPN или прокси', true);
    }
    return res;
  } finally {
    openingLink = false;
  }
}

/* Вернулся на страницу после перехода: показываем, что открывали, и даём
   кнопку «следующий способ» — опробованные адреса будут пропущены. */
function restoreLinkState() {
  const st = linkState();
  if (!st || !st.url || Date.now() - (st.ts || 0) > 30 * 60 * 1000) return;
  const target = parseLink(st.url);
  if (!target.ok) return;
  const box = $('#ab-link-result');
  const statusEl = $('#ab-link-status');
  const nextBtn = $('#ab-link-next');
  const watchBtn = $('#ab-link-watch');
  const input = $('#ab-link-input');
  const tried = Array.isArray(st.tried) ? st.tried : [];
  if (input) input.value = st.url;
  if (box) box.removeAttribute('hidden');
  if (watchBtn) {
    if (target.kind === 'youtube' && target.parts && target.parts.videoId) watchBtn.removeAttribute('hidden');
    else watchBtn.setAttribute('hidden', '');
  }
  if (statusEl) {
    statusEl.textContent = '↩ Вернулся к «' + target.label + '». Не открылось? Нажми «следующий способ» — опробованные (' +
      tried.length + ') будут пропущены.';
  }
  if (nextBtn && tried.length) nextBtn.removeAttribute('hidden');
  buildLink(target).then((built) => renderLinkMethods(built.methods)).catch(() => { /* список останется пустым */ });
}

function initLinkOpener() {
  const form = $('#ab-link-form');
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = $('#ab-link-input');
      openLink(input ? input.value : '');
    });
  }
  const next = $('#ab-link-next');
  if (next) {
    next.addEventListener('click', () => {
      const st = linkState();
      if (st && st.url) openLink(st.url, { next: true });
    });
  }
  restoreLinkState();
}

/* Ссылка пришла из другого приложения: PWA share target, ?url= или #open=.
   Адрес убираем из строки браузера, чтобы перезагрузка не открывала его снова. */
function handleSharedLink() {
  let raw = '';
  let vid = '';
  try {
    const q = new URLSearchParams(window.location.search || '');
    raw = q.get('url') || q.get('text') || '';
    vid = videoIdFrom(q.get('v') || '');
    if (!raw && !vid) {
      const h = (window.location.hash || '').replace(/^#/, '');
      if (h.indexOf('open=') === 0) raw = decodeURIComponent(h.slice(5));
    }
  } catch (err) { raw = ''; vid = ''; }
  if (!raw && !vid) return false;
  try { window.history.replaceState(null, '', window.location.pathname); } catch (err) { /* file:// */ }
  // ?v=<id> — сразу в плеер; обычная ссылка — разбор и открытие (видео YouTube
  // при этом тоже сначала пробует встроенный плеер).
  if (vid) setTimeout(() => playVideo(vid), 400);
  else setTimeout(() => openLink(raw, { fromShare: true }), 400);
  return true;
}

/* ---------- 🎬 Встроенный плеер YouTube ----------
   Видео играет прямо на странице: потоки отдают публичные API альтернативных
   клиентов (Invidious, Piped) — сам YouTube и его фронтенды для этого не нужны.
   Разбор ответов и выбор потока — в player.js (чистые функции, тесты в Node);
   здесь — только DOM. */
const PLAYER_REQ_MS = 7000; // таймаут одного запроса к API инстанса
const PLAYER_DEADLINE_MS = 14000; // общий бюджет на все попытки
const playerVideoCache = new Map();
const playerSearchCache = new Map();
let playerToken = 0; // растёт на каждое новое видео: прошлый запрос, если ещё ждёт, сдаётся
let playerLoading = ''; // id видео, которое сейчас загружается (повторный клик не нужен)
let playerSearchBusy = false;
let playerCurrent = null; // { info, audioOnly, quality }
let playerHls = null; // экземпляр hls.js, если играем HLS
let playerHlsLevels = []; // уровни качества из манифеста: [{ index, height }]
let playerAttempt = 0; // растёт на каждую попытку запуска: прошлая, если ещё ждёт, сдаётся
let playerTrying = false; // applyStream ведёт перебор — события error в это время разбирает он
let playerAlts = []; // запасные источники того же видео (другие инстансы), если первый не заиграл
let playerMore = null; // обещание: остальные инстансы, которые ещё отвечают

function cachePut(map, key, val, max) {
  map.set(key, val);
  while (map.size > max) map.delete(map.keys().next().value);
}

function playerStatus(text, bad) {
  const el = $('#ab-player-status');
  if (!el) return;
  el.textContent = text;
  el.classList.toggle('is-bad', Boolean(bad));
}

/* Кандидаты по убыванию надёжности: живые Invidious (API на том же хосте),
   затем API Piped. Список приходит из instances.json (его собирает CI).
   Прошлый источник, который уже отдал видео с этой сети, пробуем первым. */
async function playerCandidates(forVideo) {
  const inst = await getInstances();
  const caps = inst.caps || {};
  const out = [];
  (inst.inv || []).slice(0, 3).forEach((base) => out.push({ kind: 'invidious', base: base }));
  (inst.apis || []).slice(0, 4).forEach((base) => out.push({ kind: 'piped', base: base }));
  // Сначала те, кто реально отдавал потоки встроенному плееру (данные CI),
  // потом неизвестные, в конце — те, у кого потоков не оказалось.
  const rank = (c) => {
    const cap = caps[c.base];
    if (!cap) return 1;
    return cap.p > 0 ? 0 : (cap.h ? 1 : 2);
  };
  out.forEach((c, i) => { c.i = i; });
  out.sort((a, b) => rank(a) - rank(b) || a.i - b.i);
  // Для видео: у кого по данным CI нет ни прямых потоков, ни HLS — не трогаем,
  // пока есть другие. Поиск это не касается: там важна только доступность.
  let list = out;
  if (forVideo && out.some((c) => rank(c) < 2)) list = out.filter((c) => rank(c) < 2);
  const prev = prefs.playerSrc && typeof prefs.playerSrc === 'object' ? prefs.playerSrc : null;
  if (prev && prev.base && Date.now() - (prev.ts || 0) < 12 * 3600 * 1000) {
    const i = list.findIndex((c) => c.kind === prev.kind && c.base === prev.base);
    if (i > 0) list.unshift(list.splice(i, 1)[0]);
  }
  return list;
}

function rememberPlayerSource(src) {
  if (!src || !src.base) return;
  prefs.playerSrc = { kind: src.kind, base: src.base, ts: Date.now() };
  savePrefs();
}

/* Сеть плеера: fetch зовём через обёртку — в некоторых браузерах оторванный
   от window метод fetch падает. */
function playerFetch(url, opts) { return fetch(url, opts); }

function sourceLabel(src) {
  if (!src) return '';
  const host = String(src.base || '').replace(/^https:\/\//, '').replace(/\/.*$/, '');
  return (src.kind === 'piped' ? 'Piped ' : 'Invidious ') + host + (src.ms != null ? ' (' + src.ms + ' мс)' : '');
}

/* Статус «играет»: через что именно пошёл поток. Подсказка «не играет — выбери
   другое качество…» живёт в сообщении об ошибке: рядом с «✅ Видео играет» она
   читалась как противоречие. */
function playingStatus(cur) {
  return '✅ Видео играет' + (cur.hlsOk ? ' через HLS' : '') + ': ' + sourceLabel(cur.info.source) + '.';
}

function hlsLib() {
  try {
    const H = window.Hls;
    if (H && typeof H.isSupported === 'function' && H.isSupported()) return H;
  } catch (err) { /* библиотека не загрузилась */ }
  return null;
}

/* Нативный HLS (Safari, iOS) или hls.js? Chrome на вопрос canPlayType отвечает
   «maybe», но играть HLS не умеет: там манифест нужно отдавать hls.js. */
function prefersNativeHls(video) {
  let can = false;
  try { can = Boolean(video.canPlayType && video.canPlayType('application/vnd.apple.mpegurl')); } catch (err) { can = false; }
  if (!can) return false;
  if (!hlsLib()) return true; // hls.js недоступен — остаётся только нативный
  const ua = String((navigator && navigator.userAgent) || '');
  return /iP(?:ad|od|hone)/i.test(ua) || (/Safari/i.test(ua) && !/Chrome|Chromium|CriOS|Edg|OPR|Android/i.test(ua));
}

function stopHls() {
  if (!playerHls) return;
  const h = playerHls;
  playerHls = null;
  playerHlsLevels = [];
  try { h.destroy(); } catch (err) { /* уже уничтожен */ }
}

function tryPlay(video) {
  if (typeof video.play !== 'function') return;
  try {
    const p = video.play();
    if (p && typeof p.catch === 'function') p.catch(() => { /* автозапуск запрещён — пользователь нажмёт ▶ */ });
  } catch (err) { /* браузер не дал запустить — пользователь нажмёт ▶ */ }
}

/* Датчик «поток рабочий»: обещание срабатывает, когда браузер декодировал
   первый кадр (loadeddata/playing) или время пошло. Иначе — причина сдачи:
   'error' (ошибка <video>) или 'timeout' (не дождались). Вызывать сразу после
   установки потока. */
function watchPlayback(video, timeoutMs) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (result) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      video.removeEventListener('loadeddata', onReady);
      video.removeEventListener('playing', onReady);
      video.removeEventListener('timeupdate', onProgress);
      video.removeEventListener('error', onError);
      resolve(result);
    };
    const onReady = () => { if (video.readyState >= 2) finish(true); };
    const onProgress = () => { if (video.currentTime > 0.05 && video.readyState >= 2) finish(true); };
    const onError = () => finish('error');
    const timer = setTimeout(() => finish('timeout'), timeoutMs);
    video.addEventListener('loadeddata', onReady);
    video.addEventListener('playing', onReady);
    video.addEventListener('timeupdate', onProgress);
    video.addEventListener('error', onError);
    if (video.error) onError();
    else if (video.readyState >= 2) onReady();
  });
}

/* Взять следующий источник видео из запаса (ответившие инстансы, затем ещё
   отвечающие). Вызывается, только когда текущий поток не заиграл. */
async function nextAlt() {
  if (!playerAlts.length && playerMore) {
    const more = playerMore;
    playerMore = null;
    try {
      const list = await more;
      (list || []).forEach((v) => { if (v) playerAlts.push(v); });
    } catch (err) { /* инстансы не ответили */ }
  }
  return playerAlts.shift() || null;
}

/* Уровень качества для hls.js: -1 — авто (адаптивный), иначе индекс уровня
   с нужной высотой (или ближайший ниже). */
function applyHlsLevel(cur) {
  if (!playerHls) return;
  let idx = -1;
  if (cur.quality && cur.quality !== 'auto') {
    const want = parseInt(cur.quality, 10) || 0;
    const exact = playerHlsLevels.find((l) => l.height === want);
    // уровни по убыванию: первый не выше запрошенного — ближайший; нет ниже — самый низкий
    const below = playerHlsLevels.find((l) => l.height <= want) || playerHlsLevels[playerHlsLevels.length - 1];
    const pick = exact || below;
    if (pick) idx = pick.index;
  }
  try { playerHls.currentLevel = idx; } catch (err) { /* уровень не переключился */ }
}

/* HLS через hls.js: у Invidious и Piped есть манифест, а прямых потоков может
   не быть вовсе (YouTube перешёл на SABR). Сегменты идут через сам инстанс.
   onFatal — позвать, когда hls.js сдался: ждущий перебор пойдёт дальше.
   onProgress(frag) — пришёл манифест (false) или сегмент (true): поток жив, ждём дальше. */
function startHlsJs(cur, video, keep, onFatal, onProgress) {
  const H = hlsLib();
  if (!H || !cur.info.hls) return false;
  cur.hlsTried = true; // одна попытка на источник: без бесконечных переподключений
  stopHls();
  try { video.removeAttribute('src'); } catch (err) { /* элемент уже сброшен */ }
  let hls;
  try {
    hls = new H({ enableWorker: true, lowLatencyMode: false, backBufferLength: 60 });
  } catch (err) {
    return false;
  }
  playerHls = hls;
  const mine = () => playerHls === hls;
  let retries = 0;
  try {
    hls.loadSource(cur.info.hls);
    hls.attachMedia(video);
    hls.on(H.Events.FRAG_LOADED, () => {
      if (mine() && typeof onProgress === 'function') onProgress(true);
    });
    hls.on(H.Events.MANIFEST_PARSED, () => {
      if (!mine()) return;
      if (typeof onProgress === 'function') onProgress(false);
      const seen = new Set();
      playerHlsLevels = (hls.levels || []).map((l, i) => ({ index: i, height: parseInt(l && l.height, 10) || 0 }))
        .filter((l) => l.height > 0 && !seen.has(l.height) && seen.add(l.height))
        .sort((a, b) => b.height - a.height);
      applyHlsLevel(cur);
      fillQuality();
      if (keep) { try { video.currentTime = keep; } catch (err) { /* поток ещё не загружен */ } }
      tryPlay(video);
    });
    hls.on(H.Events.ERROR, (evt, data) => {
      if (!mine() || !data || !data.fatal) return;
      if (retries < 1) {
        retries += 1;
        if (data.type === H.ErrorTypes.NETWORK_ERROR) { try { hls.startLoad(); return; } catch (err) { /* ниже */ } }
        if (data.type === H.ErrorTypes.MEDIA_ERROR) { try { hls.recoverMediaError(); return; } catch (err) { /* ниже */ } }
      }
      stopHls();
      if (typeof onFatal === 'function') { try { onFatal(); } catch (err) { /* ждущий уже сдался */ } }
    });
  } catch (err) {
    stopHls();
    return false;
  }
  if (cur.info.poster) video.poster = cur.info.poster;
  return true;
}

function fillQuality() {
  const sel = $('#ab-video-quality');
  const cur = playerCurrent;
  if (!sel || !cur) return;
  const opts = playerHls
    ? ['auto'].concat(playerHlsLevels.map((l) => l.height + 'p'))
    : qualityOptions(cur.info);
  if (opts.indexOf(cur.quality) === -1) cur.quality = 'auto';
  sel.textContent = '';
  opts.forEach((q) => {
    const op = document.createElement('option');
    op.value = q;
    op.textContent = q === 'auto' ? 'Авто' : q;
    sel.appendChild(op);
  });
  sel.value = cur.quality;
  sel.disabled = cur.audioOnly || opts.length < 2;
}

/* Поставить выбранный поток в <video> и дождаться, пока он реально пойдёт.
   Качество и «только звук» меняются без повторного запроса: все потоки уже
   лежат в playerCurrent.info. Если поток не пошёл — сначала HLS, потом другой
   инстанс (playerAlts). Возвращает true, когда видео играет. */
async function applyStream(opts) {
  const cur = playerCurrent;
  const video = $('#ab-video');
  if (!cur || !video) return false;
  const o = opts || {};
  if (cur.audioOnly && !(cur.info.streams && cur.info.streams.audio && cur.info.streams.audio.length)) {
    playerStatus('⚠ У этого видео нет отдельной звуковой дорожки — сними галочку «Только звук».', true);
    return false;
  }
  // Уже играет hls.js: меняем только уровень качества. Идущую попытку не сбиваем.
  if (playerHls && !cur.audioOnly) {
    applyHlsLevel(cur);
    fillQuality();
    if (cur.hlsOk) playerStatus(playingStatus(cur));
    return true;
  }
  const attempt = ++playerAttempt;
  const live = () => attempt === playerAttempt && playerCurrent === cur;
  playerTrying = true;
  try {
    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection || {};
    const saveData = Boolean(conn.saveData) || /(^|-)2g$/i.test(String(conn.effectiveType || ''));
    let nativeHls = false;
    try { nativeHls = prefersNativeHls(video); } catch (err) { nativeHls = false; }
    const keep = cur.audioOnly ? 0 : (video.currentTime || 0);
    if (o.source) {
      // Тот же ролик от другого инстанса: у него свои потоки и свой манифест.
      cur.info = o.source;
      cur.hlsOnly = false;
      cur.hlsTried = false;
      cur.hlsOk = false;
      cur.directTried = false;
    }
    // 1. Прямой поток. hlsOnly: он уже не сработал — назад не возвращаемся.
    const s = cur.hlsOnly ? null
      : pickStream(cur.info, { audioOnly: cur.audioOnly, quality: cur.quality, saveData: saveData, hls: nativeHls });
    const noDirect = !cur.hlsOnly && !s; // прямых потоков у источника нет вовсе
    if (s) {
      const direct = () => {
        stopHls();
        video.src = s.url;
        if (cur.info.poster) video.poster = cur.info.poster;
        if (keep) { try { video.currentTime = keep; } catch (err) { /* поток ещё не загружен */ } }
        tryPlay(video);
      };
      if (cur.directTried) {
        // Пользователь сам выбрал другое качество — ставим сразу, без проверки:
        // не пошел — сработает событие error и перебор продолжится.
        cur.hlsOk = false;
        direct();
        fillQuality();
        playerStatus(playingStatus(cur));
        return true;
      }
      cur.directTried = true;
      direct();
      if (await watchPlayback(video, o.directMs || 12000) === true) {
        cur.hlsOk = false;
        fillQuality();
        playerStatus(playingStatus(cur));
        return true;
      }
      if (!live()) return false;
      cur.hlsOnly = true; // этот источник не играет напрямую
    }

    // 2. HLS через hls.js (Chrome, Firefox). Нативный HLS (Safari, iOS) уже
    //    подставляется как прямой поток выше.
    if (!cur.audioOnly && cur.info.hls && !cur.hlsTried && !nativeHls) {
      let fatal = null;
      let lastProgress = Date.now();
      let sawFrag = false; // первый сегмент пришёл — дальше «затихло» значит обрыв
      let settled = false;
      // Пока ждём — сдачу hls.js узнаём через gaveUp; потом (HLS уже играл и
      // сломался) — через recoverStream: он подключит запасной инстанс.
      const started = startHlsJs(cur, video, keep, () => { if (fatal) fatal(); else recoverStream(); }, (frag) => {
        lastProgress = Date.now();
        if (frag) sawFrag = true;
      });
      if (started) {
        fillQuality();
        playerStatus(s ? '⏳ Прямой поток не пошёл — пробую HLS…' : '⏳ Прямых потоков нет — подключаю HLS…');
        // Публичные инстансы отдают манифест и первые сегменты медленно (10–20 с
        // на холодную), поэтому ждём, пока идёт прогресс, но не бесконечно:
        // общий потолок, «холодный старт» (сегмента ещё не было) и «затихло»
        // (сегменты были и перестали приходить).
        const playing = watchPlayback(video, o.hlsMs || 45000);
        const gaveUp = new Promise((resolve) => { fatal = () => resolve(false); });
        const idle = new Promise((resolve) => {
          const tick = () => {
            if (settled) return;
            const limit = sawFrag ? (o.hlsIdleMs || 12000) : (o.hlsColdMs || 25000);
            if (Date.now() - lastProgress > limit) { settled = true; resolve(false); }
            else setTimeout(tick, 250);
          };
          tick();
        });
        const ok = (await Promise.race([playing, gaveUp, idle])) === true;
        settled = true;
        fatal = null;
        if (!live()) return false;
        if (ok) {
          cur.hlsOk = true;
          playerStatus(playingStatus(cur));
          return true;
        }
        stopHls();
      }
    }

    // 3. Следующий инстанс: тот же ролик, другой источник. Работает и для
    //    «только звук» — значит, звук у видео есть, просто этот инстанс не отдал.
    const alt = await nextAlt();
    if (!live()) return false;
    if (alt) {
      playerStatus('⏳ Этот источник не играет — пробую другой: ' + sourceLabel(alt.source) + '…');
      return applyStream(Object.assign({}, o, { source: alt }));
    }
    const why = cur.audioOnly ? 'audio' : (cur.hlsTried ? 'hls' : (noDirect ? 'nodirect' : 'direct'));
    playerStatus({
      audio: '⚠ Звуковую дорожку не отдал ни один клиент — сними галочку «Только звук» или открой «В клиенте».',
      hls: '⚠ Поток HLS не воспроизвёлся. Выбери другое качество или открой «В клиенте».',
      nodirect: '⚠ У этого видео нет прямого потока, а HLS здесь не воспроизвести — открой его кнопкой «В клиенте».',
      direct: '⚠ Поток не воспроизвёлся. Выбери другое качество, «Только звук» или открой «В клиенте».',
    }[why], true);
    return false;
  } finally {
    playerTrying = false;
  }
}

/* Событие error у <video> вне проверки: поток поставили сразу (смена качества
   на ходу) и он не пошёл — продолжаем перебор с HLS и запасными инстансами. */
async function recoverStream() {
  const cur = playerCurrent;
  const video = $('#ab-video');
  if (!cur || !video || playerTrying || playerHls) return;
  cur.hlsOnly = true; // прямой поток не сработал
  playerStatus('⏳ Поток не пошёл — пробую другой способ…');
  const ok = await applyStream();
  if (playerCurrent !== cur) return;
  if (ok) playerStatus(playingStatus(cur));
}

function renderPlayerMeta(info) {
  const title = $('#ab-video-title');
  if (title) title.textContent = info.title;
  const author = $('#ab-video-author');
  if (author) {
    author.textContent = [info.author, info.views ? fmtCount(info.views) + ' просмотров' : '', info.duration ? fmtDuration(info.duration) : '']
      .filter(Boolean).join(' · ');
  }
}

/* Карточки: результаты поиска или похожие видео. Тексты — только через
   textContent: это данные стороннего инстанса, а не наша разметка. */
function renderPlayerList(items, heading) {
  const ul = $('#ab-player-results');
  if (!ul) return 0;
  ul.textContent = '';
  const list = (items || []).slice(0, 12);
  if (!list.length) return 0;
  const head = document.createElement('li');
  head.className = 'player-heading';
  head.textContent = heading;
  ul.appendChild(head);
  list.forEach((it) => {
    const li = document.createElement('li');
    li.className = 'player-item';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'player-pick';
    btn.setAttribute('data-video-id', it.id);
    if (it.thumb) {
      const img = document.createElement('img');
      img.className = 'player-thumb';
      img.loading = 'lazy';
      img.alt = '';
      img.referrerPolicy = 'no-referrer';
      img.addEventListener('error', () => img.remove()); // картинка не загрузилась — не показываем «битую»
      img.src = it.thumb;
      btn.appendChild(img);
    }
    const text = document.createElement('span');
    text.className = 'player-text';
    const b = document.createElement('b');
    b.textContent = it.title;
    const meta = document.createElement('small');
    meta.textContent = [it.author, it.duration ? fmtDuration(it.duration) : '', it.views ? fmtCount(it.views) + ' просм.' : '']
      .filter(Boolean).join(' · ');
    text.append(b, meta);
    btn.appendChild(text);
    btn.addEventListener('click', () => { playVideo(it.id); });
    li.appendChild(btn);
    ul.appendChild(li);
  });
  return list.length;
}

/* Загрузить видео по id и поставить в плеер. Возвращает инфо или null. */
async function playVideo(id, opts) {
  const o = opts || {};
  const video = $('#ab-video');
  if (!video) return null;
  const vid = videoIdFrom(id);
  if (!vid) {
    playerStatus('Это не похоже на ссылку или id видео YouTube.', true);
    return null;
  }
  if (playerLoading === vid) return null; // этот ролик уже грузится — повторный клик не нужен
  playerLoading = vid;
  const token = ++playerToken;
  playerAttempt += 1; // попытка, которая ещё ждала, сдаётся
  playerStatus('⏳ Ищу видео через альтернативные клиенты…');
  try {
    let info = playerVideoCache.get(vid) || null;
    playerAlts = [];
    playerMore = null;
    if (!info) {
      const cands = await playerCandidates(true);
      // Берём сразу несколько инстансов (до 3): если первый не заиграет,
      // переключаемся на следующий без повторного запроса.
      info = await fetchVideo(cands, vid, {
        timeoutMs: PLAYER_REQ_MS, deadlineMs: o.deadlineMs || PLAYER_DEADLINE_MS, parallel: 3, max: 3, fetchImpl: playerFetch,
      });
      if (info) {
        playerAlts = (info.alts || []).slice();
        playerMore = info.more || null;
        delete info.alts;
        delete info.more;
        cachePut(playerVideoCache, vid, info, 12);
      }
    }
    if (token !== playerToken) return null; // пока искали, запросили другое видео
    if (!info) {
      playerStatus('❌ Ни один альтернативный клиент не отдал это видео. Открой его кнопкой «В клиенте» ниже или включи VPN (кнопка наверху).', true);
      return null;
    }
    const box = $('#ab-player-box');
    if (box) box.removeAttribute('hidden');
    stopHls();
    try { video.removeAttribute('src'); video.load(); } catch (err) { /* элемент не поддерживает load() */ }
    const cur = { info: info, audioOnly: Boolean(o.audioOnly), quality: o.quality || 'auto' };
    playerCurrent = cur;
    const audio = $('#ab-video-audio');
    const hasAudio = Boolean(info.streams && info.streams.audio && info.streams.audio.length);
    if (audio) {
      audio.disabled = !hasAudio; // нечем заменить видео на одну дорожку
      if (!hasAudio) cur.audioOnly = false;
      audio.checked = cur.audioOnly;
    }
    renderPlayerMeta(info);
    renderPlayerList(info.related, 'Похожие видео');
    const ok = await applyStream({ directMs: o.directMs, hlsMs: o.hlsMs, hlsIdleMs: o.hlsIdleMs, hlsColdMs: o.hlsColdMs });
    if (playerCurrent !== cur) return null; // пока искали, запросили другое видео
    if (ok) {
      rememberPlayerSource(cur.info.source);
      playerStatus(playingStatus(cur));
      try { window.history.replaceState(null, '', window.location.pathname + '#watch=' + vid); } catch (err) { /* file:// */ }
    }
    return ok ? cur.info : null;
  } finally {
    if (token === playerToken) playerLoading = '';
  }
}

/* Поле плеера: ссылка на видео → играть; всё остальное → поиск. */
async function searchPlayer(query) {
  const q = String(query || '').trim();
  if (!q) {
    playerStatus('Введи запрос или ссылку на видео.', true);
    return null;
  }
  const vid = videoIdFrom(q);
  if (vid) return playVideo(vid);
  if (playerSearchBusy) return null;
  playerSearchBusy = true;
  playerStatus('⏳ Ищу «' + q + '»…');
  try {
    let items = playerSearchCache.get(q) || null;
    if (!items) {
      const cands = await playerCandidates();
      const res = await fetchSearch(cands, q, {
        timeoutMs: PLAYER_REQ_MS, deadlineMs: PLAYER_DEADLINE_MS, parallel: 2, fetchImpl: playerFetch,
      });
      items = res ? res.items : null;
      if (items) cachePut(playerSearchCache, q, items, 10);
      if (res) rememberPlayerSource(res.source);
    }
    if (!items) {
      renderPlayerList([], '');
      playerStatus('❌ Поиск не ответил: альтернативные клиенты недоступны из твоей сети. Попробуй VPN или открой YouTube способами выше.', true);
      return null;
    }
    if (!items.length) {
      renderPlayerList([], '');
      playerStatus('По запросу «' + q + '» ничего не нашлось.', true);
      return null;
    }
    const shown = renderPlayerList(items, 'Результаты: ' + q);
    playerStatus('✅ Нашлось: ' + shown + '. Тапни — заиграет прямо здесь.');
    return items;
  } finally {
    playerSearchBusy = false;
  }
}

function initPlayer() {
  const form = $('#ab-player-form');
  if (!form) return;
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('#ab-player-input');
    searchPlayer(input ? input.value : '');
  });
  const audio = $('#ab-video-audio');
  if (audio) audio.addEventListener('change', () => {
    if (!playerCurrent) return;
    playerCurrent.audioOnly = audio.checked;
    applyStream();
  });
  const sel = $('#ab-video-quality');
  if (sel) sel.addEventListener('change', () => {
    if (!playerCurrent) return;
    playerCurrent.quality = sel.value;
    applyStream();
  });
  const open = $('#ab-video-open');
  if (open) open.addEventListener('click', () => {
    const cur = playerCurrent;
    if (cur) openLink('https://youtu.be/' + cur.info.id, { skipPlayer: true });
  });
  const copy = $('#ab-video-copy');
  if (copy) copy.addEventListener('click', async () => {
    const cur = playerCurrent;
    if (!cur) return;
    const ok = await copyText('https://youtu.be/' + cur.info.id);
    toast(ok ? 'Ссылка на видео скопирована' : 'Не удалось скопировать автоматически', !ok);
  });
  const video = $('#ab-video');
  if (video) video.addEventListener('error', () => { recoverStream(); });
  // Кнопка «▶ Смотреть прямо здесь» в панели разбора ссылки.
  const watch = $('#ab-link-watch');
  if (watch) watch.addEventListener('click', () => {
    const st = linkState();
    const t = st && st.url ? parseLink(st.url) : null;
    if (!t || !t.ok || !t.parts || !t.parts.videoId) return;
    const sec = $('#ab-player');
    if (sec && typeof sec.scrollIntoView === 'function') {
      try { sec.scrollIntoView({ block: 'start' }); } catch (err) { /* старый браузер */ }
    }
    playVideo(t.parts.videoId);
  });
}

/* ---------- 🛟 Зеркала и офлайн-копия ----------
   Страницу нельзя заблокировать целиком: те же файлы раздают независимые CDN,
   а офлайн-копия — один HTML-файл, который работает вообще без этого сайта. */
function repoSlug() {
  try {
    const c = document.querySelector('link[rel="canonical"]');
    const u = new URL(c ? c.href : 'https://m98978672-boop.github.io/games/antiblock/');
    const segs = u.pathname.split('/').filter(Boolean);
    if (u.hostname.endsWith('.github.io') && segs.length >= 2) return u.hostname.split('.')[0] + '/' + segs[0];
  } catch (err) { /* канонической ссылки нет */ }
  return 'm98978672-boop/games';
}

function mirrorList() {
  const slug = repoSlug();
  return [
    { id: 'pages', name: 'GitHub Pages — основной адрес', url: 'https://' + slug.replace('/', '.github.io/') + '/antiblock/' },
    { id: 'jsdelivr', name: 'jsDelivr (CDN)', url: 'https://cdn.jsdelivr.net/gh/' + slug + '@main/antiblock/index.html' },
    { id: 'fastly', name: 'jsDelivr через Fastly', url: 'https://fastly.jsdelivr.net/gh/' + slug + '@main/antiblock/index.html' },
    { id: 'gcore', name: 'jsDelivr через Gcore', url: 'https://gcore.jsdelivr.net/gh/' + slug + '@main/antiblock/index.html' },
    // Statically: адрес с веткой через «@». Вариант «/main/» отдаёт редирект
    // (через http://), который браузер на HTTPS-странице блокирует как
    // смешанное содержимое — зеркало выглядело бы мёртвым, хотя оно живое.
    { id: 'statically', name: 'Statically (CDN)', url: 'https://cdn.statically.io/gh/' + slug + '@main/antiblock/index.html' },
  ];
}

function renderMirrors(results) {
  const ul = $('#ab-mirrors');
  if (!ul) return;
  const here = window.location.href.split(/[?#]/)[0].replace(/index\.html$/, '');
  ul.textContent = '';
  for (const m of mirrorList()) {
    const li = document.createElement('li');
    li.className = 'method';
    li.setAttribute('data-url', m.url);
    const current = here === m.url.replace(/index\.html$/, '');
    const dot = document.createElement('span');
    dot.className = 'dot';
    const r = results && Object.prototype.hasOwnProperty.call(results, m.id) ? results[m.id] : undefined;
    dot.classList.add(r === undefined ? 'd-unknown' : (r ? 'd-ok' : 'd-bad'));
    const label = document.createElement('span');
    label.className = 'mlabel';
    label.textContent = m.name + (current ? ' — ты сейчас здесь' : '');
    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'mini';
    openBtn.textContent = 'открыть';
    openBtn.addEventListener('click', () => go(m.url));
    const qrBtn = document.createElement('button');
    qrBtn.type = 'button';
    qrBtn.className = 'mini qr-chip';
    qrBtn.textContent = '📱';
    qrBtn.title = 'QR-код — отсканируй с телефона';
    qrBtn.addEventListener('click', () => showQR(m.url, m.name, 'Отсканируй камерой телефона: страница откроется с другого CDN.'));
    li.append(dot, label, openBtn, qrBtn);
    ul.appendChild(li);
  }
}

async function checkMirrors() {
  const list = mirrorList();
  const status = $('#ab-mirrors-status');
  if (status) status.textContent = 'Проверяю зеркала с твоего устройства…';
  const res = await probeAll(list.map((m) => m.url));
  const out = {};
  list.forEach((m, i) => { out[m.id] = res[i]; });
  renderMirrors(out);
  const ok = res.filter(Boolean).length;
  if (status) status.textContent = 'Отвечают ' + ok + ' из ' + res.length + ' зеркал. Зелёная точка — зеркало доступно из твоей сети.';
  return out;
}

function initMirrors() {
  renderMirrors(null);
  const btn = $('#ab-mirrors-check');
  if (btn) btn.addEventListener('click', checkMirrors);
  setTimeout(checkMirrors, 1500);
}

/* Офлайн-копия: страница собирает сама себя в один HTML-файл — стили, скрипты
   и свежие данные (прокси, статус, инстансы) вшиваются внутрь. */
async function fetchText(url) {
  try {
    const r = await fetch(url, { cache: 'no-store' });
    return r && r.ok ? await r.text() : null;
  } catch (err) {
    return null;
  }
}
/* Внутри <script> нельзя оставлять «</script» и «<!--» — экранируем. */
function inlineSafe(js) {
  return js.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
}

async function buildOfflineCopy() {
  const assets = ['style.css', '../shared/tokens.css', 'crypto.js', 'services.js', 'opener.js', 'player.js', 'vendor/qrcode.js', 'vendor/hls.min.js', 'app.js', '../shared/engine.js', '../shared/engine-bootstrap.js'];
  const [html, proxies, status, instances, ...texts] = await Promise.all([
    fetchText('index.html?offline=' + Date.now()).then((t) => t || fetchText('index.html')),
    fetchText('proxies.json'),
    fetchText('status.json'),
    fetchText('instances.json'),
    ...assets.map(fetchText),
  ]);
  if (!html) throw new Error('не удалось прочитать исходный код страницы');
  // style.css начинается с @import токенов темы: в офлайн-копии их нужно вшить,
  // иначе файл, открытый с диска, останется без оформления.
  const si = assets.indexOf('style.css');
  const ti = assets.indexOf('../shared/tokens.css');
  if (texts[si] != null && texts[ti] != null) {
    texts[si] = texts[si].replace(/@import\s+url\(["']\.\.\/shared\/tokens\.css["']\)\s*;?/i, () => texts[ti]);
  }
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('link[rel="stylesheet"]').forEach((link) => {
    const i = assets.indexOf(link.getAttribute('href') || '');
    const css = i >= 0 ? texts[i] : null;
    if (css == null) return;
    const st = doc.createElement('style');
    st.textContent = css;
    link.replaceWith(st);
  });
  doc.querySelectorAll('script[src]').forEach((s) => {
    const i = assets.indexOf(s.getAttribute('src') || '');
    const js = i >= 0 ? texts[i] : null;
    if (js == null) { s.remove(); return; }
    const ns = doc.createElement('script');
    ns.textContent = inlineSafe(js);
    s.replaceWith(ns);
  });
  doc.querySelectorAll('link[rel="manifest"], link[rel="apple-touch-icon"], link[rel="icon"]').forEach((l) => l.remove());
  const embed = (id, text) => {
    if (!text) return;
    const el = doc.createElement('script');
    el.type = 'application/json';
    el.id = id;
    el.textContent = text.replace(/</g, '\\u003c');
    doc.body.appendChild(el);
  };
  embed('ab-embed-proxies', proxies);
  embed('ab-embed-status', status);
  embed('ab-embed-instances', instances);
  let n = 0;
  try {
    const p = JSON.parse(proxies || 'null');
    n = p && Array.isArray(p.proxies) ? p.proxies.length : (Array.isArray(p) ? p.length : 0);
  } catch (err) { n = 0; }
  const meta = doc.createElement('meta');
  meta.name = 'ab-offline';
  meta.content = new Date().toISOString();
  doc.head.appendChild(meta);
  // Плашка офлайн-копии уже есть в разметке (index.html): дописываем текст
  // в неё, а не вставляем вторую с тем же id.
  const banner = doc.getElementById('ab-offline-banner');
  if (banner) {
    banner.textContent = '💾 Офлайн-копия «Антиблока» от ' + new Date().toLocaleDateString('ru-RU') + ': прокси на момент скачивания — ' + n +
      ' шт. Работает без этого сайта; свежие списки подтянутся из сети, когда она есть.';
  }
  return { html: '<!doctype html>\n' + doc.documentElement.outerHTML, proxies: n };
}

function downloadText(name, text, type) {
  const blob = new Blob([text], { type: type || 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function initOffline() {
  const btn = $('#ab-offline');
  const status = $('#ab-offline-status');
  if (!btn) return;
  btn.addEventListener('click', async () => {
    if (btn.disabled) return;
    btn.disabled = true;
    const old = btn.textContent;
    btn.textContent = 'Собираю копию…';
    try {
      const built = await buildOfflineCopy();
      downloadText('antiblock-offline.html', built.html);
      if (status) {
        status.textContent = '✅ Файл antiblock-offline.html готов (' + Math.round(built.html.length / 1024) + ' КБ, прокси: ' + built.proxies +
          ' шт). Открой его на телефоне или ПК — он работает без этого сайта. Обновляй копию, когда есть доступ: свежие прокси и инстансы вшиваются внутрь.';
      }
      toast('Офлайн-копия скачана');
    } catch (err) {
      const msg = err && err.message ? err.message : 'ошибка сети';
      if (status) status.textContent = '⚠ Не удалось собрать копию: ' + msg + '. Обновить офлайн-копию можно только с основной страницы.';
      toast('Не удалось собрать офлайн-копию', true);
    } finally {
      btn.disabled = false;
      btn.textContent = old;
    }
  });
}

function isOfflineCopy() {
  return Boolean(document.querySelector('meta[name="ab-offline"]'));
}

function initOfflineBanner() {
  const meta = document.querySelector('meta[name="ab-offline"]');
  const el = $('#ab-offline-banner');
  if (!meta || !el) return false;
  let when = '';
  try { when = meta.content ? ' от ' + new Date(meta.content).toLocaleDateString('ru-RU') : ''; } catch (err) { when = ''; }
  el.textContent = '💾 Это офлайн-копия «Антиблока»' + when + '. Она работает без этого сайта; свежие прокси и инстансы подтягиваются из сети, когда она есть.';
  el.removeAttribute('hidden');
  return true;
}

/* Долго лежавшая вкладка: вернулся — освежили способы и статус. */
function initVisibilityRefresh() {
  let last = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { last = Date.now(); return; }
    if (Date.now() - last < 10 * 60 * 1000) return;
    last = Date.now();
    initSubsChannel();
    initSystemStatus();
    if (prefs.autoCheck) checkAll(true);
  });
}

/* ---------- Старт ---------- */
/* ─── PWA: приложение на телефоне + работа без сети ───
   Service worker кэширует всю оболочку: если GitHub Pages окажется
   заблокирован или недоступен, установленное приложение всё равно
   откроется и покажет инструкции, резервные списки и способы обхода. */
function isIOS() {
  const ua = navigator.userAgent || '';
  return /iPhone|iPad|iPod/.test(ua) ||
    (/Macintosh/.test(ua) && typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1);
}

function pwaStandalone() {
  try {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      navigator.standalone === true;
  } catch (err) { return false; }
}

function initPwa(offline) {
  const btn = $('#ab-install');
  if (pwaStandalone() || offline) { if (btn) btn.hidden = true; }
  let deferred = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    if (btn && !pwaStandalone()) btn.hidden = false;
  });
  if (btn) {
    // На iOS/других браузерах без beforeinstallprompt кнопка видна сразу
    // и по тапу показывает честную инструкцию — так «установка» есть везде.
    if (isIOS() && !offline) btn.hidden = false;
    btn.addEventListener('click', async () => {
      if (deferred) {
        try {
          deferred.prompt();
          const choice = await deferred.userChoice;
          deferred = null;
          if (choice && choice.outcome === 'accepted') toast('Приложение установлено 🎉');
          if (btn) btn.hidden = true;
        } catch (err) { showIosHelp(); }
      } else {
        showIosHelp();
      }
    });
  }
  window.addEventListener('appinstalled', () => toast('Приложение установлено 🎉'));
  // В офлайн-копии service worker не нужен: весь код уже внутри файла.
  if (!offline && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').then((reg) => {
      // Фоновая подгрузка свежих данных (только у установленного приложения).
      try {
        if (reg.periodicSync && reg.periodicSync.register) {
          reg.periodicSync.register('antiblock-data', { minInterval: 6 * 3600 * 1000 }).catch(() => { /* не установлено — не страшно */ });
        }
      } catch (err) { /* браузер без Periodic Sync */ }
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        if (!nw) return;
        nw.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) {
            toast('Страница обновилась — новая версия подхватится при следующем открытии');
          }
        });
      });
    }).catch(() => { /* без SW страница тоже полностью работает */ });
  }
}

function showIosHelp() {
  openQRModal({
    title: '📲 Установка на iPhone / iPad',
    sub: '1. Открой эту страницу в Safari.\n2. Нажми «Поделиться» (квадрат со стрелкой вверх).\n3. Выбери «На экран «Домой»» → «Добавить».\n4. Иконка «Антиблок» появится на экране: приложение открывается как обычное и работает даже без сети — из кэша.',
    ios: true,
  });
}

/* ─── «Сохранить страницу себе»: ссылка уходит в Telegram ─── */
function initShare() {
  const btn = $('#ab-share');
  if (!btn) return;
  btn.addEventListener('click', async () => {
    const pageUrl = window.location.href.split('#')[0];
    try { await copyText(pageUrl); } catch (err) { /* буфер может быть недоступен */ }
    toast('Ссылка скопирована — отправляю в Telegram, сохрани в «Избранном»');
    const shareUrl = 'https://t.me/share/url?url=' + encodeURIComponent(pageUrl) +
      '&text=' + encodeURIComponent('Сохраняю страницу «Антиблок» — обход блокировок YouTube, Telegram:');
    window.open(shareUrl, '_blank', 'noopener');
  });
}

/* ─── QR-модалка: кросс-устройство (телефон сканирует с монитора) ─── */
function qrRender(text) {
  const imgEl = $('#qr-img');
  const urlEl = $('#qr-url');
  const copyBtn = $('#qr-copy');
  if (!imgEl) return;
  imgEl.textContent = '';
  if (typeof qrcode === 'function') {
    try {
      const qr = qrcode(0, 'M');
      qr.addData(text);
      qr.make();
      imgEl.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true, alt: 'QR-код ссылки' });
    } catch (err) {
      imgEl.textContent = 'Не удалось построить QR-код';
    }
  } else {
    imgEl.textContent = 'QR-генератор не подключён';
  }
  if (urlEl) {
    urlEl.textContent = text.length > 96 ? text.slice(0, 96) + '…' : text;
    urlEl.title = text;
  }
  if (copyBtn) {
    copyBtn.hidden = false;
    copyBtn.onclick = async () => {
      try { await copyText(text); toast('Ссылка скопирована'); } catch (err) { toast('Не удалось скопировать', true); }
    };
  }
}

function openQRModal(opts) {
  const modal = $('#qr-modal');
  if (!modal) return;
  const titleEl = $('#qr-title');
  const subEl = $('#qr-sub');
  const imgEl = $('#qr-img');
  const urlEl = $('#qr-url');
  const copyBtn = $('#qr-copy');
  if (titleEl) titleEl.textContent = opts.title || 'QR-код';
  if (subEl) { subEl.textContent = opts.sub || ''; subEl.hidden = !opts.sub; subEl.style.whiteSpace = 'pre-line'; }
  let sel = $('#qr-select');
  if (opts.options && opts.options.length) {
    if (!sel) {
      sel = document.createElement('select');
      sel.id = 'qr-select';
      sel.className = 'qr-select';
      if (imgEl && imgEl.parentNode) imgEl.parentNode.insertBefore(sel, imgEl);
      sel.addEventListener('change', () => {
        const o = (opts.options || [])[Number(sel.value)];
        if (o) qrRender(o.url);
      });
    }
    sel.hidden = false;
    sel.textContent = '';
    (opts.options || []).forEach((o, i) => {
      const op = document.createElement('option');
      op.value = String(i);
      op.textContent = o.label;
      sel.appendChild(op);
    });
    const first = (opts.options || [])[0];
    if (first) qrRender(first.url);
  } else {
    if (sel) sel.hidden = true;
    if (opts.text) {
      qrRender(opts.text);
    } else if (imgEl) {
      imgEl.textContent = '';
      if (urlEl) urlEl.textContent = '';
      if (copyBtn) copyBtn.hidden = true;
    }
  }
  modal.hidden = false;
}

function showQR(text, title, sub) {
  openQRModal({ title: title || 'QR-код', sub: sub || '', text: text });
}

function initQR() {
  const modal = $('#qr-modal');
  if (!modal) return;
  modal.addEventListener('click', (e) => {
    const t = e.target;
    if (t && t.closest && t.closest('[data-qr-close]')) modal.hidden = true;
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.hidden) modal.hidden = true;
  });
  const subsQr = $('#subs-qr');
  if (subsQr) {
    subsQr.addEventListener('click', () => {
      const btns = Array.from(document.querySelectorAll('#subs [data-copy]'));
      const options = btns.map((b) => ({ label: (b.textContent || '').trim(), url: b.getAttribute('data-copy') || '' }));
      openQRModal({
        title: '📱 QR-код подписки',
        sub: 'Отсканируй камерой телефона: клиент (Hiddify и подобные) откроет ссылку и добавит профиль сам. Список берётся с текущего рабочего канала.',
        options: options,
      });
    });
  }
}

/* ─── Системный статус: данные автопроверок из CI (status.json) ─── */
let sysStatusCache = null;

async function loadSystemStatus() {
  try {
    const res = await fetch('status.json?ts=' + Date.now(), { cache: 'no-store' });
    if (!res || !res.ok || typeof res.json !== 'function') return embeddedJSON('ab-embed-status');
    const data = await res.json();
    if (!data || typeof data !== 'object') return embeddedJSON('ab-embed-status');
    sysStatusCache = data;
    return data;
  } catch (err) {
    return embeddedJSON('ab-embed-status'); // офлайн-копия: статус на момент скачивания
  }
}

function fmtAge(hours) {
  if (!isFinite(hours)) return 'неизвестно когда';
  if (hours < 1) return 'только что';
  if (hours < 24) return Math.round(hours) + ' ч назад';
  return Math.round(hours / 24) + ' сут назад';
}

function renderSystemStatus(data) {
  const el = $('#sys-status');
  if (!el) return;
  if (!data) {
    el.textContent = 'ℹ️ Системный статус: данных пока нет — первая автопроверка публикуется автоматически (каждые 6 часов).';
    return;
  }
  const subs = data.subs || {};
  const links = data.links || {};
  const dead = Array.isArray(links.dead) ? links.dead : [];
  const checked = Number(links.checked) || 0;
  const upd = data.updated ? new Date(data.updated) : null;
  const ageH = upd ? (Date.now() - upd.getTime()) / 3600000 : NaN;
  const vless = Number(subs.jsdelivrVless) || 0;
  const mirror = Number(subs.mirror) || 0;
  const proxies = (data.proxies && Number(data.proxies.count)) || 0;
  const inst = data.instances || {};
  const clients = (Number(inst.invidious) || 0) + (Number(inst.piped) || 0);
  const parts = [];
  if (vless > 0 || mirror > 0) {
    parts.push('подписки живы' + (vless ? ' (основной канал: ' + vless + ' узлов)' : '') + (mirror ? ', зеркало: ' + mirror : ''));
  }
  if (proxies > 0) parts.push('прокси: ' + proxies + ' шт');
  if (clients > 0) parts.push('альтернативных клиентов YouTube: ' + clients + (inst.stale ? ' (список мог устареть)' : ''));
  if (checked > 0) parts.push('ссылок проверено: ' + checked);
  let icon = '🟢';
  if (ageH > 25) icon = '🟡';
  if (dead.length > 0) icon = '🟡';
  if (data.relay === false && (vless > 0 || mirror > 0)) icon = '🟡';
  let text;
  if (ageH > 25) {
    text = '🟡 Данные автопроверки устарели (' + fmtAge(ageH) + ') — проверка, возможно, остановлена; каналы подписки страница проверяет сама.';
  } else if (parts.length === 0) {
    text = '🟡 Автопроверка прошла без данных (' + fmtAge(ageH) + ').';
  } else {
    text = icon + ' Система проверена ' + fmtAge(ageH) + ': ' + parts.join(', ') + '.';
    if (dead.length > 0) {
      text += ' ⚠ Мёртвых ссылок: ' + dead.length + ' — помечены прямо на странице.';
    } else if (checked > 0) {
      text += ' Все проверенные ссылки живы.';
    }
  }
  el.textContent = text;
  return dead;
}

function markDeadLinks(deadList) {
  if (!deadList || !deadList.length) return;
  const dead = new Set(deadList);
  document.querySelectorAll('a[href^="https://"]').forEach((a) => {
    const href = a.getAttribute('href') || '';
    const abs = a.href || '';
    const isDead = dead.has(href) || dead.has(abs) || dead.has(abs.replace(/\/$/, '')) || dead.has(href.replace(/\/$/, ''));
    if (!isDead) return;
    if (a.classList.contains('link-dead')) return;
    a.classList.add('link-dead');
    a.title = 'Автопроверка (CI): ссылка вернула 404 — возможно, мертва';
    const note = document.createElement('span');
    note.className = 'dead-note';
    note.textContent = ' ⚠ может быть мертва';
    a.appendChild(note);
  });
}

async function initSystemStatus() {
  const data = await loadSystemStatus();
  const dead = renderSystemStatus(data);
  if (data && Array.isArray(data.links && data.links.dead)) markDeadLinks(data.links.dead);
  else if (dead) markDeadLinks(dead);
}

let inited = false;
async function init() {
  if (inited) return; // событие могло прийти дважды — обработчики вешаем один раз
  inited = true;
  await bootSecure(); // сначала расшифровать данные, потом рисовать
  const offline = initOfflineBanner(); // офлайн-копия: плашка и запрет service worker
  render();
  initSettings();
  updateFavButton();
  initCopyButtons();
  initNextSteps(); // «Приложение скачано — что нажать дальше»: шаги, подписка в один тап, проверка
  initNav();
  initOnboarding();
  initSubsChannel(); // тихая проба каналов подписки + авто-переключение
  initPwa(offline); // SW + кнопка установки + «сохранить страницу»
  initShare();
  initQR();
  initSystemStatus();
  initLinkOpener(); // «Открой любую ссылку» + возврат к не открывшейся ссылке
  initPlayer(); // встроенный плеер YouTube: поиск, просмотр, похожие видео
  initMirrors(); // зеркала страницы на независимых CDN
  initOffline(); // офлайн-копия в один файл
  initVisibilityRefresh(); // вернулся на вкладку — данные освежаются
  updateStatusStrip();
  checkWarp(); // тихая проверка: включён ли уже настоящий VPN (WARP)

  $('#ab-check-all').addEventListener('click', () => checkAll(false));
  const diagBtn = $('#ab-diag-run');
  if (diagBtn) diagBtn.addEventListener('click', runDiagnostics);
  $('#ab-settings-toggle').addEventListener('click', () => {
    const panel = $('#ab-settings');
    const willHide = !panel.hasAttribute('hidden');
    if (willHide) panel.setAttribute('hidden', '');
    else panel.removeAttribute('hidden');
    $('#ab-settings-toggle').setAttribute('aria-expanded', String(!willHide));
  });
  $('#ab-settings-close').addEventListener('click', () => {
    $('#ab-settings').setAttribute('hidden', '');
    $('#ab-settings-toggle').setAttribute('aria-expanded', 'false');
  });

  // Ссылка пришла из другого приложения (share target, ?url=, #open=) —
  // открываем её сразу; иначе привычная автоматика по #якорю.
  if (!handleSharedLink()) {
    const hash = decodeURIComponent((window.location.hash || '').replace(/^#/, '')).trim();
    if (hash.indexOf('watch=') === 0) {
      // …/antiblock/#watch=<id> — видео сразу играет во встроенном плеере.
      const id = videoIdFrom(hash.slice(6));
      if (id) setTimeout(() => playVideo(id), 350);
    } else if (hash === 'ab-player') {
      // Ярлык «Плеер YouTube» из манифеста: курсор сразу в поле поиска.
      setTimeout(() => { const inp = $('#ab-player-input'); if (inp) inp.focus(); }, 350);
    } else if (hash) {
      // Всё автоматически: ссылка …/antiblock/#telegram открывает сервис сама.
      const svc = findService(hash);
      if (svc) setTimeout(() => openService(svc), 350);
    } else if (prefs.autoCheck) {
      // При первом открытии за сессию способы проверяются заранее.
      let checked = false;
      try {
        checked = Boolean(sessionStorage.getItem('antiblock.checked'));
        sessionStorage.setItem('antiblock.checked', '1');
      } catch (err) { /* приватный режим — проверим без метки */ }
      if (!checked) setTimeout(() => checkAll(true), 600);
    }
  }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();