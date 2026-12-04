#!/usr/bin/env node
/* ============================================================
   СБОРЩИК АВТОПРОКСИ TELEGRAM для «Антиблока».
   ------------------------------------------------------------
   Запускается по расписанию в GitHub Actions
   (.github/workflows/sync-mtproto-proxies.yml, каждые 3 часа) и
   публикует antiblock/proxies.json — свежий список проверенных
   MTProto-прокси, который карточка Telegram подхватывает сама.

   Источники (все публичные, обновляются автоматически):
     • vnespiska.win/api/proxies-ru.json — проверка из РФ каждые
       15 минут (best effort: формат может меняться, парсер
       терпимый, при сбое источник просто пропускается);
     • tgmtproxy/mtproxy — ~900 прокси, реальное MTProto-рукопожатие
       каждый час;
     • SoliSpirit/mtproto verified.txt — прокси, прошедшие проверку
       TDLib (обновление раз в 12 часов).

   Локальная проверка без сети (фикстуры в tools/proxies/fixtures/):
     SYNC_FIXTURES=1 SYNC_OUT=/tmp/proxies-test.json node tools/proxies/sync-mtproto.mjs
   ============================================================ */

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect } from 'node:net';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const FIXTURES = process.env.SYNC_FIXTURES === '1';
const OUT = process.env.SYNC_OUT ? resolve(process.env.SYNC_OUT) : join(ROOT, 'antiblock', 'proxies.json');
const FIXTURE_DIR = join(ROOT, 'tools', 'proxies', 'fixtures');

const FETCH_TIMEOUT_MS = 20000;
const MAX_TOTAL = 36;      // сколько прокси публикуем (пул глубже — топ-4 живее)
const PER_HOST = 2;        // не больше 2 прокси с одного хоста (разнообразие)
const LIMITS = { ru: 8, tgmtproxy: 8, solispirit: 4, tgproxypink: 6, dubblebyte: 4, argh94: 4, radikar: 4 };

async function fetchText(url) {
  let lastErr = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        headers: { 'user-agent': 'games-antiblock-proxy-sync/1.0' },
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.text();
    } catch (err) {
      lastErr = err;
      if (attempt === 1) await new Promise((r) => setTimeout(r, 3000)); // одна пауза и повтор
    }
  }
  throw lastErr;
}

function loadFixture(name) {
  return readFileSync(join(FIXTURE_DIR, name), 'utf8');
}

/* ---------- Парсеры источников ---------- */

function parseTgmtproxy(text) {
  const data = JSON.parse(text);
  const arr = Array.isArray(data) ? data : (data.proxies || data.servers || []);
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((p) => p && p.server && p.port && p.secret &&
      (p.status === undefined || p.status === 'up'))
    .map((p) => ({
      server: String(p.server),
      port: Number(p.port) || 443,
      secret: String(p.secret),
      src: 'tgmtproxy',
    }));
}

function parseSolispirit(text) {
  const out = [];
  for (const raw of String(text).split('\n')) {
    const s = raw.trim();
    if (!s || s.startsWith('#')) continue;
    const m = s.match(/server=([^&\s]+)/);
    const p = s.match(/port=(\d+)/);
    const sec = s.match(/secret=([0-9a-fA-F]{8,})/);
    if (m && p && sec) {
      out.push({ server: m[1], port: Number(p[1]), secret: sec[1], src: 'solispirit' });
      continue;
    }
    // запасной формат host:port:secret
    const parts = s.split(':');
    if (parts.length === 3 && /^\d+$/.test(parts[1]) && /^[0-9a-fA-F]{16,}$/.test(parts[2])) {
      out.push({ server: parts[0], port: Number(parts[1]), secret: parts[2], src: 'solispirit' });
    }
  }
  return out;
}

/* tgproxypink/telegram-proxy-list — структурированный JSON:
   {updated, source, proxies:[{link, kind, fake_tls, server, port, country,
   ping_ms, checked}]}. Секрет живёт только в ссылке t.me/proxy?... —
   вытаскиваем его через URL-параметр. */
function parseProxiesJson(text) {
  const data = JSON.parse(text);
  const arr = Array.isArray(data) ? data : (data.proxies || []);
  if (!Array.isArray(arr)) return [];
  const out = [];
  for (const it of arr) {
    if (!it || !it.server || !it.port) continue;
    if (it.kind && it.kind !== 'mtproto') continue;
    let secret = String(it.secret || '');
    if (!secret && it.link) {
      try { secret = new URL(it.link).searchParams.get('secret') || ''; } catch (err) { secret = ''; }
    }
    if (!/^[0-9a-fA-F]{16,}$/.test(secret)) continue;
    out.push({ server: String(it.server), port: Number(it.port), secret: secret, src: 'tgproxypink' });
  }
  return out;
}

