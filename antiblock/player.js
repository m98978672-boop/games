/* ============================================================
   Антиблок — встроенный плеер YouTube: разбор, адреса API, выбор потока.

   Чистые функции без DOM. Сеть — только через переданный fetch, поэтому
   модуль целиком проверяется в Node: tools/tests/antiblock/player.test.mjs.
   DOM-часть (плеер, список результатов, кнопки) живёт в app.js.

   Источники данных — публичные API альтернативных клиентов:
     • Invidious: /api/v1/videos/<id>?local=true и /api/v1/search (CORS: *);
     • Piped:     /streams/<id> и /search (CORS: *).
   Ответы приходят со сторонних инстансов — это недоверенный ввод: адреса
   потоков и картинок принимаются только https, тексты в DOM попадают
   исключительно через textContent (см. app.js).
   ============================================================ */
'use strict';

const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const VIDEO_PATHS = ['shorts', 'embed', 'live', 'v', 'e'];

/* ---------- Мелкие помощники ---------- */
function num(v) {
  const n = Number(v);
  return isFinite(n) ? n : 0;
}
function mimeOf(type) {
  return String(type || '').split(';')[0].trim().toLowerCase();
}
/* «720p60» / «1080p» / «360p» → высота в пикселях; иначе 0. */
function parseHeight(label) {
  const m = /(\d{3,4})\s*p/i.exec(String(label || ''));
  return m ? Number(m[1]) : 0;
}
/* Только https: поток или картинка с http://, javascript: или data: недопустимы. */
function httpsUrl(u) {
  const s = String(u || '').trim();
  if (!/^https:\/\//i.test(s)) return '';
  try {
    const p = new URL(s);
    return p.protocol === 'https:' ? p.href : '';
  } catch (err) {
    return '';
  }
}
/* Invidious отдаёт hlsUrl как есть; с local=true он переписывает адреса
   плейлистов и сегментов на сам инстанс (CORS там открыт, а googlevideo из
   сети пользователя может быть недоступен). Параметр не дублируем. */
function withLocal(url) {
  const s = httpsUrl(url);
  if (!s) return '';
  if (/(^|[?&])local=true(&|$)/.test(s)) return s;
  return s + (s.indexOf('?') >= 0 ? '&' : '?') + 'local=true';
}
/* База инстанса для API: только https, без хвостового слэша и без параметров
   (у зеркал Piped бывает ?instance=… — для API он не нужен). */
function apiBase(url) {
  const s = String(url || '').trim();
  if (!/^https:\/\//i.test(s)) return '';
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:') return '';
    return u.origin + u.pathname.replace(/\/+$/, '');
  } catch (err) {
    return '';
  }
}

/* ---------- Разбор ввода: ссылка YouTube или голый id ---------- */
function videoIdFrom(input) {
  const s = String(input || '').trim();
  if (VIDEO_ID_RE.test(s)) return s;
  const m = s.match(/https?:\/\/[^\s<>"'«»]+/i);
  let raw = m ? m[0].replace(/[),.;!?\]}]+$/, '') : '';
  if (!raw && /^(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be|youtube-nocookie\.com)\//i.test(s)) raw = 'https://' + s;
  if (!raw) return '';
  let u;
  try { u = new URL(raw); } catch (err) { return ''; }
  const host = u.hostname.toLowerCase().replace(/^(?:www|m|music)\./, '');
  const segs = u.pathname.split('/').filter(Boolean);
  let id = '';
  if (host === 'youtu.be') id = segs[0] || '';
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (segs[0] === 'watch') id = u.searchParams.get('v') || '';
    else if (VIDEO_PATHS.indexOf(segs[0]) !== -1) id = segs[1] || '';
  }
  return VIDEO_ID_RE.test(id) ? id : '';
}

