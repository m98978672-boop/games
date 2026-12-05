#!/usr/bin/env node
/* Сборщик инстансов YouTube-клиентов (tools/antiblock/sync-instances.mjs):
   разбор источников, отсев мёртвых, сортировка по отклику, сохранение
   прошлого списка. Сеть полностью подменена — тест ничего не скачивает.
   Запуск: node tools/tests/antiblock/instances-sync.test.mjs */
import {
  parseInvidiousApi, parsePipedDocs, buildInstances, probePage, probeApi, probePlayer, PIPED_FRONTENDS,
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
  eq('4а: плеер не проверяли — данных нет', built.player, {});
  eq('4а: API Piped официальный', built.pipedApi, 'https://pipedapi.kavin.rocks');
  eq('4а: плееру — все живые API по отклику', built.pipedApis,
    [{ url: 'https://pipedapi.kavin.rocks', ms: 80 }, { url: 'https://pipedapi.alt.example', ms: 200 }]);

  // 4б: официальный API Piped лежит — фронтенды переключаются на запасной
  built = await buildInstances({
    sources,
    prev: null,
    probePage: () => alive(100),
    probeApi: (u) => (u === 'https://pipedapi.kavin.rocks' ? dead() : alive(150)),
  });
  eq('4б: запасной API', built.pipedApi, 'https://pipedapi.alt.example');
  eq('4б: плееру — запасной API', built.pipedApis, [{ url: 'https://pipedapi.alt.example', ms: 150 }]);
  eq('4б: ко всем фронтендам добавлен ?instance=', built.piped.every((x) => x.url.endsWith('/?instance=https%3A%2F%2Fpipedapi.alt.example')), true);
  check('4б: есть заметка', built.notes.some((n) => /запасной API/.test(n)));

  // 4в: ничего не ответило — остаётся прошлый список с пометкой
  const prev = { invidious: [{ url: 'https://old.example', ms: 1 }], piped: [{ url: 'https://old.piped', ms: 2 }] };
  built = await buildInstances({ sources, prev, probePage: dead, probeApi: dead });
  eq('4в: прошлый Invidious сохранён', built.invidious, prev.invidious);
  eq('4в: прошлый Piped сохранён', built.piped, prev.piped);
  eq('4в: обе семьи помечены устаревшими', built.stale.sort(), ['invidious', 'piped']);
  eq('4в: живых API нет', built.pipedApis, []);
  check('4в: запись об API', built.notes.some((n) => /ни один API Piped/.test(n)));

  // 4г: источники недоступны и прошлого файла нет
  built = await buildInstances({ sources: { invidiousApi: null, pipedDocs: null }, prev: null, probePage: dead, probeApi: dead });
  eq('4г: пусто, но честно помечено', [built.invidious.length, built.piped.length, built.stale.length], [0, 0, 2]);
  check('4г: запись о недоступном API', built.notes.some((n) => /API Invidious недоступен/.test(n)));

  // 4д: фронтенды живы, но ни один API не ответил — прошлый список не трогаем
  built = await buildInstances({ sources, prev, probePage: () => alive(50), probeApi: dead });
  eq('4д: Piped взят из прошлого файла', built.piped, prev.piped);
  eq('4д: помечен устаревшим', built.stale, ['piped']);
  eq('4д: прошлого списка API не было — пусто', built.pipedApis, []);

  // 4е: API не ответили, но в прошлом файле список был — плеер не останется без них
  const prevWithApis = { invidious: [], piped: [{ url: 'https://old.piped', ms: 2 }], pipedApis: [{ url: 'https://pipedapi.old.example', ms: 5 }] };
  built = await buildInstances({ sources, prev: prevWithApis, probePage: () => alive(50), probeApi: dead });
  eq('4е: API взяты из прошлого файла', built.pipedApis, prevWithApis.pipedApis);

  // 4ж: данные для встроенного плеера — кто отдаёт прямые потоки, кто HLS
  built = await buildInstances({
    sources,
    prev: null,
    probePage: () => alive(100),
    probeApi: (u) => (u === 'https://pipedapi.kavin.rocks' ? alive(80) : alive(200)),
    probePlayer: (u, kind) => {
      if (u === 'https://a.example') return Promise.resolve({ ok: true, p: 0, h: true, ms: 1 });
      if (kind === 'piped') return Promise.resolve({ ok: true, p: 2, h: false, ms: 1 });
      if (u === 'https://b.example') return Promise.resolve({ ok: false, ms: 1 });
      return Promise.reject(new Error('сеть отвалилась'));
    },
  });
  eq('4ж: плеер — кто что отдал', built.player, {
    'https://a.example': { p: 0, h: true },
    'https://pipedapi.kavin.rocks': { p: 2, h: false },
    'https://pipedapi.alt.example': { p: 2, h: false },
  });
  eq('4ж: список инстансов не изменился', built.invidious.map((x) => x.url), ['https://a.example', 'https://b.example', 'https://c.example']);

  // 4з: плеер не отдал никто — честная заметка
  built = await buildInstances({
    sources, prev: null, probePage: () => alive(100), probeApi: () => alive(80),
    probePlayer: () => Promise.resolve({ ok: false, ms: 1 }),
  });
  eq('4з: данных плеера нет', built.player, {});
  check('4з: заметка', built.notes.some((n) => /встроенному плееру/.test(n)));
}

