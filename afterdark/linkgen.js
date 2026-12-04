'use strict';
/* ============================================================================
   AfterDark Video — автоматический движок поиска видео по всему интернету.
   Работает полностью автоматически прямо в браузере (JSONP + CORS + авто-реле):
   - Rutube (миллионы русских и мировых видео, встроенный плеер)
   - YouTube (прямой поиск + Piped + Invidious с автоподбором рабочего узла)
   - Dailymotion (JSONP + CORS, family_filter=false/true)
   - Apple / iTunes Video (JSONP, клипы и трейлеры, прямое HTML5 HD-видео)
   - Odysee / LBRY (без цензуры, встроенный плеер)
   - PeerTube / SepiaSearch (+ резервные узлы, nsfw=both/false)
   - Reddit Видео (JSONP, include_over_18=on/off, встроенное видео и YouTube/Vimeo)
   - Internet Archive (JSONP + CORS, фильмы, сериалы, клипы)
   - Wikimedia Commons (JSONP + CORS, прямые WebM/MP4 потоки)
   + Потоковая выдача: первые найденные видео появляются мгновенно, не дожидаясь
     медленных источников.
   ========================================================================== */

(function initLinkGen() {
  const CYR_MAP = {
    а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh',
    з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o',
    п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts',
    ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
  };

  const CATEGORIES = [
    { id: 'Все', label: 'Все видео', icon: '✦', query: '', ruQuery: 'популярные видео', enQuery: 'popular music video', dmChannel: '', peertubeCat: null, archiveQ: '', itunesMedia: 'musicVideo', color: ['#2688eb', '#ff3366'] },
    { id: 'Кино и сериалы', label: 'Кино и сериалы', icon: '🎬', query: 'фильм трейлер кино', ruQuery: 'фильм трейлер 2025', enQuery: 'movie trailer cinema', dmChannel: 'shortfilms', peertubeCat: 2, archiveQ: 'feature_films OR cinema', itunesMedia: 'movie', color: ['#e11d48', '#8b5cff'] },
    { id: 'Музыка', label: 'Музыка', icon: '🎵', query: 'музыка клип', ruQuery: 'музыка клипы новинки', enQuery: 'official music video', dmChannel: 'music', peertubeCat: 1, archiveQ: 'music video OR concert', itunesMedia: 'musicVideo', color: ['#ec4899', '#3b82f6'] },
    { id: 'Игры', label: 'Игры', icon: '🎮', query: 'игры прохождение', ruQuery: 'игры прохождение геймплей', enQuery: 'gameplay walkthrough', dmChannel: 'videogames', peertubeCat: 7, archiveQ: 'gameplay OR videogame', itunesMedia: 'musicVideo', color: ['#8b5cff', '#06b6d4'] },
    { id: 'Юмор и приколы', label: 'Юмор и приколы', icon: '😂', query: 'приколы юмор', ruQuery: 'приколы смешные видео', enQuery: 'funny comedy moments', dmChannel: 'fun', peertubeCat: 9, archiveQ: 'comedy OR funny', itunesMedia: 'movie', color: ['#f59e0b', '#ef4444'] },
    { id: 'Новости', label: 'Новости', icon: '📰', query: 'новости сегодня', ruQuery: 'новости сегодня главное', enQuery: 'world news today', dmChannel: 'news', peertubeCat: 11, archiveQ: 'news', itunesMedia: 'movie', color: ['#3b82f6', '#06b6d4'] },
    { id: 'Спорт', label: 'Спорт', icon: '⚽', query: 'спорт футбол бой', ruQuery: 'спорт футбол лучшие моменты', enQuery: 'sports highlights football', dmChannel: 'sport', peertubeCat: 5, archiveQ: 'sports', itunesMedia: 'movie', color: ['#10b981', '#2563eb'] },
    { id: 'Наука и техника', label: 'Наука и техника', icon: '🚀', query: 'космос технологии наука', ruQuery: 'космос технологии наука', enQuery: 'space science technology', dmChannel: 'tech', peertubeCat: 15, archiveQ: 'science OR technology', itunesMedia: 'movie', color: ['#06b6d4', '#6366f1'] },
    { id: 'Аниме', label: 'Аниме', icon: '⛩', query: 'аниме anime amv', ruQuery: 'аниме амв обзор', enQuery: 'anime amv trailer', dmChannel: 'shortfilms', peertubeCat: 10, archiveQ: 'anime OR animation', itunesMedia: 'musicVideo', color: ['#d946ef', '#f43f5e'] },
    { id: 'Авто и мото', label: 'Авто и мото', icon: '🏎', query: 'авто дрифт машины', ruQuery: 'авто дрифт обзор машин', enQuery: 'supercars drift racing', dmChannel: 'auto', peertubeCat: 3, archiveQ: 'cars OR automobile', itunesMedia: 'movie', color: ['#f97316', '#dc2626'] },
    { id: 'Блоги и шоу', label: 'Блоги и шоу', icon: '🎥', query: 'шоу влог блогеры', ruQuery: 'шоу влог интервью', enQuery: 'vlog documentary show', dmChannel: 'people', peertubeCat: 8, archiveQ: 'vlog OR documentary', itunesMedia: 'tvShow', color: ['#a855f7', '#ec4899'] },
    { id: 'Образование', label: 'Образование', icon: '🎓', query: 'лекция урок обучение', ruQuery: 'обучение лекции документальный', enQuery: 'science lecture documentary', dmChannel: 'school', peertubeCat: 13, archiveQ: 'education OR lecture', itunesMedia: 'movie', color: ['#14b8a6', '#3b82f6'] },
    { id: 'Подкасты', label: 'Подкасты', icon: '🎙', query: 'подкаст интервью', ruQuery: 'подкаст интервью', enQuery: 'podcast interview', dmChannel: 'people', peertubeCat: 10, archiveQ: 'podcast OR interview', itunesMedia: 'tvShow', color: ['#6366f1', '#ec4899'] },
    { id: 'Путешествия', label: 'Путешествия', icon: '🌍', query: 'путешествия природа', ruQuery: 'путешествия природа 4k', enQuery: 'travel nature 4k', dmChannel: 'travel', peertubeCat: 6, archiveQ: 'travel OR nature', itunesMedia: 'movie', color: ['#22c55e', '#0ea5e9'] },
    { id: 'Еда и кулинария', label: 'Еда и кулинария', icon: '🍳', query: 'рецепты еда готовка', ruQuery: 'рецепты вкусная еда', enQuery: 'cooking street food', dmChannel: 'lifestyle', peertubeCat: 18, archiveQ: 'cooking OR food', itunesMedia: 'tvShow', color: ['#f59e0b', '#f43f5e'] },
    { id: 'Животные', label: 'Животные', icon: '🐾', query: 'животные коты собаки', ruQuery: 'смешные животные коты', enQuery: 'funny cats wildlife animals', dmChannel: 'animals', peertubeCat: 16, archiveQ: 'animals OR wildlife', itunesMedia: 'movie', color: ['#84cc16', '#06b6d4'] },
    { id: 'Искусство', label: 'Искусство', icon: '🎨', query: 'анимация дизайн арт', ruQuery: 'анимация 3d арт дизайн', enQuery: '3d animation digital art', dmChannel: 'creation', peertubeCat: 4, archiveQ: 'art OR animation', itunesMedia: 'musicVideo', color: ['#c084fc', '#fb7185'] },
    { id: '18+ Без фильтра', label: '18+ Без фильтра', icon: '🔞', query: 'night dance club', ruQuery: 'ночной клуб танцы шоу', enQuery: 'night dance club neon', dmChannel: 'lifestyle', peertubeCat: null, archiveQ: 'night OR dance OR neon', itunesMedia: 'musicVideo', nsfw: true, color: ['#ff2e63', '#7c3aed'] },
  ];

  const CATEGORY_MAP = new Map(CATEGORIES.map((c) => [c.id, c]));

  const WEB_PLATFORMS = [
    { id: 'vkvideo', name: 'VK Видео', badge: 'VK', color: ['#0077ff', '#0055cc'], buildUrl: (ctx) => `https://vkvideo.ru/?q=${encodeURIComponent(ctx.query)}` },
    { id: 'mailvideo', name: 'Mail.ru Видео', badge: 'Mail', color: ['#005ff9', '#ff9e00'], buildUrl: (ctx) => `https://my.mail.ru/video/search?q=${encodeURIComponent(ctx.query)}` },
    { id: 'yandex', name: 'Яндекс Видео', badge: 'Яндекс', color: ['#fc3f1d', '#b91c1c'], buildUrl: (ctx) => `https://yandex.ru/video/search?text=${encodeURIComponent(ctx.query)}&family=${ctx.uncensored ? 'no' : 'yes'}` },
    { id: 'youtube', name: 'YouTube', badge: 'YT', color: ['#ff0033', '#990022'], buildUrl: (ctx) => `https://www.youtube.com/results?search_query=${encodeURIComponent(ctx.query)}` },
    { id: 'rutube', name: 'Rutube', badge: 'Rutube', color: ['#00a1e7', '#0f172a'], buildUrl: (ctx) => `https://rutube.ru/search/?query=${encodeURIComponent(ctx.query)}` },
    { id: 'bing', name: 'Bing Видео', badge: 'Bing', color: ['#0ea5e9', '#1d4ed8'], buildUrl: (ctx) => `https://www.bing.com/videos/search?q=${encodeURIComponent(ctx.query)}&adlt=${ctx.uncensored ? 'off' : 'strict'}` },
    { id: 'ddg', name: 'DuckDuckGo Видео', badge: 'DDG', color: ['#de5833', '#7c2d12'], buildUrl: (ctx) => `https://duckduckgo.com/?q=${encodeURIComponent(ctx.query)}&iax=videos&ia=videos&kp=${ctx.uncensored ? '-2' : '1'}` },
    { id: 'dailymotion', name: 'Dailymotion', badge: 'DM', color: ['#00d2f3', '#0066dc'], buildUrl: (ctx) => `https://www.dailymotion.com/search/${encodeURIComponent(ctx.query)}/videos` },
    { id: 'vimeo', name: 'Vimeo', badge: 'Vimeo', color: ['#1ab7ea', '#0e7490'], buildUrl: (ctx) => `https://vimeo.com/search?q=${encodeURIComponent(ctx.query)}` },
  ];

  // Автоматические CORS-реле (используются только когда прямой запрос заблокирован CORS)
  const CORS_RELAYS = [
    (u) => `https://api.allorigins.win/raw?url=${encodeURIComponent(u)}`,
    (u) => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(u)}`,
    (u) => `https://corsproxy.io/?url=${encodeURIComponent(u)}`,
  ];

  const PIPED_INSTANCES = [
    'https://api.piped.private.coffee',
    'https://pipedapi.kavin.rocks',
    'https://pipedapi.adminforge.de',
  ];
  const INVIDIOUS_INSTANCES = [
    'https://inv.nadeko.net',
    'https://yewtu.be',
    'https://invidious.nerdvpn.de',
  ];
  const PEERTUBE_FALLBACK_HOSTS = [
    'https://peertube.tv',
    'https://tilvids.com',
    'https://spectra.video',
  ];

  const FORMAT_LABELS = { all: 'Все форматы', landscape: '16:9', portrait: '9:16' };
  const LENGTH_LABELS = { all: 'Любая длина', short: 'Короткие', mid: 'Средние', long: 'Длинные' };
  const QUALITY_LABELS = { all: 'Любое качество', hd: 'HD 720p+' };
  const SORT_LABELS = {
    popular: 'Популярные', new: 'Новые', rating: 'По рейтингу',
    long: 'Длинные', short: 'Короткие', az: 'А–Я',
  };

  const DEFAULT_SOURCES = [
    {
      id: 'builtin-platforms',
      name: 'Поиск по видеохостингам',
      type: 'builtin',
      enabled: true,
      urlTemplate: 'VK Видео · Mail.ru · Яндекс · YouTube · Rutube · Bing · DDG · Vimeo',
      previewTemplate: '',
      description: 'Мгновенные ссылки с превью на все крупные видеоплатформы с учётом запроса, категории и режима без цензуры.',
    },
  ];

  function createRng(seed) {
    if (window.GamesEngine && typeof window.GamesEngine.rng === 'function') {
      return window.GamesEngine.rng(String(seed));
    }
    let h = 2166136261 >>> 0;
    const s = String(seed);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return () => {
      h += 0x6d2b79f5;
      let t = Math.imul(h ^ (h >>> 15), 1 | h);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function toSlug(text) {
    const clean = String(text || '').trim().toLowerCase().replace(/^#/, '');
    let out = '';
    for (const ch of clean) out += CYR_MAP[ch] !== undefined ? CYR_MAP[ch] : ch;
    return out.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'video';
  }

  function translitQuery(text) {
    const clean = String(text || '').trim().toLowerCase();
    let out = '';
    for (const ch of clean) out += CYR_MAP[ch] !== undefined ? CYR_MAP[ch] : ch;
    return out.replace(/\s+/g, ' ').trim();
  }

  function escXml(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  function isSafeExternalUrl(url) {
    try {
      const u = new URL(url);
      return u.protocol === 'https:' || u.protocol === 'http:';
    } catch { return false; }
  }

  function hostLabel(url) {
    if (!url || url.startsWith('#')) return 'AfterDark';
    try { return new URL(url).hostname.replace(/^www\./, ''); }
    catch { return 'Веб'; }
  }

  function parseDurationText(str) {
    if (!str) return 0;
    const parts = String(str).trim().split(':').map((p) => parseInt(p, 10)).filter((n) => Number.isFinite(n));
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    return parts[0] || 0;
  }

  function parseCountText(str) {
    if (!str) return 0;
    const s = String(str).replace(/\u00a0/g, ' ').trim();
    const m = s.match(/([\d.,]+)\s*(млн|тыс|M|K|B)/i);
    if (m) {
      const num = parseFloat(m[1].replace(',', '.')) || 0;
      const unit = m[2].toLowerCase();
      if (unit === 'b') return Math.round(num * 1e9);
      if (unit === 'm' || unit === 'млн') return Math.round(num * 1e6);
      if (unit === 'k' || unit === 'тыс') return Math.round(num * 1e3);
    }
    const digits = s.replace(/[^\d]/g, '');
    return digits ? parseInt(digits, 10) : 0;
  }

  /* ---------------- Сетевые примитивы: Fetch + JSONP + авто-реле ---------------- */
  function fetchWithTimeout(url, options = {}, timeoutMs = 9500) {
    const ctrl = new AbortController();
    const outer = options.signal;
    if (outer) {
      if (outer.aborted) ctrl.abort();
      else outer.addEventListener('abort', () => ctrl.abort(), { once: true });
    }
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const opts = Object.assign({ referrerPolicy: 'no-referrer' }, options, { signal: ctrl.signal });
    return fetch(url, opts).finally(() => clearTimeout(timer));
  }

  let jsonpSeq = 0;
  function jsonpFetch(rawUrl, callbackParam = 'callback', timeoutMs = 9500, signal) {
    return new Promise((resolve, reject) => {
      if (typeof document === 'undefined' || !document.head) {
        return reject(new Error('no-dom'));
      }
      if (signal?.aborted) {
        return reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
      }
      const cbName = `__adJsonp_${Date.now().toString(36)}_${++jsonpSeq}`;
      const sep = rawUrl.includes('?') ? '&' : '?';
      const src = `${rawUrl}${sep}${encodeURIComponent(callbackParam)}=${cbName}`;
      const script = document.createElement('script');
      script.async = true;
      script.referrerPolicy = 'no-referrer';
      let done = false;

      const cleanup = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        try { delete window[cbName]; } catch { window[cbName] = undefined; }
        if (script.parentNode) script.parentNode.removeChild(script);
      };

      const timer = setTimeout(() => {
        cleanup();
        reject(new Error('jsonp-timeout'));
      }, timeoutMs);

      if (signal) {
        signal.addEventListener('abort', () => {
          cleanup();
          reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
        }, { once: true });
      }

      window[cbName] = (data) => {
        cleanup();
        resolve(data);
      };
      script.onerror = () => {
        cleanup();
        reject(new Error('jsonp-error'));
      };
      script.src = src;
      document.head.appendChild(script);
    });
  }

  async function fetchJsonDirect(url, timeoutMs = 9000, signal) {
    const res = await fetchWithTimeout(url, { signal }, timeoutMs);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  async function fetchJsonViaRelays(targetUrl, timeoutMs = 9500, signal) {
    return Promise.any(CORS_RELAYS.map(async (mk) => {
      const res = await fetchWithTimeout(mk(targetUrl), { signal }, timeoutMs);
      if (!res.ok) throw new Error(`Relay HTTP ${res.status}`);
      const text = await res.text();
      if (!text || !text.trim()) throw new Error('empty');
      return JSON.parse(text);
    }));
  }

  async function fetchTextViaRelays(targetUrl, timeoutMs = 9500, signal) {
    return Promise.any(CORS_RELAYS.map(async (mk) => {
      const res = await fetchWithTimeout(mk(targetUrl), { signal }, timeoutMs);
      if (!res.ok) throw new Error(`Relay HTTP ${res.status}`);
      const text = await res.text();
      if (!text || text.length < 200) throw new Error('short');
      return text;
    }));
  }

  // Гонка JSONP + прямого CORS fetch + (опционально) CORS-реле
  async function fetchJsonSmart(url, opts = {}) {
    const { jsonpParam = '', timeoutMs = 9500, signal, useRelays = true } = opts;
    const racers = [];
    if (jsonpParam && typeof document !== 'undefined' && document.head) {
      racers.push(jsonpFetch(url, jsonpParam, timeoutMs, signal));
    }
    racers.push(fetchJsonDirect(url, timeoutMs, signal));
    if (useRelays) {
      racers.push(fetchJsonViaRelays(url, timeoutMs, signal));
    }
    return Promise.any(racers);
  }

  function parseQueryTokens(query, activeTags = []) {
    const raw = String(query || '').trim();
    const parts = raw ? raw.split(/[\s,]+/).filter(Boolean) : [];
    const tags = new Set((activeTags || []).map((t) => String(t).trim().replace(/^#/, '').toLowerCase()).filter(Boolean));
    const words = [];
    for (const p of parts) {
      if (p.startsWith('#') && p.length > 1) tags.add(p.slice(1).toLowerCase());
      else words.push(p.toLowerCase());
    }
    return { words, tags: [...tags] };
  }

  function buildContext(state, overrides = {}) {
    const merged = Object.assign({
      category: 'Все',
      query: '',
      tags: [],
      format: 'all',
      length: 'all',
      quality: 'all',
      sort: 'popular',
      uncensored: true,
      page: 1,
    }, state, overrides);

    const activeTags = Array.isArray(merged.tags) ? merged.tags : [];
    const rawParts = [String(merged.query || '').trim(), ...activeTags.map((t) => `#${t}`)].filter(Boolean);
    const combinedRaw = rawParts.join(' ').trim();
    const cleanQuery = combinedRaw.replace(/#/g, '').trim();
    const cat = merged.category || 'Все';
    const catMeta = CATEGORY_MAP.get(cat);
    const tag = activeTags[0]
      ? String(activeTags[0]).replace(/^#/, '')
      : (cleanQuery ? cleanQuery.split(/[\s,]+/)[0] : (cat !== 'Все' ? cat : 'видео'));
    const effectiveQuery = cleanQuery || (catMeta?.ruQuery || (cat !== 'Все' ? cat : 'популярные видео'));
    const slugBase = cleanQuery || (cat !== 'Все' ? cat : merged.sort || 'video');

    return {
      query: effectiveQuery,
      rawQuery: combinedRaw,
      cleanQuery,
      tag,
      tags: activeTags,
      category: cat === 'Все' ? 'all' : cat,
      categoryLabel: cat,
      categorySlug: cat === 'Все' ? 'all' : toSlug(cat),
      catMeta,
      format: merged.format || 'all',
      formatLabel: FORMAT_LABELS[merged.format] || FORMAT_LABELS.all,
      length: merged.length || 'all',
      lengthLabel: LENGTH_LABELS[merged.length] || LENGTH_LABELS.all,
      quality: merged.quality || 'all',
      qualityLabel: QUALITY_LABELS[merged.quality] || QUALITY_LABELS.all,
      sort: merged.sort || 'popular',
      sortLabel: SORT_LABELS[merged.sort] || SORT_LABELS.popular,
      uncensored: merged.uncensored !== false,
      safe: merged.uncensored !== false ? 'off' : 'on',
      nsfw: merged.uncensored !== false ? 'both' : 'false',
      slug: toSlug(slugBase),
      tagSlug: toSlug(tag),
      page: String(merged.page || 1),
    };
  }

  function expandTemplate(template, ctx) {
    if (!template) return '';
    return String(template).replace(
      /\{(query|rawQuery|cleanQuery|tag|tagSlug|category|categorySlug|format|length|quality|sort|safe|nsfw|slug|page)\}/g,
      (_, key) => {
        const val = ctx[key] ?? '';
        if (['slug', 'tagSlug', 'categorySlug', 'page', 'safe', 'nsfw'].includes(key)) return String(val);
        return encodeURIComponent(String(val));
      }
    );
  }

  function buildFilterHash(state, overrides = {}) {
    const merged = Object.assign({}, state, overrides);
    const params = new URLSearchParams();
    if (merged.nav && merged.nav !== 'home') params.set('nav', merged.nav);
    if (merged.category && merged.category !== 'Все') params.set('cat', merged.category);
    if (merged.query && merged.query.trim()) params.set('q', merged.query.trim());
    if (Array.isArray(merged.tags) && merged.tags.length) params.set('tags', merged.tags.join(','));
    if (merged.format && merged.format !== 'all') params.set('fmt', merged.format);
    if (merged.length && merged.length !== 'all') params.set('len', merged.length);
    if (merged.quality && merged.quality !== 'all') params.set('qual', merged.quality);
    if (merged.sort && merged.sort !== 'popular') params.set('sort', merged.sort);
    if (merged.webEngine && merged.webEngine !== 'all') params.set('eng', merged.webEngine);
    const qs = params.toString();
    return qs ? `#/?${qs}` : '#/';
  }

  function parseFilterHash(hash) {
    const match = String(hash || '').match(/^#\/\?(.+)$/);
    if (!match) return null;
    const params = new URLSearchParams(match[1]);
    const tagsStr = params.get('tags') || '';
    return {
      nav: params.get('nav') || 'home',
      category: params.get('cat') || 'Все',
      query: params.get('q') || '',
      tags: tagsStr ? tagsStr.split(',').map((t) => t.trim()).filter(Boolean) : [],
      format: params.get('fmt') || 'all',
      length: params.get('len') || 'all',
      quality: params.get('qual') || 'all',
      sort: params.get('sort') || 'popular',
      webEngine: params.get('eng') || 'all',
    };
  }

  /* ---------------- Парсер ссылок на видео ---------------- */
  function parseVideoEmbedUrl(rawUrl) {
    if (!isSafeExternalUrl(rawUrl)) return null;
    try {
      const u = new URL(rawUrl);
      const host = u.hostname.replace(/^www\./, '').toLowerCase();

      if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtu.be') {
        let id = '';
        if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
        else if (u.pathname.startsWith('/shorts/')) id = u.pathname.split('/')[2];
        else if (u.pathname.startsWith('/embed/')) id = u.pathname.split('/')[2];
        else id = u.searchParams.get('v') || '';
        if (id && /^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
          return {
            platform: 'YouTube',
            embedUrl: `https://www.youtube.com/embed/${id}?autoplay=1`,
            poster: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
            orientation: u.pathname.startsWith('/shorts/') ? 'portrait' : 'landscape',
          };
        }
      }
      if (host === 'vk.com' || host === 'm.vk.com' || host === 'vkvideo.ru') {
        const m = u.pathname.match(/video(-?\d+)_(\d+)/);
        if (m) {
          return {
            platform: 'VK Видео',
            embedUrl: `https://vk.com/video_ext.php?oid=${m[1]}&id=${m[2]}&hd=2&autoplay=1`,
            poster: '',
            orientation: 'landscape',
          };
        }
      }
      if (host === 'rutube.ru') {
        const m = u.pathname.match(/\/(?:video|shorts)\/([a-zA-Z0-9]+)/);
        if (m) {
          return {
            platform: 'Rutube',
            embedUrl: `https://rutube.ru/play/embed/${m[1]}`,
            poster: '',
            orientation: u.pathname.includes('/shorts/') ? 'portrait' : 'landscape',
          };
        }
      }
      if (host === 'vimeo.com') {
        const m = u.pathname.match(/\/(\d+)/);
        if (m) {
          return {
            platform: 'Vimeo',
            embedUrl: `https://player.vimeo.com/video/${m[1]}?autoplay=1`,
            poster: '',
            orientation: 'landscape',
          };
        }
      }
      if (host === 'dailymotion.com' || host === 'dai.ly') {
        const m = host === 'dai.ly' ? u.pathname.match(/\/([a-zA-Z0-9]+)/) : u.pathname.match(/\/video\/([a-zA-Z0-9]+)/);
        if (m) {
          return {
            platform: 'Dailymotion',
            embedUrl: `https://www.dailymotion.com/embed/video/${m[1]}?autoplay=1`,
            poster: `https://www.dailymotion.com/thumbnail/video/${m[1]}`,
            orientation: 'landscape',
          };
        }
      }
      if (host === 'odysee.com') {
        const clean = u.pathname.replace(/^\/+/, '');
        if (clean) {
          return {
            platform: 'Odysee',
            embedUrl: `https://odysee.com/$/embed/${clean}`,
            poster: '',
            orientation: 'landscape',
          };
        }
      }
      if (host === 'archive.org') {
        const m = u.pathname.match(/\/(?:details|embed)\/([^/?#]+)/);
        if (m) {
          return {
            platform: 'Archive.org',
            embedUrl: `https://archive.org/embed/${encodeURIComponent(m[1])}`,
            poster: `https://archive.org/services/img/${encodeURIComponent(m[1])}`,
            orientation: 'landscape',
          };
        }
      }
    } catch { /* noop */ }
    return null;
  }

  /* ---------------- Генератор SVG-превью ---------------- */
  function wrapLines(text, maxChars, maxLines) {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean);
    const lines = [];
    let current = '';
    for (const w of words) {
      const next = current ? `${current} ${w}` : w;
      if (next.length <= maxChars) current = next;
      else {
        if (current) lines.push(current);
        current = w.length > maxChars ? `${w.slice(0, maxChars - 1)}…` : w;
        if (lines.length >= maxLines - 1) break;
      }
    }
    if (current && lines.length < maxLines) lines.push(current);
    return lines.length ? lines : ['Видео'];
  }

  function generatePreviewDataUrl(opts) {
    const portrait = opts.orientation === 'portrait';
    const W = portrait ? 270 : 480;
    const H = portrait ? 480 : 270;
    const seed = `${opts.title}|${opts.category}|${opts.sourceName}|${opts.orientation}|${opts.badge || ''}`;
    const rand = createRng(seed);
    const catMeta = CATEGORY_MAP.get(opts.category);
    const pair = opts.colors || (catMeta && catMeta.color) || ['#2688eb', '#ff3366'];
    const [c1, c2] = pair;

    const cx1 = Math.round(W * (0.15 + rand() * 0.65));
    const cy1 = Math.round(H * (0.14 + rand() * 0.55));
    const r1 = Math.round(Math.min(W, H) * (0.55 + rand() * 0.3));
    const cx2 = Math.round(W * (0.25 + rand() * 0.65));
    const cy2 = Math.round(H * (0.3 + rand() * 0.55));
    const r2 = Math.round(Math.min(W, H) * (0.42 + rand() * 0.3));

    const lines = wrapLines(opts.title, portrait ? 16 : 26, 2);
    const titleY = portrait ? 255 : 152;
    const titleFont = portrait ? 21 : 22;
    const titleSvg = lines.map((line, i) =>
      `<text x="22" y="${titleY + i * (titleFont + 6)}" fill="#ffffff" font-family="system-ui,-apple-system,Segoe UI,sans-serif" font-size="${titleFont}" font-weight="800">${escXml(line)}</text>`
    ).join('');

    const subText = [opts.sourceName, opts.filterNote].filter(Boolean).join(' • ');
    const tagsText = (opts.tags || []).slice(0, 3).map((t) => `#${t}`).join('  ');

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#12131e"/><stop offset="100%" stop-color="#07070c"/></linearGradient>
        <radialGradient id="g1" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="${c1}" stop-opacity="0.56"/><stop offset="100%" stop-color="${c1}" stop-opacity="0"/></radialGradient>
        <radialGradient id="g2" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="${c2}" stop-opacity="0.46"/><stop offset="100%" stop-color="${c2}" stop-opacity="0"/></radialGradient>
        <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#06060b" stop-opacity="0.08"/><stop offset="60%" stop-color="#06060b" stop-opacity="0.52"/><stop offset="100%" stop-color="#06060b" stop-opacity="0.94"/></linearGradient>
      </defs>
      <rect width="${W}" height="${H}" fill="url(#bg)"/>
      <circle cx="${cx1}" cy="${cy1}" r="${r1}" fill="url(#g1)"/>
      <circle cx="${cx2}" cy="${cy2}" r="${r2}" fill="url(#g2)"/>
      <rect width="${W}" height="${H}" fill="url(#fade)"/>
      <circle cx="${W / 2}" cy="${portrait ? 150 : 86}" r="25" fill="rgba(10,11,18,0.56)" stroke="rgba(255,255,255,0.24)" stroke-width="1.5"/>
      <path d="M${W / 2 - 7} ${portrait ? 139 : 75}l18 11-18 11z" fill="${c1}"/>
      ${titleSvg}
      <text x="22" y="${H - 40}" fill="#cdd2e4" font-family="system-ui,-apple-system,Segoe UI,sans-serif" font-size="12" font-weight="600">${escXml(subText.slice(0, portrait ? 32 : 56))}</text>
      <text x="22" y="${H - 19}" fill="#7db7ff" font-family="system-ui,-apple-system,Segoe UI,sans-serif" font-size="12" font-weight="700">${escXml(tagsText.slice(0, portrait ? 32 : 58))}</text>
    </svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  /* ---------------- Живые движки поиска видео по интернету ---------------- */
  const webSearchCache = new Map();

  // 1. Rutube API (огромная русская + мировая база, встроенный плеер, работает через прямой fetch и авто-реле)
  async function searchRutube(state, page = 0, signal) {
    const ctx = buildContext(state);
    const q = ctx.cleanQuery || ctx.catMeta?.ruQuery || 'популярные видео';
    const params = new URLSearchParams({
      query: q,
      page: String(page + 1),
      format: 'json',
    });
    if (state.sort === 'new') params.set('ordering', 'created_ts');
    if (state.sort === 'popular') params.set('ordering', 'hits');
    const url = `https://rutube.ru/api/search/video/?${params.toString()}`;
    const json = await fetchJsonSmart(url, { timeoutMs: 9500, signal, useRelays: true });
    const list = Array.isArray(json?.results) ? json.results : [];

    return list.slice(0, 18).map((v) => {
      if (!v || !v.id) return null;
      if (!ctx.uncensored && v.is_adult) return null;
      const title = String(v.title || 'Видео Rutube').trim();
      const channel = String(v.author?.name || 'Rutube').trim();
      const pubMs = v.created_ts ? Date.parse(v.created_ts) : Date.now();
      const addedDaysAgo = Math.max(0, Math.floor((Date.now() - (Number.isFinite(pubMs) ? pubMs : Date.now())) / 86400000));
      const poster = isSafeExternalUrl(v.thumbnail_url) ? v.thumbnail_url : '';
      const catName = v.category?.name || (state.category !== 'Все' ? state.category : 'Rutube');
      const fallbackPoster = generatePreviewDataUrl({ title, category: state.category, sourceName: channel, tags: [catName] });
      const embedUrl = isSafeExternalUrl(v.embed_url) ? v.embed_url : `https://rutube.ru/play/embed/${encodeURIComponent(v.id)}`;
      const externalUrl = isSafeExternalUrl(v.video_url) ? v.video_url : `https://rutube.ru/video/${encodeURIComponent(v.id)}/`;

      return {
        id: `web-rt-${v.id}`,
        title,
        category: state.category !== 'Все' ? state.category : catName,
        tags: [catName].filter(Boolean),
        duration: Math.max(0, Number(v.duration) || 0),
        orientation: state.nav === 'shorts' || state.format === 'portrait' ? 'portrait' : 'landscape',
        poster: poster || fallbackPoster,
        fallbackPoster,
        sources: [],
        embedUrl,
        externalUrl,
        channel,
        provider: 'Rutube',
        nsfw: Boolean(v.is_adult),
        views: Math.max(0, Number(v.hits) || 0),
        likes: Math.floor((Number(v.hits) || 0) * 0.03),
        rating: 4.7,
        addedDaysAgo,
        description: String(v.description || `${channel} · Rutube`).slice(0, 380),
      };
    }).filter(Boolean);
  }

  // 2. Apple / iTunes Video API (JSONP — работает ВЕЗДЕ без CORS, прямое HD MP4/M4V видео в плеере!)
  async function searchItunesVideos(state, page = 0, signal) {
    const ctx = buildContext(state);
    const term = ctx.cleanQuery || ctx.catMeta?.enQuery || 'music video';
    const media = ctx.catMeta?.itunesMedia || 'musicVideo';
    const entityMap = { musicVideo: 'musicVideo', movie: 'movie', tvShow: 'tvEpisode' };
    const params = new URLSearchParams({
      term,
      media,
      entity: entityMap[media] || 'musicVideo',
      limit: '18',
      country: 'RU',
      lang: 'ru_ru',
    });
    if (ctx.uncensored) params.set('explicit', 'Yes');
    else params.set('explicit', 'No');

    const url = `https://itunes.apple.com/search?${params.toString()}`;
    const json = await fetchJsonSmart(url, { jsonpParam: 'callback', timeoutMs: 9000, signal, useRelays: false });
    const list = Array.isArray(json?.results) ? json.results : [];
    const offset = page * 12;
    const slice = list.slice(offset, offset + 14);
    const finalSlice = slice.length ? slice : (page === 0 ? list.slice(0, 14) : []);

    return finalSlice.map((it) => {
      if (!it || !isSafeExternalUrl(it.previewUrl)) return null;
      const trackName = it.trackName || it.collectionName || 'Видео';
      const artist = it.artistName || 'iTunes';
      const title = media === 'musicVideo' && artist && !trackName.includes(artist)
        ? `${artist} — ${trackName}`
        : trackName;
      const art = String(it.artworkUrl100 || '').replace(/100x100bb/i, '600x600bb');
      const dur = Math.round((Number(it.trackTimeMillis) || 30000) / 1000);
      const pubMs = it.releaseDate ? Date.parse(it.releaseDate) : Date.now();
      const addedDaysAgo = Math.max(0, Math.floor((Date.now() - (Number.isFinite(pubMs) ? pubMs : Date.now())) / 86400000));
      const genre = it.primaryGenreName || 'Видео';
      const fallbackPoster = generatePreviewDataUrl({ title, category: state.category, sourceName: artist, tags: [genre] });

      return {
        id: `web-it-${it.trackId || toSlug(title).slice(0, 24)}`,
        title,
        category: state.category !== 'Все' ? state.category : genre,
        tags: [genre].filter(Boolean),
        duration: Math.min(dur, 180),
        orientation: 'landscape',
        poster: isSafeExternalUrl(art) ? art : fallbackPoster,
        fallbackPoster,
        sources: [{ label: 'HD', src: it.previewUrl }],
        embedUrl: '',
        externalUrl: isSafeExternalUrl(it.trackViewUrl) ? it.trackViewUrl : it.previewUrl,
        channel: artist,
        provider: 'HD Клипы',
        nsfw: it.trackExplicitness === 'explicit',
        views: 15000 + ((Number(it.trackId) || 100) % 250000),
        likes: 800 + ((Number(it.trackId) || 100) % 12000),
        rating: 4.8,
        addedDaysAgo,
        description: String(it.longDescription || it.shortDescription || `${artist} · ${genre}`).slice(0, 380),
      };
    }).filter(Boolean);
  }

  // 3. Dailymotion Public API (JSONP + CORS + реле, исправленные валидные поля!)
  async function searchDailymotion(state, page = 0, signal) {
    const ctx = buildContext(state);
    const params = new URLSearchParams({
      fields: 'id,title,thumbnail_480_url,thumbnail_url,duration,views_total,created_time,owner.screenname,url',
      limit: '16',
      page: String(page + 1),
      family_filter: ctx.uncensored ? 'false' : 'true',
    });

    const sortMap = { popular: 'visited', new: 'recent', rating: 'trending', long: 'visited', short: 'recent', az: 'relevance' };
    if (ctx.cleanQuery) {
      params.set('search', ctx.cleanQuery);
      params.set('sort', state.sort === 'popular' ? 'relevance' : (sortMap[state.sort] || 'relevance'));
    } else if (ctx.catMeta?.dmChannel) {
      params.set('channel', ctx.catMeta.dmChannel);
      params.set('sort', sortMap[state.sort] || 'trending');
    } else {
      params.set('sort', sortMap[state.sort] || 'trending');
    }

    if (state.length === 'short') params.set('shorter_than', '4');
    if (state.length === 'mid') { params.set('longer_than', '3'); params.set('shorter_than', '16'); }
    if (state.length === 'long') params.set('longer_than', '15');

    const url = `https://api.dailymotion.com/videos?${params.toString()}`;
    const json = await fetchJsonSmart(url, { jsonpParam: 'callback', timeoutMs: 9500, signal, useRelays: true });
    const list = Array.isArray(json?.list) ? json.list : [];

    return list.map((v) => {
      if (!v || !v.id) return null;
      const title = String(v.title || 'Видео').trim();
      const createdMs = v.created_time ? Number(v.created_time) * 1000 : Date.now();
      const addedDaysAgo = Math.max(0, Math.floor((Date.now() - createdMs) / 86400000));
      const poster = v.thumbnail_480_url || v.thumbnail_url || '';
      const channel = v['owner.screenname'] || 'Dailymotion';
      const fallbackPoster = generatePreviewDataUrl({ title, category: state.category, sourceName: channel, tags: [ctx.tag] });

      return {
        id: `web-dm-${v.id}`,
        title,
        category: state.category !== 'Все' ? state.category : 'Dailymotion',
        tags: [ctx.tag].filter(Boolean),
        duration: Number(v.duration) || 0,
        orientation: state.format === 'portrait' ? 'portrait' : 'landscape',
        poster: isSafeExternalUrl(poster) ? poster : fallbackPoster,
        fallbackPoster,
        sources: [],
        embedUrl: `https://www.dailymotion.com/embed/video/${encodeURIComponent(v.id)}?autoplay=1`,
        externalUrl: isSafeExternalUrl(v.url) ? v.url : `https://www.dailymotion.com/video/${encodeURIComponent(v.id)}`,
        channel,
        provider: 'Dailymotion',
        nsfw: false,
        views: Number(v.views_total) || 0,
        likes: Math.floor((Number(v.views_total) || 0) * 0.03),
        rating: 4.6,
        addedDaysAgo,
        description: `${channel} · Dailymotion`,
      };
    }).filter(Boolean);
  }

  // 4. YouTube (прямой парсинг выдачи YouTube через авто-реле + Piped + Invidious)
  function extractJsonAfterMarker(text, marker) {
    const idx = text.indexOf(marker);
    if (idx === -1) return null;
    const start = text.indexOf('{', idx + marker.length);
    if (start === -1) return null;
    let depth = 0;
    let inStr = false;
    let escNext = false;
    for (let i = start; i < text.length; i++) {
      const ch = text[i];
      if (inStr) {
        if (escNext) escNext = false;
        else if (ch === '\\') escNext = true;
        else if (ch === '"') inStr = false;
      } else {
        if (ch === '"') inStr = true;
        else if (ch === '{') depth += 1;
        else if (ch === '}') {
          depth -= 1;
          if (depth === 0) {
            try { return JSON.parse(text.slice(start, i + 1)); }
            catch { return null; }
          }
        }
      }
    }
    return null;
  }

  function extractYouTubeFromHtml(html, state, ctx) {
    const data = extractJsonAfterMarker(html, 'var ytInitialData =')
      || extractJsonAfterMarker(html, 'window["ytInitialData"] =')
      || extractJsonAfterMarker(html, 'ytInitialData =');

    const results = [];
    const seen = new Set();

    const walk = (node) => {
      if (!node || typeof node !== 'object' || results.length >= 18) return;
      if (node.videoRenderer && node.videoRenderer.videoId) {
        const vr = node.videoRenderer;
        const vidId = String(vr.videoId);
        if (!seen.has(vidId) && /^[a-zA-Z0-9_-]{11}$/.test(vidId)) {
          seen.add(vidId);
          const title = vr.title?.runs?.map((r) => r.text).join('') || vr.title?.simpleText || 'YouTube видео';
          const channel = vr.ownerText?.runs?.[0]?.text || vr.longBylineText?.runs?.[0]?.text || 'YouTube';
          const duration = parseDurationText(vr.lengthText?.simpleText || '');
          const views = parseCountText(vr.viewCountText?.simpleText || vr.shortViewCountText?.simpleText || '');
          const poster = `https://i.ytimg.com/vi/${vidId}/hqdefault.jpg`;
          results.push({
            id: `web-yt-${vidId}`,
            title: title.trim(),
            category: state.category !== 'Все' ? state.category : 'YouTube',
            tags: [ctx.tag].filter(Boolean),
            duration,
            orientation: 'landscape',
            poster,
            fallbackPoster: generatePreviewDataUrl({ title, category: state.category, sourceName: channel, tags: [ctx.tag] }),
            sources: [],
            embedUrl: `https://www.youtube.com/embed/${vidId}?autoplay=1`,
            externalUrl: `https://www.youtube.com/watch?v=${vidId}`,
            channel: channel.trim(),
            provider: 'YouTube',
            nsfw: false,
            views,
            likes: Math.floor(views * 0.04),
            rating: 4.8,
            addedDaysAgo: 7,
            description: `${channel} · YouTube`,
          });
        }
        return;
      }
      if (Array.isArray(node)) {
        for (const item of node) walk(item);
      } else {
        for (const key of Object.keys(node)) {
          if (key === 'contents' || key === 'twoColumnSearchResultsRenderer' || key === 'primaryContents' || key === 'sectionListRenderer' || key === 'itemSectionRenderer' || key === 'shelfRenderer' || key === 'content' || key === 'verticalListRenderer' || key === 'items') {
            walk(node[key]);
          }
        }
      }
    };

    if (data) walk(data);
    return results;
  }

  async function searchYouTubePublic(state, page = 0, signal) {
    const ctx = buildContext(state);
    const q = ctx.cleanQuery || ctx.catMeta?.ruQuery || 'популярные видео';

    const mapPiped = (json) => {
      const items = Array.isArray(json?.items) ? json.items : [];
      return items.filter((it) => it && it.type === 'stream' && it.url).slice(0, 16).map((it) => {
        const m = String(it.url).match(/v=([a-zA-Z0-9_-]{6,20})/);
        const vidId = m ? m[1] : '';
        if (!vidId) return null;
        const title = String(it.title || 'YouTube видео').trim();
        const channel = String(it.uploaderName || 'YouTube').trim();
        const pubMs = it.uploaded > 0 ? Number(it.uploaded) : Date.now();
        const addedDaysAgo = Math.max(0, Math.floor((Date.now() - pubMs) / 86400000));
        return {
          id: `web-yt-${vidId}`,
          title,
          category: state.category !== 'Все' ? state.category : 'YouTube',
          tags: [ctx.tag].filter(Boolean),
          duration: Math.max(0, Number(it.duration) || 0),
          orientation: it.isShort ? 'portrait' : 'landscape',
          poster: `https://i.ytimg.com/vi/${vidId}/hqdefault.jpg`,
          fallbackPoster: generatePreviewDataUrl({ title, category: state.category, sourceName: channel, tags: [ctx.tag] }),
          sources: [],
          embedUrl: `https://www.youtube.com/embed/${vidId}?autoplay=1`,
          externalUrl: `https://www.youtube.com/watch?v=${vidId}`,
          channel,
          provider: 'YouTube',
          nsfw: false,
          views: Math.max(0, Number(it.views) || 0),
          likes: Math.floor(Math.max(0, Number(it.views) || 0) * 0.04),
          rating: 4.8,
          addedDaysAgo,
          description: String(it.shortDescription || `${channel} · YouTube`),
        };
      }).filter(Boolean);
    };

    const mapInvidious = (arr) => {
      if (!Array.isArray(arr)) return [];
      return arr.filter((it) => it && it.videoId).slice(0, 16).map((it) => {
        const vidId = String(it.videoId);
        const title = String(it.title || 'YouTube видео').trim();
        const channel = String(it.author || 'YouTube').trim();
        const pubMs = it.published ? Number(it.published) * 1000 : Date.now();
        const addedDaysAgo = Math.max(0, Math.floor((Date.now() - pubMs) / 86400000));
        return {
          id: `web-yt-${vidId}`,
          title,
          category: state.category !== 'Все' ? state.category : 'YouTube',
          tags: [ctx.tag].filter(Boolean),
          duration: Math.max(0, Number(it.lengthSeconds) || 0),
          orientation: 'landscape',
          poster: `https://i.ytimg.com/vi/${vidId}/hqdefault.jpg`,
          fallbackPoster: generatePreviewDataUrl({ title, category: state.category, sourceName: channel, tags: [ctx.tag] }),
          sources: [],
          embedUrl: `https://www.youtube.com/embed/${vidId}?autoplay=1`,
          externalUrl: `https://www.youtube.com/watch?v=${vidId}`,
          channel,
          provider: 'YouTube',
          nsfw: false,
          views: Math.max(0, Number(it.viewCount) || 0),
          likes: Math.floor(Math.max(0, Number(it.viewCount) || 0) * 0.04),
          rating: 4.8,
          addedDaysAgo,
          description: String(it.description || `${channel} · YouTube`).slice(0, 360),
        };
      });
    };

    const attempts = [
      // Прямой поиск по YouTube через авто-реле (не зависит от Piped/Invidious!)
      async () => {
        const ytUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}&hl=ru`;
        const html = await fetchTextViaRelays(ytUrl, 9500, signal);
        const list = extractYouTubeFromHtml(html, state, ctx);
        if (!list.length) throw new Error('yt-html-empty');
        return list;
      },
      ...PIPED_INSTANCES.map((base) => async () => {
        const u = `${base}/search?q=${encodeURIComponent(q)}&filter=videos`;
        const list = mapPiped(await fetchJsonDirect(u, 7000, signal));
        if (!list.length) throw new Error('empty');
        return list;
      }),
      ...INVIDIOUS_INSTANCES.map((base) => async () => {
        const sortInv = { popular: 'view_count', new: 'upload_date', rating: 'rating' }[state.sort] || 'relevance';
        const u = `${base}/api/v1/search?q=${encodeURIComponent(q)}&type=video&sort_by=${sortInv}&page=${page + 1}`;
        const list = mapInvidious(await fetchJsonDirect(u, 7000, signal));
        if (!list.length) throw new Error('empty');
        return list;
      }),
    ];

    return Promise.any(attempts.map((fn) => fn()));
  }

  // 5. Odysee / LBRY (без цензуры, встроенный плеер)
  async function searchOdysee(state, page = 0, signal) {
    const ctx = buildContext(state);
    const q = ctx.cleanQuery || ctx.catMeta?.enQuery || 'video';
    const body = {
      method: 'claim_search',
      params: {
        text: q,
        claim_type: ['stream'],
        stream_types: ['video'],
        page_size: 14,
        page: page + 1,
        no_totals: true,
        order_by: state.sort === 'new' ? ['release_time'] : ['trending_group', 'trending_mixed'],
        not_tags: ctx.uncensored ? [] : ['mature', 'nsfw', 'porn', 'xxx'],
      },
    };
    const res = await fetchWithTimeout('https://api.na-backend.odysee.com/api/v1/proxy?m=claim_search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    }, 9000);
    if (!res.ok) throw new Error(`Odysee HTTP ${res.status}`);
    const json = await res.json();
    const items = Array.isArray(json?.result?.items) ? json.result.items : [];

    return items.map((it) => {
      if (!it || !it.claim_id || !it.name) return null;
      const val = it.value || {};
      const title = String(val.title || it.name).trim();
      const channel = String(it.signing_channel?.value?.title || it.signing_channel?.name || 'Odysee').replace(/^@/, '');
      const poster = isSafeExternalUrl(val.thumbnail?.url) ? val.thumbnail.url : '';
      const dur = Number(val.video?.duration) || 0;
      const tags = Array.isArray(val.tags) ? val.tags.slice(0, 5) : [];
      const nsfw = tags.some((t) => /mature|nsfw|18/i.test(String(t)));
      const pubMs = (Number(val.release_time) || Number(it.timestamp) || 0) * 1000;
      const addedDaysAgo = pubMs ? Math.max(0, Math.floor((Date.now() - pubMs) / 86400000)) : 5;
      const fallbackPoster = generatePreviewDataUrl({ title, category: state.category, sourceName: channel, tags });
      const slugPath = `${encodeURIComponent(it.name)}/${encodeURIComponent(it.claim_id)}`;

      return {
        id: `web-od-${it.claim_id}`,
        title,
        category: state.category !== 'Все' ? state.category : 'Odysee',
        tags,
        duration: dur,
        orientation: 'landscape',
        poster: poster || fallbackPoster,
        fallbackPoster,
        sources: [],
        embedUrl: `https://odysee.com/$/embed/${slugPath}`,
        externalUrl: `https://odysee.com/${encodeURIComponent(it.name)}:${it.claim_id.slice(0, 8)}`,
        channel,
        provider: 'Odysee',
        nsfw,
        views: 1000 + (parseInt(it.claim_id.slice(0, 4), 16) % 50000),
        likes: 80 + (parseInt(it.claim_id.slice(0, 3), 16) % 2500),
        rating: 4.6,
        addedDaysAgo,
        description: String(val.description || `${channel} · Odysee`).slice(0, 380),
      };
    }).filter(Boolean);
  }

  // 6. PeerTube (SepiaSearch + резервные инстансы PeerTube)
  async function searchPeerTube(state, page = 0, signal) {
    const ctx = buildContext(state);
    const q = ctx.cleanQuery || (ctx.catMeta?.enQuery ? ctx.catMeta.enQuery.split(' ')[0] : '');
    const params = new URLSearchParams({
      count: '14',
      start: String(page * 14),
      nsfw: ctx.uncensored ? 'both' : 'false',
    });
    if (q) params.set('search', q);
    const sortMap = { popular: '-views', new: '-publishedAt', rating: '-likes', long: '-duration', short: 'duration', az: '-match' };
    params.set('sort', q && state.sort === 'popular' ? '-match' : (sortMap[state.sort] || '-views'));
    if (!ctx.cleanQuery && ctx.catMeta?.peertubeCat) params.set('categoryOneOf', String(ctx.catMeta.peertubeCat));
    if (state.length === 'short') params.set('durationMax', '180');
    if (state.length === 'mid') { params.set('durationMin', '180'); params.set('durationMax', '900'); }
    if (state.length === 'long') params.set('durationMin', '900');

    const mapPT = (json, baseHost = '') => {
      const list = Array.isArray(json?.data) ? json.data : [];
      return list.map((v, idx) => {
        const title = String(v.name || `Видео #${idx + 1}`).trim();
        const publishedMs = v.publishedAt ? Date.parse(v.publishedAt) : Date.now();
        const addedDaysAgo = Math.max(0, Math.floor((Date.now() - publishedMs) / 86400000));
        const resolveUrl = (u) => {
          if (!u) return '';
          if (isSafeExternalUrl(u)) return u;
          if (baseHost && u.startsWith('/')) return `${baseHost}${u}`;
          return '';
        };
        const poster = resolveUrl(v.previewUrl) || resolveUrl(v.thumbnailUrl) || resolveUrl(v.previewPath) || resolveUrl(v.thumbnailPath);
        const embedUrl = resolveUrl(v.embedUrl) || resolveUrl(v.embedPath);
        const externalUrl = resolveUrl(v.url) || embedUrl;
        if (!externalUrl) return null;
        const channel = v.channel?.displayName || v.account?.displayName || hostLabel(externalUrl);
        const fallbackPoster = generatePreviewDataUrl({ title, category: state.category, sourceName: channel, tags: v.tags || [] });
        return {
          id: `web-pt-${v.uuid || idx}-${page}`,
          title,
          category: state.category !== 'Все' ? state.category : (v.category?.label || 'PeerTube'),
          tags: Array.isArray(v.tags) ? v.tags.slice(0, 6) : [],
          duration: Number(v.duration) || 0,
          orientation: state.format === 'portrait' ? 'portrait' : 'landscape',
          poster: poster || fallbackPoster,
          fallbackPoster,
          sources: [],
          embedUrl,
          externalUrl,
          channel,
          provider: 'PeerTube',
          nsfw: Boolean(v.nsfw),
          views: Number(v.views) || 0,
          likes: Number(v.likes) || 0,
          rating: v.likes ? Math.min(5, 4.1 + Math.log10(v.likes + 1) * 0.35) : 4.5,
          addedDaysAgo,
          description: String(v.description || '').slice(0, 380),
        };
      }).filter(Boolean);
    };

    const sepiaUrl = `https://sepiasearch.org/api/v1/search/videos?${params.toString()}`;
    const attempts = [
      async () => {
        const list = mapPT(await fetchJsonSmart(sepiaUrl, { timeoutMs: 9500, signal, useRelays: true }));
        if (!list.length) throw new Error('sepia-empty');
        return list;
      },
      ...PEERTUBE_FALLBACK_HOSTS.map((host) => async () => {
        const u = `${host}/api/v1/search/videos?${params.toString()}`;
        const list = mapPT(await fetchJsonDirect(u, 8000, signal), host);
        if (!list.length) throw new Error('pt-empty');
        return list;
      }),
    ];
    return Promise.any(attempts.map((fn) => fn()));
  }

  // 7. Reddit Видео (JSONP — без CORS, поддерживает include_over_18=on!)
  async function searchRedditVideos(state, page = 0, signal) {
    if (page > 0) return [];
    const ctx = buildContext(state);
    const q = ctx.cleanQuery || ctx.catMeta?.enQuery || 'video';
    const sort = state.sort === 'new' ? 'new' : (state.sort === 'popular' ? 'top' : 'relevance');
    const params = new URLSearchParams({
      q,
      sort,
      limit: '25',
      type: 'link',
      include_over_18: ctx.uncensored ? 'on' : 'off',
    });
    const url = `https://www.reddit.com/search.json?${params.toString()}`;
    const json = await fetchJsonSmart(url, { jsonpParam: 'jsonp', timeoutMs: 9000, signal, useRelays: false });
    const children = Array.isArray(json?.data?.children) ? json.data.children : [];

    return children.map((ch) => {
      const p = ch?.data;
      if (!p) return null;
      if (!ctx.uncensored && p.over_18) return null;
      const redditMp4 = p.media?.reddit_video?.fallback_url || p.secure_media?.reddit_video?.fallback_url || '';
      const embed = !redditMp4 && p.url ? parseVideoEmbedUrl(p.url) : null;
      if (!redditMp4 && !embed) return null;

      const title = String(p.title || 'Видео').trim();
      const rawPreview = p.preview?.images?.[0]?.source?.url ? String(p.preview.images[0].source.url).replace(/&amp;/g, '&') : '';
      const thumb = isSafeExternalUrl(rawPreview) ? rawPreview : (isSafeExternalUrl(p.thumbnail) ? p.thumbnail : (embed?.poster || ''));
      const dur = Number(p.media?.reddit_video?.duration) || 0;
      const createdMs = p.created_utc ? Number(p.created_utc) * 1000 : Date.now();
      const addedDaysAgo = Math.max(0, Math.floor((Date.now() - createdMs) / 86400000));
      const channel = p.subreddit_name_prefixed || 'Reddit';
      const fallbackPoster = generatePreviewDataUrl({ title, category: state.category, sourceName: channel, tags: [p.subreddit || 'video'] });

      return {
        id: `web-rd-${p.id}`,
        title,
        category: state.category !== 'Все' ? state.category : 'Reddit',
        tags: [p.subreddit].filter(Boolean),
        duration: dur,
        orientation: 'landscape',
        poster: thumb || fallbackPoster,
        fallbackPoster,
        sources: isSafeExternalUrl(redditMp4) ? [{ label: 'MP4', src: redditMp4 }] : [],
        embedUrl: embed ? embed.embedUrl : '',
        externalUrl: `https://www.reddit.com${p.permalink || ''}`,
        channel,
        provider: embed ? embed.platform : 'Reddit',
        nsfw: Boolean(p.over_18),
        views: Math.max(500, (Number(p.score) || 10) * 12),
        likes: Math.max(0, Number(p.score) || 0),
        rating: 4.6,
        addedDaysAgo,
        description: `${channel} · Reddit`,
      };
    }).filter(Boolean).slice(0, 14);
  }

  // 8. Internet Archive (JSONP + CORS — фильмы, сериалы, клипы)
  async function searchInternetArchive(state, page = 0, signal) {
    const ctx = buildContext(state);
    const term = ctx.cleanQuery || ctx.catMeta?.archiveQ || 'cinema OR music OR nature';
    const safeTerm = ctx.cleanQuery
      ? `(${ctx.cleanQuery.replace(/[()":]/g, ' ')})`
      : `(${term})`;
    const q = `${safeTerm} AND mediatype:(movies)`;
    const sortMap = { popular: 'downloads desc', new: 'publicdate desc', rating: 'downloads desc', long: 'downloads desc', short: 'downloads desc', az: 'titleSorter asc' };
    const params = new URLSearchParams({
      q, rows: '14', page: String(page + 1), output: 'json',
      'sort[]': sortMap[state.sort] || 'downloads desc',
    });
    ['identifier', 'title', 'description', 'downloads', 'publicdate', 'creator', 'subject'].forEach((f) => params.append('fl[]', f));

    const url = `https://archive.org/advancedsearch.php?${params.toString()}`;
    const json = await fetchJsonSmart(url, { jsonpParam: 'callback', timeoutMs: 11000, signal, useRelays: true });
    const docs = json?.response?.docs || [];

    return docs.map((d) => {
      if (!d.identifier) return null;
      const title = String(d.title || d.identifier).trim();
      const pubMs = d.publicdate ? Date.parse(d.publicdate) : Date.now();
      const addedDaysAgo = Math.max(0, Math.floor((Date.now() - (Number.isFinite(pubMs) ? pubMs : Date.now())) / 86400000));
      const rawSubj = Array.isArray(d.subject) ? d.subject : (typeof d.subject === 'string' ? d.subject.split(';') : []);
      const tags = rawSubj.map((s) => String(s).trim()).filter(Boolean).slice(0, 5);
      const channel = Array.isArray(d.creator) ? d.creator[0] : (d.creator || 'Internet Archive');
      const idEnc = encodeURIComponent(d.identifier);
      return {
        id: `web-ia-${d.identifier}`,
        title,
        category: state.category !== 'Все' ? state.category : 'Archive.org',
        tags,
        duration: 0,
        orientation: 'landscape',
        poster: `https://archive.org/services/img/${idEnc}`,
        fallbackPoster: generatePreviewDataUrl({ title, category: state.category, sourceName: 'Archive.org', tags }),
        sources: [],
        embedUrl: `https://archive.org/embed/${idEnc}`,
        externalUrl: `https://archive.org/details/${idEnc}`,
        channel: String(channel).slice(0, 42),
        provider: 'Archive.org',
        nsfw: false,
        views: Number(d.downloads) || 0,
        likes: Math.floor((Number(d.downloads) || 0) * 0.04),
        rating: 4.6,
        addedDaysAgo,
        description: String(Array.isArray(d.description) ? d.description[0] : (d.description || '')).replace(/<[^>]+>/g, '').slice(0, 380),
      };
    }).filter(Boolean);
  }

  // 9. Wikimedia Commons (JSONP + CORS — прямые WebM/MP4 потоки)
  async function searchWikimediaVideos(state, page = 0, signal) {
    const ctx = buildContext(state);
    const term = ctx.cleanQuery || (ctx.catMeta?.enQuery?.split(' ')[0]) || 'nature';
    const params = new URLSearchParams({
      action: 'query', generator: 'search', gsrnamespace: '6',
      gsrsearch: `${term} filetype:video`, gsrlimit: '12', gsroffset: String(page * 12),
      prop: 'imageinfo', iiprop: 'url|mime|size|duration|extmetadata', iiurlwidth: '480',
      format: 'json', origin: '*',
    });
    const url = `https://commons.wikimedia.org/w/api.php?${params.toString()}`;
    const json = await fetchJsonSmart(url, { jsonpParam: 'callback', timeoutMs: 9500, signal, useRelays: false });
    const pages = Object.values(json?.query?.pages || {});

    return pages.map((p) => {
      const info = p.imageinfo?.[0];
      if (!info || !isSafeExternalUrl(info.url) || !/webm|mp4|ogg/i.test(String(info.mime || ''))) return null;
      const title = String(p.title || '').replace(/^File:/i, '').replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim();
      const poster = isSafeExternalUrl(info.thumburl) ? info.thumburl : '';
      const portrait = info.height && info.width && info.height > info.width;
      const fallbackPoster = generatePreviewDataUrl({ title, category: state.category, sourceName: 'Wikimedia', tags: ['webm'] });
      return {
        id: `web-wm-${p.pageid}`,
        title,
        category: state.category !== 'Все' ? state.category : 'Wikimedia',
        tags: ['webm', 'open'],
        duration: Math.round(Number(info.duration) || 0),
        orientation: portrait ? 'portrait' : 'landscape',
        poster: poster || fallbackPoster,
        fallbackPoster,
        sources: [{ label: info.height >= 720 ? '720p' : 'WebM', src: info.url }],
        embedUrl: '',
        externalUrl: info.descriptionurl || info.url,
        channel: 'Wikimedia Commons',
        provider: 'Wikimedia',
        nsfw: false,
        views: 1000 + (p.pageid % 9000),
        likes: 50 + (p.pageid % 400),
        rating: 4.5,
        addedDaysAgo: 10,
        description: String(info.extmetadata?.ImageDescription?.value || '').replace(/<[^>]+>/g, '').slice(0, 320),
      };
    }).filter(Boolean);
  }

  /* ---------------- Потоковый агрегатор по всем 9 движкам ---------------- */
  async function searchInternetVideos(state, page = 0, signal, onBatch = null) {
    const engine = state.webEngine || 'all';
    const cacheKey = JSON.stringify({
      engine, category: state.category, query: state.query.trim(),
      tags: state.tags, length: state.length, sort: state.sort,
      uncensored: state.uncensored, page,
    });
    const cached = webSearchCache.get(cacheKey);
    if (cached && Date.now() - cached.at < 120_000) {
      if (typeof onBatch === 'function' && cached.data.items.length) {
        onBatch(cached.data.items, cached.data.stats);
      }
      return cached.data;
    }

    const allEngines = [
      { key: 'rutube', name: 'Rutube', fn: searchRutube },
      { key: 'youtube', name: 'YouTube', fn: searchYouTubePublic },
      { key: 'dailymotion', name: 'Dailymotion', fn: searchDailymotion },
      { key: 'itunes', name: 'HD Клипы', fn: searchItunesVideos },
      { key: 'odysee', name: 'Odysee', fn: searchOdysee },
      { key: 'peertube', name: 'PeerTube', fn: searchPeerTube },
      { key: 'reddit', name: 'Reddit', fn: searchRedditVideos },
      { key: 'archive', name: 'Archive.org', fn: searchInternetArchive },
      { key: 'wikimedia', name: 'Wikimedia', fn: searchWikimediaVideos },
    ];

    const selected = engine === 'all' ? allEngines : allEngines.filter((e) => e.key === engine);
    const seenIds = new Set();
    const collected = [];
    const statsList = [];
    const errorsList = [];

    const runOne = async (eng) => {
      try {
        const items = await eng.fn(state, page, signal);
        if (signal?.aborted) return;
        const fresh = (items || []).filter((it) => it && !seenIds.has(it.id));
        for (const it of fresh) {
          seenIds.add(it.id);
          collected.push(it);
        }
        if (fresh.length) {
          statsList.push(`${eng.name}: ${fresh.length}`);
          // Потоково отдаём результаты в UI сразу, не дожидаясь остальных!
          if (typeof onBatch === 'function') onBatch(fresh, [...statsList]);
        }
      } catch (err) {
        if (err?.name === 'AbortError' && signal?.aborted) return;
        errorsList.push(eng.name);
      }
    };

    await Promise.all(selected.map(runOne));
    if (signal?.aborted) return { items: [], stats: [], errors: [], aborted: true };

    // Автоматический повтор с расширенным/транслитерированным запросом, если по точному запросу 0 видео
    if (!collected.length && page === 0 && state.query.trim()) {
      const q = state.query.trim();
      const firstWord = q.split(/\s+/)[0];
      const lat = translitQuery(q);
      const fallbackQ = lat && lat !== q.toLowerCase() ? lat : (firstWord !== q ? firstWord : '');
      if (fallbackQ) {
        const altState = Object.assign({}, state, { query: fallbackQ });
        await Promise.all(selected.slice(0, 5).map(async (eng) => {
          try {
            const items = await eng.fn(altState, 0, signal);
            if (signal?.aborted) return;
            const fresh = (items || []).filter((it) => it && !seenIds.has(it.id));
            for (const it of fresh) {
              seenIds.add(it.id);
              collected.push(it);
            }
            if (fresh.length) {
              statsList.push(`${eng.name}: ${fresh.length}`);
              if (typeof onBatch === 'function') onBatch(fresh, [...statsList]);
            }
          } catch { /* noop */ }
        }));
      }
    }

    const data = { items: collected, stats: statsList, errors: errorsList, aborted: false };
    if (collected.length) webSearchCache.set(cacheKey, { at: Date.now(), data });
    return data;
  }

  /* ---------------- Карточки видеохостингов и шаблонов ---------------- */
  function buildFilterSummary(ctx) {
    const parts = [];
    if (ctx.uncensored) parts.push('Без цензуры');
    if (ctx.format !== 'all') parts.push(ctx.formatLabel);
    if (ctx.quality !== 'all') parts.push(ctx.qualityLabel);
    if (ctx.length !== 'all') parts.push(ctx.lengthLabel);
    return parts.join(' · ') || 'Весь интернет';
  }

  function generateTemplateCards(source, state) {
    const ctx = buildContext(state);
    const orientation = state.format === 'portrait' ? 'portrait' : 'landscape';

    if (source.type === 'builtin') {
      return WEB_PLATFORMS.map((p) => {
        const url = p.buildUrl(ctx);
        const title = ctx.cleanQuery
          ? `${p.name}: «${ctx.cleanQuery}»`
          : (ctx.categoryLabel !== 'Все' ? `${p.name} — ${ctx.categoryLabel}` : `${p.name} — поиск видео`);
        const tags = [ctx.tag];
        if (ctx.categoryLabel !== 'Все' && !tags.includes(ctx.categoryLabel.toLowerCase())) tags.push(ctx.categoryLabel.toLowerCase());
        const poster = generatePreviewDataUrl({
          title, category: ctx.categoryLabel, sourceName: p.name,
          filterNote: buildFilterSummary(ctx), tags, colors: p.color, badge: p.badge, orientation,
        });
        return {
          id: `plat-${p.id}-${ctx.slug}`,
          sourceId: source.id, sourceName: p.name, sourceHost: hostLabel(url),
          kind: 'external', title, url, poster, fallbackPoster: poster, previewVideo: '',
          badge: p.badge, category: ctx.categoryLabel === 'Все' ? 'Поиск в сети' : ctx.categoryLabel,
          tags, orientation, filterNote: buildFilterSummary(ctx), duration: 0,
        };
      });
    }

    const variants = [
      { key: 'main', title: ctx.cleanQuery ? `${source.name}: ${ctx.cleanQuery}` : `${source.name} · ${ctx.categoryLabel}`, overrides: {}, badge: 'По запросу' },
      { key: 'tag', title: `${source.name} · #${ctx.tag}`, overrides: { query: `#${ctx.tag}`, tags: [] }, badge: `#${ctx.tag}` },
      { key: 'fresh', title: `${source.name} · новинки`, overrides: { sort: 'new' }, badge: 'Новое' },
      { key: 'hd', title: `${source.name} · HD`, overrides: { quality: 'hd' }, badge: 'HD' },
    ];
    const cards = [];
    variants.forEach((v, idx) => {
      const vState = Object.assign({}, state, v.overrides);
      const vCtx = buildContext(vState);
      const url = expandTemplate(source.urlTemplate, vCtx);
      if (!isSafeExternalUrl(url)) return;
      const tags = [vCtx.tag];
      const fallbackPoster = generatePreviewDataUrl({
        title: v.title, category: vCtx.categoryLabel, sourceName: source.name,
        filterNote: buildFilterSummary(vCtx), tags, badge: v.badge, orientation,
      });
      const tplPoster = source.previewTemplate ? expandTemplate(source.previewTemplate, vCtx) : '';
      cards.push({
        id: `auto-${source.id}-${v.key}-${vCtx.slug}-${idx}`,
        sourceId: source.id, sourceName: source.name, sourceHost: hostLabel(url),
        kind: 'external', title: v.title, url,
        poster: tplPoster && isSafeExternalUrl(tplPoster) ? tplPoster : fallbackPoster,
        fallbackPoster, previewVideo: '', badge: v.badge,
        category: vCtx.categoryLabel === 'Все' ? source.name : vCtx.categoryLabel,
        tags, orientation, filterNote: buildFilterSummary(vCtx), duration: 0,
      });
    });
    return cards;
  }

  /* ---------------- Загрузка пользовательских JSON / RSS фидов ---------------- */
  const feedCache = new Map();
  function getPath(obj, path) {
    if (!obj || !path) return undefined;
    return String(path).split('.').reduce((acc, part) => (acc != null ? acc[part] : undefined), obj);
  }

  function parseRssItems(xmlText, source, state) {
    const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
    if (doc.querySelector('parsererror')) return [];
    return [...doc.querySelectorAll('item, entry')].slice(0, 24).map((node, idx) => {
      const text = (sel) => node.querySelector(sel)?.textContent?.trim() || '';
      const title = text('title') || `Видео #${idx + 1}`;
      const url = text('link') || node.querySelector('link[href]')?.getAttribute('href') || '';
      const enc = node.querySelector('enclosure');
      const encUrl = enc?.getAttribute('url') || '';
      const encType = enc?.getAttribute('type') || '';
      const mediaThumb = node.getElementsByTagNameNS('*', 'thumbnail')[0]?.getAttribute('url')
        || node.getElementsByTagNameNS('*', 'content')[0]?.getAttribute('url') || '';
      const rawTags = [...node.querySelectorAll('category')].map((c) => c.textContent.trim()).filter(Boolean);
      const videoUrl = /video|mp4|webm/i.test(encType) || /\.(mp4|webm)(\?|$)/i.test(encUrl) ? encUrl : '';
      const finalUrl = isSafeExternalUrl(url) ? url : (isSafeExternalUrl(encUrl) ? encUrl : '');
      if (!finalUrl) return null;
      const fallbackPoster = generatePreviewDataUrl({ title, category: rawTags[0] || state.category, sourceName: source.name, tags: rawTags.slice(0, 3) });
      return {
        id: `feed-${source.id}-${idx}-${toSlug(title).slice(0, 18)}`,
        sourceId: source.id, sourceName: source.name, sourceHost: hostLabel(finalUrl),
        kind: videoUrl ? 'playable' : 'external', title, url: finalUrl, videoUrl,
        poster: isSafeExternalUrl(mediaThumb) ? mediaThumb : fallbackPoster,
        fallbackPoster, previewVideo: videoUrl, badge: 'RSS',
        category: rawTags[0] || (state.category !== 'Все' ? state.category : 'Фид'),
        tags: rawTags.length ? rawTags.slice(0, 5) : ['фид'],
        orientation: 'landscape', filterNote: hostLabel(finalUrl), duration: 0,
      };
    }).filter(Boolean);
  }

  function parseJsonItems(data, source, state) {
    const map = Object.assign({
      items: '', title: 'title', url: 'url', preview: 'poster',
      video: 'video', tags: 'tags', category: 'category', duration: 'duration',
    }, source.mapping || {});
    let arr = Array.isArray(data) ? data : (map.items ? getPath(data, map.items) : null);
    if (!arr) {
      for (const key of ['items', 'videos', 'results', 'data', 'entries', 'list']) {
        if (Array.isArray(data?.[key])) { arr = data[key]; break; }
      }
    }
    if (!Array.isArray(arr)) return [];
    return arr.slice(0, 24).map((raw, idx) => {
      if (!raw || typeof raw !== 'object') return null;
      const title = String(getPath(raw, map.title) || raw.name || `Запись #${idx + 1}`).trim();
      const url = String(getPath(raw, map.url) || raw.link || raw.href || '').trim();
      const videoUrl = String(getPath(raw, map.video) || raw.videoUrl || raw.src || '').trim();
      const preview = String(getPath(raw, map.preview) || raw.thumbnail || raw.thumb || raw.image || '').trim();
      const category = String(getPath(raw, map.category) || (state.category !== 'Все' ? state.category : 'API')).trim();
      const rawTags = getPath(raw, map.tags);
      const tags = Array.isArray(rawTags) ? rawTags.map((t) => String(t).trim()).filter(Boolean)
        : (typeof rawTags === 'string' ? rawTags.split(',').map((t) => t.trim()).filter(Boolean) : ['api']);
      const finalUrl = isSafeExternalUrl(url) ? url : (isSafeExternalUrl(videoUrl) ? videoUrl : '');
      if (!finalUrl) return null;
      const fallbackPoster = generatePreviewDataUrl({ title, category, sourceName: source.name, tags });
      return {
        id: `feed-${source.id}-${idx}-${toSlug(title).slice(0, 18)}`,
        sourceId: source.id, sourceName: source.name, sourceHost: hostLabel(finalUrl),
        kind: isSafeExternalUrl(videoUrl) ? 'playable' : 'external',
        title, url: finalUrl,
        videoUrl: isSafeExternalUrl(videoUrl) ? videoUrl : '',
        poster: isSafeExternalUrl(preview) ? preview : fallbackPoster,
        fallbackPoster, previewVideo: isSafeExternalUrl(videoUrl) ? videoUrl : '',
        badge: 'API', category, tags: tags.slice(0, 5),
        orientation: 'landscape', filterNote: hostLabel(finalUrl),
        duration: Number(getPath(raw, map.duration)) || 0,
      };
    }).filter(Boolean);
  }

  async function fetchFeedSource(source, state, signal) {
    const url = expandTemplate(source.urlTemplate, buildContext(state));
    if (!isSafeExternalUrl(url)) return { source, url, items: [], error: 'Некорректный URL' };
    const cached = feedCache.get(url);
    if (cached && Date.now() - cached.at < 60_000) return { source, url, items: cached.items, error: '' };
    try {
      let text = '';
      let ct = '';
      try {
        const res = await fetchWithTimeout(url, { signal }, 8000);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        ct = res.headers.get('content-type') || '';
        text = await res.text();
      } catch (e) {
        if (e?.name === 'AbortError' && signal?.aborted) throw e;
        text = await fetchTextViaRelays(url, 8500, signal);
      }
      const items = (ct.includes('json') || text.trim().startsWith('{') || text.trim().startsWith('['))
        ? parseJsonItems(JSON.parse(text), source, state)
        : parseRssItems(text, source, state);
      feedCache.set(url, { at: Date.now(), items });
      return { source, url, items, error: '' };
    } catch (err) {
      if (err && err.name === 'AbortError') return { source, url, items: [], aborted: true };
      return { source, url, items: [], error: 'Источник временно недоступен.' };
    }
  }

  function clearFeedCache() {
    feedCache.clear();
    webSearchCache.clear();
  }

  window.AfterDarkLinkGen = {
    CATEGORIES,
    WEB_PLATFORMS,
    DEFAULT_SOURCES,
    toSlug,
    parseQueryTokens,
    buildContext,
    expandTemplate,
    buildFilterHash,
    parseFilterHash,
    parseVideoEmbedUrl,
    generatePreviewDataUrl,
    searchInternetVideos,
    generateTemplateCards,
    fetchFeedSource,
    clearFeedCache,
    isSafeExternalUrl,
    hostLabel,
    _extractYouTubeFromHtml: extractYouTubeFromHtml,
  };
})();