/* ---------- Адреса API ---------- */
function invidiousVideoUrl(base, id) {
  const b = apiBase(base);
  return b && VIDEO_ID_RE.test(String(id || '')) ? b + '/api/v1/videos/' + id + '?local=true' : '';
}
function invidiousSearchUrl(base, query) {
  const b = apiBase(base);
  const q = String(query || '').trim();
  return b && q ? b + '/api/v1/search?q=' + encodeURIComponent(q) + '&type=video&sort_by=relevance' : '';
}
function pipedVideoUrl(base, id) {
  const b = apiBase(base);
  return b && VIDEO_ID_RE.test(String(id || '')) ? b + '/streams/' + id : '';
}
function pipedSearchUrl(base, query) {
  const b = apiBase(base);
  const q = String(query || '').trim();
  return b && q ? b + '/search?q=' + encodeURIComponent(q) + '&filter=videos' : '';
}

/* ---------- Нормализация ответов ---------- */
function normThumb(list, prefer) {
  if (!Array.isArray(list)) return '';
  const order = prefer || ['medium', 'high', 'sddefault', 'maxres', 'default'];
  for (const q of order) {
    const hit = list.find((t) => t && String(t.quality) === q);
    const u = hit ? httpsUrl(hit.url) : '';
    if (u) return u;
  }
  for (const t of list) {
    const u = t ? httpsUrl(t.url) : '';
    if (u) return u;
  }
  return '';
}

function invStream(f) {
  if (!f || typeof f !== 'object') return null;
  const url = httpsUrl(f.url);
  if (!url) return null;
  const height = parseHeight(f.qualityLabel || f.resolution);
  return {
    url: url,
    mime: mimeOf(f.type),
    itag: String(f.itag || ''),
    height: height,
    label: height ? height + 'p' : '',
    bitrate: num(f.bitrate),
    size: num(f.clen),
  };
}

function normInvidiousItem(it) {
  if (!it || typeof it !== 'object') return null;
  if (it.type && it.type !== 'video') return null;
  const id = String(it.videoId || '');
  if (!VIDEO_ID_RE.test(id)) return null;
  return {
    id: id,
    title: String(it.title || ''),
    author: String(it.author || ''),
    duration: num(it.lengthSeconds),
    views: num(it.viewCount),
    thumb: normThumb(it.videoThumbnails),
  };
}

/* Видео Invidious → { id, title, author, duration, views, thumb, poster, hls,
   streams: { video: [прогрессивные, со звуком], audio: [только звук] }, related }.
   null — если потоков нет: такой инстанс не подходит, пробуем следующий. */