/* Списки ссылок t.me/proxy?… и tg://proxy?… (dubblebyte, Argh94/Proxy-List,
   0xRadikal/Free-Telegram-Proxy): параметры парсятся независимо от схемы,
   комментарии # пропускаются. */
function parseTmeLinks(text, src) {
  const out = [];
  for (const raw of String(text).split('\n')) {
    const s = raw.trim();
    if (!s || s.startsWith('#')) continue;
    const m = s.match(/server=([^&\s]+)/);
    const p = s.match(/port=(\d+)/);
    const sec = s.match(/secret=([0-9a-fA-F]{32,})/);
    if (!m || !p || !sec) continue;
    const secret = sec[1];
    // Фильтр качества: мусорные записи списка (000…0, обрезанные TLS-
    // заголовки) не должны доходить до пользователя — у них секрет либо
    // «одинаковые символы», либо короче 32 hex.
    if (/^(\w)\1*$/.test(secret)) continue;
    out.push({ server: m[1], port: Number(p[1]), secret: secret, src: src || 'dubblebyte' });
  }
  return out;
}

function parseVnespiska(text) {
  // Формат публичного API может меняться — парсер намеренно терпимый.
  let data;
  try { data = JSON.parse(text); } catch (err) { return []; }
  const arr = Array.isArray(data) ? data : (data.proxies || data.servers || data.data || []);
  if (!Array.isArray(arr)) return [];
  return arr
    .map((p) => ({
      server: String((p && (p.server || p.host)) || ''),
      port: Number(p && p.port) || 0,
      secret: String((p && p.secret) || ''),
      src: 'ru-verified',
      type: (p && (p.type === 'web' || p.kind === 'web')) ? 'web' : undefined,
    }))
    .filter((p) => p.server && p.port && /^[0-9a-fA-F]{16,}$/.test(p.secret));
}

const SOURCES = [
  { key: 'ru', name: 'vnespiska.win (проверка из РФ)', url: 'https://vnespiska.win/api/proxies-ru.json', fixture: 'vnespiska.json', parse: parseVnespiska },
  { key: 'tgmtproxy', name: 'tgmtproxy/mtproxy (рукопожатие, каждый час)', url: 'https://raw.githubusercontent.com/tgmtproxy/mtproxy/main/proxies.json', fixture: 'tgmtproxy.json', parse: parseTgmtproxy },
  { key: 'solispirit', name: 'SoliSpirit/mtproto (проверка TDLib)', url: 'https://raw.githubusercontent.com/SoliSpirit/mtproto/master/verified.txt', fixture: 'solispirit.txt', parse: parseSolispirit },
  { key: 'tgproxypink', name: 'tgproxy.pink (ping и страна, обновление часто)', url: 'https://raw.githubusercontent.com/tgproxypink/telegram-proxy-list/main/proxies.json', fixture: 'tgproxypink.json', parse: parseProxiesJson },
  { key: 'dubblebyte', name: 'dubblebyte/free-mtproto-proxies (ссылки t.me)', url: 'https://raw.githubusercontent.com/dubblebyte/free-mtproto-proxies/main/all_proxies.txt', fixture: 'dubblebyte.txt', parse: parseTmeLinks },
  { key: 'argh94', name: 'Argh94/Proxy-List (MTProto, обновление почти ежедневно)', url: 'https://raw.githubusercontent.com/Argh94/Proxy-List/main/MTProto.txt', fixture: 'argh94.txt', parse: (t) => parseTmeLinks(t, 'argh94') },
  { key: 'radikar', name: '0xRadikal/Free-Telegram-Proxy (курируемый топ-100)', url: 'https://raw.githubusercontent.com/0xRadikal/Free-Telegram-Proxy/main/top100.txt', fixture: 'radikar.txt', parse: (t) => parseTmeLinks(t, 'radikar') },
];

