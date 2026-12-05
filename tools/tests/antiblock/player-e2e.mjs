#!/usr/bin/env node
/* Встроенный плеер «Антиблока» в настоящем браузере: видео должно реально
   играть, а не просто получить ссылку. Сеть настоящая, браузер настоящий
   (Google Chrome через Playwright), страница — живая (или локальная копия из
   репозитория при AB_PLAYWRIGHT_PAGE=local).

   Зачем: jsdom-тесты проверяют логику на заглушках, а здесь проверяется то,
   что видит человек: CORS инстансов, hls.js и MediaSource, реальные потоки.

   Запуск:
     AB_PLAYWRIGHT_DIR=каталог_с_node_modules node tools/tests/antiblock/player-e2e.mjs
   Переменные: AB_PLAYWRIGHT_PAGE (URL страницы или local), AB_PLAYWRIGHT_CHANNEL
   (chrome — системный Google Chrome; chromium — встроенный в Playwright, без
   H.264/AAC), AB_PLAYWRIGHT_VIDEO (id видео), AB_PLAYWRIGHT_QUERY (запрос).

   Отчёт печатается в консоль, в аннотации прогона (::notice/::error) и в
   $GITHUB_STEP_SUMMARY — его видно без скачивания логов. */
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { appendFile, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '../../..');

function loadPlaywright() {
  const bases = [process.env.AB_PLAYWRIGHT_DIR, ROOT, here].filter(Boolean);
  for (const b of bases) {
    try { return createRequire(path.join(b, 'x.js'))('playwright'); } catch (err) { /* пробуем следующий */ }
  }
  return null;
}

const pw = loadPlaywright();
if (!pw) {
  console.log('::error title=player-e2e::Playwright не найден. Поставь: npm i playwright (в AB_PLAYWRIGHT_DIR).');
  process.exit(2);
}

const LIVE = 'https://m98978672-boop.github.io/games/antiblock/';
const PAGE_ENV = process.env.AB_PLAYWRIGHT_PAGE || LIVE;
const CHANNEL = process.env.AB_PLAYWRIGHT_CHANNEL || 'chrome';
const VIDEO = process.env.AB_PLAYWRIGHT_VIDEO || 'jNQXAC9IVRw'; // «Me at the zoo», 19 с
const QUERY = process.env.AB_PLAYWRIGHT_QUERY || 'me at the zoo';
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/* ---------- Локальная копия страницы (для проверки ветки до публикации) ---------- */
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
};
function startServer(root) {
  return new Promise((resolve) => {
    const srv = http.createServer(async (req, res) => {
      try {
        const u = new URL(req.url, 'http://x');
        let p = decodeURIComponent(u.pathname);
        if (p.endsWith('/')) p += 'index.html';
        const file = path.join(root, path.normalize(p));
        if (!file.startsWith(root)) { res.writeHead(403); res.end(); return; }
        const body = await readFile(file);
        res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
        res.end(body);
      } catch (err) {
        res.writeHead(404); res.end('not found');
      }
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port }));
  });
}

/* ---------- Состояние плеера в странице ---------- */
function readState() {
  const v = document.getElementById('ab-video');
  const q = document.getElementById('ab-video-quality');
  const a = document.getElementById('ab-video-audio');
  const box = document.getElementById('ab-player-box');
  let native = 'err';
  try { native = v ? v.canPlayType('application/vnd.apple.mpegurl') : 'no video'; } catch (err) { native = 'err'; }
  return {
    native: native,
    hls: typeof window.Hls === 'function' && typeof window.Hls.isSupported === 'function' ? window.Hls.isSupported() : false,
    ua: navigator.userAgent,
    statuses: (window.__statuses || []).slice(-12),
    hlsErrors: (window.__hlsErrors || []).slice(-6),
    status: (document.getElementById('ab-player-status') || {}).textContent || '',
    src: v ? (v.currentSrc || v.getAttribute('src') || '') : '',
    readyState: v ? v.readyState : -1,
    currentTime: v ? v.currentTime : 0,
    paused: v ? v.paused : true,
    w: v ? v.videoWidth : 0,
    h: v ? v.videoHeight : 0,
    err: v && v.error ? String(v.error.code) : '',
    quality: q ? Array.from(q.options).map((o) => o.value) : [],
    audioDisabled: a ? a.disabled : null,
    hidden: box ? box.hasAttribute('hidden') : true,
  };
}