function normInvidiousVideo(data, base, id) {
  if (!data || typeof data !== 'object' || data.error) return null;
  const vid = String(data.videoId || id || '');
  if (!VIDEO_ID_RE.test(vid)) return null;
  const video = [];
  const audio = [];
  (Array.isArray(data.formatStreams) ? data.formatStreams : []).forEach((f) => {
    const s = invStream(f);
    if (s) video.push(s);
  });
  (Array.isArray(data.adaptiveFormats) ? data.adaptiveFormats : []).forEach((f) => {
    if (!/^audio\//i.test(mimeOf(f && f.type))) return;
    const s = invStream(f);
    if (s) audio.push(s);
  });
  const hls = withLocal(data.hlsUrl);
  if (!video.length && !audio.length && !hls) return null; // потоков нет вовсе — не подходит
  const related = [];
  (Array.isArray(data.recommendedVideos) ? data.recommendedVideos : []).forEach((it) => {
    const n = normInvidiousItem(it);
    if (n) related.push(n);
  });
  return {
    id: vid,
    title: String(data.title || 'Видео'),
    author: String(data.author || ''),
    duration: num(data.lengthSeconds),
    views: num(data.viewCount),
    thumb: normThumb(data.videoThumbnails),
    poster: normThumb(data.videoThumbnails, ['maxres', 'sddefault', 'high', 'medium']),
    hls: hls,
    streams: { video: video, audio: audio },
    related: related,
  };
}

function normInvidiousSearch(data) {
  if (!Array.isArray(data)) return null;
  const out = [];
  data.forEach((it) => {
    const n = normInvidiousItem(it);
    if (n) out.push(n);
  });
  return out;
}

function pipedStream(f, audio) {
  if (!f || typeof f !== 'object') return null;
  const url = httpsUrl(f.url);
  if (!url) return null;
  const height = audio ? 0 : (num(f.height) || parseHeight(f.quality));
  const fmt = String(f.format || '').toUpperCase();
  let mime = mimeOf(f.mimeType);
  if (!mime) mime = audio ? (fmt === 'WEBM' ? 'audio/webm' : 'audio/mp4') : (fmt === 'WEBM' ? 'video/webm' : 'video/mp4');
  return {
    url: url,
    mime: mime,
    itag: String(f.itag || ''),
    height: height,
    label: audio ? '' : (height ? height + 'p' : ''),
    bitrate: num(f.bitrate),
    size: num(f.contentLength),
  };
}

function normPipedItem(it) {
  if (!it || typeof it !== 'object') return null;
  if (it.type && it.type !== 'stream') return null;
  const m = /[?&]v=([A-Za-z0-9_-]{11})(?:&|$)/.exec(String(it.url || ''));
  const id = m ? m[1] : '';
  if (!id) return null;
  return {
    id: id,
    title: String(it.title || ''),
    author: String(it.uploaderName || it.uploader || ''),
    duration: num(it.duration),
    views: num(it.views),
    thumb: httpsUrl(it.thumbnail),
  };
}

function normPipedVideo(data, base, id) {
  if (!data || typeof data !== 'object' || data.error) return null;
  const vid = String(id || '');
  if (!VIDEO_ID_RE.test(vid)) return null;
  const video = [];
  const audio = [];
  (Array.isArray(data.videoStreams) ? data.videoStreams : []).forEach((f) => {
    if (f && f.videoOnly === true) return; // без звука — <video> так не сыграет
    const s = pipedStream(f, false);
    if (s) video.push(s);
  });
  (Array.isArray(data.audioStreams) ? data.audioStreams : []).forEach((f) => {
    const s = pipedStream(f, true);
    if (s) audio.push(s);
  });
  const hls = httpsUrl(data.hls);
  if (!video.length && !audio.length && !hls) return null; // потоков нет вовсе — не подходит
  const related = [];
  (Array.isArray(data.relatedStreams) ? data.relatedStreams : []).forEach((it) => {
    const n = normPipedItem(it);
    if (n) related.push(n);
  });
  const thumb = httpsUrl(data.thumbnailUrl);
  return {
    id: vid,
    title: String(data.title || 'Видео'),
    author: String(data.uploader || ''),
    duration: num(data.duration),
    views: num(data.views),
    thumb: thumb,
    poster: thumb,
    hls: hls,
    streams: { video: video, audio: audio },
    related: related,
  };
}

function normPipedSearch(data) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.items)) return null;
  const out = [];
  data.items.forEach((it) => {
    const n = normPipedItem(it);
    if (n) out.push(n);
  });
  return out;
}

/* ---------- Выбор потока для <video> ---------- */
/* Качество: 'auto' (по умолчанию — лучшее не выше 720p; при экономии трафика —
   самое лёгкое), конкретное «720p» или режим «только звук» (лучший по битрейту
   аудиопоток — в разы меньше трафика при замедлении). MP4 предпочитается WebM:
   H.264/AAC играет везде, включая iPhone. Если прогрессивных потоков нет, а
   браузер понимает HLS (opts.hls) — отдаём hlsUrl инстанса. */
