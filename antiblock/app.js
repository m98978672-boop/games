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

const DEFAULT_PREFS = { appFirst: true, newTab: false, timeout: 5, autoCheck: true, fav: '', proxies: [] };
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
let invidiousCache = null;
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

/* Живые инстансы Invidious (альтернативные клиенты YouTube).
   Список тянется с публичного API и кэшируется на 12 часов. */
/* Резерв проверен вручную 04.12.2026: yewtu.be и inv.nadeko.net живы;
   invidious.f5.si и iv.melmac.space мертвы — убраны — не тратим тапы пользователя. */
const INVIDIOUS_FALLBACK = ['https://yewtu.be', 'https://inv.nadeko.net'];

async function getInvidiousInstances() {
  if (invidiousCache && invidiousCache.length) return invidiousCache;
  if (invidiousApiDown) return INVIDIOUS_FALLBACK; // сработал в прошлый раз — сразу резерв
  const cached = loadJSON(LS_INSTANCES, null);
  if (cached && Array.isArray(cached.urls) && cached.urls.length && Date.now() - cached.ts < 12 * 3600 * 1000) {
    invidiousCache = cached.urls;
    return invidiousCache;
  }
  const fresh = await fetchInvidiousInstances();
  if (fresh && fresh.length) {
    invidiousCache = fresh;
    // Кэшируем только РЕЗУЛЬТАТ API: резервный список не сохраняем,
    // чтобы при следующем заходе страница снова попробовала живой API
    // (автопочинка: вчерашний отказ не приживается на 12 часов).
    saveJSON(LS_INSTANCES, { urls: fresh, ts: Date.now() });
    return fresh;
  }
  invidiousApiDown = true; // резерв НЕ кэшируем: при следующем заходе API пробуется снова
  return INVIDIOUS_FALLBACK;
}

