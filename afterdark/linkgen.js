'use strict';
/* ============================================================================
   AfterDark Video — движок поиска видео по интернету, авто-ссылок и превью.
   1. Живой поиск по открытым видео-индексам с CORS:
      - SepiaSearch (глобальный индекс PeerTube, поддержка nsfw=both/false)
      - Internet Archive (миллионы фильмов, клипов, шоу, хроники)
      - Wikimedia Commons (открытые видеофайлы WebM с прямым воспроизведением)
   2. Прямой мета-поиск по видеоплатформам (VK Видео, Mail.ru Видео, Rutube,
      YouTube, Яндекс Видео, Bing Видео, DuckDuckGo, Vimeo, Dailymotion).
   3. Пользовательские источники (шаблоны URL + внешние JSON / RSS API).
   4. Парсер ссылок (YouTube, VK Видео, Rutube, Vimeo, Dailymotion, Archive.org)
      для встраивания прямо в плеер портала.
   ========================================================================== */

(function initLinkGen() {
  const CYR_MAP = {
    а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh',
    з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o',
    п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts',
    ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
  };

  const CATEGORIES = [
    { id: 'Все', label: 'Все видео', icon: '✦', query: '', peertubeCat: null, archiveQ: '', color: ['#2688eb', '#ff3366'] },
    { id: 'Кино и сериалы', label: 'Кино и сериалы', icon: '🎬', query: 'фильм кино movie', peertubeCat: 2, archiveQ: 'feature_films OR movie', color: ['#e11d48', '#8b5cff'] },
    { id: 'Музыка', label: 'Музыка', icon: '🎵', query: 'music клип музыка', peertubeCat: 1, archiveQ: 'music video OR concert', color: ['#ec4899', '#3b82f6'] },
    { id: 'Игры', label: 'Игры', icon: '🎮', query: 'gameplay игры gaming', peertubeCat: 7, archiveQ: 'gameplay OR videogame', color: ['#8b5cff', '#06b6d4'] },
    { id: 'Юмор и приколы', label: 'Юмор и приколы', icon: '😂', query: 'comedy приколы юмор', peertubeCat: 9, archiveQ: 'comedy OR funny', color: ['#f59e0b', '#ef4444'] },
    { id: 'Новости', label: 'Новости', icon: '📰', query: 'news новости', peertubeCat: 11, archiveQ: 'news', color: ['#3b82f6', '#06b6d4'] },
    { id: 'Спорт', label: 'Спорт', icon: '⚽', query: 'sport спорт', peertubeCat: 5, archiveQ: 'sports', color: ['#10b981', '#2563eb'] },
    { id: 'Наука и техника', label: 'Наука и техника', icon: '🚀', query: 'science технологии космос', peertubeCat: 15, archiveQ: 'science OR technology', color: ['#06b6d4', '#6366f1'] },
    { id: 'Аниме', label: 'Аниме', icon: '⛩', query: 'anime аниме amv', peertubeCat: 10, archiveQ: 'anime OR animation', color: ['#d946ef', '#f43f5e'] },
    { id: 'Авто и мото', label: 'Авто и мото', icon: '🏎', query: 'cars авто дрифт', peertubeCat: 3, archiveQ: 'cars OR automobile', color: ['#f97316', '#dc2626'] },
    { id: 'Блоги и шоу', label: 'Блоги и шоу', icon: '🎥', query: 'vlog шоу блог', peertubeCat: 8, archiveQ: 'vlog OR documentary', color: ['#a855f7', '#ec4899'] },
    { id: 'Образование', label: 'Образование', icon: '🎓', query: 'education лекция урок', peertubeCat: 13, archiveQ: 'education OR lecture', color: ['#14b8a6', '#3b82f6'] },
    { id: 'Подкасты', label: 'Подкасты', icon: '🎙', query: 'podcast интервью подкаст', peertubeCat: 10, archiveQ: 'podcast OR interview', color: ['#6366f1', '#ec4899'] },
    { id: 'Путешествия', label: 'Путешествия', icon: '🌍', query: 'travel путешествия природа', peertubeCat: 6, archiveQ: 'travel OR nature', color: ['#22c55e', '#0ea5e9'] },
    { id: 'Еда и кулинария', label: 'Еда и кулинария', icon: '🍳', query: 'cooking рецепты еда', peertubeCat: 18, archiveQ: 'cooking OR food', color: ['#f59e0b', '#f43f5e'] },
    { id: 'Животные', label: 'Животные', icon: '🐾', query: 'animals животные коты', peertubeCat: 16, archiveQ: 'animals OR wildlife', color: ['#84cc16', '#06b6d4'] },
    { id: 'Искусство', label: 'Искусство', icon: '🎨', query: 'art анимация дизайн', peertubeCat: 4, archiveQ: 'art OR animation', color: ['#c084fc', '#fb7185'] },
    { id: '18+ Без фильтра', label: '18+ Без фильтра', icon: '🔞', query: '18+ adult', peertubeCat: null, archiveQ: 'night OR neon', nsfw: true, color: ['#ff2e63', '#7c3aed'] },
  ];

  const CATEGORY_MAP = new Map(CATEGORIES.map((c) => [c.id, c]));

  // Встроенные платформы для мгновенного поиска видео по всему интернету
  const WEB_PLATFORMS = [
    {
      id: 'vkvideo',
      name: 'VK Видео',
      badge: 'VK',
      color: ['#0077ff', '#0055cc'],
      buildUrl: (ctx) => `https://vkvideo.ru/?q=${encodeURIComponent(ctx.query)}`,
    },
    {
      id: 'mailvideo',
      name: 'Mail.ru Видео',
      badge: 'Mail',
      color: ['#005ff9', '#ff9e00'],
      buildUrl: (ctx) => `https://my.mail.ru/video/search?q=${encodeURIComponent(ctx.query)}`,
    },
    {
      id: 'yandex',
      name: 'Яндекс Видео',
      badge: 'Яндекс',
      color: ['#fc3f1d', '#b91c1c'],
      buildUrl: (ctx) => `https://yandex.ru/video/search?text=${encodeURIComponent(ctx.query)}&family=${ctx.uncensored ? 'no' : 'yes'}`,
    },
    {
      id: 'youtube',
      name: 'YouTube',
      badge: 'YT',
      color: ['#ff0033', '#990022'],
      buildUrl: (ctx) => `https://www.youtube.com/results?search_query=${encodeURIComponent(ctx.query)}`,
    },
    {
      id: 'rutube',
      name: 'Rutube',
      badge: 'Rutube',
      color: ['#00a1e7', '#0f172a'],
      buildUrl: (ctx) => `https://rutube.ru/search/?query=${encodeURIComponent(ctx.query)}`,
    },
    {
      id: 'bing',
      name: 'Bing Видео',
      badge: 'Bing',
      color: ['#0ea5e9', '#1d4ed8'],
      buildUrl: (ctx) => `https://www.bing.com/videos/search?q=${encodeURIComponent(ctx.query)}&adlt=${ctx.uncensored ? 'off' : 'strict'}`,
    },
    {
      id: 'ddg',
      name: 'DuckDuckGo Видео',
      badge: 'DDG',
      color: ['#de5833', '#7c2d12'],
      buildUrl: (ctx) => `https://duckduckgo.com/?q=${encodeURIComponent(ctx.query)}&iax=videos&ia=videos&kp=${ctx.uncensored ? '-2' : '1'}`,
    },
    {
      id: 'dailymotion',
      name: 'Dailymotion',
      badge: 'DM',
      color: ['#00d2f3', '#0066dc'],
      buildUrl: (ctx) => `https://www.dailymotion.com/search/${encodeURIComponent(ctx.query)}/videos`,
    },
    {
      id: 'vimeo',
      name: 'Vimeo',
      badge: 'Vimeo',
      color: ['#1ab7ea', '#0e7490'],
      buildUrl: (ctx) => `https://vimeo.com/search?q=${encodeURIComponent(ctx.query)}`,
    },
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
    const effectiveQuery = cleanQuery || (cat !== 'Все' ? cat : 'популярные видео');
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

  /* ---------------- Парсер ссылок на видео (встраивание в плеер) ---------------- */
  function parseVideoEmbedUrl(rawUrl) {
    if (!isSafeExternalUrl(rawUrl)) return null;
    try {
      const u = new URL(rawUrl);
      const host = u.hostname.replace(/^www\./, '').toLowerCase();

      // YouTube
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

      // VK / VK Видео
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

      // Rutube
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

      // Vimeo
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

      // Dailymotion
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

      // Internet Archive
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

  /* ---------------- Генератор кинематографичных SVG-превью ---------------- */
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

    let decor = '';
    for (let i = 0; i < 4; i++) {
      const rx = Math.round(W * (0.1 + rand() * 0.8));
      const ry = Math.round(H * (0.14 + rand() * 0.68));
      const rr = Math.round(16 + rand() * 52);
      decor += `<circle cx="${rx}" cy="${ry}" r="${rr}" fill="none" stroke="${i % 2 ? c1 : c2}" stroke-opacity="0.14" stroke-width="1.5"/>`;
    }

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
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#12131e"/>
          <stop offset="100%" stop-color="#07070c"/>
        </linearGradient>
        <radialGradient id="g1" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="${c1}" stop-opacity="0.56"/>
          <stop offset="100%" stop-color="${c1}" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="g2" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="${c2}" stop-opacity="0.46"/>
          <stop offset="100%" stop-color="${c2}" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#06060b" stop-opacity="0.08"/>
          <stop offset="60%" stop-color="#06060b" stop-opacity="0.52"/>
          <stop offset="100%" stop-color="#06060b" stop-opacity="0.94"/>
        </linearGradient>
      </defs>
      <rect width="${W}" height="${H}" fill="url(#bg)"/>
      <circle cx="${cx1}" cy="${cy1}" r="${r1}" fill="url(#g1)"/>
      <circle cx="${cx2}" cy="${cy2}" r="${r2}" fill="url(#g2)"/>
      ${decor}
      <rect width="${W}" height="${H}" fill="url(#fade)"/>
      <circle cx="${W / 2}" cy="${portrait ? 150 : 86}" r="25" fill="rgba(10,11,18,0.56)" stroke="rgba(255,255,255,0.24)" stroke-width="1.5"/>
      <path d="M${W / 2 - 7} ${portrait ? 139 : 75}l18 11-18 11z" fill="${c1}"/>
      ${titleSvg}
      <text x="22" y="${H - 40}" fill="#cdd2e4" font-family="system-ui,-apple-system,Segoe UI,sans-serif" font-size="12" font-weight="600">${escXml(subText.slice(0, portrait ? 32 : 56))}</text>
      <text x="22" y="${H - 19}" fill="#7db7ff" font-family="system-ui,-apple-system,Segoe UI,sans-serif" font-size="12" font-weight="700">${escXml(tagsText.slice(0, portrait ? 32 : 58))}</text>
    </svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  /* ---------------- Живой поиск по интернету (CORS API) ---------------- */
  const webSearchCache = new Map();

  function buildSearchTerms(state) {
    const ctx = buildContext(state);
    if (ctx.cleanQuery) return ctx.cleanQuery;
    if (ctx.catMeta && ctx.catMeta.query) return ctx.catMeta.query;
    if (state.nav === 'shorts') return 'short vertical clip';
    return 'music film game';
  }

  async function searchSepiaSearch(state, page = 0, signal) {
    const ctx = buildContext(state);
    const q = ctx.cleanQuery || (ctx.catMeta?.query ? ctx.catMeta.query.split(' ')[0] : '');
    const params = new URLSearchParams({
      count: '18',
      start: String(page * 18),
      nsfw: ctx.uncensored ? 'both' : 'false',
    });
    if (q) params.set('search', q);

    const sortMap = {
      popular: '-views',
      new: '-publishedAt',
      rating: '-likes',
      long: '-duration',
      short: 'duration',
      az: '-match',
    };
    params.set('sort', q && state.sort === 'popular' ? '-match' : (sortMap[state.sort] || '-views'));

    if (ctx.catMeta && ctx.catMeta.peertubeCat) {
      params.set('categoryOneOf', String(ctx.catMeta.peertubeCat));
    }
    if (state.length === 'short') params.set('durationMax', '180');
    if (state.length === 'mid') { params.set('durationMin', '180'); params.set('durationMax', '900'); }
    if (state.length === 'long') params.set('durationMin', '900');

    const url = `https://sepiasearch.org/api/v1/search/videos?${params.toString()}`;
    const res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`SepiaSearch HTTP ${res.status}`);
    const json = await res.json();
    const list = Array.isArray(json.data) ? json.data : [];

    return list.map((v, idx) => {
      const title = String(v.name || `Видео #${idx + 1}`).trim();
      const publishedMs = v.publishedAt ? Date.parse(v.publishedAt) : Date.now();
      const addedDaysAgo = Math.max(0, Math.floor((Date.now() - publishedMs) / 86400000));
      const poster = isSafeExternalUrl(v.previewUrl) ? v.previewUrl : (isSafeExternalUrl(v.thumbnailUrl) ? v.thumbnailUrl : '');
      const channel = v.channel?.displayName || v.account?.displayName || hostLabel(v.url);
      const embedUrl = isSafeExternalUrl(v.embedUrl) ? v.embedUrl : '';
      const externalUrl = isSafeExternalUrl(v.url) ? v.url : embedUrl;
      if (!externalUrl) return null;

      return {
        id: `web-pt-${v.uuid || idx}-${page}`,
        title,
        category: state.category !== 'Все' ? state.category : (v.category?.label || 'PeerTube'),
        tags: Array.isArray(v.tags) ? v.tags.slice(0, 6) : [],
        duration: Number(v.duration) || 0,
        orientation: state.format === 'portrait' ? 'portrait' : 'landscape',
        poster: poster || generatePreviewDataUrl({ title, category: state.category, sourceName: channel, tags: v.tags || [] }),
        fallbackPoster: generatePreviewDataUrl({ title, category: state.category, sourceName: channel, tags: v.tags || [] }),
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
        description: String(v.description || '').slice(0, 420),
      };
    }).filter(Boolean);
  }

  async function searchInternetArchive(state, page = 0, signal) {
    const ctx = buildContext(state);
    const term = ctx.cleanQuery || (ctx.catMeta?.archiveQ) || 'cinema OR music OR nature';
    const safeTerm = ctx.cleanQuery
      ? `(${ctx.cleanQuery.replace(/[()":]/g, ' ')})`
      : `(${term})`;
    const q = `${safeTerm} AND mediatype:(movies)`;
    const sortMap = {
      popular: 'downloads desc',
      new: 'publicdate desc',
      rating: 'avg_rating desc',
      long: 'downloads desc',
      short: 'downloads desc',
      az: 'titleSorter asc',
    };
    const params = new URLSearchParams({
      q,
      rows: '16',
      page: String(page + 1),
      output: 'json',
      'sort[]': sortMap[state.sort] || 'downloads desc',
    });
    ['identifier', 'title', 'description', 'downloads', 'publicdate', 'creator', 'subject'].forEach((f) => {
      params.append('fl[]', f);
    });

    const url = `https://archive.org/advancedsearch.php?${params.toString()}`;
    const res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`Archive HTTP ${res.status}`);
    const json = await res.json();
    const docs = json?.response?.docs || [];

    return docs.map((d) => {
      if (!d.identifier) return null;
      const title = String(d.title || d.identifier).trim();
      const pubMs = d.publicdate ? Date.parse(d.publicdate) : Date.now();
      const addedDaysAgo = Math.max(0, Math.floor((Date.now() - pubMs) / 86400000));
      const rawSubj = Array.isArray(d.subject) ? d.subject : (typeof d.subject === 'string' ? d.subject.split(';') : []);
      const tags = rawSubj.map((s) => String(s).trim()).filter(Boolean).slice(0, 5);
      const channel = Array.isArray(d.creator) ? d.creator[0] : (d.creator || 'Internet Archive');
      const idEnc = encodeURIComponent(d.identifier);
      const poster = `https://archive.org/services/img/${idEnc}`;

      return {
        id: `web-ia-${d.identifier}`,
        title,
        category: state.category !== 'Все' ? state.category : 'Archive.org',
        tags,
        duration: 0,
        orientation: 'landscape',
        poster,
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
        description: String(Array.isArray(d.description) ? d.description[0] : (d.description || '')).replace(/<[^>]+>/g, '').slice(0, 420),
      };
    }).filter(Boolean);
  }

  async function searchWikimediaVideos(state, page = 0, signal) {
    const term = buildSearchTerms(state);
    const params = new URLSearchParams({
      action: 'query',
      generator: 'search',
      gsrnamespace: '6',
      gsrsearch: `${term} filetype:video`,
      gsrlimit: '12',
      gsroffset: String(page * 12),
      prop: 'imageinfo',
      iiprop: 'url|mime|size|duration|extmetadata',
      iiurlwidth: '480',
      format: 'json',
      origin: '*',
    });
    const url = `https://commons.wikimedia.org/w/api.php?${params.toString()}`;
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`Wikimedia HTTP ${res.status}`);
    const json = await res.json();
    const pages = Object.values(json?.query?.pages || {});

    return pages.map((p) => {
      const info = p.imageinfo?.[0];
      if (!info || !isSafeExternalUrl(info.url)) return null;
      const mime = String(info.mime || '');
      if (!/webm|mp4|ogg/i.test(mime)) return null;
      const title = String(p.title || '').replace(/^File:/i, '').replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim();
      const poster = isSafeExternalUrl(info.thumburl) ? info.thumburl : '';
      const dur = Math.round(Number(info.duration) || 0);
      const portrait = info.height && info.width && info.height > info.width;

      return {
        id: `web-wm-${p.pageid}`,
        title,
        category: state.category !== 'Все' ? state.category : 'Wikimedia',
        tags: ['webm', 'open'],
        duration: dur,
        orientation: portrait ? 'portrait' : 'landscape',
        poster: poster || generatePreviewDataUrl({ title, category: state.category, sourceName: 'Wikimedia', tags: ['webm'] }),
        fallbackPoster: generatePreviewDataUrl({ title, category: state.category, sourceName: 'Wikimedia', tags: ['webm'] }),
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

  async function searchInternetVideos(state, page = 0, signal) {
    const engine = state.webEngine || 'all';
    const cacheKey = JSON.stringify({
      engine,
      category: state.category,
      query: state.query.trim(),
      tags: state.tags,
      length: state.length,
      sort: state.sort,
      uncensored: state.uncensored,
      page,
    });
    const cached = webSearchCache.get(cacheKey);
    if (cached && Date.now() - cached.at < 90_000) return cached.data;

    const tasks = [];
    if (engine === 'all' || engine === 'peertube') {
      tasks.push(searchSepiaSearch(state, page, signal).then((items) => ({ ok: true, name: 'PeerTube', items })).catch((e) => ({ ok: false, name: 'PeerTube', items: [], aborted: e?.name === 'AbortError' })));
    }
    if (engine === 'all' || engine === 'archive') {
      tasks.push(searchInternetArchive(state, page, signal).then((items) => ({ ok: true, name: 'Archive.org', items })).catch((e) => ({ ok: false, name: 'Archive.org', items: [], aborted: e?.name === 'AbortError' })));
    }
    if (engine === 'all' || engine === 'wikimedia') {
      tasks.push(searchWikimediaVideos(state, page, signal).then((items) => ({ ok: true, name: 'Wikimedia', items })).catch((e) => ({ ok: false, name: 'Wikimedia', items: [], aborted: e?.name === 'AbortError' })));
    }

    const settled = await Promise.all(tasks);
    if (settled.some((r) => r.aborted)) return { items: [], errors: [], aborted: true };

    // Перемешиваем результаты разных источников равномерно
    const merged = [];
    const maxLen = Math.max(0, ...settled.map((r) => r.items.length));
    for (let i = 0; i < maxLen; i++) {
      for (const r of settled) {
        if (r.items[i]) merged.push(r.items[i]);
      }
    }

    const errors = settled.filter((r) => !r.ok).map((r) => r.name);
    const data = { items: merged, errors, aborted: false };
    if (merged.length) webSearchCache.set(cacheKey, { at: Date.now(), data });
    return data;
  }

  /* ---------------- Карточки поиска по всем видеоплатформам и шаблонам ---------------- */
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

    // Встроенный источник: карточки прямого поиска по всем крупным видеоплатформам
    if (source.type === 'builtin') {
      return WEB_PLATFORMS.map((p) => {
        const url = p.buildUrl(ctx);
        const title = ctx.cleanQuery
          ? `${p.name}: «${ctx.cleanQuery}»`
          : (ctx.categoryLabel !== 'Все' ? `${p.name} — ${ctx.categoryLabel}` : `${p.name} — поиск видео`);
        const tags = [ctx.tag];
        if (ctx.categoryLabel !== 'Все' && !tags.includes(ctx.categoryLabel.toLowerCase())) {
          tags.push(ctx.categoryLabel.toLowerCase());
        }
        const poster = generatePreviewDataUrl({
          title,
          category: ctx.categoryLabel,
          sourceName: p.name,
          filterNote: buildFilterSummary(ctx),
          tags,
          colors: p.color,
          badge: p.badge,
          orientation,
        });
        return {
          id: `plat-${p.id}-${ctx.slug}`,
          sourceId: source.id,
          sourceName: p.name,
          sourceHost: hostLabel(url),
          kind: 'external',
          title,
          url,
          poster,
          fallbackPoster: poster,
          previewVideo: '',
          badge: p.badge,
          category: ctx.categoryLabel === 'Все' ? 'Поиск в сети' : ctx.categoryLabel,
          tags,
          orientation,
          filterNote: buildFilterSummary(ctx),
          duration: 0,
        };
      });
    }

    // Пользовательский шаблон URL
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
      const poster = tplPoster && isSafeExternalUrl(tplPoster) ? tplPoster : fallbackPoster;

      cards.push({
        id: `auto-${source.id}-${v.key}-${vCtx.slug}-${idx}`,
        sourceId: source.id,
        sourceName: source.name,
        sourceHost: hostLabel(url),
        kind: 'external',
        title: v.title,
        url,
        poster,
        fallbackPoster,
        previewVideo: '',
        badge: v.badge,
        category: vCtx.categoryLabel === 'Все' ? source.name : vCtx.categoryLabel,
        tags,
        orientation,
        filterNote: buildFilterSummary(vCtx),
        duration: 0,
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
    const nodes = [...doc.querySelectorAll('item, entry')].slice(0, 24);
    return nodes.map((node, idx) => {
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
        sourceId: source.id,
        sourceName: source.name,
        sourceHost: hostLabel(finalUrl),
        kind: videoUrl ? 'playable' : 'external',
        title, url: finalUrl, videoUrl,
        poster: isSafeExternalUrl(mediaThumb) ? mediaThumb : fallbackPoster,
        fallbackPoster,
        previewVideo: videoUrl,
        badge: 'RSS',
        category: rawTags[0] || (state.category !== 'Все' ? state.category : 'Фид'),
        tags: rawTags.length ? rawTags.slice(0, 5) : ['фид'],
        orientation: 'landscape',
        filterNote: hostLabel(finalUrl),
        duration: 0,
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
        sourceId: source.id,
        sourceName: source.name,
        sourceHost: hostLabel(finalUrl),
        kind: isSafeExternalUrl(videoUrl) ? 'playable' : 'external',
        title, url: finalUrl,
        videoUrl: isSafeExternalUrl(videoUrl) ? videoUrl : '',
        poster: isSafeExternalUrl(preview) ? preview : fallbackPoster,
        fallbackPoster,
        previewVideo: isSafeExternalUrl(videoUrl) ? videoUrl : '',
        badge: 'API',
        category,
        tags: tags.slice(0, 5),
        orientation: 'landscape',
        filterNote: hostLabel(finalUrl),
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
      const res = await fetch(url, { signal, headers: { Accept: 'application/json, application/rss+xml, application/xml, text/xml' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const ct = res.headers.get('content-type') || '';
      const text = await res.text();
      const items = (ct.includes('json') || text.trim().startsWith('{') || text.trim().startsWith('['))
        ? parseJsonItems(JSON.parse(text), source, state)
        : parseRssItems(text, source, state);
      feedCache.set(url, { at: Date.now(), items });
      return { source, url, items, error: '' };
    } catch (err) {
      if (err && err.name === 'AbortError') return { source, url, items: [], aborted: true };
      return { source, url, items: [], error: 'CORS или недоступен сервер. Откройте ссылку напрямую.' };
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
  };
})();