function pickStream(info, opts) {
  const o = opts || {};
  const st = (info && info.streams) || {};
  const preferMp4 = (list) => {
    const mp4 = list.filter((s) => /mp4/i.test(s.mime));
    return mp4.length ? mp4 : list;
  };
  if (o.audioOnly) {
    const a = preferMp4((st.audio || []).slice()).sort((x, y) => y.bitrate - x.bitrate);
    return a.length ? Object.assign({ audioOnly: true }, a[0]) : null;
  }
  let v = preferMp4((st.video || []).slice()).sort((x, y) => y.height - x.height || y.bitrate - x.bitrate);
  if (!v.length) {
    // Прогрессивных потоков нет: HLS играет там, где его понимает браузер (Safari, iOS).
    if (o.hls && info && info.hls) {
      return { url: info.hls, mime: 'application/vnd.apple.mpegurl', itag: '', height: 0, label: 'HLS', bitrate: 0, size: 0, audioOnly: false, hls: true };
    }
    return null;
  }
  const want = o.quality && o.quality !== 'auto' ? parseHeight(o.quality) : 0;
  if (want) {
    const exact = v.find((s) => s.height === want);
    if (exact) return Object.assign({ audioOnly: false }, exact);
    v = v.filter((s) => s.height <= want);
  } else if (o.saveData) {
    v = v.slice().reverse();
  } else {
    const capped = v.filter((s) => s.height <= 720);
    if (capped.length) v = capped;
  }
  return v.length ? Object.assign({ audioOnly: false }, v[0]) : null;
}

/* Что показывать в селекте качества: «Авто» + все доступные высоты. */
function qualityOptions(info) {
  const hs = [];
  (((info || {}).streams || {}).video || []).forEach((s) => {
    if (s.height > 0 && hs.indexOf(s.height) === -1) hs.push(s.height);
  });
  hs.sort((a, b) => b - a);
  return ['auto'].concat(hs.map((h) => h + 'p'));
}

/* ---------- Форматирование ---------- */
function fmtDuration(sec) {
  const s = Math.max(0, Math.round(num(sec)));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const two = (n) => (n < 10 ? '0' + n : String(n));
  return h ? h + ':' + two(m) + ':' + two(r) : m + ':' + two(r);
}
function fmtCount(n) {
  const v = num(n);
  if (v >= 1e6) return String(Math.round(v / 1e5) / 10).replace('.', ',') + ' млн';
  if (v >= 1e3) return Math.round(v / 1e3) + ' тыс.';
  return String(Math.round(v));
}