/* ───────── 5. Встроенный плеер: проверка потоков (подменённый fetch) ───────── */
{
  const res = (status, body, type) => ({
    status, headers: { get: () => type || 'application/json' },
    json: async () => JSON.parse(body), text: async () => body,
  });
  const fake = (routes, asked) => async (u) => {
    asked.push(u);
    for (const [re, r] of routes) if (re.test(u)) return r;
    throw new Error('нет маршрута: ' + u);
  };
  const inv = (formatStreams, hlsUrl) => res(200, JSON.stringify({ videoId: 'jNQXAC9IVRw', formatStreams, hlsUrl }));
  const manifest = res(200, '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1000\nhttps://x/1.m3u8\n', 'application/x-mpegURL');

  // 5а: есть прямые потоки и HLS
  let asked = [];
  let out = await probePlayer('https://inv.example/', 'invidious', { fetchImpl: fake([
    [/\/api\/v1\/videos\/jNQXAC9IVRw\?local=true$/, inv([{ url: 'https://inv.example/vp?itag=18' }, { url: 'https://inv.example/vp?itag=22' }], 'https://inv.example/api/manifest/hls_variant/jNQXAC9IVRw/index.m3u8')],
    [/hls_variant/, manifest],
  ], asked) });
  eq('5а: 2 прямых потока + HLS', [out.ok, out.p, out.h], [true, 2, true]);
  eq('5а: адрес API', asked[0], 'https://inv.example/api/v1/videos/jNQXAC9IVRw?local=true');
  eq('5а: манифест с local=true', asked[1], 'https://inv.example/api/manifest/hls_variant/jNQXAC9IVRw/index.m3u8?local=true');

  // 5б: прямых потоков нет (SABR), но HLS работает
  asked = [];
  out = await probePlayer('https://inv.example', 'invidious', { fetchImpl: fake([
    [/\/api\/v1\/videos\//, inv([], 'https://inv.example/api/manifest/hls_variant/jNQXAC9IVRw/index.m3u8?pot=1')],
    [/hls_variant/, manifest],
  ], asked) });
  eq('5б: только HLS', [out.ok, out.p, out.h], [true, 0, true]);
  eq('5б: local=true дописан к параметрам', asked[1], 'https://inv.example/api/manifest/hls_variant/jNQXAC9IVRw/index.m3u8?pot=1&local=true');

  // 5в: манифест не отдали — HLS не считается
  out = await probePlayer('https://inv.example', 'invidious', { fetchImpl: fake([
    [/\/api\/v1\/videos\//, inv([{ url: 'https://inv.example/vp?itag=18' }], 'https://inv.example/hls/index.m3u8')],
    [/hls\//, res(403, 'forbidden', 'text/plain')],
  ], []) });
  eq('5в: манифест 403 → HLS нет', [out.ok, out.p, out.h], [true, 1, false]);

  // 5г: http-потоки не считаются, манифеста нет — в манифест не ходим
  asked = [];
  out = await probePlayer('https://inv.example', 'invidious', { fetchImpl: fake([
    [/\/api\/v1\/videos\//, inv([{ url: 'http://inv.example/vp' }], '')],
  ], asked) });
  eq('5г: не-https поток не в счёт', [out.ok, out.p, out.h], [true, 0, false]);
  eq('5г: один запрос', asked.length, 1);

  // 5д: Piped
  asked = [];
  out = await probePlayer('https://api.example/', 'piped', { fetchImpl: fake([
    [/\/streams\/jNQXAC9IVRw$/, res(200, JSON.stringify({
      videoStreams: [{ url: 'https://api.example/vp?itag=18', videoOnly: false }, { url: 'https://api.example/vp?itag=248', videoOnly: true }],
      audioStreams: [{ url: 'https://api.example/vp?itag=140' }], hls: 'https://api.example/hls/jNQXAC9IVRw.m3u8',
    }))],
    [/hls\//, manifest],
  ], asked) });
  eq('5д: Piped — потоки со звуком + HLS', [out.ok, out.p, out.h], [true, 1, true]);
  eq('5д: адрес API', asked[0], 'https://api.example/streams/jNQXAC9IVRw');

  // 5е: ошибки
  out = await probePlayer('https://inv.example', 'invidious', { fetchImpl: async () => ({ status: 500 }) });
  eq('5е: HTTP 500', out.ok, false);
  out = await probePlayer('https://inv.example', 'invidious', { fetchImpl: async () => res(200, '<html>не JSON</html>', 'text/html') });
  eq('5е: не JSON', out.ok, false);
  out = await probePlayer('https://inv.example', 'invidious', {
    fetchImpl: (u, o) => new Promise((_, rej) => { o.signal.addEventListener('abort', () => rej(new Error('abort'))); }),
    timeoutMs: 30,
  });
  eq('5е: таймаут', out.ok, false);
}

console.log('');
if (failed) {
  console.log('INSTANCES SYNC: ' + failed + ' из ' + total + ' проверок не прошли');
  process.exit(1);
}
console.log('INSTANCES SYNC OK: ' + total + ' проверок');