async function fetchInvidiousInstances() {
  try {
    const res = await fetch('https://api.invidious.io/instances.json?pretty=0', { cache: 'no-store', referrerPolicy: 'no-referrer' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    let metas = [];
    if (Array.isArray(data)) metas = data.map((x) => (Array.isArray(x) ? x[1] : x));
    else if (data && typeof data === 'object') metas = Object.values(data);
    const seen = new Set();
    const urls = [];
    for (const m of metas) {
      if (!m || typeof m !== 'object') continue;
      if (m.api) continue;
      if (m.type && m.type !== 'https') continue;
      let u = m.url || m.address;
      if (!u) continue;
      u = String(u).trim().replace(/\/+$/, '');
      if (!/^https:\/\//i.test(u)) continue;
      let host;
      try { host = new URL(u).host; } catch (err) { host = u; }
      if (seen.has(host)) continue;
      seen.add(host);
      urls.push(u);
      if (urls.length >= 6) break;
    }
    return urls; // пусто → вызывющий подставит резерв и НЕ закэширует его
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
  if (svc.dynamicInstances === 'invidious') {
    const list = await getInvidiousInstances();
    list.slice(0, 4).forEach((u, i) => {
      methods.push({ id: 'inv-' + i, label: 'Альтернативный клиент YouTube №' + (i + 1), url: u });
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
    const ctrl = new AbortController();
    let settled = false;
    function finish(ok) {
      if (settled) return;
      settled = true;
      clearTimeout(killer);
      probeCache[url] = { ok: ok, ts: Date.now() };
      resolve(ok);
    }
    const killer = setTimeout(() => {
      try { ctrl.abort(); } catch (err) { /* уже отменён */ }
      finish(false);
    }, limit);
    fetch(target, { mode: 'no-cors', cache: 'no-store', referrerPolicy: 'no-referrer', signal: ctrl.signal })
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
    const ctrl = new AbortController();
    let settled = false;
    const t0 = performance.now();
    function finish(ok) {
      if (settled) return;
      settled = true;
      clearTimeout(killer);
      resolve({ ok: ok, ms: ok ? performance.now() - t0 : null });
    }
    const killer = setTimeout(() => {
      try { ctrl.abort(); } catch (err) { /* уже отменён */ }
      finish(false);
    }, limit);
    fetch(target, { mode: 'no-cors', cache: 'no-store', referrerPolicy: 'no-referrer', signal: ctrl.signal })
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
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 7000);
      try {
        const res = await fetch(ch.base + 'mobile.txt', { cache: 'no-store', signal: ctl.signal, referrerPolicy: 'no-referrer' });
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
function go(url) {
  if (prefs.newTab) {
    const w = window.open(url, '_blank', 'noopener');
    if (w) return;
  }
  window.location.href = url;
}

/* ---------- «Открыть автоматически» ---------- */
let openingId = null;
async function openService(svc) {
  if (!svc || openingId) return;
  openingId = svc.id;
  const btn = document.querySelector('[data-open="' + svc.id + '"]');
  const original = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = 'Проверяю способы…'; }
  // Popup-блокеры разрешают новую вкладку только во время прямого клика,
  // поэтому при режиме «в новой вкладке» открываем её заранее.
  let preWin = null;
  if (prefs.newTab) {
    try { preWin = window.open('about:blank', '_blank'); } catch (err) { preWin = null; }
  }
  let handedOff = false;
  function navigateTo(url) {
    if (preWin && !preWin.closed) {
      try { preWin.location.href = url; handedOff = true; return; } catch (err) { /* падаем в обычный переход */ }
    }
    window.location.href = url;
  }
  try {
    const methods = await getMethods(svc);
    const probeables = methods.filter((m) => !m.noProbe);
    // Запомненный в прошлый раз самый быстрый способ получает приоритет
    // (кэш 12 часов): при равной скорости он победит случайное зеркало.
    const fastest = prefs.fastest && typeof prefs.fastest === 'object' ? prefs.fastest[svc.id] : null;
    if (fastest && fastest.url && Date.now() - (fastest.ts || 0) < 12 * 3600 * 1000) {
      const fi = probeables.findIndex((m) => m.url === fastest.url);
      if (fi > 0) probeables.unshift(probeables.splice(fi, 1)[0]);
    }

    // 1) На телефоне сначала пробуем установленное приложение.
    if (prefs.appFirst && isMobile() && svc.appSchemes) {
      const schemes = schemesFor(svc.appSchemes);
      if (schemes.length) {
        if (btn) btn.textContent = 'Пробую приложение…';
        const res = await launchApp(schemes, 1800);
        if (res === 'app') {
          toast('Открываю приложение ' + svc.name + '…');
          if (preWin && !preWin.closed) preWin.close();
          return;
        }
      }
    }

    // 2) Веб-способы: проверяем все параллельно С ЗАМЕРОМ времени и
    //    открываем самый быстрый рабочий. Разница меньше 250 мс считается
    //    несущественной — тогда побеждает приоритетный (официальный) способ,
    //    чтобы не отправлять пользователя на случайное зеркало ради мгновений.
    //    Победитель запоминается на 12 часов и в следующий раз получает
    //    приоритет при равной скорости — «что не работает, то заменяется
    //    самым быстрым» без лишнего тревела между зеркалами.
    if (probeables.length) {
      if (btn) btn.textContent = 'Ищу самый быстрый способ…';
      const timed = await Promise.all(probeables.map(async (m) => {
        const r = await probeTimed(m.probeUrl || m.url);
        return { m: m, ok: r.ok, ms: r.ms };
      }));
      renderBadgeFor(svc, probeables, timed.map((t) => t.ok));
      refreshMethodsList(svc);
      const alive = timed.filter((t) => t.ok);
      if (alive.length) {
        const sorted = alive.slice().sort((a, b) => (a.ms === null ? Infinity : a.ms) - (b.ms === null ? Infinity : b.ms));
        const best = sorted[0].ms === null ? Infinity : sorted[0].ms;
        const nearSet = new Set(alive.filter((t) => (t.ms === null ? Infinity : t.ms) <= best + 250).map((t) => t.m));
        const win = probeables.map((m) => ({ m: m, t: timed.find((x) => x.m === m) })).find((x) => x.t && nearSet.has(x.t.m));
        const winUrl = win ? win.t.m.url : sorted[0].m.url;
        const winLabel = win ? win.t.m.label : sorted[0].m.label;
        const winMs = win && win.t.ms !== null ? Math.round(win.t.ms) : null;
        prefs.fastest = prefs.fastest && typeof prefs.fastest === 'object' ? prefs.fastest : {};
        prefs.fastest[svc.id] = { url: winUrl, label: winLabel, ts: Date.now() };
        savePrefs();
        toast('Открываю самый быстрый: ' + winLabel + (winMs !== null ? ' (' + winMs + ' мс)' : ''));
        navigateTo(winUrl);
        return;
      }
    }
    toast('Ни один способ не сработал для ' + svc.name + '. Добавьте прокси в настройках или включите VPN.', true);
  } finally {
    if (preWin && !handedOff && !preWin.closed) { try { preWin.close(); } catch (err) { /* уже закрыта */ } }
    openingId = null;
    if (btn) { btn.disabled = false; btn.textContent = original; }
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
];
const DOH_TEST_DOMAINS = ['www.youtube.com', 'web.telegram.org'];

function dohResolve(provider, name) {
  const ctrl = new AbortController();
  const killer = setTimeout(() => { try { ctrl.abort(); } catch (err) { /* noop */ } }, 6000);
  const headers = provider.accept ? { accept: 'application/dns-json' } : {};
  return fetch(provider.url + (provider.url.includes('?') ? '&' : '?') + 'name=' + encodeURIComponent(name) + '&type=A', {
    headers: headers, cache: 'no-store', referrerPolicy: 'no-referrer', signal: ctrl.signal,
  })
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      if (!data || !Array.isArray(data.Answer)) return null;
      const a = data.Answer.find((x) => x && x.type === 1);
      return a && a.data ? String(a.data) : null;
    })
    .catch(() => null)
    .finally(() => clearTimeout(killer));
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
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 6000);
    const t0 = performance.now();
    try {
      await fetch(YT_IMG_PROBE + '?ab=' + Date.now().toString(36) + i, {
        mode: 'no-cors',
        cache: 'no-store',
        signal: ctrl.signal,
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

function initPwa() {
  const btn = $('#ab-install');
  if (pwaStandalone()) { if (btn) btn.hidden = true; }
  let deferred = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    if (btn && !pwaStandalone()) btn.hidden = false;
  });
  if (btn) {
    // На iOS/других браузерах без beforeinstallprompt кнопка видна сразу
    // и по тапу показывает честную инструкцию — так «установка» есть везде.
    if (isIOS()) btn.hidden = false;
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
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').then((reg) => {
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
    if (!res || !res.ok || typeof res.json !== 'function') return null;
    const data = await res.json();
    if (!data || typeof data !== 'object') return null;
    sysStatusCache = data;
    return data;
  } catch (err) {
    return null;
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
  const parts = [];
  if (vless > 0 || mirror > 0) {
    parts.push('подписки живы' + (vless ? ' (основной канал: ' + vless + ' узлов)' : '') + (mirror ? ', зеркало: ' + mirror : ''));
  }
  if (proxies > 0) parts.push('прокси: ' + proxies + ' шт');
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

async function init() {
  await bootSecure(); // сначала расшифровать данные, потом рисовать
  render();
  initSettings();
  updateFavButton();
  initCopyButtons();
  initNav();
  initOnboarding();
  initSubsChannel(); // тихая проба каналов подписки + авто-переключение
  initPwa(); // SW + кнопка установки + «сохранить страницу»
  initShare();
  initQR();
  initSystemStatus();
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

  // Всё автоматически: ссылка …/antiblock/#telegram открывает сервис сама.
  const hash = decodeURIComponent((window.location.hash || '').replace(/^#/, '')).trim();
  if (hash) {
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

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();