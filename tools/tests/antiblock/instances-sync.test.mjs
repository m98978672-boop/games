#!/usr/bin/env node
/* Сборщик инстансов YouTube-клиентов (tools/antiblock/sync-instances.mjs):
   разбор источников, отсев мёртвых, сортировка по отклику, сохранение
   прошлого списка. Сеть полностью подменена — тест ничего не скачивает.
   Запуск: node tools/tests/antiblock/instances-sync.test.mjs */
import {
  parseInvidiousApi, parsePipedDocs, buildInstances, probePage, probeApi, PIPED_FRONTENDS,
} from '../../antiblock/sync-instances.mjs';

let total = 0;
let failed = 0;
function check(name, cond, detail) {
  total += 1;
  if (cond) return;
  failed += 1;
  console.log('  ✗ ' + name + (detail !== undefined ? ' — ' + detail : ''));
}
const eq = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), 'получено ' + JSON.stringify(got) + ', ждали ' + JSON.stringify(want));

console.log('Сборщик инстансов');

/* ───────── 1. API Invidious ───────── */
{
  const pairs = [
    ['dead.example', { uri: 'https://dead.example', type: 'https', monitor: { down: true, uptime: 100 } }],
    ['err.example', { uri: 'https://err.example', type: 'https', monitor: { last_status: 502, uptime: 99 } }],
    ['onion.example', { uri: 'http://onion.example', type: 'onion' }],
    ['nohttps.example', { uri: 'ftp://nohttps.example' }],
    ['best.example', { uri: 'https://best.example/', type: 'https', monitor: { uptime: 99.9 } }],
    ['mid.example', { url: 'https://mid.example', type: 'https', monitor: { uptime: 95 } }],
    ['best.example', { uri: 'https://best.example', type: 'https', monitor: { uptime: 50 } }],
    ['plain.example', { address: 'https://plain.example' }],
  ];
  eq('пары [домен, мета]: только живые https, по uptime', parseInvidiousApi(pairs),
    ['https://best.example', 'https://mid.example', 'https://plain.example']);
  eq('объект вместо массива', parseInvidiousApi({ a: { uri: 'https://a.example', type: 'https' } }), ['https://a.example']);
  eq('мусор не роняет', parseInvidiousApi(null), []);
  eq('не-массив', parseInvidiousApi('строка'), []);
  const many = [];
  for (let i = 0; i < 30; i++) many.push({ uri: 'https://i' + i + '.example', type: 'https', monitor: { uptime: i } });
  eq('кандидатов не больше 14', parseInvidiousApi(many).length, 14);
}

/* ───────── 2. Документация Piped ───────── */
{
  const md = [
    'Instance Name | Instance API URL | Instance Location(s) | CDN | Registered Users',
    '--- | --- | --- | --- | ---',
    'kavin.rocks (Official) | https://pipedapi.kavin.rocks | 🇺🇸 | Yes | ![](https://pipedapi.kavin.rocks/registered/badge)',
    'leptons.xyz | https://pipedapi.leptons.xyz/ | 🇦🇹 | Yes | ![](https://pipedapi.leptons.xyz/registered/badge)',
    'kavin.rocks | https://pipedapi.kavin.rocks | dup | Yes | x',
    'broken | not-a-url | x | x | x',
  ].join('\n');
  eq('адреса API из таблицы, без дублей и значков', parsePipedDocs(md), ['https://pipedapi.kavin.rocks', 'https://pipedapi.leptons.xyz']);
  eq('пустой документ', parsePipedDocs(''), []);
}

/* ───────── 3. Проверка адресов (подменённый fetch) ───────── */
{
  const okHtml = { status: 200, headers: { get: (h) => (h === 'content-type' ? 'text/html; charset=utf-8' : null) }, text: async () => '<html></html>' };
  const okJson = { status: 200, headers: { get: () => 'application/json' }, text: async () => '{}' };
  const bad = { status: 503, headers: { get: () => 'text/html' }, text: async () => '' };
  const fake = (res) => async () => res;
  check('200 + HTML → жив', (await probePage('https://a.example', { fetchImpl: fake(okHtml) })).ok);
  check('200 + JSON → не веб-клиент', !(await probePage('https://a.example', { fetchImpl: fake(okJson) })).ok);
  check('503 → мёртв', !(await probePage('https://a.example', { fetchImpl: fake(bad) })).ok);
  check('исключение сети → мёртв', !(await probePage('https://a.example', { fetchImpl: async () => { throw new Error('ECONNRESET'); } })).ok);
  check('зависший запрос обрывается по таймауту', !(await probePage('https://a.example', {
    fetchImpl: (url, o) => new Promise((_, rej) => { o.signal.addEventListener('abort', () => rej(new Error('abort'))); }),
    timeoutMs: 30,
  })).ok);
  check('API: 200 → жив', (await probeApi('https://api.example/', { fetchImpl: fake({ status: 200 }) })).ok);
  check('API: 500 → мёртв', !(await probeApi('https://api.example', { fetchImpl: fake({ status: 500 }) })).ok);
  let asked = '';
  await probeApi('https://api.example/', { fetchImpl: async (u) => { asked = u; return { status: 200 }; } });
  eq('API проверяется по /healthcheck', asked, 'https://api.example/healthcheck');
}