function describe(s) {
  if (!s) return 'нет состояния';
  const src = s.src.startsWith('blob:') ? 'HLS через hls.js (MediaSource)' : s.src;
  return 'источник: ' + String(src).slice(0, 90) + '; кадр ' + s.w + '×' + s.h + '; t=' + Number(s.currentTime).toFixed(1) +
    ' c; readyState=' + s.readyState + '; качество: ' + s.quality.join('/') + '; статус: «' + String(s.status).slice(0, 140) + '»' +
    (s.err ? '; ошибка video: ' + s.err : '');
}
const envLine = (s) => (s ? 'canPlayType(HLS)=' + JSON.stringify(s.native) + ', hls.js isSupported=' + s.hls + ', UA: ' + s.ua : '');
const statusTrail = (s) => (s && s.statuses && s.statuses.length ? s.statuses.map((t) => '«' + String(t).slice(0, 90) + '»').join(' → ') : '(статус не менялся)');
const hlsTrail = (s) => (s && s.hlsErrors && s.hlsErrors.length ? s.hlsErrors.join(' ; ') : '');

/* Ждём, пока видео реально пойдёт. Если страница уже сказала «не получилось» —
   ждём ещё немного (вдруг сработает запасной путь) и сдаёмся. */
async function waitPlaying(page, timeoutMs) {
  const t0 = Date.now();
  let st = null;
  let failedAt = 0;
  while (Date.now() - t0 < timeoutMs) {
    st = await page.evaluate(readState);
    if (st.currentTime > 0.5 && st.readyState >= 2 && !st.paused) return { ok: true, state: st };
    if (/❌|⚠/.test(st.status)) {
      if (!failedAt) failedAt = Date.now();
      else if (Date.now() - failedAt > 12000) break;
    } else {
      failedAt = 0;
    }
    await page.waitForTimeout(400);
  }
  return { ok: false, state: st };
}

/* После смены качества или «Только звук» поток перезапускается: сначала ждём
   сброса (новый src, пауза, время с начала), потом — что видео снова играет.
   Если сброса не было (HLS переключил уровень без перезапуска) — просто играет. */
async function waitSwitched(page, timeoutMs) {
  const before = await page.evaluate(readState);
  const t0 = Date.now();
  let reset = false;
  while (Date.now() - t0 < 2500) {
    const st = await page.evaluate(readState);
    if (st.src !== before.src || st.readyState < 2 || st.paused || st.currentTime < before.currentTime - 0.3 || /⏳/.test(st.status)) {
      reset = true;
      break;
    }
    await page.waitForTimeout(100);
  }
  const res = await waitPlaying(page, timeoutMs);
  return { reset: reset, ok: res.ok, state: res.state };
}

function short(u) {
  try {
    const x = new URL(u);
    return (x.host + x.pathname).slice(0, 60) + (x.search ? x.search.slice(0, 24) : '');
  } catch (err) {
    return String(u).slice(0, 70);
  }
}
const interesting = (u) => /\/api\/v1\/(videos|search)|\/streams\/|\/search\?|hls|manifest|videoplayback/.test(u);
const gh = (s) => String(s).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');

/* Отвечает ли браузеру хотя бы один инстанс с HLS (instances.json → player[h]).
   Публичный инстанс один и иногда на несколько минут перестаёт отдавать
   заголовок CORS — тогда виновата сеть, а не плеер. Проверяем из страницы тем
   же запросом, что делает плеер. */
const hlsReachable = (page, bases) => page.evaluate(async (arg) => {
  for (const base of arg.bases) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    try {
      const res = await fetch(base + '/api/v1/videos/' + arg.id + '?local=true', { cache: 'no-store', referrerPolicy: 'no-referrer', signal: ctrl.signal });
      if (!res.ok) continue;
      const j = await res.json();
      if (j && j.hlsUrl) return true;
    } catch (err) { /* CORS, сеть или таймаут — пробуем следующий */ } finally { clearTimeout(timer); }
  }
  return false;
}, { bases: bases, id: VIDEO });

/* ---------- Прогон ---------- */
let server = null;
let pageUrl = PAGE_ENV;
if (PAGE_ENV === 'local') {
  server = await startServer(ROOT);
  pageUrl = 'http://127.0.0.1:' + server.port + '/antiblock/';
}
const sep = pageUrl.includes('?') ? '&' : '?';
const open = (page) => page.goto(pageUrl + sep + 'e2e=' + Date.now() + '#ab-player', { waitUntil: 'domcontentloaded', timeout: 60000 });

