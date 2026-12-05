#!/usr/bin/env node
/* ============================================================
   Антиблок — сборщик живых инстансов альтернативных клиентов YouTube.

   Что делает: раз в 6 часов (workflow health-check) спрашивает у
   официального API список инстансов Invidious, отсеивает лежащие
   (монитор API: down / last_status >= 400), проверяет каждый запросом
   из дата-центра и записывает в antiblock/instances.json только те,
   что ответили, с замером времени отклика. То же для Piped: список
   зеркал официального фронтенда (README проекта) + проверка API
   (лучший — фронтендам, весь список живых — встроенному плееру).
   Отдельно проверяется, кто реально отдаёт потоки для встроенного плеера
   страницы (прямые и HLS) — эти данные лежат в instances.json → player.

   Зачем: страница «Антиблок» показывает эти адреса как способы открыть
   YouTube. Раньше список был вшит в код и старел; теперь он живой.
   Страница всё равно перепроверяет каждый адрес с устройства
   пользователя перед открытием — CI лишь отсекает заведомо мёртвое.

   Честная граница: проверка идёт из дата-центра GitHub, а не из сети
   пользователя — поэтому запись содержит только кандидатов, а не
   гарантию. Если ни один инстанс не ответил, файл не обнуляется:
   остаётся прошлый список с пометкой stale.

   Запуск: node tools/antiblock/sync-instances.mjs [--dry]
   ============================================================ */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../antiblock/instances.json');

const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';
const INVIDIOUS_API = 'https://api.invidious.io/instances.json?pretty=0';
const PIPED_DOCS = 'https://raw.githubusercontent.com/TeamPiped/documentation/main/content/docs/public-instances/index.md';
/* Официальный фронтенд Piped и его зеркала (README проекта, раздел Mirrors):
   разные хостинги — блокировка одного домена не уносит остальные. */
export const PIPED_FRONTENDS = [
  'https://piped.video',
  'https://cf.piped.video',
  'https://vc.piped.video',
  'https://re.piped.video',
  'https://fl.piped.video',
  'https://do.piped.video',
  'https://nf.piped.video',
  'https://az.piped.video',
];
const PIPED_OFFICIAL_API = 'https://pipedapi.kavin.rocks';
const MAX_PER_FAMILY = 6;
const MAX_CANDIDATES = 14;
const TIMEOUT_MS = 10000;

/* ---------- Разбор источников (чистые функции) ---------- */

/* API Invidious отдаёт либо массив пар [домен, мета], либо объект. */
export function parseInvidiousApi(data) {
  let metas = [];
  if (Array.isArray(data)) metas = data.map((x) => (Array.isArray(x) ? x[1] : x));
  else if (data && typeof data === 'object') metas = Object.values(data);
  const seen = new Set();
  const rows = [];
  for (const m of metas) {
    if (!m || typeof m !== 'object') continue;
    if (m.type && m.type !== 'https') continue;
    let u = m.uri || m.url || m.address;
    if (!u) continue;
    u = String(u).trim().replace(/\/+$/, '');
    if (!/^https:\/\//i.test(u)) continue;
    let host;
    try { host = new URL(u).host; } catch (err) { continue; }
    if (seen.has(host)) continue;
    seen.add(host);
    const mon = m.monitor && typeof m.monitor === 'object' ? m.monitor : null;
    if (mon && mon.down === true) continue;
    if (mon && typeof mon.last_status === 'number' && mon.last_status >= 400) continue;
    rows.push({ u, uptime: mon && typeof mon.uptime === 'number' ? mon.uptime : 0 });
  }
  rows.sort((a, b) => b.uptime - a.uptime);
  return rows.slice(0, MAX_CANDIDATES).map((r) => r.u);
}

/* Таблица документации Piped: «Имя | https://api... | ...». */
export function parsePipedDocs(md) {
  const out = [];
  const seen = new Set();
  const re = /\|\s*(https:\/\/[^\s|]+)\s*\|/g;
  let m;
  while ((m = re.exec(String(md || ''))) !== null) {
    const u = m[1].replace(/\/+$/, '');
    let host;
    try { host = new URL(u).host; } catch (err) { continue; }
    if (seen.has(host)) continue;
    seen.add(host);
    out.push(u);
  }
  return out.slice(0, MAX_CANDIDATES);
}

/* ---------- Проверка адреса ---------- */

async function timed(fn, timeoutMs) {
  const t0 = Date.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fn(ctrl.signal);
    return { res, ms: Date.now() - t0 };
  } catch (err) {
    return { res: null, ms: Date.now() - t0 };
  } finally {
    clearTimeout(timer);
  }
}

/* Веб-клиент: главная страница должна отдаться HTML с кодом < 400. */
export async function probePage(url, opts = {}) {
  const f = opts.fetchImpl || fetch;
  const { res, ms } = await timed((signal) => f(url, {
    signal, redirect: 'follow', headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml' },
  }), opts.timeoutMs || TIMEOUT_MS);
  if (!res || res.status >= 400) return { ok: false, ms };
  const type = (res.headers && res.headers.get && res.headers.get('content-type')) || '';
  if (!/text\/html/i.test(type)) return { ok: false, ms };
  try { await res.text(); } catch (err) { return { ok: false, ms }; } // тело дочитываем, чтобы замер был честным
  return { ok: true, ms };
}