/* ───────── 4. Сборка файла ───────── */
{
  const sources = {
    invidiousApi: [
      ['a.example', { uri: 'https://a.example', type: 'https', monitor: { uptime: 99 } }],
      ['b.example', { uri: 'https://b.example', type: 'https', monitor: { uptime: 98 } }],
      ['c.example', { uri: 'https://c.example', type: 'https', monitor: { uptime: 97 } }],
    ],
    pipedDocs: 'x | https://pipedapi.alt.example | y',
  };
  const alive = (ms) => Promise.resolve({ ok: true, ms });
  const dead = () => Promise.resolve({ ok: false, ms: 9000 });

  // 4а: всё живо, официальный API Piped отвечает
  let built = await buildInstances({
    sources,
    prev: null,
    probePage: (u) => (u === 'https://c.example' ? dead() : alive(u === 'https://a.example' ? 300 : 120)),
    probeApi: (u) => (u === 'https://pipedapi.kavin.rocks' ? alive(80) : alive(200)),
  });
  eq('4а: живые Invidious по времени отклика', built.invidious, [{ url: 'https://b.example', ms: 120 }, { url: 'https://a.example', ms: 300 }]);
  eq('4а: зеркала Piped', built.piped.map((x) => x.url), PIPED_FRONTENDS.slice(0, 6));
  eq('4а: без пометок устарелости', built.stale, []);
  eq('4а: API Piped официальный', built.pipedApi, 'https://pipedapi.kavin.rocks');

  // 4б: официальный API Piped лежит — фронтенды переключаются на запасной
  built = await buildInstances({
    sources,
    prev: null,
    probePage: () => alive(100),
    probeApi: (u) => (u === 'https://pipedapi.kavin.rocks' ? dead() : alive(150)),
  });
  eq('4б: запасной API', built.pipedApi, 'https://pipedapi.alt.example');
  eq('4б: ко всем фронтендам добавлен ?instance=', built.piped.every((x) => x.url.endsWith('/?instance=https%3A%2F%2Fpipedapi.alt.example')), true);
  check('4б: есть заметка', built.notes.some((n) => /запасной API/.test(n)));

  // 4в: ничего не ответило — остаётся прошлый список с пометкой
  const prev = { invidious: [{ url: 'https://old.example', ms: 1 }], piped: [{ url: 'https://old.piped', ms: 2 }] };
  built = await buildInstances({ sources, prev, probePage: dead, probeApi: dead });
  eq('4в: прошлый Invidious сохранён', built.invidious, prev.invidious);
  eq('4в: прошлый Piped сохранён', built.piped, prev.piped);
  eq('4в: обе семьи помечены устаревшими', built.stale.sort(), ['invidious', 'piped']);

  // 4г: источники недоступны и прошлого файла нет
  built = await buildInstances({ sources: { invidiousApi: null, pipedDocs: null }, prev: null, probePage: dead, probeApi: dead });
  eq('4г: пусто, но честно помечено', [built.invidious.length, built.piped.length, built.stale.length], [0, 0, 2]);
  check('4г: запись о недоступном API', built.notes.some((n) => /API Invidious недоступен/.test(n)));

  // 4д: фронтенды живы, но ни один API не ответил — прошлый список не трогаем
  built = await buildInstances({ sources, prev, probePage: () => alive(50), probeApi: dead });
  eq('4д: Piped взят из прошлого файла', built.piped, prev.piped);
  eq('4д: помечен устаревшим', built.stale, ['piped']);
}

console.log('');
if (failed) {
  console.log('INSTANCES SYNC: ' + failed + ' из ' + total + ' проверок не прошли');
  process.exit(1);
}
console.log('INSTANCES SYNC OK: ' + total + ' проверок');