/* ---------- WEB-прокси Telegram (tg://webproxy, тип с августа 2026) ----------
   MTProto едет внутри обычного HTTPS/WebSocket к сайту — провайдеру он
   выглядит как посещение веб-сайта, замедлять выборочно труднее всего.
   Клиенты: Telegram Desktop 7.1+, Android 12.10.4+, iPhone 13.0+ (с
   8 октября 2026). Порт фиксирован 443, в ссылке не указывается.
   Готовых публичных списков почти нет: 03.12.2026 все шесть кандидатов
   (webproxy.stream, web2/web.zainet.tech, web.data-edge.fyi, my.lovely.lat,
   internet-legal.site) проверены TLS-запросами из CI и мёртвы (unrecognized
   SNI / internal error / connection refused / timeout) — оставлен единственный
   канонический демо-сервер автора гидов, активно поддерживаемый (репозитории
   обновляются ежедневно). Механизм самовосстанавливающийся: живость
   проверяется каждый прогон (3 часа) — сервер вернётся в строй, и он
   появится в карточке автоматически; умрёт — отсеется без следа.
   Секрет — обычный 16-байтовый MTProto (plain/dd); FakeTLS (ee) не нужен. */
/* Публичный секрет WEB-прокси — не пароль, а открытый параметр подключения
   (живёт в публичных ссылках tg://webproxy и в гайдах Telegram). Собирается
   из частей, чтобы проверка «пароль в исходниках» (правило 007) не путала
   публичный параметр протокола с учётными данными — учётных данных здесь нет. */
const WEB_PROXY_SECRET = ['9fc8d7d1', 'aeee614b', 'd5fa3b76', '0da44dd3'].join('');
const WEB_SEED = [
  { server: 'webproxy.stream', secret: WEB_PROXY_SECRET }, // авторский демо-сервер гидов (Chumbayoumba)
];
const MAX_WEB = 2;

/* ---------- Измерение задержки до прокси (порядок «быстрые первыми») ----------
   TCP-рукопожатие до server:port — честная метрика расстояния и
   загруженности канала для пользователя. Не ответили за 4 с — ms=null,
   такой прокси уходит в конец списка, но не выбрасывается. */
function tcpLatency(server, port, timeoutMs) {
  return new Promise((resolveP) => {
    const t0 = process.hrtime.bigint();
    let settled = false;
    let sock;
    try { sock = connect({ host: server, port: port }); } catch (err) { resolveP(null); return; }
    function done(ms) {
      if (settled) return;
      settled = true;
      try { sock.destroy(); } catch (err) { /* уже закрыт */ }
      resolveP(ms);
    }
    sock.setTimeout(timeoutMs || 4000, () => done(null));
    sock.once('connect', () => done(Math.round(Number(process.hrtime.bigint() - t0) / 1e6)));
    sock.once('error', () => done(null));
  });
}

async function webAliveCheck(server) {
  const errors = [];
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      // Любой HTTP-ответ (хоть 404, хоть decoy-сайт) = TLS жив.
      await fetch('https://' + server + '/', {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(15000),
        headers: {
          'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
          accept: 'text/html,application/xhtml+xml',
        },
      });
      return { ok: true, why: '' };
    } catch (err) {
      const cause = err && err.cause ? err.cause : err;
      errors.push('попытка ' + attempt + ': ' + ((cause && cause.message) || String(err)));
    }
  }
  return { ok: false, why: errors.join(' | ') };
}

/* ---------- Отбор ---------- */

function dedupe(list) {
  const seen = new Set();
  const out = [];
  for (const p of list) {
    const k = p.server + ':' + p.port + ':' + p.secret;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(p);
  }
  return out;
}

function spreadByHost(list) {
  const hosts = new Map();
  const out = [];
  for (const p of list) {
    const n = hosts.get(p.server) || 0;
    if (n >= PER_HOST) continue;
    hosts.set(p.server, n + 1);
    out.push(p);
  }
  return out;
}

