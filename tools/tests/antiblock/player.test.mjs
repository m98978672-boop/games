#!/usr/bin/env node
/* Встроенный плеер YouTube — разбор ввода, адреса API, нормализация ответов,
   выбор потока, опрос инстансов. Чистые функции player.js гоняются в Node, без
   браузера; сеть подменена. Тот же набор запускает page.test.mjs — чтобы CI
   проверял плеер вместе со страницей одним шагом.
   Запуск: node tools/tests/antiblock/player.test.mjs */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = readFileSync(path.resolve(here, '../../../antiblock/player.js'), 'utf8');
const api = new Function(src + '\nreturn {' +
  ' videoIdFrom, apiBase, invidiousVideoUrl, invidiousSearchUrl, pipedVideoUrl, pipedSearchUrl,' +
  ' normInvidiousVideo, normInvidiousSearch, normPipedVideo, normPipedSearch,' +
  ' pickStream, qualityOptions, fmtDuration, fmtCount, fetchVideo, fetchSearch };')();
const {
  videoIdFrom, apiBase, invidiousVideoUrl, invidiousSearchUrl, pipedVideoUrl, pipedSearchUrl,
  normInvidiousVideo, normInvidiousSearch, normPipedVideo, normPipedSearch,
  pickStream, qualityOptions, fmtDuration, fmtCount, fetchVideo, fetchSearch,
} = api;