/* Встроенный плеер страницы: отдаёт ли инстанс потоки, которые играет <video>.
   Invidious: /api/v1/videos/<id>?local=true → formatStreams (прямые потоки) и
   hlsUrl; HLS-манифест проверяем с local=true — так сегменты пойдут через сам
   инстанс. Piped: /streams/<id> → videoStreams без videoOnly и hls.
   Пробное видео — первое видео YouTube (2005 год): вряд ли исчезнет. */
export const PROBE_VIDEO = 'jNQXAC9IVRw';
export async function probePlayer(url, kind, opts = {}) {
  const f = opts.fetchImpl || fetch;
  const base = String(url).replace(/\/+$/, '');
  const api = kind === 'piped'
    ? base + '/streams/' + PROBE_VIDEO
    : base + '/api/v1/videos/' + PROBE_VIDEO + '?local=true';
  const headers = { 'User-Agent': UA };
  const first = await timed((signal) => f(api, { signal, redirect: 'follow', headers }), opts.timeoutMs || TIMEOUT_MS);
  if (!first.res || first.res.status >= 400) return { ok: false, ms: first.ms };
  let data;
  try { data = await first.res.json(); } catch (err) { return { ok: false, ms: first.ms }; }
  const streams = kind === 'piped'
    ? (Array.isArray(data.videoStreams) ? data.videoStreams : []).filter((s) => s && s.videoOnly !== true)
    : (Array.isArray(data.formatStreams) ? data.formatStreams : []);
  const p = streams.filter((s) => s && /^https:\/\//i.test(String(s.url || ''))).length;
  const hls = String((kind === 'piped' ? data.hls : data.hlsUrl) || '');
  let h = false;
  if (/^https:\/\//i.test(hls)) {
    const manifest = hls + (/(^|[?&])local=true(&|$)/.test(hls) ? ''
      : (hls.indexOf('?') >= 0 ? '&' : '?') + 'local=true');
    const m = await timed((signal) => f(manifest, { signal, redirect: 'follow', headers }), opts.timeoutMs || TIMEOUT_MS);
    if (m.res && m.res.status < 400) {
      let text = '';
      try { text = await m.res.text(); } catch (err) { text = ''; }
      h = /^#EXTM3U/.test(text.trim());
    }
  }
  return { ok: true, p, h, ms: first.ms };
}

/* API Piped: /healthcheck отвечает 200, пока жив backend. */
export async function probeApi(url, opts = {}) {
  const f = opts.fetchImpl || fetch;
  const { res, ms } = await timed((signal) => f(url.replace(/\/+$/, '') + '/healthcheck', {
    signal, redirect: 'follow', headers: { 'User-Agent': UA } },
  ), opts.timeoutMs || TIMEOUT_MS);
  return { ok: Boolean(res && res.status < 400), ms };
}

async function mapPool(items, limit, worker) {
  const out = new Array(items.length);
  let next = 0;
  const runners = [];
  for (let i = 0; i < Math.min(limit, items.length); i++) {
    runners.push((async () => {
      for (;;) {
        const idx = next++;
        if (idx >= items.length) return;
        out[idx] = await worker(items[idx], idx);
      }
    })());
  }
  await Promise.all(runners);
  return out;
}

/* ---------- Сборка файла ---------- */

function keepPrev(prevList, stale, family) {
  if (stale.indexOf(family) === -1) stale.push(family);
  return Array.isArray(prevList) ? prevList.filter((x) => x && x.url) : [];
}

/* sources: { invidiousApi, pipedDocs } — сырые ответы (или null, если источник недоступен).
   prev: прошлый instances.json (или null). probe/probeApi — функции проверки. */
export async function buildInstances({
  sources, prev, probePage: probe = probePage, probeApi: api = probeApi, probePlayer: playerProbe = null,
} = {}) {
  const stale = [];
  const notes = [];
  const old = prev && typeof prev === 'object' ? prev : {};
  const result = { updated: new Date().toISOString(), invidious: [], piped: [], pipedApis: [], player: {}, stale, notes };

  // Invidious
  let invCandidates = sources && sources.invidiousApi ? parseInvidiousApi(sources.invidiousApi) : [];
  if (!invCandidates.length) notes.push('API Invidious недоступен или пуст');
  const invProbed = await mapPool(invCandidates, 6, async (u) => ({ url: u, ...(await probe(u)) }));
  result.invidious = invProbed.filter((x) => x.ok).sort((a, b) => a.ms - b.ms).slice(0, MAX_PER_FAMILY)
    .map((x) => ({ url: x.url, ms: x.ms }));
  if (!result.invidious.length) result.invidious = keepPrev(old.invidious, stale, 'invidious');

  // Piped: фронтенды + API за ними. API проверяем все из документации: лучший
  // идёт фронтендам (pipedApi), а весь список живых — встроенному плееру
  // страницы (pipedApis, см. antiblock/player.js).
  const frontProbed = await mapPool(PIPED_FRONTENDS, 6, async (u) => ({ url: u, ...(await probe(u)) }));
  const fronts = frontProbed.filter((x) => x.ok).sort((a, b) => a.ms - b.ms);
  const docApis = sources && sources.pipedDocs ? parsePipedDocs(sources.pipedDocs) : [];
  const apiCandidates = [PIPED_OFFICIAL_API].concat(docApis.filter((u) => u !== PIPED_OFFICIAL_API));
  const apiProbed = await mapPool(apiCandidates, 6, async (u) => ({ url: u, ...(await api(u)) }));
  const aliveApis = apiProbed.filter((x) => x.ok).sort((a, b) => a.ms - b.ms);
  let apiUrl = '';
  if (aliveApis.length) {
    const official = aliveApis.find((x) => x.url === PIPED_OFFICIAL_API);
    apiUrl = official ? official.url : aliveApis[0].url;
    if (!official) {
      notes.push('официальный API Piped не ответил');
      if (fronts.length) notes.push('фронтенды переключены на запасной API ' + apiUrl);
    }
  } else {
    notes.push('ни один API Piped не ответил');
  }
  // Плееру отдаём до четырёх живых API; если не ответил никто — прошлый список.
  result.pipedApis = aliveApis.slice(0, 4).map((x) => ({ url: x.url, ms: x.ms }));
  if (!result.pipedApis.length && Array.isArray(old.pipedApis)) {
    result.pipedApis = old.pipedApis.filter((x) => x && x.url);
  }
  if (fronts.length && apiUrl) {
    const suffix = apiUrl === PIPED_OFFICIAL_API ? '' : '/?instance=' + encodeURIComponent(apiUrl);
    result.piped = fronts.slice(0, MAX_PER_FAMILY).map((x) => ({ url: x.url + suffix, ms: x.ms }));
  } else {
    result.piped = keepPrev(old.piped, stale, 'piped');
  }
  result.pipedApi = apiUrl;

  // Встроенный плеер: кто реально отдаёт потоки для <video>. Запись нужна
  // странице, чтобы пробовать сначала тех, кто отдаёт, а не просто отвечает.
  if (playerProbe) {
    const targets = result.invidious.map((x) => ({ url: x.url, kind: 'invidious' }))
      .concat(result.pipedApis.map((x) => ({ url: x.url, kind: 'piped' })));
    await mapPool(targets, 4, async (t) => {
      let cap = null;
      try { cap = await playerProbe(t.url, t.kind); } catch (err) { cap = null; }
      if (cap && cap.ok) result.player[t.url] = { p: cap.p, h: cap.h };
    });
    if (!Object.keys(result.player).length) notes.push('ни один инстанс не отдал потоки встроенному плееру');
  }
  return result;
}

/* ---------- Запуск ---------- */

async function getJson(url) {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.json();
  } catch (err) {
    console.log('::warning title=instances::не удалось получить ' + url + ': ' + (err && err.message));
    return null;
  }
}