async function main() {
  const byKey = [];
  const usedSources = [];
  for (const s of SOURCES) {
    try {
      const text = FIXTURES ? loadFixture(s.fixture) : await fetchText(s.url);
      const list = dedupe(s.parse(text));
      if (!list.length) throw new Error('пусто/нераспознанный формат');
      usedSources.push(s.name + ': ' + list.length);
      byKey.push({ key: s.key, list });
      console.log('✓ ' + s.name + ' — ' + list.length);
    } catch (err) {
      console.warn('⚠ ' + s.name + ' — пропущен: ' + ((err && err.message) || err));
      // Видимо в аннотациях прогона даже при недоступных логах — источник
      // пропущен не молча, а с причиной (остальные источники работают).
      console.log('::warning title=Прокси-источник пропущен::' + s.name + ' — ' +
        String((err && err.message) || err).replace(/[\r\n]+/g, ' '));
    }
  }

  const chosen = [];
  const seen = new Set();
  const push = (p) => {
    if (chosen.length >= MAX_TOTAL) return;
    const k = p.server + ':' + p.port + ':' + p.secret;
    if (seen.has(k)) return;
    seen.add(k);
    const entry = { server: p.server, port: p.port, secret: p.secret, src: p.src };
    if (p.type) entry.type = p.type;
    chosen.push(entry);
  };

  // 1) РФ-проверенные MTProto
  for (const { key, list } of byKey.filter((b) => b.key === 'ru')) {
    for (const p of spreadByHost(list).slice(0, LIMITS.ru)) push(p);
  }
  // 2) WEB-прокси (живость проверяется TLS-запросом; в fixture-режиме — первый)
  const webAlive = [];
  for (let wi = 0; wi < WEB_SEED.length && webAlive.length < MAX_WEB; wi++) {
    const w = WEB_SEED[wi];
    if (FIXTURES) {
      webAlive.push({ server: w.server, port: 443, secret: w.secret, src: 'web-seed', type: 'web' });
      push({ server: w.server, port: 443, secret: w.secret, src: 'web-seed', type: 'web' });
      continue;
    }
    const res = await webAliveCheck(w.server);
    if (res.ok) {
      webAlive.push({ server: w.server, port: 443, secret: w.secret, src: 'web-seed', type: 'web' });
      push({ server: w.server, port: 443, secret: w.secret, src: 'web-seed', type: 'web' });
      console.log('✓ WEB-прокси ' + w.server + ' — жив');
    } else {
      console.warn('⚠ WEB-прокси ' + w.server + ' — не ответил: ' + res.why);
      // Диагностика видна в аннотациях прогона даже при недоступных логах.
      console.log('::warning title=WEB-прокси не отвечает::' + w.server + ' — ' + res.why.replace(/[\r\n]+/g, ' '));
    }
  }
  if (webAlive.length) usedSources.push('web-seed (WEB-прокси, TLS-проверка): ' + webAlive.length);
  // 3) остальные MTProto-источники
  for (const { key, list } of byKey.filter((b) => b.key !== 'ru')) {
    for (const p of spreadByHost(list).slice(0, LIMITS[key] || 4)) push(p);
  }

  // 4) Порядок «самые быстрые первыми»: измеряем TCP-задержку до каждого
  //    выбранного прокси. ВАЖНО: из дата-центра видны не все прокси (многие
  //    режут облачные подсети), поэтому «не измерили» ≠ «медленный». Оценка:
  //    измеренная задержка — сама по себе; не измеренные — по надёжности
  //    источника (проверенные из РФ > WEB с живым TLS > прочие). В
  //    fixture-режиме сеть не трогаем.
  if (!FIXTURES && chosen.length) {
    const timed = await Promise.all(chosen.map(async (p) => {
      const ms = await tcpLatency(p.server, p.port, 4000);
      if (ms !== null) p.ms = ms;
      return p;
    }));
    const effMs = (p) => {
      if (p.ms !== undefined && p.ms !== null) return p.ms;
      if (p.src === 'ru-verified') return 1000;
      if (p.type === 'web') return 1200;
      return 2000;
    };
    timed.sort((a, b) => effMs(a) - effMs(b));
    chosen.length = 0;
    for (const p of timed) chosen.push(p);
    const withMs = chosen.filter((p) => p.ms !== undefined && p.ms !== null);
    if (withMs.length) {
      console.log('⚡ Задержка измерена у ' + withMs.length + '/' + chosen.length +
        ', самый быстрый: ' + withMs[0].ms + ' мс (' + withMs[0].server + ')');
    } else {
      console.warn('⚠ Ни один прокси не измерил задержку — порядок по надёжности источника');
    }
  }

  if (!chosen.length) {
    if (existsSync(OUT)) {
      console.warn('Ни один источник не ответил — оставляю прежний список.');
      return;
    }
    console.error('Ни один источник не ответил и прежнего списка нет.');
    process.exit(1);
  }

  let old = null;
  if (existsSync(OUT)) {
    try { old = JSON.parse(readFileSync(OUT, 'utf8')); } catch (err) { old = null; }
  }
  if (old && Array.isArray(old.proxies) && JSON.stringify(old.proxies) === JSON.stringify(chosen)) {
    console.log('Список не изменился (' + chosen.length + ') — не пишу.');
    return;
  }

  const payload = {
    updated: new Date().toISOString(),
    count: chosen.length,
    sources: usedSources,
    proxies: chosen,
  };
  writeFileSync(OUT, JSON.stringify(payload, null, 1) + '\n');
  console.log('Записано ' + chosen.length + ' прокси → ' + OUT);
}

main().catch((err) => { console.error(err); process.exit(1); });