const report = [];
const note = (ok, text) => {
  report.push({ ok: Boolean(ok), text });
  console.log((ok ? '  ✓ ' : '  ✗ ') + text);
};

const browser = await pw.chromium.launch({
  headless: true,
  channel: CHANNEL === 'chromium' ? undefined : CHANNEL,
  args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio', '--no-sandbox'],
});
const net = [];
const errors = [];
let exitCode = 1;
try {
  const context = await browser.newContext({ userAgent: UA, viewport: { width: 1280, height: 900 } });
  // Диагностика: история статусов плеера (с секундами) и ошибки hls.js.
  // По ним видно, какие источники он перебрал и на чём именно споткнулся.
  await context.addInitScript(() => {
    window.__statuses = [];
    window.__hlsErrors = [];
    let t0 = 0;
    const push = (text) => {
      if (!t0) t0 = Date.now();
      window.__statuses.push(((Date.now() - t0) / 1000).toFixed(1) + ' с: ' + text);
    };
    const watch = () => {
      const el = document.getElementById('ab-player-status');
      if (!el) { setTimeout(watch, 200); return; }
      push(el.textContent);
      new MutationObserver(() => { push(el.textContent); }).observe(el, { childList: true, characterData: true, subtree: true });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch();
    // Оборачиваем hls.js: записываем его фатальные ошибки.
    let lib = null;
    try {
      Object.defineProperty(window, 'Hls', {
        configurable: true,
        get() { return lib; },
        set(v) {
          lib = v;
          if (typeof v !== 'function' || !v.Events) return;
          const Orig = v;
          const Wrapped = function (cfg) {
            const inst = new Orig(cfg);
            const on = inst.on.bind(inst);
            inst.on = function (ev, fn) {
              if (ev !== Orig.Events.ERROR) return on(ev, fn);
              return on(ev, (e, data) => {
                if (data && data.fatal) {
                  window.__hlsErrors.push([data.type, data.details, data.reason || '', data.response ? data.response.code : '', String(data.url || '').slice(0, 80)].join(' | '));
                }
                fn(e, data);
              });
            };
            return inst;
          };
          Wrapped.isSupported = function () { return Orig.isSupported(); };
          Wrapped.Events = Orig.Events;
          Wrapped.ErrorTypes = Orig.ErrorTypes;
          Wrapped.DefaultConfig = Orig.DefaultConfig;
          lib = Wrapped;
        },
      });
    } catch (err) { /* диагностика не обязательна */ }
  });
  const page = await context.newPage();
  page.on('response', (r) => { const u = r.url(); if (interesting(u)) net.push(r.status() + ' ' + short(u)); });
  page.on('requestfailed', (r) => {
    const u = r.url();
    if (interesting(u)) net.push('FAIL ' + ((r.failure() && r.failure().errorText) || '') + ' ' + short(u));
  });
  page.on('pageerror', (e) => errors.push(String((e && e.message) || e).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 200)); });

  console.log('Плеер «Антиблока» в настоящем браузере');
  console.log('  страница: ' + pageUrl + ' · браузер: ' + CHANNEL);
  const env = await (async () => {
    const p = await context.newPage();
    await p.goto(pageUrl + sep + 'e2e=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
    const st = await p.evaluate(readState).catch(() => null);
    await p.close().catch(() => {});
    return envLine(st);
  })();
  console.log('  окружение: ' + env);
  report.push({ ok: true, text: 'окружение: ' + env });

  // 1. Видео по ссылке.
  await open(page);
  await page.waitForSelector('#ab-player-input', { timeout: 30000 });
  const inst = await page.evaluate(async () => {
    try {
      const r = await fetch('instances.json', { cache: 'no-store' });
      const j = await r.json();
      return {
        inv: (j.invidious || []).map((x) => x.url), apis: (j.pipedApis || []).map((x) => x.url), player: j.player || {},
      };
    } catch (err) {
      return { error: String(err) };
    }
  });
  if (inst.error) {
    note(false, 'instances.json не прочитался: ' + inst.error);
  } else {
    const caps = Object.keys(inst.player).map((u) => u.replace(/^https:\/\//, '') + ' p=' + inst.player[u].p + ' h=' + inst.player[u].h);
    note(true, 'instances.json: Invidious ' + inst.inv.length + ', API Piped ' + inst.apis.length + '; для плеера: ' + (caps.join(', ') || 'нет данных'));
  }
  // Ворота: без инстанса, который отдаёт браузеру HLS, плеер не проверить —
  // виновата будет сеть, а не код. Ждём до двух минут, потом откладываем проверку.
  const hlsBases = inst.error ? [] : (inst.inv || []).filter((u) => inst.player[u] && inst.player[u].h === true);
  let gateOk = true;
  if (hlsBases.length) {
    gateOk = false;
    for (let i = 0; i < 4; i += 1) {
      if (await hlsReachable(page, hlsBases)) { gateOk = true; break; }
      console.log('  … инстанс с HLS не отвечает браузеру, жду 30 с (попытка ' + (i + 1) + ' из 4)');
      await page.waitForTimeout(30000);
    }
  }
  if (!gateOk) {
    note(true, 'проверка отложена: ни один инстанс с HLS не отвечает браузеру (' + hlsBases.join(', ') + ') — внешняя причина, плеер не при чём');
  } else {
    const trail = (st) => statusTrail(st) + (hlsTrail(st) ? '; ошибки hls.js: ' + hlsTrail(st) : '');
    const linkOnce = async (timeoutMs) => {
      await open(page);
      await page.waitForSelector('#ab-player-input', { timeout: 30000 });
      await page.fill('#ab-player-input', 'https://youtu.be/' + VIDEO);
      await page.click('#ab-player-go');
      return waitPlaying(page, timeoutMs);
    };
    let direct = await linkOnce(240000);
    if (!direct.ok) {
      // Инстанс мог отвалиться на минуту (очередь, лимит, CORS) — одна повторная попытка.
      console.log('    что делал плеер (попытка 1): ' + trail(direct.state));
      report.push({ ok: true, text: 'что делал плеер (попытка 1): ' + trail(direct.state) });
      await page.waitForTimeout(30000);
      direct = await linkOnce(150000);
    }
    note(direct.ok, 'видео по ссылке: ' + (direct.ok ? 'играет' : 'НЕ играет') + ' — ' + describe(direct.state));
    if (!direct.ok) {
      console.log('    что делал плеер: ' + trail(direct.state));
      report.push({ ok: true, text: 'что делал плеер: ' + trail(direct.state) });
    }

    // 2. Смена качества — видео продолжает играть.
    if (direct.ok) {
      const pick = direct.state.quality.find((q) => q !== 'auto');
      if (!pick) {
        note(true, 'смена качества: вариантов нет (один поток) — пропуск');
      } else {
        try {
          await page.selectOption('#ab-video-quality', pick);
          const sw = await waitSwitched(page, 60000);
          note(sw.ok, 'смена качества на ' + pick + ': ' + (sw.ok ? 'играет' : 'НЕ играет') + (sw.reset ? '' : ' (без перезапуска)') + ' — ' + describe(sw.state));
        } catch (err) {
          note(false, 'смена качества: не удалось выбрать — ' + String((err && err.message) || err).slice(0, 160));
        }
      }
    }

    // 3. «Только звук» — если у видео есть отдельная звуковая дорожка.
    if (direct.ok) {
      const now = await page.evaluate(readState);
      if (now.audioDisabled) {
        note(true, 'только звук: у этого видео нет отдельной звуковой дорожки — режим отключён (так и должно быть)');
      } else {
        try {
          await page.check('#ab-video-audio');
          const audio = await waitSwitched(page, 60000);
          note(audio.ok && audio.state.w === 0, 'только звук: ' + (audio.ok ? 'играет' : 'НЕ играет') + ' — ' + describe(audio.state));
        } catch (err) {
          note(false, 'только звук: не удалось включить галочку — ' + String((err && err.message) || err).slice(0, 160));
        }
      }
    }

    // 4. Поиск → первый результат → играет. Публичный инстанс один и бывает
    //    капризен (очередь, лимит запросов после плотной загрузки сегментов),
    //    поэтому одна неудача не приговор: ждём и повторяем один раз.
    const searchOnce = async () => {
      await open(page);
      await page.waitForSelector('#ab-player-input', { timeout: 30000 });
      await page.fill('#ab-player-input', QUERY);
      await page.click('#ab-player-go');
      const found = await page.waitForSelector('#ab-player-results .player-pick', { timeout: 45000 }).then(() => true).catch(() => false);
      if (!found) return { found: false, state: await page.evaluate(readState) };
      const count = await page.locator('#ab-player-results .player-pick').count();
      const first = (await page.locator('#ab-player-results .player-pick').first().innerText()).replace(/\s+/g, ' ').slice(0, 80);
      await page.locator('#ab-player-results .player-pick').first().click();
      const res = await waitPlaying(page, 180000);
      return { found: true, count: count, first: first, ok: res.ok, state: res.state };
    };
    let fromSearch = await searchOnce();
    if (fromSearch.found) note(true, 'поиск «' + QUERY + '»: найдено ' + fromSearch.count + ', первый: «' + fromSearch.first + '»');
    if (fromSearch.found && !fromSearch.ok) {
      console.log('    что делал плеер (попытка 1): ' + trail(fromSearch.state));
      report.push({ ok: true, text: 'что делал плеер (попытка 1): ' + trail(fromSearch.state) });
      await page.waitForTimeout(30000); // даём инстансу отдышаться
      fromSearch = await searchOnce();
    }
    if (!fromSearch.found) {
      note(false, 'поиск «' + QUERY + '»: результатов нет — статус: «' + String(fromSearch.state.status).slice(0, 160) + '»');
    } else {
      note(fromSearch.ok, 'видео из поиска: ' + (fromSearch.ok ? 'играет' : 'НЕ играет') + ' — ' + describe(fromSearch.state));
      if (!fromSearch.ok) {
        console.log('    что делал плеер: ' + trail(fromSearch.state));
        report.push({ ok: true, text: 'что делал плеер: ' + trail(fromSearch.state) });
      }
    }

  }
  exitCode = report.every((r) => r.ok) ? 0 : 1;
  // Внешняя причина: единственный инстанс с HLS перестал отвечать браузеру
  // прямо во время прогона. Помечаем такие провалы как предупреждение.
  if (exitCode !== 0 && hlsBases.length && !(await hlsReachable(page, hlsBases))) {
    for (const r of report) {
      if (r.ok) continue;
      r.ok = true;
      r.text = 'внешняя причина (инстанс с HLS не отвечает браузеру): ' + r.text;
    }
    exitCode = 0;
  }
} catch (err) {
  note(false, 'прогон упал: ' + String((err && err.stack) || err).slice(0, 400));
} finally {
  await browser.close().catch(() => {});
  if (server) server.srv.close();
}

/* ---------- Отчёт ---------- */
const byHost = new Map();
for (const l of net) {
  const sp = l.indexOf(' ');
  const status = l.slice(0, sp);
  const host = l.slice(sp + 1).replace(/^(FAIL \S+ )/, '').split('/')[0];
  const cur = byHost.get(host) || {};
  cur[status] = (cur[status] || 0) + 1;
  byHost.set(host, cur);
}
const netLine = [...byHost.entries()].map(([h, c]) => h + ': ' + Object.entries(c).map(([s, n]) => s + '×' + n).join(', ')).join('; ');
for (const r of report) console.log((r.ok ? '::notice' : '::error') + ' title=player-e2e::' + gh(r.text));
if (netLine) console.log('::notice title=player-e2e::сеть плеера: ' + gh(netLine).slice(0, 900));
if (errors.length) console.log('::notice title=player-e2e::ошибки страницы: ' + gh(errors.slice(0, 5).join(' | ')).slice(0, 900));
console.log('');
console.log(exitCode === 0 ? 'PLAYER E2E OK' : 'PLAYER E2E: есть проблемы');

if (process.env.GITHUB_STEP_SUMMARY) {
  const md = [
    '## Плеер «Антиблока» в настоящем браузере', '',
    '- Страница: ' + pageUrl, '- Браузер: ' + CHANNEL, '',
    ...report.map((r) => '- ' + (r.ok ? '✅' : '❌') + ' ' + r.text), '',
    '```', netLine || '(запросов плеера не было)', errors.length ? errors.slice(0, 5).join('\n') : '', '```', '',
  ].join('\n');
  await appendFile(process.env.GITHUB_STEP_SUMMARY, md + '\n').catch(() => {});
}
process.exit(exitCode);
