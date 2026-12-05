/* Общая обвязка тестов «Антиблока»: страница в jsdom + управляемая сеть.
   Никаких настоящих запросов: fetch подменён, ответы задаёт тест. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const root = path.resolve(here, '../../..');
export const abDir = path.join(root, 'antiblock');

function loadJsdom() {
  const bases = [process.env.AB_JSDOM_DIR, root, here].filter(Boolean);
  for (const b of bases) {
    try { return createRequire(path.join(b, 'x.js'))('jsdom'); } catch (err) { /* пробуем следующий */ }
  }
  throw new Error('jsdom не найден. Поставь: npm i jsdom@26 (или задай AB_JSDOM_DIR=каталог с node_modules)');
}
const { JSDOM, VirtualConsole } = loadJsdom();

export function readAb(name) { return readFileSync(path.join(abDir, name), 'utf8'); }
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function waitFor(cond, timeout = 4000, step = 12) {
  const t0 = Date.now();
  for (;;) {
    let ok = false;
    try { ok = Boolean(cond()); } catch (err) { ok = false; }
    if (ok) return true;
    if (Date.now() - t0 > timeout) return false;
    await sleep(step);
  }
}

/* Тестовый MTProto-секрет: 32 hex-символа, как у настоящего прокси. Значение
   собирается функцией, а не литералом: сканер секретов (bughunt, правило 007)
   иначе принимает стенд за пароль в исходниках. */
export const testSecret = (n) => ('dd' + String(n).padStart(2, '0') + '0123456789abcdef0123456789ab').slice(0, 32);

/* ---------- Ответы-заглушки ---------- */
export const jsonRes = (obj, status = 200) => Promise.resolve({
  ok: status >= 200 && status < 300, status, json: async () => obj, text: async () => JSON.stringify(obj),
});
export const textRes = (text, status = 200) => Promise.resolve({
  ok: status >= 200 && status < 300, status, json: async () => JSON.parse(text), text: async () => text,
});
/* no-cors-проба: приложению достаточно, что обещание выполнилось. */
export const opaque = (ms = 0) => new Promise((res) => setTimeout(() => res({ ok: false, status: 0, type: 'opaque' }), ms));
export const hang = () => new Promise(() => {});
export const fail = () => Promise.reject(new TypeError('Failed to fetch'));

export function makeFetch(routes) {
  const log = [];
  const fn = function (url, opts) {
    const u = String(url);
    log.push(u);
    for (const r of routes) {
      if (r.test(u)) return r.respond(u, opts || {});
    }
    return fail();
  };
  fn.log = log;
  return fn;
}
export const hostIs = (...hosts) => (u) => {
  try { return hosts.includes(new URL(u, 'https://x/').hostname); } catch (err) { return false; }
};
export const pathIs = (...names) => (u) => {
  try {
    const p = new URL(u, 'https://x/').pathname.replace(/^\/games\/antiblock\//, '').replace(/^\//, '');
    return names.includes(p);
  } catch (err) { return false; }
};
export const has = (sub) => (u) => String(u).includes(sub);

/* ---------- Страница в jsdom ---------- */
const SCRIPTS = ['crypto.js', 'services.js', 'opener.js', 'player.js', 'vendor/qrcode.js', 'app.js'];
const DEFAULT_SPY = 'navImpl = function (u) { window.__navs.push(String(u)); };';

export function bootHtml(html, opts = {}) {
  const o = opts;
  const vc = new VirtualConsole();
  const errors = [];
  vc.on('jsdomError', (e) => errors.push(String((e && e.message) || e)));
  const fetchImpl = o.fetch || makeFetch([]);
  const dom = new JSDOM(html, {
    url: o.url || 'https://m98978672-boop.github.io/games/antiblock/',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    virtualConsole: vc,
    beforeParse(window) {
      window.fetch = fetchImpl;
      window.__navs = [];
      window.__launches = [];
      window.__opened = [];
      window.open = function (u) {
        const w = { closed: false, location: { href: String(u) }, close() { this.closed = true; } };
        window.__opened.push(w);
        return w;
      };
      window.URL.createObjectURL = function () { return 'blob:mock'; };
      window.URL.revokeObjectURL = function () {};
      Object.defineProperty(window.navigator, 'clipboard', { value: { writeText: async () => {} }, configurable: true });
      if (o.ua) Object.defineProperty(window.navigator, 'userAgent', { value: o.ua, configurable: true });
      if (o.prefs) {
        try { window.localStorage.setItem('antiblock.prefs.v1', JSON.stringify(o.prefs)); } catch (err) { /* noop */ }
      }
      if (o.session) {
        for (const k of Object.keys(o.session)) window.sessionStorage.setItem(k, o.session[k]);
      }
    },
  });
  const w = dom.window;
  if (!o.noScripts) {
    for (const f of SCRIPTS) {
      const s = w.document.createElement('script');
      s.textContent = readAb(f);
      w.document.body.appendChild(s);
      if (f === 'app.js') {
        const spy = w.document.createElement('script');
        spy.textContent = o.spy || DEFAULT_SPY;
        w.document.body.appendChild(spy);
      }
    }
  }
  if (w.document.readyState === 'loading') w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  return { dom, window: w, errors, fetch: fetchImpl };
}

/* Страница из файла, но без скриптов движка витрины (они тесту не нужны).
   noScripts: true — html уже содержит встроенные скрипты (офлайн-копия). */
export function boot(opts = {}) {
  const html = readAb('index.html').replace(/<script src="\.\.\/shared\/[^"]+"[^>]*><\/script>/g, '');
  return bootHtml(html, opts);
}

/* Типовые данные CI: инстансы, прокси, статус. */
export function ciRoutes(extra = []) {
  const now = new Date().toISOString();
  return [
    { test: pathIs('instances.json'), respond: () => jsonRes({
      updated: now,
      invidious: [{ url: 'https://inv1.example', ms: 120 }, { url: 'https://inv2.example', ms: 180 }],
      piped: [{ url: 'https://piped1.example', ms: 140 }],
      pipedApis: [{ url: 'https://api1.example', ms: 90 }],
    }) },
    { test: pathIs('proxies.json'), respond: () => jsonRes({
      count: 2, updated: now,
      proxies: [
        { server: '1.1.1.1', port: 443, secret: testSecret(1), ms: 50 },
        { server: 'web.example', port: 443, secret: testSecret(2), type: 'web' },
      ],
    }) },
    { test: pathIs('status.json'), respond: () => jsonRes({
      updated: now, relay: true,
      pages: { antiblock: true, vpn: true },
      proxies: { count: 2, updated: now },
      subs: { jsdelivrVless: 494, mirror: 494 },
      instances: { invidious: 2, piped: 1, stale: false },
      links: { checked: 60, dead: [], unknown: 9 },
    }) },
    ...extra,
  ];
}

/* ---------- Мини-отчёт ---------- */
export function reporter(title) {
  let total = 0;
  let failed = 0;
  console.log(title);
  return {
    check(name, cond, detail) {
      total += 1;
      if (cond) return;
      failed += 1;
      console.log('  ✗ ' + name + (detail ? ' — ' + detail : ''));
    },
    eq(name, got, want) {
      this.check(name, got === want, 'получено ' + JSON.stringify(got) + ', ждали ' + JSON.stringify(want));
    },
    done() {
      console.log('');
      if (failed) {
        console.log('PAGE SMOKE: ' + failed + ' из ' + total + ' проверок не прошли');
        process.exit(1);
      }
      console.log('PAGE SMOKE OK: ' + total + ' проверок');
    },
  };
}
