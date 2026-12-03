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

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const FIXTURES = process.env.SYNC_FIXTURES === '1';
const OUT = process.env.SYNC_OUT ? resolve(process.env.SYNC_OUT) : join(ROOT, 'antiblock', 'proxies.json');
const FIXTURE_DIR = join(ROOT, 'tools', 'proxies', 'fixtures');

const FETCH_TIMEOUT_MS = 20000;
const MAX_TOTAL = 24;      // сколько прокси публикуем
const PER_HOST = 2;        // не больше 2 прокси с одного хоста (разнообразие)
const LIMITS = { ru: 8, tgmtproxy: 12, solispirit: 4 };

async function fetchText(url) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: { 'user-agent': 'games-antiblock-proxy-sync/1.0' },
  });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.text();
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
];

/* ---------- WEB-прокси Telegram (tg://webproxy, тип с августа 2026) ----------
   MTProto едет внутри обычного HTTPS/WebSocket к сайту — провайдеру он
   выглядит как посещение веб-сайта, замедлять выборочно труднее всего.
   Клиенты: Telegram Desktop 7.1+, Android 12.10.4+, iPhone 13.0+ (с
   8 октября 2026). Порт фиксирован 443, в ссылке не указывается.
   Готовых публичных списков почти нет, поэтому — документированные
   серверы из открытых источников; живость проверяем TLS-запросом из CI
   (любой HTTP-ответ = сервер дышит; мёртвые отсеиваются автоматически).
   Секрет — обычный 16-байтовый MTProto (plain/dd); FakeTLS (ee) не нужен. */
const WEB_SEED = [
  { server: 'webproxy.stream', secret: '9fc8d7d1aeee614bd5fa3b760da44dd3' }, // публичный сервер из telegram-webproxy-guide
  { server: 'web2.zainet.tech', secret: '9ed08be15ce91986b2ddb754d84bfd76' }, // публичные списки (4PDA)
  { server: 'web.data-edge.fyi', secret: 'a7548ee33d26468bc4af314a255f63f3' },
  { server: 'web.zainet.tech', secret: 'fa488bdb4af55a669012cfaff5bf2328' },
  { server: 'my.lovely.lat', secret: '21cebfdc336c2872e91ba7f579bf23f1' },
  { server: 'internet-legal.site', secret: '13d67b2f4163f5d8370a983b7e921fa6' },
];
const MAX_WEB = 2;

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