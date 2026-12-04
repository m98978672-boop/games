'use strict';
/* ============================================================================
   AfterDark — генератор ссылок и превью по категориям, фильтрам и поиску.
   Поддерживает встроенные умные подборки, пользовательские шаблоны URL + превью
   и внешние JSON / RSS фиды. Работает локально без сборки.
   ========================================================================== */

(function initLinkGen() {
  const CYR_MAP = {
    а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh',
    з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o',
    п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts',
    ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
  };

  const FORMAT_LABELS = { all: 'Все форматы', landscape: '16:9', portrait: '9:16' };
  const LENGTH_LABELS = { all: 'Любая длина', short: 'Короткие', mid: 'Средние', long: 'Длинные' };
  const QUALITY_LABELS = { all: 'Любое качество', hd: 'HD 720p+' };
  const SORT_LABELS = {
    popular: 'Популярные', new: 'Новые', rating: 'Топ рейтинг',
    long: 'Длинные', short: 'Короткие', az: 'А–Я',
  };

  const CATEGORY_PALETTES = {
    'Неон': ['#ff2e63', '#8b5cff', '#13081f'],
    'Фракталы': ['#a855f7', '#06b6d4', '#0b1024'],
    'Абстракция': ['#f43f5e', '#fb7185', '#1b0a14'],
    'Визуализаторы': ['#ec4899', '#3b82f6', '#0c1026'],
    'Алгоритмы': ['#e11d48', '#f59e0b', '#1b0d12'],
    'Вертикаль': ['#d946ef', '#06b6d4', '#100c24'],
    'Медитация': ['#8b5cff', '#14b8a6', '#0b151e'],
  };

  const PALETTES = [
    ['#ff3d6e', '#8b5cff', '#140b24'],
    ['#ff5c8a', '#3b82f6', '#0c1228'],
    ['#e11d48', '#f59e0b', '#1c0d16'],
    ['#a855f7', '#06b6d4', '#0b1422'],
    ['#ec4899', '#6366f1', '#150e28'],
    ['#f43f5e', '#14b8a6', '#0b191d'],
  ];

  const DEFAULT_SOURCES = [
    {
      id: 'builtin-smart',
      name: 'AfterDark Подборки',
      type: 'builtin',
      enabled: true,
      urlTemplate: '#/?cat={category}&q={query}&fmt={format}&len={length}&qual={quality}&sort={sort}',
      previewTemplate: '',
      description: 'Автоматически создаёт ссылки и живые превью по категории, фильтрам и поиску (название/тег).',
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
    for (const ch of clean) {
      out += CYR_MAP[ch] !== undefined ? CYR_MAP[ch] : ch;
    }
    return out
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'all';
  }

  function escXml(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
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

  function extractTag(query, category, activeTags = []) {
    if (activeTags && activeTags.length) return String(activeTags[0]).replace(/^#/, '');
    const raw = String(query || '').trim();
    if (!raw) return category && category !== 'Все' ? category : 'топ';
    const first = raw.split(/[\s,]+/)[0].replace(/^#/, '');
    return first || raw.replace(/^#/, '');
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
      page: 1,
    }, state, overrides);

    const activeTags = Array.isArray(merged.tags) ? merged.tags : [];
    const rawParts = [String(merged.query || '').trim(), ...activeTags.map((t) => `#${t}`)].filter(Boolean);
    const combinedRaw = rawParts.join(' ').trim();
    const cleanQuery = combinedRaw.replace(/#/g, '').trim();
    const cat = merged.category || 'Все';
    const tag = extractTag(merged.query, cat, activeTags);
    const effectiveQuery = cleanQuery || (cat !== 'Все' ? cat : 'популярное');
    const slugBase = cleanQuery || (cat !== 'Все' ? cat : merged.sort || 'all');

    return {
      query: effectiveQuery,
      rawQuery: combinedRaw,
      cleanQuery,
      tag,
      tags: activeTags,
      category: cat === 'Все' ? 'all' : cat,
      categoryLabel: cat,
      categorySlug: cat === 'Все' ? 'all' : toSlug(cat),
      format: merged.format || 'all',
      formatLabel: FORMAT_LABELS[merged.format] || FORMAT_LABELS.all,
      length: merged.length || 'all',
      lengthLabel: LENGTH_LABELS[merged.length] || LENGTH_LABELS.all,
      quality: merged.quality || 'all',
      qualityLabel: QUALITY_LABELS[merged.quality] || QUALITY_LABELS.all,
      sort: merged.sort || 'popular',
      sortLabel: SORT_LABELS[merged.sort] || SORT_LABELS.popular,
      slug: toSlug(slugBase),
      tagSlug: toSlug(tag),
      page: String(merged.page || 1),
    };
  }

  function expandTemplate(template, ctx) {
    if (!template) return '';
    return String(template).replace(
      /\{(query|rawQuery|cleanQuery|tag|tagSlug|category|categorySlug|format|length|quality|sort|slug|page)\}/g,
      (_, key) => {
        const val = ctx[key] ?? '';
        if (key === 'slug' || key === 'tagSlug' || key === 'categorySlug' || key === 'page') {
          return String(val);
        }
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
    };
  }

  function wrapLines(text, maxChars, maxLines) {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean);
    const lines = [];
    let current = '';
    for (const w of words) {
      const next = current ? `${current} ${w}` : w;
      if (next.length <= maxChars) {
        current = next;
      } else {
        if (current) lines.push(current);
        current = w.length > maxChars ? `${w.slice(0, maxChars - 1)}…` : w;
        if (lines.length >= maxLines - 1) break;
      }
    }
    if (current && lines.length < maxLines) lines.push(current);
    return lines.length ? lines : ['Подборка'];
  }

  function generatePreviewDataUrl(opts) {
    const portrait = opts.orientation === 'portrait';
    const W = portrait ? 270 : 480;
    const H = portrait ? 480 : 270;
    const seed = `${opts.title}|${opts.category}|${opts.sourceName}|${opts.orientation}|${opts.badge || ''}`;
    const rand = createRng(seed);
    const palette = CATEGORY_PALETTES[opts.category] || PALETTES[Math.floor(rand() * PALETTES.length)];
    const [c1, c2, bg] = palette;

    const cx1 = Math.round(W * (0.12 + rand() * 0.72));
    const cy1 = Math.round(H * (0.12 + rand() * 0.56));
    const r1 = Math.round(Math.min(W, H) * (0.5 + rand() * 0.35));
    const cx2 = Math.round(W * (0.2 + rand() * 0.68));
    const cy2 = Math.round(H * (0.3 + rand() * 0.55));
    const r2 = Math.round(Math.min(W, H) * (0.4 + rand() * 0.35));

    let decor = '';
    // Мягкие боке-круги и неоновые кольца
    const count = 4 + Math.floor(rand() * 4);
    for (let i = 0; i < count; i++) {
      const rx = Math.round(W * (0.08 + rand() * 0.84));
      const ry = Math.round(H * (0.12 + rand() * 0.72));
      const rr = Math.round(14 + rand() * 54);
      const op = (0.06 + rand() * 0.14).toFixed(2);
      if (i % 2 === 0) {
        decor += `<circle cx="${rx}" cy="${ry}" r="${rr}" fill="none" stroke="${i % 4 === 0 ? c1 : c2}" stroke-opacity="${op}" stroke-width="1.5"/>`;
      } else {
        decor += `<circle cx="${rx}" cy="${ry}" r="${Math.round(rr * 0.45)}" fill="${c1}" fill-opacity="${(Number(op) * 0.75).toFixed(2)}"/>`;
      }
    }
    // Лёгкая кинематографичная диагональ
    const beamX = Math.round(W * (0.15 + rand() * 0.5));
    decor += `<polygon points="${beamX},0 ${beamX + 120},0 ${beamX - 40},${H} ${beamX - 150},${H}" fill="url(#beam)" opacity="0.22"/>`;

    const lines = wrapLines(opts.title, portrait ? 16 : 26, 2);
    const titleY = portrait ? 250 : 148;
    const titleFont = portrait ? 21 : 23;
    const titleSvg = lines.map((line, i) =>
      `<text x="22" y="${titleY + i * (titleFont + 6)}" fill="#ffffff" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="${titleFont}" font-weight="800" letter-spacing="-0.01em">${escXml(line)}</text>`
    ).join('');

    const tagsText = (opts.tags || []).slice(0, 3).map((t) => `#${t}`).join('  ');
    const subText = [opts.category, opts.filterNote].filter(Boolean).join(' • ');

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${bg}"/>
          <stop offset="100%" stop-color="#07070c"/>
        </linearGradient>
        <radialGradient id="g1" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="${c1}" stop-opacity="0.58"/>
          <stop offset="100%" stop-color="${c1}" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="g2" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="${c2}" stop-opacity="0.5"/>
          <stop offset="100%" stop-color="${c2}" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="beam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.35"/>
          <stop offset="100%" stop-color="${c1}" stop-opacity="0"/>
        </linearGradient>
        <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#07070c" stop-opacity="0.06"/>
          <stop offset="58%" stop-color="#07070c" stop-opacity="0.52"/>
          <stop offset="100%" stop-color="#06060b" stop-opacity="0.94"/>
        </linearGradient>
      </defs>
      <rect width="${W}" height="${H}" fill="url(#bg)"/>
      <circle cx="${cx1}" cy="${cy1}" r="${r1}" fill="url(#g1)"/>
      <circle cx="${cx2}" cy="${cy2}" r="${r2}" fill="url(#g2)"/>
      ${decor}
      <rect width="${W}" height="${H}" fill="url(#fade)"/>
      <circle cx="${W / 2}" cy="${portrait ? 150 : 88}" r="26" fill="rgba(12,12,18,0.52)" stroke="rgba(255,255,255,0.22)" stroke-width="1.5"/>
      <path d="M${W / 2 - 7} ${portrait ? 139 : 77}l19 11-19 11z" fill="${c1}"/>
      ${titleSvg}
      <text x="22" y="${H - 42}" fill="#d2cde0" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="12" font-weight="600">${escXml(subText.slice(0, portrait ? 32 : 56))}</text>
      <text x="22" y="${H - 20}" fill="#ff7d9c" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="12" font-weight="700">${escXml(tagsText.slice(0, portrait ? 32 : 58))}</text>
    </svg>`;

    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  function pickMatchedDemo(catalog, state, seedKey) {
    if (!catalog || !catalog.length) return null;
    const playable = catalog.filter((v) => Array.isArray(v.sources) && v.sources.length > 0);
    if (!playable.length) return null;
    const q = String(state.query || '').trim().toLowerCase().replace(/^#/, '');
    let pool = playable.slice();
    if (state.format && state.format !== 'all') {
      const byFmt = pool.filter((v) => v.orientation === state.format);
      if (byFmt.length) pool = byFmt;
    }
    if (state.category && state.category !== 'Все') {
      const byCat = pool.filter((v) => v.category === state.category);
      if (byCat.length) pool = byCat;
    }
    if (q) {
      const byQ = pool.filter((v) =>
        (v.title + ' ' + v.category + ' ' + (v.tags || []).join(' ')).toLowerCase().includes(q)
      );
      if (byQ.length) pool = byQ;
    }
    const rand = createRng(seedKey);
    return pool[Math.floor(rand() * pool.length)] || playable[0];
  }

  function hostLabel(url) {
    if (!url || url.startsWith('#')) return 'AfterDark';
    try {
      return new URL(url).hostname.replace(/^www\./, '');
    } catch {
      return 'Ссылка';
    }
  }

  function isSafeExternalUrl(url) {
    try {
      const u = new URL(url);
      return u.protocol === 'https:' || u.protocol === 'http:';
    } catch {
      return false;
    }
  }

  function buildFilterSummary(ctx) {
    const parts = [];
    if (ctx.format !== 'all') parts.push(ctx.formatLabel);
    if (ctx.quality !== 'all') parts.push(ctx.qualityLabel);
    if (ctx.length !== 'all') parts.push(ctx.lengthLabel);
    if (ctx.sort !== 'popular') parts.push(ctx.sortLabel);
    return parts.join(' · ') || 'Все фильтры';
  }

  function generateTemplateCards(source, state, catalog) {
    const ctx = buildContext(state);
    const orientation = state.format === 'portrait' ? 'portrait' : 'landscape';
    const cards = [];

    const baseSubject = ctx.cleanQuery
      || (ctx.categoryLabel !== 'Все' ? ctx.categoryLabel : 'Лучшее сегодня');

    const mainTitle = ctx.cleanQuery
      ? `${ctx.cleanQuery}${ctx.categoryLabel !== 'Все' ? ` · ${ctx.categoryLabel}` : ''}`
      : (ctx.categoryLabel !== 'Все' ? `Подборка: ${ctx.categoryLabel}` : `Топ недели · ${ctx.sortLabel}`);

    const variants = [
      {
        key: 'main',
        title: mainTitle,
        overrides: {},
        badge: ctx.cleanQuery ? 'По запросу' : 'Подборка',
      },
      {
        key: 'tag',
        title: `#${ctx.tag} — лучшее по рейтингу`,
        overrides: { query: `#${ctx.tag}`, tags: [], sort: 'rating' },
        badge: `#${ctx.tag}`,
      },
      {
        key: 'fresh',
        title: `${baseSubject} — новинки`,
        overrides: { sort: 'new' },
        badge: 'Новое',
      },
      {
        key: 'hd',
        title: `${baseSubject} в HD качестве`,
        overrides: { quality: 'hd', sort: 'popular' },
        badge: 'HD 720p+',
      },
      state.format === 'portrait'
        ? {
          key: 'wide',
          title: `${baseSubject} · широкий формат 16:9`,
          overrides: { format: 'landscape' },
          badge: '16:9',
          forceOrientation: 'landscape',
        }
        : {
          key: 'vert',
          title: `${baseSubject} · короткие 9:16`,
          overrides: { format: 'portrait', nav: 'shorts' },
          badge: '9:16 Shorts',
          forceOrientation: 'portrait',
        },
      {
        key: 'long',
        title: `${baseSubject} · полные ролики`,
        overrides: { length: 'long', sort: 'long' },
        badge: 'Длинные',
      },
    ];

    const isBuiltin = source.type === 'builtin';

    variants.forEach((v, idx) => {
      const vState = Object.assign({}, state, v.overrides);
      const vCtx = buildContext(vState);
      const url = isBuiltin
        ? buildFilterHash(vState)
        : expandTemplate(source.urlTemplate, vCtx);

      if (!isBuiltin && !isSafeExternalUrl(url)) return;

      const demo = pickMatchedDemo(catalog, vState, `${source.id}|${v.key}|${vCtx.slug}|${idx}`);
      const cardOrientation = v.forceOrientation || orientation;
      const tags = [vCtx.tag];
      if (vCtx.categoryLabel !== 'Все' && !tags.includes(vCtx.categoryLabel.toLowerCase())) {
        tags.push(vCtx.categoryLabel.toLowerCase());
      }
      if (vCtx.quality === 'hd') tags.push('hd');
      if (vCtx.format !== 'all') tags.push(vCtx.formatLabel);
      if (vCtx.length !== 'all') tags.push(vCtx.lengthLabel.toLowerCase());

      const fallbackPoster = generatePreviewDataUrl({
        title: v.title,
        category: vCtx.categoryLabel,
        filterNote: buildFilterSummary(vCtx),
        tags,
        sourceName: source.name,
        badge: v.badge,
        orientation: cardOrientation,
      });

      const templatePoster = !isBuiltin && source.previewTemplate
        ? expandTemplate(source.previewTemplate, vCtx)
        : '';

      const useRemotePoster = templatePoster && isSafeExternalUrl(templatePoster);
      const poster = useRemotePoster ? templatePoster : fallbackPoster;
      const previewVideo = isBuiltin && demo && demo.sources?.[0]?.src ? demo.sources[0].src : '';

      cards.push({
        id: `auto-${source.id}-${v.key}-${vCtx.slug}-${idx}`,
        sourceId: source.id,
        sourceName: source.name,
        sourceHost: isBuiltin ? 'AfterDark' : hostLabel(url),
        kind: isBuiltin ? 'internal' : 'external',
        title: v.title,
        url,
        poster,
        fallbackPoster,
        previewVideo,
        badge: v.badge,
        category: vCtx.categoryLabel === 'Все' ? 'Подборка' : vCtx.categoryLabel,
        tags,
        orientation: cardOrientation,
        filterNote: buildFilterSummary(vCtx),
        duration: demo ? demo.duration : 0,
      });
    });

    return cards;
  }

  /* ---------------- Загрузка внешних JSON / RSS фидов ---------------- */
  const feedCache = new Map();

  function getPath(obj, path) {
    if (!obj || !path) return undefined;
    return String(path).split('.').reduce((acc, part) => (acc != null ? acc[part] : undefined), obj);
  }

  function parseRssItems(xmlText, source, state) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlText, 'application/xml');
    if (doc.querySelector('parsererror')) return [];
    const nodes = [...doc.querySelectorAll('item, entry')].slice(0, 24);
    const orientation = state.format === 'portrait' ? 'portrait' : 'landscape';

    return nodes.map((node, idx) => {
      const text = (sel) => node.querySelector(sel)?.textContent?.trim() || '';
      const title = text('title') || `Ролик #${idx + 1}`;
      let url = text('link');
      if (!url) {
        const linkEl = node.querySelector('link[href]');
        url = linkEl ? linkEl.getAttribute('href') : '';
      }
      const enc = node.querySelector('enclosure');
      const encUrl = enc?.getAttribute('url') || '';
      const encType = enc?.getAttribute('type') || '';
      const mediaThumb = node.getElementsByTagNameNS('*', 'thumbnail')[0]?.getAttribute('url')
        || node.getElementsByTagNameNS('*', 'content')[0]?.getAttribute('url')
        || '';
      const rawTags = [...node.querySelectorAll('category')].map((c) => c.textContent.trim()).filter(Boolean);
      const videoUrl = /video|mp4|webm/i.test(encType) || /\.(mp4|webm)(\?|$)/i.test(encUrl) ? encUrl : '';
      const finalUrl = isSafeExternalUrl(url) ? url : (isSafeExternalUrl(encUrl) ? encUrl : '');
      if (!finalUrl) return null;

      const fallbackPoster = generatePreviewDataUrl({
        title,
        category: rawTags[0] || state.category || 'Фид',
        filterNote: source.name,
        tags: rawTags.slice(0, 3),
        sourceName: source.name,
        orientation,
      });

      return {
        id: `feed-${source.id}-${idx}-${toSlug(title).slice(0, 20)}`,
        sourceId: source.id,
        sourceName: source.name,
        sourceHost: hostLabel(finalUrl),
        kind: videoUrl ? 'playable' : 'external',
        title,
        url: finalUrl,
        videoUrl,
        poster: isSafeExternalUrl(mediaThumb) ? mediaThumb : fallbackPoster,
        fallbackPoster,
        previewVideo: videoUrl,
        badge: 'RSS',
        category: rawTags[0] || (state.category !== 'Все' ? state.category : 'Фид'),
        tags: rawTags.length ? rawTags.slice(0, 5) : ['фид'],
        orientation,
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

    let arr = Array.isArray(data) ? data : null;
    if (!arr && map.items) arr = getPath(data, map.items);
    if (!arr) {
      for (const candidate of ['items', 'videos', 'results', 'data', 'entries', 'list']) {
        if (Array.isArray(data?.[candidate])) { arr = data[candidate]; break; }
      }
    }
    if (!Array.isArray(arr)) return [];

    const orientation = state.format === 'portrait' ? 'portrait' : 'landscape';
    return arr.slice(0, 24).map((raw, idx) => {
      if (!raw || typeof raw !== 'object') return null;
      const title = String(getPath(raw, map.title) || raw.name || `Запись #${idx + 1}`).trim();
      const url = String(getPath(raw, map.url) || raw.link || raw.href || '').trim();
      const videoUrl = String(getPath(raw, map.video) || raw.videoUrl || raw.src || '').trim();
      const preview = String(getPath(raw, map.preview) || raw.thumbnail || raw.thumb || raw.image || '').trim();
      const category = String(getPath(raw, map.category) || (state.category !== 'Все' ? state.category : 'API')).trim();
      const rawTags = getPath(raw, map.tags);
      const tags = Array.isArray(rawTags)
        ? rawTags.map((t) => String(t).trim()).filter(Boolean)
        : typeof rawTags === 'string'
          ? rawTags.split(',').map((t) => t.trim()).filter(Boolean)
          : ['api'];
      const duration = Number(getPath(raw, map.duration)) || 0;
      const finalUrl = isSafeExternalUrl(url) ? url : (isSafeExternalUrl(videoUrl) ? videoUrl : '');
      if (!finalUrl) return null;

      const fallbackPoster = generatePreviewDataUrl({
        title, category, filterNote: source.name, tags, sourceName: source.name, orientation,
      });

      return {
        id: `feed-${source.id}-${idx}-${toSlug(title).slice(0, 20)}`,
        sourceId: source.id,
        sourceName: source.name,
        sourceHost: hostLabel(finalUrl),
        kind: isSafeExternalUrl(videoUrl) ? 'playable' : 'external',
        title,
        url: finalUrl,
        videoUrl: isSafeExternalUrl(videoUrl) ? videoUrl : '',
        poster: isSafeExternalUrl(preview) ? preview : fallbackPoster,
        fallbackPoster,
        previewVideo: isSafeExternalUrl(videoUrl) ? videoUrl : '',
        badge: 'API',
        category,
        tags: tags.slice(0, 5),
        orientation,
        filterNote: hostLabel(finalUrl),
        duration,
      };
    }).filter(Boolean);
  }

  async function fetchFeedSource(source, state, signal) {
    const ctx = buildContext(state);
    const url = expandTemplate(source.urlTemplate, ctx);
    if (!isSafeExternalUrl(url)) {
      return { source, url, items: [], error: 'Некорректный URL источника' };
    }
    const cached = feedCache.get(url);
    if (cached && Date.now() - cached.at < 60_000) {
      return { source, url, items: cached.items, error: '' };
    }
    try {
      const res = await fetch(url, { signal, headers: { Accept: 'application/json, application/rss+xml, application/xml, text/xml' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const ct = res.headers.get('content-type') || '';
      const text = await res.text();
      let items = [];
      if (ct.includes('json') || text.trim().startsWith('{') || text.trim().startsWith('[')) {
        items = parseJsonItems(JSON.parse(text), source, state);
      } else {
        items = parseRssItems(text, source, state);
      }
      feedCache.set(url, { at: Date.now(), items });
      return { source, url, items, error: '' };
    } catch (err) {
      if (err && err.name === 'AbortError') return { source, url, items: [], aborted: true };
      return {
        source,
        url,
        items: [],
        error: 'Не удалось загрузить фид (CORS или недоступен сервер). Можно открыть ссылку напрямую.',
      };
    }
  }

  function clearFeedCache() {
    feedCache.clear();
  }

  window.AfterDarkLinkGen = {
    DEFAULT_SOURCES,
    toSlug,
    parseQueryTokens,
    buildContext,
    expandTemplate,
    buildFilterHash,
    parseFilterHash,
    generatePreviewDataUrl,
    generateTemplateCards,
    fetchFeedSource,
    clearFeedCache,
    isSafeExternalUrl,
    hostLabel,
  };
})();