async function getText(url) {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.text();
  } catch (err) {
    console.log('::warning title=instances::не удалось получить ' + url + ': ' + (err && err.message));
    return null;
  }
}

export async function main(argv = process.argv.slice(2)) {
  const dry = argv.includes('--dry');
  let prev = null;
  try { if (existsSync(OUT)) prev = JSON.parse(readFileSync(OUT, 'utf8')); } catch (err) { prev = null; }
  const [invidiousApi, pipedDocs] = await Promise.all([getJson(INVIDIOUS_API), getText(PIPED_DOCS)]);
  const built = await buildInstances({ sources: { invidiousApi, pipedDocs }, prev, probePlayer });
  const out = JSON.stringify(built, null, 1) + '\n';
  if (!dry) writeFileSync(OUT, out, 'utf8');
  console.log('instances.json: Invidious ' + built.invidious.length + ', Piped ' + built.piped.length +
    ', API Piped ' + built.pipedApis.length + ', для плеера ' + Object.keys(built.player).length +
    (built.stale.length ? ' (устарели: ' + built.stale.join(', ') + ')' : ''));
  for (const n of built.notes) console.log('::notice title=instances::' + n);
  if (built.stale.length) console.log('::warning title=instances::список устарел: ' + built.stale.join(', ') + ' — оставлен прошлый');
  console.log('INST_INVIDIOUS=' + built.invidious.length);
  console.log('INST_PIPED=' + built.piped.length);
  console.log('INST_PIPED_APIS=' + built.pipedApis.length);
  const playerReady = Object.keys(built.player).filter((u) => built.player[u].p > 0 || built.player[u].h);
  console.log('INST_PLAYER=' + playerReady.length);
  console.log('INST_UPDATED=' + built.updated);
  console.log('INST_STALE=' + (built.stale.length ? 1 : 0));
  return built;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.log('::warning title=instances::сборщик упал: ' + (err && err.message));
    process.exit(1);
  });
}
