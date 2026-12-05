/* ============================================================
   Антиблок — «Открой любую ссылку».

   Чистые функции без DOM и без сети: разобрать адрес, который не
   открывается, и собрать способы добраться именно до него —
   приложение, официальный сайт, альтернативный клиент, ретранслятор.
   Модуль подключается в index.html ДО app.js и проверяется в Node:
   tools/tests/antiblock/opener.test.mjs.
   ============================================================ */
'use strict';

/* ---------- Мелкие помощники ---------- */
function linkDecode(s) {
  try { return decodeURIComponent(s); } catch (err) { return s; }
}
function linkHost(url) {
  try { return new URL(url).host; } catch (err) { return String(url).replace(/^https?:\/\//i, '').replace(/\/.*$/, ''); }
}
function linkClean(url) {
  return String(url).replace(/\/+$/, '');
}
/* Дописать путь к базе инстанса. База может нести свои параметры
   (Piped: ?instance=API, когда официальный API лежит) — тогда параметры
   пути и базы сливаются в одну строку запроса. */
function linkJoin(base, suffix) {
  const clean = linkClean(base);
  const qi = clean.indexOf('?');
  if (qi === -1) return clean + suffix;
  const basePath = clean.slice(0, qi).replace(/\/+$/, '');
  const baseQuery = clean.slice(qi + 1);
  const si = suffix.indexOf('?');
  const sufPath = si === -1 ? suffix : suffix.slice(0, si);
  const sufQuery = si === -1 ? '' : suffix.slice(si + 1);
  const query = [sufQuery, baseQuery].filter(Boolean).join('&');
  return basePath + sufPath + (query ? '?' + query : '');
}
/* Сегмент пути: encodeURIComponent, но «@» (хэндлы YouTube) оставляем как есть. */
function linkSeg(s) {
  return encodeURIComponent(s).replace(/%40/g, '@');
}
/* Короткие ссылки и текст из «Поделиться» часто приходят с мусором
   вокруг адреса — берём первый http(s)-адрес и снимаем хвостовую
   пунктуацию. */
function extractUrl(text) {
  const m = String(text || '').match(/https?:\/\/[^\s<>"'«»]+/i);
  return m ? m[0].replace(/[),.;!?\]}]+$/, '') : '';
}

/* ---------- YouTube ---------- */
const YT_HOSTS = ['youtube.com', 'youtu.be', 'youtube-nocookie.com', 'music.youtube.com'];
const YT_VIDEO_PATHS = ['shorts', 'embed', 'live', 'v', 'e'];
const YT_ID_RE = /^[A-Za-z0-9_-]{6,20}$/;

function parseYouTube(u, segs, q, base) {
  base.kind = 'youtube';
  base.svcId = 'youtube';
  const host = u.hostname.toLowerCase();
  let videoId = '';
  if (host === 'youtu.be') videoId = segs[0] || '';
  else if (segs[0] === 'watch') videoId = q.get('v') || '';
  else if (YT_VIDEO_PATHS.indexOf(segs[0]) !== -1) videoId = segs[1] || '';
  const listId = q.get('list') || '';
  const start = q.get('t') || '';
  if (videoId && YT_ID_RE.test(videoId)) {
    base.parts = { videoId: videoId, listId: listId, start: start };
    base.label = 'YouTube · видео ' + videoId;
    return base;
  }
  if (listId && /^[A-Za-z0-9_-]{6,40}$/.test(listId)) {
    base.parts = { listId: listId };
    base.label = 'YouTube · плейлист';
    return base;
  }
  if (segs[0] && segs[0].charAt(0) === '@') {
    base.parts = { handle: segs[0] };
    base.label = 'YouTube · канал ' + segs[0];
    return base;
  }
  if (segs[0] === 'channel' && segs[1]) {
    base.parts = { channelId: segs[1] };
    base.label = 'YouTube · канал';
    return base;
  }
  if ((segs[0] === 'c' || segs[0] === 'user') && segs[1]) {
    base.parts = { channelName: segs[1], channelKind: segs[0] };
    base.label = 'YouTube · канал ' + segs[1];
    return base;
  }
  base.parts = { path: u.pathname + u.search };
  base.label = 'YouTube · страница';
  return base;
}

function youtubeMethods(t, env) {
  const p = t.parts;
  const out = [];
  const app = { android: [], ios: [], any: [] };
  const add = function (id, label, url, extra) { out.push(Object.assign({ id: id, label: label, url: url }, extra || {})); };
  const tq = p.start && /^\d+s?$/.test(p.start) ? '&t=' + encodeURIComponent(p.start) : '';
  const relay = function (target) {
    if (env.relayEnabled) add('relay', 'Ретранслятор (Supabase) — крайний случай', env.relayWrap(target), { probeUrl: env.relayBase });
  };
  const alts = function (suffix) {
    env.invidious.slice(0, 4).forEach(function (inst, i) {
      add('inv-' + i, 'Альтернативный клиент Invidious: ' + linkHost(inst), linkJoin(inst, suffix));
    });
    env.piped.slice(0, 4).forEach(function (inst, i) {
      add('piped-' + i, 'Альтернативный клиент Piped: ' + linkHost(inst), linkJoin(inst, suffix));
    });
  };
  if (p.videoId) {
    const v = encodeURIComponent(p.videoId);
    add('yt-m', 'Мобильный YouTube', 'https://m.youtube.com/watch?v=' + v + tq);
    add('yt-www', 'YouTube (официальный сайт)', 'https://www.youtube.com/watch?v=' + v + tq);
    add('yt-nc', 'Плеер YouTube без cookie (другой домен; скорость видео не чинит)', 'https://www.youtube-nocookie.com/embed/' + v);
    alts('/watch?v=' + v + tq);
    relay('https://www.youtube.com/watch?v=' + v);
    app.android.push('vnd.youtube:' + p.videoId);
    app.ios.push('youtube://watch?v=' + v);
  } else if (p.listId) {
    const l = encodeURIComponent(p.listId);
    add('yt-m', 'Мобильный YouTube', 'https://m.youtube.com/playlist?list=' + l);
    add('yt-www', 'YouTube (официальный сайт)', 'https://www.youtube.com/playlist?list=' + l);
    alts('/playlist?list=' + l);
    relay('https://www.youtube.com/playlist?list=' + l);
  } else if (p.handle || p.channelId || p.channelName) {
    const tail = p.handle ? '/' + p.handle : (p.channelId ? '/channel/' + p.channelId : '/' + p.channelKind + '/' + p.channelName);
    const enc = tail.split('/').map(linkSeg).join('/');
    add('yt-m', 'Мобильный YouTube', 'https://m.youtube.com' + enc);
    add('yt-www', 'YouTube (официальный сайт)', 'https://www.youtube.com' + enc);
    alts(enc);
    relay('https://www.youtube.com' + enc);
  } else {
    add('yt-www', 'YouTube (официальный сайт)', 'https://www.youtube.com' + (p.path || '/'));
    relay('https://www.youtube.com' + (p.path || '/'));
  }
  return { methods: out, appSchemes: app, note: '' };
}

/* ---------- Telegram ---------- */
const TG_HOSTS = ['t.me', 'telegram.me', 'telegram.dog'];
const TG_RESERVED = ['iv', 'boost', 'nft', 'contact', 'share', 'login', 'dl', 'bg', 'setlanguage',
  'confirmphone', 'nogroups', 'post', 'hashtag', 'search', 'c', 's', 'joinchat', 'addstickers',
  'addemoji', 'proxy', 'socks'];

function parseTelegram(u, segs, q, base) {
  base.kind = 'telegram';
  base.svcId = 'telegram';
  const s = segs.slice();
  if (s[0] === 's') s.shift(); // публичный предпросмотр t.me/s/…
  const first = s[0] || '';
  if (!first) { base.parts = { home: true }; base.label = 'Telegram'; return base; }
  if (first === 'joinchat' || first.charAt(0) === '+') {
    const hash = first === 'joinchat' ? (s[1] || '') : first.slice(1);
    base.parts = { invite: hash };
    base.label = 'Telegram · приглашение';
    return base;
  }
  if (first === 'addstickers' || first === 'addemoji') {
    base.parts = { sticker: s[1] || '', emoji: first === 'addemoji' };
    base.label = 'Telegram · набор стикеров';
    return base;
  }
  if (first === 'proxy' || first === 'socks') {
    const params = {};
    q.forEach(function (v, k) { params[k] = v; });
    base.parts = { proxyKind: first, params: params };
    base.label = 'Telegram · прокси';
    return base;
  }
  if (first === 'c' && s[1]) {
    base.parts = { privateId: s[1], post: /^\d+$/.test(s[2] || '') ? s[2] : '' };
    base.label = 'Telegram · приватный канал';
    return base;
  }
  if (TG_RESERVED.indexOf(first) !== -1) {
    base.parts = { path: u.pathname + u.search };
    base.label = 'Telegram · страница';
    return base;
  }
  base.parts = {
    slug: first,
    post: /^\d+$/.test(s[1] || '') ? s[1] : '',
    start: q.get('start') || '',
  };
  base.label = 'Telegram · ' + (base.parts.post ? 'пост ' + base.parts.post : 'канал @' + first);
  return base;
}

function telegramMethods(t, env) {
  const p = t.parts;
  const out = [];
  const app = { android: [], ios: [], any: [] };
  const add = function (id, label, url, extra) { out.push(Object.assign({ id: id, label: label, url: url }, extra || {})); };
  const note = 'Если приложение не подключается — сначала тапни автопрокси в карточке Telegram: он добавится в приложение, и ссылка откроется.';
  if (p.proxyKind) {
    const qs = new URLSearchParams(p.params).toString();
    const scheme = 'tg://' + p.proxyKind + '?' + qs;
    add('tg-proxy-app', 'Открыть в приложении Telegram', scheme, { noProbe: true });
    add('tg-proxy-web', 'Официальная страница прокси (t.me)', 'https://t.me/' + p.proxyKind + '?' + qs);
    app.android.push(scheme);
    app.ios.push(scheme);
    return { methods: out, appSchemes: app, note: '' };
  }
  if (p.invite) {
    const h = encodeURIComponent(p.invite);
    const scheme = 'tg://join?invite=' + h;
    add('tg-invite-app', 'Открыть в приложении Telegram', scheme, { noProbe: true });
    add('tg-invite-web', 'Страница приглашения (t.me)', 'https://t.me/+' + h);
    if (env.relayEnabled) add('relay', 'Ретранслятор (Supabase) — крайний случай', env.relayWrap('https://t.me/+' + h), { probeUrl: env.relayBase });
    app.android.push(scheme);
    app.ios.push(scheme);
    return { methods: out, appSchemes: app, note: note };
  }
  if (p.sticker) {
    const n = encodeURIComponent(p.sticker);
    const kind = p.emoji ? 'addemoji' : 'addstickers';
    const scheme = 'tg://' + kind + '?set=' + n;
    add('tg-sticker-app', 'Открыть в приложении Telegram', scheme, { noProbe: true });
    add('tg-sticker-web', 'Страница набора (t.me)', 'https://t.me/' + kind + '/' + n);
    app.android.push(scheme);
    app.ios.push(scheme);
    return { methods: out, appSchemes: app, note: note };
  }
  if (p.privateId) {
    const params = new URLSearchParams({ channel: p.privateId });
    if (p.post) params.set('post', p.post);
    const scheme = 'tg://privatepost?' + params.toString();
    add('tg-private-app', 'Открыть в приложении Telegram', scheme, { noProbe: true });
    add('tg-private-web', 'Страница поста (t.me)', 'https://t.me/c/' + encodeURIComponent(p.privateId) + (p.post ? '/' + p.post : ''));
    app.android.push(scheme);
    app.ios.push(scheme);
    return { methods: out, appSchemes: app, note: 'Приватный канал виден только участникам — без приложения и входа постов не прочитать.' };
  }
  if (p.home || p.path) {
    add('tg-web-k', 'Telegram Web (версия K)', 'https://web.telegram.org/k/');
    add('tg-web-a', 'Telegram Web (версия A)', 'https://web.telegram.org/a/');
    return { methods: out, appSchemes: app, note: '' };
  }
  const slug = encodeURIComponent(p.slug);
  const tail = p.post ? '/' + p.post : '';
  const resolve = new URLSearchParams({ domain: p.slug });
  if (p.post) resolve.set('post', p.post);
  if (p.start && /^[\w-]{1,64}$/.test(p.start)) resolve.set('start', p.start);
  const scheme = 'tg://resolve?' + resolve.toString();
  add('tg-post-app', 'Открыть в приложении Telegram', scheme, { noProbe: true });
  add('tg-post-preview', 'Предпросмотр без входа (t.me/s)', 'https://t.me/s/' + slug + tail);
  add('tg-post-page', 'Официальная страница (t.me)', 'https://t.me/' + slug + tail);
  add('tg-post-k', 'Telegram Web K (нужен вход)', 'https://web.telegram.org/k/#@' + slug + tail);
  if (env.relayEnabled) add('relay', 'Ретранслятор (Supabase) — крайний случай', env.relayWrap('https://t.me/s/' + slug + tail), { probeUrl: env.relayBase });
  app.android.push(scheme);
  app.ios.push(scheme);
  app.any.push('tg://');
  return { methods: out, appSchemes: app, note: note };
}

/* ---------- Instagram ---------- */
const IG_HOSTS = ['instagram.com', 'instagr.am'];
const IG_RESERVED = ['explore', 'accounts', 'direct', 'stories', 'p', 'reel', 'reels', 'tv', 'about',
  'legal', 'developer', 'graphql', 'api', 'static', 'embed', 'help', 'web', 'challenge'];
const IG_CODE_RE = /^[A-Za-z0-9_-]{5,24}$/;

function parseInstagram(u, segs, q, base) {
  base.kind = 'instagram';
  base.svcId = 'instagram';
  const s = segs;
  let user = '';
  let shortcode = '';
  let story = false;
  const iStory = s.indexOf('stories');
  const iPost = s.findIndex(function (x) { return x === 'p' || x === 'reel' || x === 'reels' || x === 'tv'; });
  if (iStory === 0 && s[1]) { user = s[1]; story = true; }
  else if (iPost === 0 && IG_CODE_RE.test(s[1] || '')) shortcode = s[1];
  else if (iPost > 0 && IG_CODE_RE.test(s[iPost + 1] || '')) { user = s[0]; shortcode = s[iPost + 1]; }
  else if (s[0] && IG_RESERVED.indexOf(s[0]) === -1 && IG_CODE_RE.test(s[0])) user = s[0];
  if (shortcode) { base.parts = { shortcode: shortcode, user: user }; base.label = 'Instagram · публикация'; }
  else if (user) { base.parts = { user: user, story: story }; base.label = story ? 'Instagram · сторис @' + user : 'Instagram · профиль @' + user; }
  else { base.parts = { path: u.pathname + u.search }; base.label = 'Instagram · страница'; }
  return base;
}

function instagramMethods(t, env) {
  const p = t.parts;
  const out = [];
  const app = { android: [], ios: [], any: [] };
  const add = function (id, label, url, extra) { out.push(Object.assign({ id: id, label: label, url: url }, extra || {})); };
  const note = 'Вьюеры показывают только открытые аккаунты; вход, лайки и закрытые профили недоступны нигде.';
  let official = 'https://www.instagram.com/';
  if (p.shortcode) {
    official = 'https://www.instagram.com/p/' + encodeURIComponent(p.shortcode) + '/';
    add('ig-com', 'Instagram (официальный сайт)', official);
    add('ig-imginn', 'Imginn — публикация без входа', 'https://imginn.com/p/' + encodeURIComponent(p.shortcode) + '/');
  } else if (p.user) {
    const n = encodeURIComponent(p.user);
    official = p.story ? 'https://www.instagram.com/stories/' + n + '/' : 'https://www.instagram.com/' + n + '/';
    add('ig-com', 'Instagram (официальный сайт)', official);
    if (p.story) add('ig-imginn', 'Imginn — сторис без входа', 'https://imginn.com/stories/' + n + '/');
    else {
      add('ig-imginn', 'Imginn — профиль и сторис без входа', 'https://imginn.com/' + n + '/');
      add('ig-dumpor', 'Dumpor — профиль без входа', 'https://dumpor.io/v/' + n + '/');
    }
    const scheme = 'instagram://user?username=' + n;
    app.android.push(scheme);
    app.ios.push(scheme);
  } else {
    official = 'https://www.instagram.com' + (p.path || '/');
    add('ig-com', 'Instagram (официальный сайт)', official);
  }
  if (env.relayEnabled) add('relay', 'Ретранслятор (Supabase) — крайний случай', env.relayWrap(official), { probeUrl: env.relayBase });
  return { methods: out, appSchemes: app, note: note };
}

/* ---------- TikTok ---------- */
const TT_HOSTS = ['tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com'];
const TT_ID_RE = /^\d{6,25}$/;

function parseTikTok(u, segs, q, base) {
  base.kind = 'tiktok';
  base.svcId = 'tiktok';
  const host = u.hostname.toLowerCase();
  if (host === 'vm.tiktok.com' || host === 'vt.tiktok.com') {
    base.parts = { short: true };
    base.label = 'TikTok · короткая ссылка';
    return base;
  }
  let user = '';
  let videoId = '';
  if (segs[0] && segs[0].charAt(0) === '@') {
    user = segs[0].slice(1);
    if ((segs[1] === 'video' || segs[1] === 'photo') && TT_ID_RE.test(segs[2] || '')) videoId = segs[2];
  } else if (segs[0] === 'v' && TT_ID_RE.test((segs[1] || '').replace(/\.html?$/i, ''))) {
    videoId = (segs[1] || '').replace(/\.html?$/i, '');
  }
  if (videoId) { base.parts = { user: user, videoId: videoId }; base.label = 'TikTok · видео ' + videoId; }
  else if (user) { base.parts = { user: user }; base.label = 'TikTok · профиль @' + user; }
  else { base.parts = { path: u.pathname + u.search }; base.label = 'TikTok · страница'; }
  return base;
}

function tiktokMethods(t, env) {
  const p = t.parts;
  const out = [];
  const app = { android: [], ios: [], any: [] };
  const add = function (id, label, url, extra) { out.push(Object.assign({ id: id, label: label, url: url }, extra || {})); };
  const note = 'Вьюеры и загрузчики показывают только открытые видео; вход, лайки и подписки через них недоступны.';
  let official = 'https://www.tiktok.com/';
  if (p.short) {
    add('tt-short', 'Короткая ссылка TikTok (как есть)', t.url);
    if (env.relayEnabled) add('relay', 'Ретранслятор (Supabase) — крайний случай', env.relayWrap(t.url), { probeUrl: env.relayBase });
    return { methods: out, appSchemes: app, note: 'Короткую ссылку нельзя разобрать без доступа к TikTok. Открой её в приложении или вставь полную ссылку вида tiktok.com/@user/video/…' };
  }
  if (p.videoId) {
    const id = encodeURIComponent(p.videoId);
    official = 'https://www.tiktok.com/@' + encodeURIComponent(p.user || '_') + '/video/' + id;
    add('tt-com', 'TikTok (официальный сайт)', official);
    add('tt-tikwm', 'TikWM — видео и скачивание без водяного знака', 'https://www.tikwm.com/video/' + id + '.html');
    app.android.push('snssdk1233://aweme/detail/' + id);
  } else if (p.user) {
    const n = encodeURIComponent(p.user);
    official = 'https://www.tiktok.com/@' + n;
    add('tt-com', 'TikTok (официальный сайт)', official);
    add('tt-urlebird', 'Urlebird — профиль без входа', 'https://urlebird.com/user/' + n + '/');
  } else {
    official = 'https://www.tiktok.com' + (p.path || '/');
    add('tt-com', 'TikTok (официальный сайт)', official);
  }
  if (env.relayEnabled) add('relay', 'Ретранслятор (Supabase) — крайний случай', env.relayWrap(official), { probeUrl: env.relayBase });
  return { methods: out, appSchemes: app, note: note };
}

/* ---------- X (Twitter) ---------- */
const X_HOSTS = ['x.com', 'twitter.com'];
const X_RESERVED = ['i', 'home', 'explore', 'search', 'notifications', 'messages', 'settings', 'login',
  'logout', 'signup', 'tos', 'privacy', 'intent', 'share', 'hashtag', 'compose', 'jobs', 'grok'];

function parseX(u, segs, q, base) {
  base.kind = 'x';
  base.svcId = 'x';
  let user = '';
  let tweetId = '';
  const i = segs.findIndex(function (x) { return x === 'status' || x === 'statuses'; });
  if (i >= 0 && /^\d{5,25}$/.test(segs[i + 1] || '')) {
    tweetId = segs[i + 1];
    if (i > 0 && X_RESERVED.indexOf(segs[0]) === -1) user = segs[0];
  } else if (segs[0] && X_RESERVED.indexOf(segs[0]) === -1 && /^[A-Za-z0-9_]{1,20}$/.test(segs[0])) {
    user = segs[0];
  }
  if (tweetId) { base.parts = { user: user, tweetId: tweetId }; base.label = 'X · пост ' + tweetId; }
  else if (user) { base.parts = { user: user }; base.label = 'X · профиль @' + user; }
  else { base.parts = { path: u.pathname + u.search }; base.label = 'X · страница'; }
  return base;
}

function xMethods(t, env) {
  const p = t.parts;
  const out = [];
  const app = { android: [], ios: [], any: [] };
  const add = function (id, label, url, extra) { out.push(Object.assign({ id: id, label: label, url: url }, extra || {})); };
  const note = 'Альтернативных клиентов X сейчас нет: проект Nitter закрыт по требованию X Corp (осень 2026), старые зеркала не отвечают. Остаются официальный сайт, приложение и ретранслятор.';
  let official = 'https://x.com/';
  if (p.tweetId) {
    const tail = p.user ? encodeURIComponent(p.user) + '/status/' : 'i/status/';
    official = 'https://x.com/' + tail + encodeURIComponent(p.tweetId);
    add('x-com', 'X (официальный сайт)', official);
    const scheme = 'twitter://status?id=' + encodeURIComponent(p.tweetId);
    app.android.push(scheme);
    app.ios.push(scheme);
  } else if (p.user) {
    official = 'https://x.com/' + encodeURIComponent(p.user);
    add('x-com', 'X (официальный сайт)', official);
  } else {
    official = 'https://x.com' + (p.path || '/');
    add('x-com', 'X (официальный сайт)', official);
  }
  if (env.relayEnabled) add('relay', 'Ретранслятор (Supabase) — крайний случай', env.relayWrap(official), { probeUrl: env.relayBase });
  return { methods: out, appSchemes: app, note: note };
}

/* ---------- Discord ---------- */
const DISCORD_HOSTS = ['discord.com', 'discord.gg', 'discordapp.com', 'canary.discord.com', 'ptb.discord.com'];

function parseDiscord(u, segs, q, base) {
  base.kind = 'discord';
  base.svcId = 'discord';
  let invite = '';
  if (u.hostname.toLowerCase() === 'discord.gg' && segs[0]) invite = segs[0];
  else if (segs[0] === 'invite' && segs[1]) invite = segs[1];
  base.parts = { path: u.pathname + u.search, invite: invite };
  base.label = invite ? 'Discord · приглашение' : 'Discord · страница';
  return base;
}

function discordMethods(t, env) {
  const p = t.parts;
  const out = [];
  const app = { android: [], ios: [], any: [] };
  const add = function (id, label, url, extra) { out.push(Object.assign({ id: id, label: label, url: url }, extra || {})); };
  const note = 'Discord — тяжёлое веб-приложение: через ретранслятор может открыться только оболочка. Надёжнее приложение или VPN.';
  if (p.invite) {
    const c = encodeURIComponent(p.invite);
    add('dc-invite', 'Приглашение (discord.gg)', 'https://discord.gg/' + c);
    add('dc-invite-com', 'Приглашение (discord.com)', 'https://discord.com/invite/' + c);
  } else {
    add('dc-com', 'Discord (официальный сайт)', 'https://discord.com' + (p.path || '/'));
    add('dc-canary', 'Discord canary (другой домен)', 'https://canary.discord.com' + (p.path || '/'));
    add('dc-ptb', 'Discord PTB (другой домен)', 'https://ptb.discord.com' + (p.path || '/'));
  }
  if (env.relayEnabled) add('relay', 'Ретранслятор (Supabase) — крайний случай', env.relayWrap(t.url), { probeUrl: env.relayBase });
  app.android.push('discord://');
  app.ios.push('discord://');
  app.any.push('discord://');
  return { methods: out, appSchemes: app, note: note };
}

/* ---------- Любой другой сайт ---------- */
/* Популярные сайты, у которых есть приложение: схема запуска и имя. */
const OTHER_APPS = [
  { hosts: ['twitch.tv'], name: 'Twitch', schemes: { android: ['twitch://'], ios: ['twitch://'], any: [] } },
  { hosts: ['facebook.com', 'fb.com', 'fb.me'], name: 'Facebook', schemes: { android: ['fb://'], ios: ['fb://'], any: [] } },
];
function otherApp(host) {
  const h = String(host || '').toLowerCase();
  for (const a of OTHER_APPS) {
    for (const d of a.hosts) {
      if (h === d || h.endsWith('.' + d)) return a;
    }
  }
  return null;
}

function otherMethods(t, env) {
  const out = [];
  const add = function (id, label, url, extra) { out.push(Object.assign({ id: id, label: label, url: url }, extra || {})); };
  const app = otherApp(t.host);
  if (app) add('app', 'Приложение ' + app.name + ' (если установлено; откроет ленту)', app.schemes.android[0], { noProbe: true });
  add('direct', 'Открыть напрямую', t.url);
  try {
    const u = new URL(t.url);
    if (u.pathname !== '/' || u.search) add('home', 'Главная страница сайта', u.origin + '/');
  } catch (err) { /* адрес уже проверен парсером */ }
  if (env.relayEnabled) add('relay', 'Ретранслятор (Supabase) — крайний случай', env.relayWrap(t.url), { probeUrl: env.relayBase });
  return {
    methods: out,
    appSchemes: app ? app.schemes : { android: [], ios: [], any: [] },
    note: 'Для этого сайта запасных клиентов нет: только прямой вход и ретранслятор.',
  };
}

/* ---------- Точка входа: разбор адреса ---------- */
function parseLink(input) {
  const raw = extractUrl(input);
  if (!raw) return { ok: false, err: 'Не нашёл ссылку. Вставь адрес, который начинается с https://' };
  let u;
  try { u = new URL(raw); } catch (err) { return { ok: false, err: 'Это не похоже на веб-адрес' }; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return { ok: false, err: 'Поддерживаются только http(s)-адреса' };
  const host = u.hostname.toLowerCase();
  const bare = host.replace(/^(www|m|mobile)\./, '');
  const segs = u.pathname.split('/').filter(Boolean).map(linkDecode);
  const base = {
    ok: true,
    url: u.toString(),
    host: host,
    kind: 'other',
    svcId: '',
    label: host,
    parts: {},
    note: '',
  };
  if (YT_HOSTS.indexOf(bare) !== -1) return parseYouTube(u, segs, u.searchParams, base);
  if (TG_HOSTS.indexOf(bare) !== -1) return parseTelegram(u, segs, u.searchParams, base);
  if (IG_HOSTS.indexOf(bare) !== -1) return parseInstagram(u, segs, u.searchParams, base);
  if (TT_HOSTS.indexOf(bare) !== -1) return parseTikTok(u, segs, u.searchParams, base);
  if (X_HOSTS.indexOf(bare) !== -1) return parseX(u, segs, u.searchParams, base);
  if (DISCORD_HOSTS.indexOf(host) !== -1) return parseDiscord(u, segs, u.searchParams, base);
  return base;
}

/* ---------- Точка входа: способы для разобранного адреса ----------
   env: { invidious: [], piped: [], relayEnabled: bool, relayWrap: fn, relayBase: string } */
function linkMethods(target, env) {
  const e = Object.assign({ invidious: [], piped: [], relayEnabled: false, relayBase: '', relayWrap: function (u) { return u; } }, env || {});
  if (!target || !target.ok) return { methods: [], appSchemes: { android: [], ios: [], any: [] }, note: '' };
  if (target.kind === 'youtube') return youtubeMethods(target, e);
  if (target.kind === 'telegram') return telegramMethods(target, e);
  if (target.kind === 'instagram') return instagramMethods(target, e);
  if (target.kind === 'tiktok') return tiktokMethods(target, e);
  if (target.kind === 'x') return xMethods(target, e);
  if (target.kind === 'discord') return discordMethods(target, e);
  return otherMethods(target, e);
}

/* Схемы приложений для текущей платформы (как schemesFor в app.js). */
function linkSchemes(appSchemes, platform) {
  if (!appSchemes) return [];
  const out = [];
  (appSchemes[platform] || []).forEach(function (s) { if (s) out.push(s); });
  (appSchemes.any || []).forEach(function (s) { if (s && out.indexOf(s) === -1) out.push(s); });
  return out;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { extractUrl: extractUrl, parseLink: parseLink, linkMethods: linkMethods, linkSchemes: linkSchemes };
}