/* ---------- Сеть: спросить инстансы, взять первый внятный ответ ---------- */
async function fetchJson(url, opts) {
  const o = opts || {};
  const f = o.fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (!f || !url) return null;
  // AbortController есть не в каждом WebView: без него запрос идёт без отмены.
  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = setTimeout(() => {
    try { if (ctrl) ctrl.abort(); } catch (err) { /* уже отменён */ }
  }, o.timeoutMs || 8000);
  try {
    const res = await f(url, { signal: ctrl ? ctrl.signal : undefined, cache: 'no-store', referrerPolicy: 'no-referrer' });
    if (!res || res.ok !== true || typeof res.json !== 'function') return null;
    return await res.json();
  } catch (err) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const PROVIDERS = {
  invidious: {
    videoUrl: invidiousVideoUrl,
    searchUrl: invidiousSearchUrl,
    normVideo: normInvidiousVideo,
    normSearch: normInvidiousSearch,
  },
  piped: {
    videoUrl: pipedVideoUrl,
    searchUrl: pipedSearchUrl,
    normVideo: normPipedVideo,
    normSearch: normPipedSearch,
  },
};

/* Кандидаты по убыванию надёжности: [{ kind: 'invidious' | 'piped', base }].
   Запускаем по parallel штук одновременно и берём первый внятный ответ; не
   ответил никто — следующая партия. Общий бюджет deadlineMs не даёт ждать
   дольше заданного: страница не зависает, если инстансы молчат. */
/* Опрос инстансов партиями. Возвращает первый ответивший источник, а вместе с
   ним — остальные ответившие из той же партии (alts) и обещание с остальными
   партиями (more): если первый источник не заиграет, плееру есть на что
   переключиться, не повторяя запросы. opts.max — сколько источников нужно
   всего (по умолчанию 1: только первый). */
async function fetchFirst(candidates, makeJob, opts) {
  const o = opts || {};
  const parallel = Math.max(1, o.parallel || 3);
  const deadline = o.deadlineMs || 15000;
  const max = Math.max(1, o.max || 1);
  const t0 = Date.now();
  const jobs = [];
  (candidates || []).forEach((c) => {
    const p = c && PROVIDERS[c.kind];
    const base = p ? apiBase(c.base) : '';
    if (!p || !base) return;
    const j = makeJob(p, base);
    if (j && j.url) jobs.push({ c: c, url: j.url, norm: j.norm });
  });
  const probe = async (j, budgetMs) => {
    const started = Date.now();
    const data = await fetchJson(j.url, {
      fetchImpl: o.fetchImpl,
      timeoutMs: Math.min(o.timeoutMs || 8000, Math.max(budgetMs, 500)),
    });
    if (data === null || data === undefined) return null;
    const v = j.norm(data, j.c.base);
    if (v === null || v === undefined) return null;
    return { value: v, source: { kind: j.c.kind, base: j.c.base, ms: Date.now() - started } };
  };
  const withSource = (h) => Object.assign(h.value, { source: h.source });
  const rest = async (from, need) => {
    const out = [];
    for (let i = from; i < jobs.length && out.length < need; i += parallel) {
      const left = deadline - (Date.now() - t0);
      if (left <= 0) break;
      const res = await Promise.all(jobs.slice(i, i + parallel).map((j) => probe(j, left)));
      res.forEach((h) => { if (h && out.length < need) out.push(withSource(h)); });
    }
    return out;
  };
  for (let i = 0; i < jobs.length; i += parallel) {
    const left = deadline - (Date.now() - t0);
    if (left <= 0) break;
    const res = await Promise.all(jobs.slice(i, i + parallel).map((j) => probe(j, left)));
    const hits = res.filter(Boolean);
    if (!hits.length) continue;
    const alts = hits.slice(1, max).map(withSource);
    const need = max - 1 - alts.length;
    return {
      value: hits[0].value,
      source: hits[0].source,
      alts: alts,
      more: need > 0 && i + parallel < jobs.length ? rest(i + parallel, need) : null,
    };
  }
  return null;
}

/* Инфо о видео: { …, source: { kind, base, ms }, alts: [инфо], more: Promise<[инфо]> } или null. */
async function fetchVideo(candidates, id, opts) {
  const vid = String(id || '');
  if (!VIDEO_ID_RE.test(vid)) return null;
  const hit = await fetchFirst(candidates, (p, base) => ({
    url: p.videoUrl(base, vid),
    norm: (data) => p.normVideo(data, base, vid),
  }), opts);
  return hit ? Object.assign(hit.value, { source: hit.source, alts: hit.alts, more: hit.more }) : null;
}

/* Поиск: { items: [...], source } или null. */
async function fetchSearch(candidates, query, opts) {
  const q = String(query || '').trim();
  if (!q) return null;
  const hit = await fetchFirst(candidates, (p, base) => ({
    url: p.searchUrl(base, q),
    norm: (data) => p.normSearch(data, base),
  }), opts);
  return hit ? { items: hit.value, source: hit.source } : null;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    videoIdFrom: videoIdFrom,
    apiBase: apiBase,
    httpsUrl: httpsUrl,
    parseHeight: parseHeight,
    invidiousVideoUrl: invidiousVideoUrl,
    invidiousSearchUrl: invidiousSearchUrl,
    pipedVideoUrl: pipedVideoUrl,
    pipedSearchUrl: pipedSearchUrl,
    normInvidiousVideo: normInvidiousVideo,
    normInvidiousSearch: normInvidiousSearch,
    normPipedVideo: normPipedVideo,
    normPipedSearch: normPipedSearch,
    pickStream: pickStream,
    qualityOptions: qualityOptions,
    fmtDuration: fmtDuration,
    fmtCount: fmtCount,
    fetchVideo: fetchVideo,
    fetchSearch: fetchSearch,
  };
}