/* Набор проверок для репортера с методами check(name, cond, detail). */
export function runPlayerTests(r) {
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const eq = (name, got, want) => r.check(name, same(got, want), 'получено ' + JSON.stringify(got) + ', ждали ' + JSON.stringify(want));
  const ID = 'dQw4w9WgXcQ';

  /* ───────── 1. Разбор ввода ───────── */
  eq('голый id', videoIdFrom(ID), ID);
  eq('watch со ссылкой', videoIdFrom('https://www.youtube.com/watch?v=' + ID + '&si=abc123&pp=xyz'), ID);
  eq('youtu.be с якорем времени', videoIdFrom('https://youtu.be/' + ID + '?t=42'), ID);
  eq('shorts', videoIdFrom('https://youtube.com/shorts/abcdefghijk'), 'abcdefghijk');
  eq('live', videoIdFrom('https://www.youtube.com/live/abcdefghijk?feature=share'), 'abcdefghijk');
  eq('embed без cookie', videoIdFrom('https://www.youtube-nocookie.com/embed/abcdefghijk'), 'abcdefghijk');
  eq('мобильный домен', videoIdFrom('https://m.youtube.com/watch?v=abcdefghijk'), 'abcdefghijk');
  eq('без схемы', videoIdFrom('youtube.com/watch?v=abcdefghijk'), 'abcdefghijk');
  eq('адрес в тексте с точкой', videoIdFrom('глянь https://youtu.be/' + ID + '.'), ID);
  eq('короткий id не берём', videoIdFrom('https://www.youtube.com/watch?v=short'), '');
  eq('плейлист — не видео', videoIdFrom('https://www.youtube.com/playlist?list=PL1234567890'), '');
  eq('чужой домен', videoIdFrom('https://example.com/watch?v=' + ID), '');
  eq('javascript:', videoIdFrom('javascript:alert(1)'), '');
  eq('просто текст', videoIdFrom('рецепт борща'), '');
  eq('пусто', videoIdFrom(''), '');
  eq('обход каталога', videoIdFrom('https://youtu.be/../../etc/passwd'), '');

  /* ───────── 2. База и адреса API ───────── */
  eq('база без хвостового слэша', apiBase('https://inv.example/'), 'https://inv.example');
  eq('база с параметрами зеркала', apiBase('https://piped.video/?instance=https%3A%2F%2Fapi.example'), 'https://piped.video');
  eq('база с путём', apiBase('https://inv.example/inv/'), 'https://inv.example/inv');
  eq('http нельзя', apiBase('http://inv.example'), '');
  eq('не адрес', apiBase('javascript:alert(1)'), '');
  eq('Invidious: видео', invidiousVideoUrl('https://inv.example/', ID), 'https://inv.example/api/v1/videos/' + ID + '?local=true');
  eq('Invidious: кривой id', invidiousVideoUrl('https://inv.example', 'abc'), '');
  eq('Invidious: поиск', invidiousSearchUrl('https://inv.example', 'me at the zoo'),
    'https://inv.example/api/v1/search?q=me%20at%20the%20zoo&type=video&sort_by=relevance');
  eq('Invidious: кириллица и спецсимволы', invidiousSearchUrl('https://inv.example', 'борщ & щи'),
    'https://inv.example/api/v1/search?q=%D0%B1%D0%BE%D1%80%D1%89%20%26%20%D1%89%D0%B8&type=video&sort_by=relevance');
  eq('Invidious: пустой запрос', invidiousSearchUrl('https://inv.example', '   '), '');
  eq('Piped: видео', pipedVideoUrl('https://api.example', ID), 'https://api.example/streams/' + ID);
  eq('Piped: поиск', pipedSearchUrl('https://api.example/', 'котики'), 'https://api.example/search?q=%D0%BA%D0%BE%D1%82%D0%B8%D0%BA%D0%B8&filter=videos');

  /* ───────── 3. Ответ Invidious ───────── */
  const invVideo = {
    title: 'Me at the zoo',
    videoId: ID,
    author: 'jawed',
    lengthSeconds: 19,
    viewCount: 450245039,
    videoThumbnails: [
      { quality: 'maxres', url: 'https://inv.example/vi/' + ID + '/maxres.jpg' },
      { quality: 'medium', url: 'https://inv.example/vi/' + ID + '/mqdefault.jpg' },
    ],
    formatStreams: [
      { url: 'https://inv.example/videoplayback?itag=18', itag: '18', type: 'video/mp4; codecs="avc1.42001E, mp4a.40.2"', quality: 'medium', qualityLabel: '360p', bitrate: '500000', clen: '9000000' },
      { url: 'https://inv.example/videoplayback?itag=22', itag: '22', type: 'video/mp4; codecs="avc1.64001F, mp4a.40.2"', quality: 'hd720', qualityLabel: '720p', bitrate: '1500000', clen: '30000000' },
      { url: 'http://inv.example/videoplayback?itag=43', itag: '43', type: 'video/webm', qualityLabel: '360p' },
    ],
    adaptiveFormats: [
      { url: 'https://inv.example/videoplayback?itag=140', itag: '140', type: 'audio/mp4; codecs="mp4a.40.2"', bitrate: '128000', clen: '300000' },
      { url: 'https://inv.example/videoplayback?itag=251', itag: '251', type: 'audio/webm; codecs="opus"', bitrate: '160000', clen: '320000' },
      { url: 'https://inv.example/videoplayback?itag=137', itag: '137', type: 'video/mp4; codecs="avc1.640028"', qualityLabel: '1080p', bitrate: '2500000' },
    ],
    recommendedVideos: [
      { videoId: 'A1qrLO8KQiI', title: 'me at - the zoo', author: 'VvvvvaVvvvvvr', lengthSeconds: 32, viewCount: 371458, videoThumbnails: [{ quality: 'medium', url: 'https://inv.example/vi/A1qrLO8KQiI/mqdefault.jpg' }] },
      { videoId: 'ydEMNzksm2M', title: '20 Years Later', author: 'Cody Hales', lengthSeconds: 45, viewCount: 11230914, videoThumbnails: [{ quality: 'medium', url: 'https://inv.example/vi/ydEMNzksm2M/mqdefault.jpg' }] },
      { type: 'channel', title: 'Канал', author: 'x' },
    ],
  };
  let v = normInvidiousVideo(invVideo, 'https://inv.example', ID);
  r.check('Invidious: видео разобрано', Boolean(v));
  eq('Invidious: id', v && v.id, ID);
  eq('Invidious: название и автор', v && [v.title, v.author, v.duration, v.views], ['Me at the zoo', 'jawed', 19, 450245039]);
  eq('Invidious: прогрессивные потоки (http выброшен)', v && v.streams.video.map((s) => s.height + '|' + s.mime), ['360|video/mp4', '720|video/mp4']);
  eq('Invidious: звук отдельно', v && v.streams.audio.map((s) => s.itag + '|' + s.mime), ['140|audio/mp4', '251|audio/webm']);
  eq('Invidious: похожие — только видео', v && v.related.map((x) => x.id), ['A1qrLO8KQiI', 'ydEMNzksm2M']);
  eq('Invidious: постер — большой', v && v.poster, 'https://inv.example/vi/' + ID + '/maxres.jpg');
  eq('Invidious: HLS-манифест через инстанс (local=true)', normInvidiousVideo(Object.assign({}, invVideo, { hlsUrl: 'https://inv.example/api/manifest/hls_variant/' + ID + '/index.m3u8' }), 'https://inv.example', ID).hls,
    'https://inv.example/api/manifest/hls_variant/' + ID + '/index.m3u8?local=true');
  eq('Invidious: HLS с параметрами', normInvidiousVideo(Object.assign({}, invVideo, { hlsUrl: 'https://inv.example/manifest/index.m3u8?pot=abc' }), 'https://inv.example', ID).hls,
    'https://inv.example/manifest/index.m3u8?pot=abc&local=true');
  eq('Invidious: local=true не дублируется', normInvidiousVideo(Object.assign({}, invVideo, { hlsUrl: 'https://inv.example/manifest/index.m3u8?local=true' }), 'https://inv.example', ID).hls,
    'https://inv.example/manifest/index.m3u8?local=true');
  eq('Invidious: HLS по http не берём', normInvidiousVideo(Object.assign({}, invVideo, { hlsUrl: 'http://inv.example/manifest/index.m3u8' }), 'https://inv.example', ID).hls, '');
  eq('Invidious: ответ с ошибкой', normInvidiousVideo({ error: 'Video unavailable' }, 'https://inv.example', ID), null);
  eq('Invidious: без потоков — не подходит', normInvidiousVideo({ title: 'x', videoId: ID, formatStreams: [], adaptiveFormats: [] }, 'https://inv.example', ID), null);
  eq('Invidious: только HLS-манифест — подходит', normInvidiousVideo({ title: 'x', videoId: ID, formatStreams: [], adaptiveFormats: [], hlsUrl: 'https://inv.example/hls/' + ID }, 'https://inv.example', ID).hls,
    'https://inv.example/hls/' + ID + '?local=true');
  eq('Invidious: чужой id', normInvidiousVideo(Object.assign({}, invVideo, { videoId: 'short' }), 'https://inv.example', ID), null);
  eq('Invidious: мусор', normInvidiousVideo(null, 'https://inv.example', ID), null);
  eq('Invidious: поток с javascript: выброшен', normInvidiousVideo({
    title: 'x', videoId: ID,
    formatStreams: [{ url: 'javascript:alert(1)', itag: '18', type: 'video/mp4', qualityLabel: '360p' }],
    adaptiveFormats: [{ url: 'https://inv.example/a', itag: '140', type: 'audio/mp4', bitrate: '1' }],
  }, 'https://inv.example', ID).streams.video.length, 0);

  /* ───────── 4. Поиск Invidious ───────── */
  const invSearch = normInvidiousSearch([
    { type: 'video', title: 'Me at the zoo', videoId: ID, author: 'jawed', lengthSeconds: 19, viewCount: 450245039, videoThumbnails: [{ quality: 'medium', url: 'https://inv.example/vi/' + ID + '/mqdefault.jpg' }] },
    { type: 'channel', title: 'jawed', author: 'jawed', channelId: 'UC4QobU6STFB0P71PMvOGN5A' },
    { type: 'playlist', title: 'Плейлист', playlistId: 'PL123' },
    { type: 'video', title: 'Без id', author: 'x' },
    { title: 'Второе', videoId: 'A1qrLO8KQiI', author: 'V', lengthSeconds: 32, viewCount: 10, videoThumbnails: [{ quality: 'high', url: 'https://inv.example/vi/A1qrLO8KQiI/hqdefault.jpg' }] },
  ]);
  eq('Invidious: поиск — только видео с id', invSearch && invSearch.map((x) => x.id), [ID, 'A1qrLO8KQiI']);
  eq('Invidious: превью из списка', invSearch && invSearch[1].thumb, 'https://inv.example/vi/A1qrLO8KQiI/hqdefault.jpg');
  eq('Invidious: поиск — не массив', normInvidiousSearch({ items: [] }), null);

  /* ───────── 5. Ответ Piped ───────── */
  const pipedVideo = {
    title: 'Me at the zoo',
    uploader: 'jawed',
    duration: 19,
    views: 450245039,
    thumbnailUrl: 'https://i.ytimg.com/vi/' + ID + '/hqdefault.jpg',
    hls: 'https://api.example/hls/' + ID,
    videoStreams: [
      { url: 'https://api.example/videoplayback?itag=22', itag: 22, format: 'MPEG_4', quality: '720p', videoOnly: false, bitrate: 1500000, width: 1280, height: 720 },
      { url: 'https://api.example/videoplayback?itag=18', itag: 18, format: 'MPEG_4', quality: '360p', videoOnly: false, bitrate: 500000, width: 640, height: 360 },
      { url: 'https://api.example/videoplayback?itag=248', itag: 248, format: 'WEBM', quality: '1080p', videoOnly: true, bitrate: 2500000, width: 1920, height: 1080 },
      { url: 'https://api.example/videoplayback?itag=43', itag: 43, format: 'WEBM', quality: '360p', videoOnly: false, bitrate: 600000, width: 640, height: 360 },
    ],
    audioStreams: [
      { url: 'https://api.example/videoplayback?itag=140', itag: 140, format: 'M4A', quality: 'medium', bitrate: 128000 },
      { url: 'https://api.example/videoplayback?itag=251', itag: 251, format: 'WEBM', quality: 'medium', bitrate: 160000 },
    ],
    relatedStreams: [
      { type: 'stream', url: '/watch?v=A1qrLO8KQiI', title: 'me at - the zoo', uploaderName: 'VvvvvaVvvvvvr', duration: 32, views: 371458, thumbnail: 'https://i.ytimg.com/vi/A1qrLO8KQiI/mqdefault.jpg' },
      { type: 'channel', url: '/channel/UC123', title: 'Канал' },
    ],
  };
  v = normPipedVideo(pipedVideo, 'https://api.example', ID);
  r.check('Piped: видео разобрано', Boolean(v));
  eq('Piped: id и название', v && [v.id, v.title, v.author, v.duration], [ID, 'Me at the zoo', 'jawed', 19]);
  eq('Piped: потоки со звуком (videoOnly выброшен)', v && v.streams.video.map((s) => s.height + '|' + s.mime),
    ['720|video/mp4', '360|video/mp4', '360|video/webm']);
  eq('Piped: звук', v && v.streams.audio.map((s) => s.mime), ['audio/mp4', 'audio/webm']);
  eq('Piped: похожие', v && v.related.map((x) => x.id + '|' + x.author), ['A1qrLO8KQiI|VvvvvaVvvvvvr']);
  eq('Piped: ошибка', normPipedVideo({ error: 'unavailable' }, 'https://api.example', ID), null);
  eq('Piped: без потоков', normPipedVideo({ title: 'x', videoStreams: [], audioStreams: [] }, 'https://api.example', ID), null);
  eq('Piped: только HLS-манифест — подходит', normPipedVideo({ title: 'x', videoStreams: [], audioStreams: [], hls: 'https://api.example/hls/' + ID }, 'https://api.example', ID).hls,
    'https://api.example/hls/' + ID);
  const pipedSearch = normPipedSearch({
    items: [
      { type: 'stream', url: '/watch?v=' + ID, title: 'Me at the zoo', uploaderName: 'jawed', duration: 19, views: 5, thumbnail: 'https://i.ytimg.com/vi/' + ID + '/mqdefault.jpg' },
      { type: 'stream', url: '/watch?v=broken', title: 'Кривая ссылка' },
      { type: 'playlist', url: '/playlist?list=PL1', title: 'Плейлист' },
    ],
    nextpage: 'x',
  });
  eq('Piped: поиск', pipedSearch && pipedSearch.map((x) => x.id), [ID]);
  eq('Piped: поиск — не объект', normPipedSearch([{ type: 'stream' }]), null);

  /* ───────── 6. Выбор потока ───────── */
  const info = normInvidiousVideo(invVideo, 'https://inv.example', ID);
  eq('авто: лучшее не выше 720p', pickStream(info, {}).url, 'https://inv.example/videoplayback?itag=22');
  eq('экономия трафика: самое лёгкое', pickStream(info, { saveData: true }).url, 'https://inv.example/videoplayback?itag=18');
  eq('явное качество 360p', pickStream(info, { quality: '360p' }).url, 'https://inv.example/videoplayback?itag=18');
  eq('запрошенного нет — ближайшее ниже', pickStream(info, { quality: '1080p' }).url, 'https://inv.example/videoplayback?itag=22');
  eq('только звук: mp4 важнее битрейта webm', pickStream(info, { audioOnly: true }).itag, '140');
  eq('только звук: флаг', pickStream(info, { audioOnly: true }).audioOnly, true);
  eq('нет звука', pickStream({ streams: { video: info.streams.video, audio: [] } }, { audioOnly: true }), null);
  eq('нет видео', pickStream({ streams: { video: [], audio: info.streams.audio } }, {}), null);
  eq('нет видео, но есть HLS и браузер его понимает', pickStream({ hls: 'https://inv.example/hls/' + ID, streams: { video: [], audio: info.streams.audio } }, { hls: true }),
    { url: 'https://inv.example/hls/' + ID, mime: 'application/vnd.apple.mpegurl', itag: '', height: 0, label: 'HLS', bitrate: 0, size: 0, audioOnly: false, hls: true });
  eq('HLS не понимает — не отдаём', pickStream({ hls: 'https://inv.example/hls/' + ID, streams: { video: [], audio: info.streams.audio } }, {}), null);
  eq('HLS не мешает обычным потокам', pickStream(info, { hls: true }).url, 'https://inv.example/videoplayback?itag=22');
  eq('пусто', pickStream(null, {}), null);
  eq('варианты качества', qualityOptions(info), ['auto', '720p', '360p']);
  eq('варианты качества: пусто', qualityOptions(null), ['auto']);

  /* ───────── 7. Форматирование ───────── */
  eq('длительность 19 с', fmtDuration(19), '0:19');
  eq('длительность 75 с', fmtDuration(75), '1:15');
  eq('длительность 1 ч', fmtDuration(3725), '1:02:05');
  eq('длительность 0', fmtDuration(0), '0:00');
  eq('длительность: мусор', fmtDuration('abc'), '0:00');
  eq('просмотры: сотни', fmtCount(999), '999');
  eq('просмотры: тысячи', fmtCount(1500), '2 тыс.');
  eq('просмотры: миллион', fmtCount(1000000), '1 млн');
  eq('просмотры: 450 млн', fmtCount(450245039), '450,2 млн');
  eq('просмотры: 11 млн', fmtCount(11230914), '11,2 млн');
  eq('просмотры: 112 млн', fmtCount(112309140), '112,3 млн');

  /* ───────── 8. Опрос инстансов (подменённый fetch) ───────── */
  const jsonRes = (obj) => Promise.resolve({ ok: true, status: 200, json: async () => obj });
  const fakeFetch = (handler) => {
    const log = [];
    const fn = (url, opts) => { log.push(String(url)); return handler(String(url), opts || {}, log.length); };
    fn.log = log;
    return fn;
  };
  const cands = [{ kind: 'invidious', base: 'https://inv1.example' }, { kind: 'invidious', base: 'https://inv2.example' }, { kind: 'piped', base: 'https://api.example' }];
  const run = async () => {
    // 8а: первый отвечает
    let f = fakeFetch(() => jsonRes(invVideo));
    let res = await fetchVideo(cands, ID, { fetchImpl: f, parallel: 1 });
    eq('8а: первый инстанс', res && res.source, { kind: 'invidious', base: 'https://inv1.example', ms: res && res.source.ms });
    eq('8а: один запрос', f.log.length, 1);
    eq('8а: адрес с local=true', f.log[0], 'https://inv1.example/api/v1/videos/' + ID + '?local=true');

    // 8б: первый упал, второй ответил
    f = fakeFetch((u, o, n) => (n === 1 ? Promise.reject(new TypeError('Failed to fetch')) : jsonRes(invVideo)));
    res = await fetchVideo(cands, ID, { fetchImpl: f, parallel: 1 });
    eq('8б: второй инстанс', res && res.source.base, 'https://inv2.example');
    eq('8б: два запроса', f.log.length, 2);

    // 8в: первый ответил ошибкой HTTP, второй — без потоков, третий (Piped) отдал
    f = fakeFetch((u, o, n) => {
      if (n === 1) return Promise.resolve({ ok: false, status: 500, json: async () => ({}) });
      if (n === 2) return jsonRes({ title: 'x', videoId: ID, formatStreams: [], adaptiveFormats: [] });
      return jsonRes(pipedVideo);
    });
    res = await fetchVideo(cands, ID, { fetchImpl: f, parallel: 1 });
    eq('8в: дошли до Piped', res && [res.source.kind, res.source.base, res.title], ['piped', 'https://api.example', 'Me at the zoo']);
    eq('8в: адрес Piped', f.log[2], 'https://api.example/streams/' + ID);

    // 8г: никто не ответил
    f = fakeFetch(() => Promise.reject(new TypeError('Failed to fetch')));
    res = await fetchVideo(cands, ID, { fetchImpl: f, parallel: 2 });
    eq('8г: пусто', res, null);
    eq('8г: опрошены все', f.log.length, 3);

    // 8д: таймаут запроса
    f = fakeFetch((u, o) => new Promise((_, rej) => { o.signal.addEventListener('abort', () => rej(new Error('abort'))); }));
    res = await fetchVideo([cands[0]], ID, { fetchImpl: f, timeoutMs: 30, parallel: 1 });
    eq('8д: зависший обрывается', res, null);

    // 8е: общий бюджет — дальше первой партии не идём
    f = fakeFetch((u, o) => new Promise((_, rej) => { o.signal.addEventListener('abort', () => rej(new Error('abort'))); }));
    res = await fetchVideo(cands, ID, { fetchImpl: f, timeoutMs: 200, deadlineMs: 60, parallel: 1 });
    eq('8е: бюджет исчерпан', res, null);
    eq('8е: успели не все', f.log.length, 1);

    // 8ж: параллельная партия — оба запроса стартуют сразу
    f = fakeFetch((u) => (u.includes('inv1') ? new Promise((r) => setTimeout(() => r(jsonRes(invVideo)), 40)) : jsonRes(invVideo)));
    res = await fetchVideo(cands.slice(0, 2), ID, { fetchImpl: f, parallel: 2 });
    eq('8ж: партия из двух', f.log.length, 2);
    eq('8ж: ответ получен', res && res.id, ID);

    // 8з: кривой id и не-https база — в сеть не ходим
    f = fakeFetch(() => jsonRes(invVideo));
    eq('8з: кривой id', await fetchVideo(cands, 'abc', { fetchImpl: f }), null);
    eq('8з: без запросов', f.log.length, 0);
    f = fakeFetch(() => jsonRes(invVideo));
    eq('8з: http-база пропущена', await fetchVideo([{ kind: 'invidious', base: 'http://inv1.example' }], ID, { fetchImpl: f }), null);
    eq('8з: и не-https не опрошена', f.log.length, 0);

    // 8и: поиск
    f = fakeFetch(() => jsonRes([{ type: 'video', title: 'Me at the zoo', videoId: ID, author: 'jawed', lengthSeconds: 19, viewCount: 1 }]));
    let s = await fetchSearch(cands.slice(0, 1), 'me at the zoo', { fetchImpl: f, parallel: 1 });
    eq('8и: поиск — результаты', s && s.items.map((x) => x.id), [ID]);
    eq('8и: адрес поиска', f.log[0], 'https://inv1.example/api/v1/search?q=me%20at%20the%20zoo&type=video&sort_by=relevance');
    eq('8и: пустой запрос', await fetchSearch(cands, '  ', { fetchImpl: f }), null);
    f = fakeFetch(() => jsonRes([]));
    s = await fetchSearch(cands.slice(0, 1), 'ничего', { fetchImpl: f, parallel: 1 });
    eq('8и: пустой результат — честный ответ', s && s.items, []);
    f = fakeFetch(() => Promise.resolve({ ok: true, status: 200, json: async () => { throw new SyntaxError('bad json'); } }));
    eq('8и: битый JSON', await fetchSearch(cands.slice(0, 1), 'x', { fetchImpl: f, parallel: 1 }), null);

    // 8к: запасные источники. max: 3 — берём первый ответивший и остальных из
    // той же партии (alts); если не хватило — остальные партии в обещании more.
    f = fakeFetch((u) => jsonRes(u.includes('/streams/') ? pipedVideo : invVideo));
    res = await fetchVideo(cands, ID, { fetchImpl: f, parallel: 3, max: 3 });
    eq('8к: первый — inv1', res && res.source.base, 'https://inv1.example');
    eq('8к: запасные из той же партии', res && res.alts.map((x) => x.source.base), ['https://inv2.example', 'https://api.example']);
    eq('8к: запасной — тоже полная инфа', res && [res.alts[0].id, res.alts[0].title], [ID, 'Me at the zoo']);
    eq('8к: запасные не повторяют первый', res && res.alts.every((x) => x !== res), true);
    eq('8к: партия одна — more не нужно', res && res.more, null);
    eq('8к: запросов ровно три', f.log.length, 3);

    // 8л: в первой партии ответил один — остальные инстансы в more.
    const four = cands.concat([{ kind: 'invidious', base: 'https://inv3.example' }]);
    f = fakeFetch((u, o, n) => (n === 1 ? jsonRes(invVideo) : (n === 4 ? new Promise((r) => setTimeout(() => r(jsonRes(invVideo)), 20)) : Promise.reject(new TypeError('Failed to fetch')))));
    res = await fetchVideo(four, ID, { fetchImpl: f, parallel: 3, max: 3 });
    eq('8л: первый — inv1', res && res.source.base, 'https://inv1.example');
    eq('8л: в партии запасных нет', res && res.alts, []);
    r.check('8л: остальные — в more', res && res.more && typeof res.more.then === 'function');
    const more = res ? await res.more : [];
    eq('8л: more догрузил четвёртый', more.map((x) => x.source.base), ['https://inv3.example']);

    // 8м: max: 1 (по умолчанию) — ничего лишнего не запрашиваем.
    f = fakeFetch(() => jsonRes(invVideo));
    res = await fetchVideo(cands, ID, { fetchImpl: f, parallel: 1 });
    eq('8м: без запасных', res && [res.alts, res.more], [[], null]);
    eq('8м: один запрос', f.log.length, 1);
  };
  return run();
}

/* Запуск вручную: node tools/tests/antiblock/player.test.mjs */
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let total = 0;
  let failed = 0;
  console.log('Встроенный плеер YouTube');
  const r = {
    check(name, cond, detail) {
      total += 1;
      if (cond) return;
      failed += 1;
      console.log('  ✗ ' + name + (detail ? ' — ' + detail : ''));
    },
  };
  runPlayerTests(r).then(() => {
    console.log('');
    if (failed) {
      console.log('PLAYER TESTS: ' + failed + ' из ' + total + ' проверок не прошли');
      process.exit(1);
    }
    console.log('PLAYER TESTS OK: ' + total + ' проверок');
  }).catch((err) => {
    console.log('PLAYER TESTS: набор упал — ' + (err && err.stack ? err.stack : err));
    process.exit(1);
  });
}
