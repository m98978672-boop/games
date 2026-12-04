'use strict';
/* ============================================================================
   AfterDark — видеопортал 18+ с авто-ссылками и живыми превью.
   Без сборки и внешних зависимостей: каталог (catalog.js), генератор ссылок
   и фидов (linkgen.js), личная библиотека и источники — в localStorage.
   ========================================================================== */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const LinkGen = window.AfterDarkLinkGen;

const ls = {
  get(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* переполнено — не падаем */ }
  },
};

/* ---------------- состояние ---------------- */
function loadSources() {
  const saved = ls.get('ad-sources', null);
  if (Array.isArray(saved) && saved.length) {
    if (!saved.some((s) => s && s.id === 'builtin-smart') && LinkGen) {
      return [...LinkGen.DEFAULT_SOURCES, ...saved];
    }
    return saved;
  }
  return LinkGen ? LinkGen.DEFAULT_SOURCES.map((s) => Object.assign({}, s)) : [];
}

const store = {
  favs: new Set(ls.get('ad-favs', [])),
  likes: new Set(ls.get('ad-likes', [])),
  later: new Set(ls.get('ad-later', [])),
  progress: ls.get('ad-progress', {}), // id -> { t, at }
  settings: Object.assign({ volume: 0.8, muted: false, speed: 1, quality: '', autoplay: true, theater: false }, ls.get('ad-settings', {})),
  custom: ls.get('ad-custom', []).filter((v) => {
    if (!v) return false;
    if (v.sources && v.sources.length) return !String(v.sources[0].src).startsWith('blob:');
    return Boolean(v.externalUrl);
  }),
  sources: loadSources(),
};
const persist = {
  favs: () => ls.set('ad-favs', [...store.favs]),
  likes: () => ls.set('ad-likes', [...store.likes]),
  later: () => ls.set('ad-later', [...store.later]),
  progress: () => ls.set('ad-progress', store.progress),
  settings: () => ls.set('ad-settings', store.settings),
  custom: () => ls.set('ad-custom', store.custom),
  sources: () => ls.set('ad-sources', store.sources),
};

const FALLBACK_POSTER = 'data:image/svg+xml,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="270"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2a1230"/><stop offset="1" stop-color="#12121f"/></linearGradient></defs><rect width="480" height="270" fill="url(#g)"/><path d="M225 105l60 30-60 30z" fill="#ff3366"/></svg>');

const videosById = new Map();
function rebuildIndex() {
  videosById.clear();
  for (const v of [...(window.AFTERDARK_CATALOG || []), ...store.custom]) {
    if (!v.poster) v.poster = FALLBACK_POSTER;
    videosById.set(v.id, v);
  }
}
rebuildIndex();
const allVideos = () => [...videosById.values()];
const playableVideos = () => allVideos().filter((v) => Array.isArray(v.sources) && v.sources.length > 0);
const isCustom = (id) => store.custom.some((v) => v.id === id);

/* ---------------- форматирование ---------------- */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function fmtTime(sec) {
  sec = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  const mm = h ? String(m).padStart(2, '0') : String(m);
  return (h ? h + ':' : '') + mm + ':' + String(s).padStart(2, '0');
}
function fmtNum(n) {
  n = Number(n) || 0;
  if (n >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, '').replace('.', ',') + ' млн';
  if (n >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, '').replace('.', ',') + ' тыс.';
  return String(n);
}
const plural = (n, forms) => forms[n % 10 === 1 && n % 100 !== 11 ? 0 : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 1 : 2)];
function fmtAgo(days) {
  days = Math.floor(days || 0);
  if (days <= 0) return 'сегодня';
  if (days === 1) return 'вчера';
  if (days < 30) return `${days} ${plural(days, ['день', 'дня', 'дней'])} назад`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} ${plural(months, ['месяц', 'месяца', 'месяцев'])} назад`;
  const years = Math.floor(months / 12);
  return `${years} ${plural(years, ['год', 'года', 'лет'])} назад`;
}
function isHD(v) {
  return (v.sources || []).some((s) => /720|1080|1440|2160|4k/i.test(String(s.label || '')));
}

/* ---------------- элементы ---------------- */
const el = {
  agegate: $('#agegate'), app: $('#app'),
  sidebar: $('#sidebar'), sidebarBackdrop: $('#sidebar-backdrop'), menuToggle: $('#menu-toggle'),
  sideCats: $('#side-cats'), sourcesCount: $('#sources-count'),
  hero: $('#hero'), heroPoster: $('#hero-poster'), heroVideo: $('#hero-video'),
  heroCat: $('#hero-cat'), heroMeta: $('#hero-meta'), heroTitle: $('#hero-title'),
  heroDesc: $('#hero-desc'), heroTags: $('#hero-tags'), heroPlay: $('#hero-play'), heroLater: $('#hero-later'),
  catalogTitle: $('#catalog-title'), catalogWrap: $('#catalog-wrap'),
  grid: $('#grid'), empty: $('#empty'), emptyTitle: $('#empty-title'), emptyText: $('#empty-text'),
  compactEmpty: $('#compact-empty'), resultLine: $('#result-line'),
  chips: $('#chips'), tagChips: $('#tag-chips'),
  activePills: $('#active-pills'), resetInline: $('#reset-filters-inline'),
  copySelectionLink: $('#copy-selection-link'),
  viewTabs: $$('#view-tabs [data-mode]'),
  autolinksSection: $('#autolinks-section'), autolinksSub: $('#autolinks-sub'),
  autolinksGrid: $('#autolinks-grid'), feedNotices: $('#feed-notices'),
  search: $('#search'), searchClear: $('#search-clear'), searchSuggest: $('#search-suggest'),
  navBtns: $$('[data-nav]'), favCount: $('#fav-count'), laterCount: $('#later-count'), histCount: $('#hist-count'),
  continueShelf: $('#continue-shelf'), continueRail: $('#continue-rail'),
  viewHome: $('#view-home'), viewWatch: $('#view-watch'),
  watchLayout: $('#watch-layout'), btnTheater: $('#btn-theater'),
  player: $('#player'), video: $('#video'), bigplay: $('#bigplay'), flash: $('#flash'), spinner: $('#spinner'),
  seek: $('#seek'), seekPlayed: $('#seek-played'), seekBuffered: $('#seek-buffered'), seekDot: $('#seek-dot'),
  seekPreview: $('#seek-preview'), seekPreviewImg: $('#seek-preview-img'), seekPreviewTime: $('#seek-preview-time'),
  btnPlay: $('#btn-play'), btnNext: $('#btn-next'), btnMute: $('#btn-mute'), volume: $('#volume'), time: $('#time'),
  btnQuality: $('#btn-quality'), menuQuality: $('#menu-quality'),
  btnSpeed: $('#btn-speed'), menuSpeed: $('#menu-speed'),
  btnPip: $('#btn-pip'), btnFs: $('#btn-fs'), autoplay: $('#autoplay'),
  watchTitle: $('#watch-title'), watchViews: $('#watch-views'), watchAge: $('#watch-age'),
  watchRating: $('#watch-rating'), watchDesc: $('#watch-desc'), watchTags: $('#watch-tags'),
  actLike: $('#act-like'), likeCount: $('#like-count'), actFav: $('#act-fav'), actLater: $('#act-later'),
  actShare: $('#act-share'), actShareTime: $('#act-share-time'), actRemove: $('#act-remove'),
  sideList: $('#side-list'), watchAutolinks: $('#watch-autolinks'), toast: $('#toast'),
};

/* ---------------- тосты и буфер обмена ---------------- */
let toastTimer = 0;
function toast(text) {
  el.toast.textContent = text;
  el.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.toast.hidden = true; }, 2600);
}
async function copyText(text, okMsg = 'Ссылка скопирована') {
  try {
    await navigator.clipboard.writeText(text);
    toast(okMsg);
  } catch {
    toast(text);
  }
}

/* ---------------- состояние каталога ---------------- */
const state = {
  nav: 'home',       // home | trending | shorts | links | favorites | later | history
  mode: 'all',       // all | videos | links
  category: 'Все',
  query: '',
  tags: [],
  format: 'all',
  length: 'all',
  quality: 'all',
  sort: 'popular',
};
const autoItemsById = new Map();
let heroIdx = 0;

function hasActiveFilters() {
  return state.category !== 'Все'
    || Boolean(state.query.trim())
    || state.tags.length > 0
    || state.format !== 'all'
    || state.length !== 'all'
    || state.quality !== 'all';
}

function categories() {
  return ['Все', ...new Set(allVideos().map((v) => v.category))];
}

function popularTags() {
  const counts = new Map();
  for (const v of allVideos()) {
    for (const t of (v.tags || [])) {
      const key = String(t).trim().toLowerCase();
      if (key) counts.set(key, (counts.get(key) || 0) + 1);
    }
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t).slice(0, 14);
}

/* ---------------- боковая панель ---------------- */
function closeMobileSidebar() {
  document.body.classList.remove('sidebar-open');
  el.sidebarBackdrop.hidden = true;
  el.menuToggle.setAttribute('aria-expanded', 'false');
}
el.menuToggle.addEventListener('click', () => {
  if (matchMedia('(max-width: 1080px)').matches) {
    const open = !document.body.classList.contains('sidebar-open');
    document.body.classList.toggle('sidebar-open', open);
    el.sidebarBackdrop.hidden = !open;
    el.menuToggle.setAttribute('aria-expanded', String(open));
  } else {
    document.body.classList.toggle('sidebar-collapsed');
  }
});
el.sidebarBackdrop.addEventListener('click', closeMobileSidebar);

function renderSideCategories() {
  if (!el.sideCats) return;
  const counts = new Map();
  for (const v of allVideos()) counts.set(v.category, (counts.get(v.category) || 0) + 1);
  el.sideCats.innerHTML = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([cat, cnt]) => `
      <button type="button" class="side-cat-btn${state.category === cat ? ' is-active' : ''}" data-sidecat="${esc(cat)}">
        <span>${esc(cat)}</span>
        <span class="side-cat-cnt">${cnt}</span>
      </button>`).join('');
}

el.sideCats?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-sidecat]');
  if (!btn) return;
  state.category = btn.dataset.sidecat;
  if (state.nav !== 'home' && state.nav !== 'links') setNav('home', false);
  if (!el.viewWatch.hidden) location.hash = LinkGen ? LinkGen.buildFilterHash(state) : '#/';
  else renderHome();
  closeMobileSidebar();
});

/* ---------------- Hero Spotlight ---------------- */
function featuredList() {
  const list = playableVideos().filter((v) => v.orientation !== 'portrait').sort((a, b) => b.rating - a.rating || b.views - a.views);
  return list.length ? list : playableVideos();
}
function renderHero() {
  const showHero = state.nav === 'home' && state.mode !== 'links' && !hasActiveFilters();
  el.hero.hidden = !showHero;
  if (!showHero) {
    el.heroVideo.pause();
    el.hero.classList.remove('is-preview');
    return;
  }
  const list = featuredList();
  if (!list.length) { el.hero.hidden = true; return; }
  const v = list[heroIdx % list.length];
  el.hero.dataset.heroId = v.id;
  el.heroPoster.src = v.poster;
  el.heroVideo.dataset.src = v.sources[0]?.src || '';
  if (el.heroVideo.src && !el.heroVideo.src.endsWith(el.heroVideo.dataset.src)) {
    el.heroVideo.pause();
    el.heroVideo.removeAttribute('src');
    el.hero.classList.remove('is-preview');
  }
  el.heroCat.textContent = v.category;
  el.heroMeta.textContent = `${fmtNum(v.views)} просмотров • ★ ${Number(v.rating || 0).toFixed(1)} • ${fmtTime(v.duration)}`;
  el.heroTitle.textContent = v.title;
  el.heroDesc.textContent = v.description || '';
  el.heroTags.innerHTML = (v.tags || []).slice(0, 4).map((t) =>
    `<button type="button" class="tag" data-herotag="${esc(t)}">#${esc(t)}</button>`).join('');
  el.heroPlay.href = `#/watch/${encodeURIComponent(v.id)}`;
  const inLater = store.later.has(v.id);
  el.heroLater.textContent = inLater ? '◷ В списке «Позже»' : '◷ Смотреть позже';
  el.heroLater.setAttribute('aria-pressed', String(inLater));
}

let heroTimer = 0;
el.hero.addEventListener('mouseenter', () => {
  clearTimeout(heroTimer);
  heroTimer = setTimeout(() => {
    const src = el.heroVideo.dataset.src;
    if (!src) return;
    if (!el.heroVideo.src) el.heroVideo.src = src;
    el.hero.classList.add('is-preview');
    el.heroVideo.play().catch(() => el.hero.classList.remove('is-preview'));
  }, 420);
});
el.hero.addEventListener('mouseleave', () => {
  clearTimeout(heroTimer);
  el.hero.classList.remove('is-preview');
  el.heroVideo.pause();
});
$('#hero-next')?.addEventListener('click', () => { heroIdx++; renderHero(); });
el.heroLater?.addEventListener('click', () => {
  const id = el.hero.dataset.heroId;
  if (!id) return;
  toggleIn(store.later, id, persist.later, 'Отложено на потом', 'Убрано из списка «Позже»');
  renderHome();
});
el.heroTags?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-herotag]');
  if (!btn) return;
  toggleTagFilter(btn.dataset.herotag);
});

/* ---------------- фильтрация ---------------- */
function toggleTagFilter(tag) {
  const clean = String(tag || '').trim().toLowerCase().replace(/^#/, '');
  if (!clean) return;
  const idx = state.tags.indexOf(clean);
  if (idx >= 0) state.tags.splice(idx, 1);
  else state.tags.push(clean);
  renderGrid();
}

function renderChips() {
  el.chips.innerHTML = categories().map((c) =>
    `<button type="button" class="chip${c === state.category ? ' is-active' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('');
}

function renderTagChips() {
  if (!el.tagChips) return;
  const activeSet = new Set(state.tags);
  el.tagChips.innerHTML = popularTags().map((t) =>
    `<button type="button" class="tag-chip${activeSet.has(t) ? ' is-active' : ''}" data-qtag="${esc(t)}">#${esc(t)}</button>`
  ).join('');
}

function renderActivePills() {
  const pills = [];
  if (state.category !== 'Все') pills.push({ type: 'cat', label: `Категория: ${state.category}` });
  if (state.query.trim()) pills.push({ type: 'query', label: `Поиск: «${state.query.trim()}»` });
  for (const t of state.tags) pills.push({ type: 'tag', val: t, label: `#${t}` });
  if (state.format !== 'all') pills.push({ type: 'format', label: state.format === 'portrait' ? 'Формат 9:16' : 'Формат 16:9' });
  if (state.quality !== 'all') pills.push({ type: 'quality', label: 'HD 720p+' });
  if (state.length !== 'all') {
    const lbl = { short: 'Короткие', mid: 'Средние', long: 'Длинные' }[state.length];
    pills.push({ type: 'length', label: lbl });
  }
  el.activePills.innerHTML = pills.map((p) =>
    `<span class="active-pill">${esc(p.label)}<button type="button" data-clear-pill="${esc(p.type)}" data-val="${esc(p.val || '')}" aria-label="Убрать фильтр">×</button></span>`
  ).join('');
  el.resetInline.hidden = pills.length === 0;
}

el.activePills?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-clear-pill]');
  if (!btn) return;
  const { clearPill, val } = btn.dataset;
  if (clearPill === 'cat') state.category = 'Все';
  if (clearPill === 'query') { state.query = ''; el.search.value = ''; el.searchClear.hidden = true; }
  if (clearPill === 'tag') state.tags = state.tags.filter((t) => t !== val);
  if (clearPill === 'format') { state.format = 'all'; $('#filter-format').value = 'all'; }
  if (clearPill === 'quality') { state.quality = 'all'; $('#filter-quality').value = 'all'; }
  if (clearPill === 'length') { state.length = 'all'; $('#filter-length').value = 'all'; }
  renderGrid();
});

function filtered() {
  let list = allVideos();
  if (state.nav === 'favorites') list = list.filter((v) => store.favs.has(v.id));
  if (state.nav === 'later') list = list.filter((v) => store.later.has(v.id));
  if (state.nav === 'history') list = list.filter((v) => Boolean(store.progress[v.id]));
  if (state.nav === 'shorts') list = list.filter((v) => v.orientation === 'portrait');

  if (state.category !== 'Все') list = list.filter((v) => v.category === state.category);
  if (state.format !== 'all') list = list.filter((v) => v.orientation === state.format);
  if (state.quality === 'hd') list = list.filter((v) => isHD(v));
  if (state.length === 'short') list = list.filter((v) => v.duration > 0 && v.duration <= 15);
  if (state.length === 'mid') list = list.filter((v) => v.duration > 15 && v.duration <= 60);
  if (state.length === 'long') list = list.filter((v) => v.duration > 60);

  const tokens = LinkGen
    ? LinkGen.parseQueryTokens(state.query, state.tags)
    : { words: state.query.trim() ? [state.query.trim().toLowerCase()] : [], tags: state.tags };

  if (tokens.words.length || tokens.tags.length) {
    list = list.filter((v) => {
      const hay = `${v.title} ${v.category} ${(v.tags || []).join(' ')} ${v.description || ''}`.toLowerCase();
      const tagHay = (v.tags || []).map((t) => String(t).toLowerCase());
      const wordsOk = tokens.words.every((w) => hay.includes(w));
      const tagsOk = tokens.tags.every((t) => tagHay.some((vt) => vt.includes(t)) || hay.includes(t));
      return wordsOk && tagsOk;
    });
  }

  if (state.nav === 'history') {
    return list.sort((a, b) => (store.progress[b.id]?.at || 0) - (store.progress[a.id]?.at || 0));
  }
  const sortKey = state.nav === 'trending' && state.sort === 'popular' ? 'rating' : state.sort;
  const by = {
    popular: (a, b) => b.views - a.views,
    new: (a, b) => a.addedDaysAgo - b.addedDaysAgo,
    rating: (a, b) => (b.rating - a.rating) || (b.views - a.views),
    long: (a, b) => b.duration - a.duration,
    short: (a, b) => a.duration - b.duration,
    az: (a, b) => a.title.localeCompare(b.title, 'ru'),
  }[sortKey];
  return list.sort(by);
}

/* ---------------- живые подсказки поиска ---------------- */
function renderSuggest() {
  const q = el.search.value.trim();
  const clean = q.toLowerCase().replace(/^#/, '');
  if (!clean) {
    el.searchSuggest.hidden = true;
    el.search.setAttribute('aria-expanded', 'false');
    return;
  }
  const items = [];
  for (const cat of categories()) {
    if (cat !== 'Все' && cat.toLowerCase().includes(clean)) {
      items.push({ kind: 'Категория', label: cat, action: 'cat', val: cat });
    }
  }
  for (const t of popularTags()) {
    if (t.includes(clean)) items.push({ kind: 'Тег', label: `#${t}`, action: 'tag', val: t });
  }
  for (const v of allVideos()) {
    if (v.title.toLowerCase().includes(clean)) {
      items.push({ kind: 'Видео', label: v.title, action: 'watch', val: v.id });
    }
    if (items.length >= 7) break;
  }
  items.push({
    kind: 'Авто-ссылки',
    label: `Собрать ссылки и превью по «${q}»`,
    action: 'autolink',
    val: q,
    isAction: true,
  });

  el.searchSuggest.innerHTML = items.map((it) => `
    <button type="button" class="suggest-item${it.isAction ? ' is-action' : ''}" role="option"
            data-sug-act="${esc(it.action)}" data-sug-val="${esc(it.val)}">
      <span>${esc(it.label)}</span>
      <span class="suggest-kind">${esc(it.kind)}</span>
    </button>
  `).join('');
  el.searchSuggest.hidden = false;
  el.search.setAttribute('aria-expanded', 'true');
}

el.searchSuggest?.addEventListener('mousedown', (e) => {
  const btn = e.target.closest('[data-sug-act]');
  if (!btn) return;
  e.preventDefault();
  const { sugAct, sugVal } = btn.dataset;
  el.searchSuggest.hidden = true;
  if (sugAct === 'cat') {
    state.category = sugVal;
    state.query = ''; el.search.value = ''; el.searchClear.hidden = true;
    renderGrid();
  } else if (sugAct === 'tag') {
    state.query = ''; el.search.value = ''; el.searchClear.hidden = true;
    if (!state.tags.includes(sugVal)) state.tags.push(sugVal);
    renderGrid();
  } else if (sugAct === 'watch') {
    location.hash = '#/watch/' + encodeURIComponent(sugVal);
  } else if (sugAct === 'autolink') {
    state.query = sugVal;
    renderGrid();
    el.autolinksSection?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
});
document.addEventListener('click', (e) => {
  if (!e.target.closest('.search')) {
    el.searchSuggest.hidden = true;
    el.search.setAttribute('aria-expanded', 'false');
  }
});

/* ---------------- карточки ---------------- */
function progressOf(v) {
  const p = store.progress[v.id];
  if (!p || !v.duration) return 0;
  const ratio = p.t / v.duration;
  return ratio > 0.02 && ratio < 0.97 ? ratio : 0;
}
function qualityBadge(v) {
  const labels = (v.sources || []).map((s) => s.label);
  return labels.includes('720p') || labels.includes('1080p') || labels.includes('2160p')
    ? labels[labels.length - 1] : '';
}
function cardHTML(v, inRail = false) {
  const ratio = progressOf(v);
  const q = qualityBadge(v);
  const hasVideo = Array.isArray(v.sources) && v.sources.length > 0 && v.sources[0].src;
  const isExternal = !hasVideo && Boolean(v.externalUrl);
  const href = isExternal ? v.externalUrl : `#/watch/${encodeURIComponent(v.id)}`;
  const extAttrs = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
  const host = isExternal && LinkGen ? LinkGen.hostLabel(v.externalUrl) : '';

  return `<article class="card${v.orientation === 'portrait' ? ' is-portrait' : ''}" data-card="${esc(v.id)}">
    <a class="card-link" href="${esc(href)}"${extAttrs} aria-label="${esc(v.title)}">
      <div class="thumb">
        <img src="${esc(v.poster)}" alt="" loading="lazy" decoding="async" width="480" height="270">
        ${hasVideo ? `<video muted loop playsinline preload="none" data-src="${esc(v.sources[0].src)}" aria-hidden="true"></video>` : ''}
        ${q ? `<span class="badge-q">${esc(q)}</span>` : ''}
        ${isExternal ? `<span class="badge-ext">↗ ${esc(host)}</span>` : ''}
        ${v.orientation === 'portrait' ? '<span class="badge-vert">9:16</span>' : ''}
        ${v.duration ? `<span class="badge-dur">${fmtTime(v.duration)}</span>` : ''}
        ${ratio ? `<span class="card-progress"><i style="width:${(ratio * 100).toFixed(1)}%"></i></span>` : ''}
      </div>
      <div class="card-body">
        <div class="card-title">${esc(v.title)}</div>
        ${isExternal ? `<span class="card-url-pill" title="${esc(v.externalUrl)}">${esc(v.externalUrl)}</span>` : ''}
        <div class="card-meta"><span>${fmtNum(v.views)} просм.</span><span>•</span><span>${fmtAgo(v.addedDaysAgo)}</span><span>•</span><span>★ ${Number(v.rating || 0).toFixed(1)}</span>${ratio ? '<span>•</span><span>ост. ' + fmtTime(v.duration - (store.progress[v.id]?.t || 0)) + '</span>' : ''}</div>
      </div>
    </a>
    <div class="card-actions">
      <button type="button" class="mini-btn" data-action="fav" data-id="${esc(v.id)}" aria-pressed="${store.favs.has(v.id)}">${store.favs.has(v.id) ? '★ В избранном' : '★ Избранное'}</button>
      <button type="button" class="mini-btn" data-action="later" data-id="${esc(v.id)}" aria-pressed="${store.later.has(v.id)}">${store.later.has(v.id) ? '◷ В списке' : '◷ Позже'}</button>
      ${isExternal ? `<button type="button" class="mini-btn" data-action="del-custom" data-id="${esc(v.id)}" title="Удалить">🗑</button>` : ''}
      ${inRail ? `<button type="button" class="mini-btn" data-action="drop" data-id="${esc(v.id)}">✕ Убрать</button>` : ''}
    </div>
  </article>`;
}

/* ---------------- авто-ссылки с превью ---------------- */
function absoluteUrlFor(href) {
  if (!href) return location.href;
  if (href.startsWith('#')) return location.href.split('#')[0] + href;
  return href;
}

function autoCardHTML(item) {
  const isExt = item.kind === 'external';
  const href = item.kind === 'playable' ? `#/autowatch/${encodeURIComponent(item.id)}` : item.url;
  const extAttrs = isExt ? ' target="_blank" rel="noopener noreferrer"' : '';
  const displayUrl = item.url.startsWith('#') ? absoluteUrlFor(item.url) : item.url;
  const tagsHtml = (item.tags || []).slice(0, 3).map((t) => `#${esc(t)}`).join(' ');

  return `<article class="card${item.orientation === 'portrait' ? ' is-portrait' : ''}" data-card="${esc(item.id)}" data-autocard="${esc(item.id)}">
    <a class="card-link" href="${esc(href)}"${extAttrs} aria-label="${esc(item.title)}">
      <div class="thumb">
        <img src="${esc(item.poster)}" data-fallback="${esc(item.fallbackPoster)}" alt="" loading="lazy" decoding="async" width="480" height="270">
        ${item.previewVideo ? `<video muted loop playsinline preload="none" data-src="${esc(item.previewVideo)}" aria-hidden="true"></video>` : ''}
        <span class="badge-auto">${esc(item.badge || item.sourceName)}</span>
        ${isExt ? `<span class="badge-ext">↗ ${esc(item.sourceHost)}</span>` : ''}
        ${item.orientation === 'portrait' ? '<span class="badge-vert">9:16</span>' : ''}
        ${item.duration ? `<span class="badge-dur">${fmtTime(item.duration)}</span>` : ''}
      </div>
      <div class="card-body">
        <div class="card-title">${esc(item.title)}</div>
        <span class="card-url-pill" title="${esc(displayUrl)}">${esc(displayUrl)}</span>
        <div class="card-meta"><span>${esc(item.sourceName)}</span><span>•</span><span>${esc(item.filterNote)}</span>${tagsHtml ? `<span>•</span><span>${tagsHtml}</span>` : ''}</div>
      </div>
    </a>
    <div class="card-actions">
      <button type="button" class="mini-btn" data-action="copy-auto" data-id="${esc(item.id)}">⧉ Ссылка</button>
      <button type="button" class="mini-btn" data-action="save-auto" data-id="${esc(item.id)}">＋ В каталог</button>
    </div>
  </article>`;
}

let feedAbort = null;
function bindPreviewFallbacks(root) {
  $$('img[data-fallback]', root).forEach((img) => {
    img.addEventListener('error', () => {
      const fb = img.dataset.fallback;
      if (fb && img.src !== fb) img.src = fb;
    }, { once: true });
  });
}

function syncUrlHash(syncHash = false) {
  if (!LinkGen || !syncHash) return;
  if (el.viewWatch.hidden && !location.hash.startsWith('#/watch/')) {
    try { history.replaceState(null, '', LinkGen.buildFilterHash(state)); } catch { /* file:// */ }
  }
}

async function renderAutoLinks() {
  if (!LinkGen || !el.autolinksGrid) return;
  const showAuto = state.mode !== 'videos' && !['favorites', 'later', 'history'].includes(state.nav);
  el.autolinksSection.hidden = !showAuto;
  if (!showAuto) return;

  const isPrimary = state.nav === 'links' || state.mode === 'links';
  el.autolinksSection.classList.toggle('is-primary', isPrimary);

  const enabled = store.sources.filter((s) => s && s.enabled);
  const ctx = LinkGen.buildContext(state);

  const subParts = [];
  if (ctx.categoryLabel !== 'Все') subParts.push(`категория «${ctx.categoryLabel}»`);
  if (ctx.rawQuery) subParts.push(`запрос «${ctx.rawQuery}»`);
  if (ctx.format !== 'all') subParts.push(ctx.formatLabel);
  if (ctx.quality !== 'all') subParts.push(ctx.qualityLabel);
  if (ctx.length !== 'all') subParts.push(ctx.lengthLabel.toLowerCase());
  subParts.push(`сортировка: ${ctx.sortLabel.toLowerCase()}`);
  el.autolinksSub.textContent = `${subParts.join(' · ')} · источников: ${enabled.length}`;

  autoItemsById.clear();
  const syncCards = [];
  const feedSources = [];

  for (const src of enabled) {
    if (src.type === 'feed') feedSources.push(src);
    else syncCards.push(...LinkGen.generateTemplateCards(src, state, allVideos()));
  }

  for (const item of syncCards) autoItemsById.set(item.id, item);

  el.autolinksGrid.innerHTML = syncCards.length
    ? syncCards.map((item) => autoCardHTML(item)).join('')
    : '<p class="modal-note">Все источники отключены. Включите или добавьте источник через «⚙ Источники».</p>';
  bindPreviewFallbacks(el.autolinksGrid);

  if (feedAbort) feedAbort.abort();
  el.feedNotices.innerHTML = '';
  el.feedNotices.hidden = true;
  if (!feedSources.length) return;

  feedAbort = new AbortController();
  const { signal } = feedAbort;
  const results = await Promise.all(feedSources.map((src) => LinkGen.fetchFeedSource(src, state, signal)));
  if (signal.aborted) return;

  const extraCards = [];
  const notices = [];
  for (const res of results) {
    if (res.aborted) continue;
    if (res.error) {
      notices.push(`<div class="feed-notice"><span><b>${esc(res.source.name)}:</b> ${esc(res.error)}</span><a href="${esc(res.url)}" target="_blank" rel="noopener noreferrer">Открыть URL ↗</a></div>`);
    } else if (res.items.length) {
      extraCards.push(...res.items);
    } else {
      notices.push(`<div class="feed-notice"><span><b>${esc(res.source.name)}:</b> записей по запросу нет.</span><a href="${esc(res.url)}" target="_blank" rel="noopener noreferrer">Проверить ↗</a></div>`);
    }
  }
  if (notices.length) {
    el.feedNotices.innerHTML = notices.join('');
    el.feedNotices.hidden = false;
  }
  if (extraCards.length) {
    for (const item of extraCards) autoItemsById.set(item.id, item);
    el.autolinksGrid.insertAdjacentHTML('beforeend', extraCards.map((item) => autoCardHTML(item)).join(''));
    bindPreviewFallbacks(el.autolinksGrid);
  }
}

/* ---------------- рендер главной ---------------- */
const NAV_TITLES = {
  home: 'Каталог видео',
  trending: 'В тренде',
  shorts: 'Короткие 9:16',
  links: 'Авто-ссылки с превью',
  favorites: 'Избранное',
  later: 'Смотреть позже',
  history: 'История просмотра',
};

function renderGrid(syncHash = true) {
  el.catalogTitle.textContent = NAV_TITLES[state.nav] || 'Каталог видео';
  const showCatalog = state.nav !== 'links' && state.mode !== 'links';
  el.catalogWrap.hidden = !showCatalog;
  el.grid.classList.toggle('is-shorts', state.nav === 'shorts');

  const list = filtered();
  if (showCatalog) {
    el.grid.innerHTML = list.map((v) => cardHTML(v)).join('');
    const willShowAutoBelow = state.mode !== 'videos' && !['favorites', 'later', 'history'].includes(state.nav);
    el.compactEmpty.hidden = !(list.length === 0 && willShowAutoBelow);
    el.empty.hidden = !(list.length === 0 && !willShowAutoBelow);
    if (list.length === 0 && !willShowAutoBelow) {
      const emptyMsgs = {
        favorites: ['В избранном пусто', 'Нажмите «★ Избранное» на любой карточке, чтобы сохранить её сюда.'],
        later: ['Список «Позже» пуст', 'Откладывайте ролики кнопкой «◷ Позже», чтобы посмотреть их потом.'],
        history: ['История пока пуста', 'Откройте любой ролик — здесь сохранится позиция просмотра.'],
      }[state.nav] || ['Ничего не нашлось', 'Попробуйте другой запрос или сбросьте фильтры.'];
      el.emptyTitle.textContent = emptyMsgs[0];
      el.emptyText.textContent = emptyMsgs[1];
    }
  } else {
    el.grid.innerHTML = '';
    el.compactEmpty.hidden = true;
    el.empty.hidden = true;
  }

  const navName = {
    home: 'в каталоге', trending: 'в тренде', shorts: 'в формате 9:16',
    favorites: 'в избранном', later: 'в списке «Позже»', history: 'в истории',
  }[state.nav] || '';
  el.resultLine.textContent = showCatalog
    ? (list.length
      ? `${list.length} ${plural(list.length, ['ролик', 'ролика', 'роликов'])} ${navName}${state.query ? ` · «${state.query}»` : ''}`
      : 'Локальных совпадений нет')
    : 'Автоматическая генерация ссылок и превью по вашим фильтрам';

  renderHero();
  renderChips();
  renderTagChips();
  renderActivePills();
  renderSideCategories();
  updateNavBadges();
  syncUrlHash(syncHash);
  renderAutoLinks();
}

function renderContinue() {
  const items = allVideos()
    .filter((v) => progressOf(v) > 0)
    .sort((a, b) => (store.progress[b.id]?.at || 0) - (store.progress[a.id]?.at || 0))
    .slice(0, 12);
  el.continueShelf.hidden = items.length === 0 || state.nav !== 'home' || hasActiveFilters();
  el.continueRail.innerHTML = items.map((v) => cardHTML(v, true)).join('');
}

function renderHome(syncHash = true) {
  renderGrid(syncHash);
  renderContinue();
}

function updateNavBadges() {
  el.favCount.hidden = store.favs.size === 0;
  el.favCount.textContent = store.favs.size;
  el.laterCount.hidden = store.later.size === 0;
  el.laterCount.textContent = store.later.size;
  const histLen = Object.keys(store.progress).length;
  el.histCount.hidden = histLen === 0;
  el.histCount.textContent = histLen;
  if (el.sourcesCount) {
    const activeSrc = store.sources.filter((s) => s && s.enabled).length;
    el.sourcesCount.textContent = activeSrc;
  }
}

function toggleIn(set, id, persistFn, onText, offText) {
  const on = !set.has(id);
  if (on) set.add(id); else set.delete(id);
  persistFn();
  toast(on ? onText : offText);
  return on;
}

/* Делегирование кнопок на карточках */
document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const { action, id } = btn.dataset;
  if (action === 'fav') toggleIn(store.favs, id, persist.favs, 'Добавлено в избранное', 'Убрано из избранного');
  if (action === 'later') toggleIn(store.later, id, persist.later, 'Отложено на потом', 'Убрано из списка «Позже»');
  if (action === 'drop') { delete store.progress[id]; persist.progress(); }
  if (action === 'del-custom') {
    store.custom = store.custom.filter((v) => v.id !== id);
    store.favs.delete(id); store.later.delete(id); store.likes.delete(id);
    persist.custom(); persist.favs(); persist.later(); persist.likes();
    rebuildIndex();
    toast('Ссылка удалена из каталога');
  }
  if (action === 'copy-auto') {
    const item = autoItemsById.get(id);
    if (item) copyText(absoluteUrlFor(item.url), 'Сгенерированная ссылка скопирована');
    return;
  }
  if (action === 'save-auto') {
    const item = autoItemsById.get(id);
    if (!item) return;
    const savedUrl = item.kind === 'external' ? item.url : absoluteUrlFor(item.url);
    const hasDirectVideo = Boolean(item.videoUrl);
    const record = {
      id: 'link-' + Date.now().toString(36),
      title: item.title,
      category: item.category || 'Моё',
      tags: item.tags && item.tags.length ? item.tags : ['ссылка'],
      duration: item.duration || 0,
      orientation: item.orientation || 'landscape',
      poster: item.poster || item.fallbackPoster || FALLBACK_POSTER,
      sources: hasDirectVideo ? [{ label: 'Авто', src: item.videoUrl }] : [],
      externalUrl: hasDirectVideo ? '' : savedUrl,
      views: 0, likes: 0, rating: 0, addedDaysAgo: 0,
      description: `Сохранено из источника «${item.sourceName}».`,
    };
    store.custom.push(record);
    persist.custom();
    rebuildIndex();
    toast('Карточка с ссылкой и превью сохранена в каталог');
  }
  if (current && (id === current.id)) syncWatchActions();
  renderHome();
  if (current) renderSide();
});

/* Живое превью при наведении */
if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
  let timer = 0, activeCard = null;
  const stop = (card) => {
    if (!card) return;
    const vidEl = card.querySelector('video');
    card.querySelector('.thumb')?.classList.remove('is-preview');
    if (vidEl) vidEl.pause();
  };
  document.addEventListener('mouseover', (e) => {
    const card = e.target.closest('[data-card]');
    if (card === activeCard) return;
    stop(activeCard);
    activeCard = card;
    clearTimeout(timer);
    if (!card) return;
    timer = setTimeout(() => {
      const vidEl = card.querySelector('video');
      if (!vidEl || activeCard !== card) return;
      if (!vidEl.src && vidEl.dataset.src) vidEl.src = vidEl.dataset.src;
      card.querySelector('.thumb')?.classList.add('is-preview');
      vidEl.play().catch(() => card.querySelector('.thumb')?.classList.remove('is-preview'));
    }, 320);
  });
}

/* ---------------- навигация и фильтры ---------------- */
function setNav(nav, doRender = true) {
  state.nav = nav;
  if (nav === 'links') setViewMode('links', false);
  else if (state.mode === 'links') setViewMode('all', false);
  el.navBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.nav === nav));
  if (doRender) {
    if (!el.viewWatch.hidden) location.hash = LinkGen ? LinkGen.buildFilterHash(state) : '#/';
    else renderHome();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  closeMobileSidebar();
}
function setViewMode(mode, doRender = true) {
  state.mode = mode;
  el.viewTabs.forEach((t) => {
    const on = t.dataset.mode === mode;
    t.classList.toggle('is-active', on);
    t.setAttribute('aria-selected', String(on));
  });
  if (doRender) renderGrid();
}

el.navBtns.forEach((btn) => btn.addEventListener('click', () => setNav(btn.dataset.nav)));
el.viewTabs.forEach((tab) => tab.addEventListener('click', () => {
  if (state.nav === 'links' && tab.dataset.mode !== 'links') setNav('home', false);
  setViewMode(tab.dataset.mode);
}));

el.chips.addEventListener('click', (e) => {
  const chip = e.target.closest('[data-cat]');
  if (!chip) return;
  state.category = chip.dataset.cat;
  renderGrid();
});
el.tagChips?.addEventListener('click', (e) => {
  const chip = e.target.closest('[data-qtag]');
  if (!chip) return;
  toggleTagFilter(chip.dataset.qtag);
});

el.copySelectionLink?.addEventListener('click', () => {
  const url = absoluteUrlFor(LinkGen ? LinkGen.buildFilterHash(state) : location.hash);
  copyText(url, 'Ссылка на подборку скопирована');
});
$('#autolinks-refresh')?.addEventListener('click', () => {
  LinkGen?.clearFeedCache();
  renderAutoLinks();
  toast('Авто-ссылки и фиды обновлены');
});
$('#autolinks-manage')?.addEventListener('click', () => openSourcesDialog());
$('#side-sources-open')?.addEventListener('click', () => { closeMobileSidebar(); openSourcesDialog(); });
$('#mnav-sources')?.addEventListener('click', () => openSourcesDialog());

$('#btn-random')?.addEventListener('click', () => {
  const list = playableVideos();
  if (!list.length) return;
  const pick = list[Math.floor(Math.random() * list.length)];
  location.hash = '#/watch/' + encodeURIComponent(pick.id);
});

let searchTimer = 0;
el.search.addEventListener('input', () => {
  el.searchClear.hidden = !el.search.value.trim();
  renderSuggest();
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    state.query = el.search.value.trim();
    if (!el.viewWatch.hidden) location.hash = LinkGen ? LinkGen.buildFilterHash(state) : '#/';
    else renderGrid();
  }, 90);
});
el.search.addEventListener('focus', renderSuggest);
el.search.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { el.searchSuggest.hidden = true; el.search.blur(); }
  if (e.key === 'Enter') {
    el.searchSuggest.hidden = true;
    state.query = el.search.value.trim();
    if (!el.viewWatch.hidden) location.hash = LinkGen ? LinkGen.buildFilterHash(state) : '#/';
    else renderGrid();
  }
});
el.searchClear.addEventListener('click', () => {
  el.search.value = ''; state.query = ''; el.searchClear.hidden = true;
  el.searchSuggest.hidden = true;
  renderGrid(); el.search.focus();
});

$('#filter-format').addEventListener('change', (e) => { state.format = e.target.value; renderGrid(); });
$('#filter-quality').addEventListener('change', (e) => { state.quality = e.target.value; renderGrid(); });
$('#filter-length').addEventListener('change', (e) => { state.length = e.target.value; renderGrid(); });
$('#sort').addEventListener('change', (e) => { state.sort = e.target.value; renderGrid(); });

function resetAllFilters() {
  Object.assign(state, { category: 'Все', query: '', tags: [], format: 'all', length: 'all', quality: 'all', sort: 'popular' });
  el.search.value = ''; el.searchClear.hidden = true;
  $('#filter-format').value = 'all';
  $('#filter-quality').value = 'all';
  $('#filter-length').value = 'all';
  $('#sort').value = 'popular';
  renderHome();
}
$('#reset-filters')?.addEventListener('click', resetAllFilters);
$('#reset-filters-inline')?.addEventListener('click', resetAllFilters);
$('#reset-filters-compact')?.addEventListener('click', resetAllFilters);

$('#clear-history').addEventListener('click', () => {
  store.progress = {}; persist.progress(); renderHome(); toast('История просмотра очищена');
});

document.addEventListener('keydown', (e) => {
  if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '') && el.viewWatch.hidden) {
    e.preventDefault(); el.search.focus();
  }
});

/* ---------------- возрастной барьер ---------------- */
if (ls.get('ad-age', false)) {
  el.agegate.hidden = true;
  document.body.classList.remove('locked');
}
$('#age-yes').addEventListener('click', () => {
  ls.set('ad-age', true);
  el.agegate.hidden = true;
  document.body.classList.remove('locked');
});

/* ---------------- плеер ---------------- */
let current = null;
const vid = el.video;

function applyTheater(on) {
  el.watchLayout.classList.toggle('is-theater', Boolean(on));
  el.btnTheater.setAttribute('aria-pressed', String(Boolean(on)));
  el.btnTheater.textContent = on ? '▭ Обычный вид' : '▭ Театральный режим';
}
applyTheater(store.settings.theater);
el.btnTheater.addEventListener('click', () => {
  store.settings.theater = !store.settings.theater;
  persist.settings();
  applyTheater(store.settings.theater);
});

function upNext() {
  if (!current) return [];
  const rest = playableVideos().filter((v) => v.id !== current.id);
  const sameCat = rest.filter((v) => v.category === current.category);
  const others = rest.filter((v) => v.category !== current.category).sort((a, b) => b.views - a.views);
  return [...sameCat, ...others].slice(0, 10);
}
function renderSide() {
  const list = upNext();
  el.sideList.innerHTML = list.map((v) => `
    <a class="side-card${v.orientation === 'portrait' ? ' is-portrait' : ''}" href="#/watch/${encodeURIComponent(v.id)}">
      <span class="side-thumb"><img src="${esc(v.poster)}" alt="" loading="lazy" decoding="async"><span class="badge-dur">${fmtTime(v.duration)}</span></span>
      <span><span class="side-title">${esc(v.title)}</span>
      <span class="side-meta">${fmtNum(v.views)} просм. • ★ ${Number(v.rating || 0).toFixed(1)}</span></span>
    </a>`).join('');
  el.btnNext.disabled = list.length === 0;

  if (LinkGen && current && el.watchAutolinks) {
    const enabled = store.sources.filter((s) => s && s.enabled && s.type !== 'feed');
    const relState = {
      category: current.category || 'Все',
      query: (current.tags && current.tags[0]) ? `#${current.tags[0]}` : current.title,
      tags: [],
      format: current.orientation || 'all',
      length: 'all',
      quality: 'all',
      sort: 'popular',
    };
    const rel = [];
    for (const src of enabled) {
      rel.push(...LinkGen.generateTemplateCards(src, relState, allVideos()).slice(0, 2));
    }
    el.watchAutolinks.innerHTML = rel.slice(0, 6).map((item) => {
      const ext = item.kind === 'external' ? ' target="_blank" rel="noopener noreferrer"' : '';
      return `
        <a class="side-card" href="${esc(item.url)}"${ext}>
          <span class="side-thumb"><img src="${esc(item.poster)}" data-fallback="${esc(item.fallbackPoster)}" alt="" loading="lazy" decoding="async"></span>
          <span><span class="side-title">${esc(item.title)}</span>
          <span class="side-meta">${esc(item.sourceName)} • ${esc(item.badge || '')}</span></span>
        </a>`;
    }).join('');
    bindPreviewFallbacks(el.watchAutolinks);
  }
}

function pickSource(v) {
  const saved = store.settings.quality;
  return v.sources.find((s) => s.label === saved) || v.sources[v.sources.length - 1];
}
function setSource(v, source, keepTime = true) {
  const t = keepTime ? vid.currentTime || 0 : 0;
  const wasPlaying = !vid.paused && !vid.ended;
  vid.src = source.src;
  el.btnQuality.textContent = source.label;
  $$('#menu-quality button').forEach((b) => b.classList.toggle('is-on', b.dataset.label === source.label));
  vid.addEventListener('loadedmetadata', function restore() {
    vid.removeEventListener('loadedmetadata', restore);
    if (t > 0) { try { vid.currentTime = t; } catch { /* noop */ } }
    if (wasPlaying) vid.play().catch(() => {});
  });
}
function buildQualityMenu(v) {
  el.menuQuality.innerHTML = v.sources.map((s) =>
    `<button type="button" role="menuitem" data-label="${esc(s.label)}">${esc(s.label)}</button>`).join('');
}

function openWatch(id, startAtSec = null, autoplay = true) {
  const v = videosById.get(id);
  if (!v || !Array.isArray(v.sources) || !v.sources.length) { location.hash = '#/'; return; }
  saveProgress();
  current = v;
  el.viewHome.hidden = true;
  el.viewWatch.hidden = false;
  document.title = `${v.title} — AfterDark 18+`;

  el.player.classList.toggle('is-portrait', v.orientation === 'portrait');
  vid.poster = v.poster;
  buildQualityMenu(v);
  setSource(v, pickSource(v), false);

  el.watchTitle.textContent = v.title;
  el.watchViews.textContent = `${fmtNum(v.views)} просмотров`;
  el.watchAge.textContent = fmtAgo(v.addedDaysAgo);
  el.watchRating.textContent = `★ ${Number(v.rating || 0).toFixed(1)} — категория «${v.category}»`;
  el.watchDesc.textContent = v.description || '';
  el.watchTags.innerHTML = (v.tags || []).map((t) => `<button type="button" class="tag" data-tag="${esc(t)}">#${esc(t)}</button>`).join('');
  el.actRemove.hidden = !isCustom(v.id);
  syncWatchActions();
  renderSide();

  vid.addEventListener('loadedmetadata', function resume() {
    vid.removeEventListener('loadedmetadata', resume);
    if (startAtSec !== null && startAtSec > 0 && vid.duration && startAtSec < vid.duration - 1) {
      try { vid.currentTime = startAtSec; } catch { /* noop */ }
      toast(`Старт с ${fmtTime(startAtSec)}`);
    } else {
      const p = store.progress[v.id];
      if (p && p.t > 3 && vid.duration && p.t < vid.duration - 4) {
        try { vid.currentTime = p.t; } catch { /* noop */ }
        toast(`Продолжаем с ${fmtTime(p.t)}`);
      }
    }
    if (autoplay) vid.play().catch(() => {});
  });
  window.scrollTo({ top: 0 });
}

function closeWatch() {
  saveProgress();
  vid.pause();
  vid.removeAttribute('src');
  vid.load();
  current = null;
  el.viewWatch.hidden = true;
  el.viewHome.hidden = false;
  document.title = 'AfterDark 18+ — видеопортал';
  renderHome(false);
}

function syncWatchActions() {
  if (!current) return;
  const liked = store.likes.has(current.id);
  el.actLike.setAttribute('aria-pressed', String(liked));
  el.likeCount.textContent = fmtNum(current.likes + (liked ? 1 : 0));
  const fav = store.favs.has(current.id);
  el.actFav.setAttribute('aria-pressed', String(fav));
  el.actFav.textContent = fav ? '★ В избранном' : '★ В избранное';
  const later = store.later.has(current.id);
  el.actLater.setAttribute('aria-pressed', String(later));
  el.actLater.textContent = later ? '◷ В списке «Позже»' : '◷ Смотреть позже';
}

function saveProgress() {
  if (!current || !vid.duration || !isFinite(vid.duration)) return;
  const t = vid.currentTime || 0;
  if (vid.ended || t >= vid.duration - 2) delete store.progress[current.id];
  else if (t > 2) store.progress[current.id] = { t: Math.floor(t), at: Date.now() };
  persist.progress();
}
setInterval(() => { if (current && !vid.paused) saveProgress(); }, 5000);
window.addEventListener('pagehide', saveProgress);
document.addEventListener('visibilitychange', () => { if (document.hidden) saveProgress(); });

/* --- состояние плеера --- */
function syncPlayUI() {
  const playing = !vid.paused && !vid.ended;
  el.btnPlay.textContent = playing ? '⏸' : '▶';
  el.btnPlay.setAttribute('aria-label', playing ? 'Пауза' : 'Смотреть');
  el.bigplay.classList.toggle('is-off', playing);
  el.bigplay.setAttribute('aria-label', playing ? 'Пауза' : 'Смотреть');
  el.player.classList.toggle('is-playing', playing);
  el.player.classList.toggle('is-paused', !playing);
}
function flash(icon) {
  el.flash.textContent = icon;
  el.flash.classList.remove('go');
  void el.flash.offsetWidth;
  el.flash.classList.add('go');
}
function togglePlay() {
  if (vid.paused || vid.ended) { vid.play().catch(() => {}); flash('▶'); }
  else { vid.pause(); flash('⏸'); }
}
vid.addEventListener('play', syncPlayUI);
vid.addEventListener('pause', () => { syncPlayUI(); saveProgress(); });
vid.addEventListener('ended', () => {
  syncPlayUI(); saveProgress();
  if (store.settings.autoplay) {
    const next = upNext()[0];
    if (next) { toast(`Далее: ${next.title}`); location.hash = '#/watch/' + encodeURIComponent(next.id); }
  }
});
vid.addEventListener('waiting', () => { el.spinner.hidden = false; });
vid.addEventListener('playing', () => { el.spinner.hidden = true; });
vid.addEventListener('error', () => {
  el.spinner.hidden = true;
  if (current) toast('Не удалось загрузить видео. Проверьте файл или ссылку.');
});
vid.addEventListener('loadedmetadata', () => {
  vid.playbackRate = store.settings.speed;
  vid.volume = store.settings.volume;
  vid.muted = store.settings.muted;
  syncVolumeUI(); syncTimeUI();
});
vid.addEventListener('timeupdate', syncTimeUI);
vid.addEventListener('progress', () => {
  try {
    if (vid.buffered.length && vid.duration) {
      el.seekBuffered.style.width = (vid.buffered.end(vid.buffered.length - 1) / vid.duration * 100) + '%';
    }
  } catch { /* буфер ещё пуст */ }
});
function syncTimeUI() {
  const d = vid.duration || current?.duration || 0;
  const t = vid.currentTime || 0;
  el.time.textContent = `${fmtTime(t)} / ${fmtTime(d)}`;
  const ratio = d ? t / d : 0;
  el.seekPlayed.style.width = (ratio * 100) + '%';
  el.seekDot.style.left = (ratio * 100) + '%';
  el.seek.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
  el.seek.setAttribute('aria-valuetext', `${fmtTime(t)} из ${fmtTime(d)}`);
}
function syncVolumeUI() {
  el.btnMute.textContent = vid.muted || vid.volume === 0 ? '🔇' : vid.volume < 0.5 ? '🔉' : '🔊';
  el.volume.value = vid.muted ? 0 : vid.volume;
}

/* --- управление плеером --- */
el.bigplay.addEventListener('click', togglePlay);
vid.addEventListener('click', togglePlay);
vid.addEventListener('dblclick', () => toggleFullscreen());
el.btnPlay.addEventListener('click', togglePlay);
el.btnNext.addEventListener('click', () => {
  const next = upNext()[0];
  if (next) location.hash = '#/watch/' + encodeURIComponent(next.id);
});
el.btnMute.addEventListener('click', () => {
  vid.muted = !vid.muted;
  store.settings.muted = vid.muted; persist.settings(); syncVolumeUI();
});
el.volume.addEventListener('input', () => {
  vid.volume = Number(el.volume.value);
  vid.muted = vid.volume === 0;
  store.settings.volume = vid.volume; store.settings.muted = vid.muted;
  persist.settings(); syncVolumeUI();
});
function closeMenus(except) {
  [el.menuQuality, el.menuSpeed].forEach((m) => { if (m !== except) m.hidden = true; });
  el.btnQuality.setAttribute('aria-expanded', String(!el.menuQuality.hidden));
  el.btnSpeed.setAttribute('aria-expanded', String(!el.menuSpeed.hidden));
}
el.btnQuality.addEventListener('click', () => {
  const open = el.menuQuality.hidden;
  closeMenus(el.menuQuality);
  el.menuQuality.hidden = !open;
  el.btnQuality.setAttribute('aria-expanded', String(open));
});
el.btnSpeed.addEventListener('click', () => {
  const open = el.menuSpeed.hidden;
  closeMenus(el.menuSpeed);
  el.menuSpeed.hidden = !open;
  el.btnSpeed.setAttribute('aria-expanded', String(open));
});
el.menuQuality.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-label]');
  if (!btn || !current) return;
  const source = current.sources.find((s) => s.label === btn.dataset.label);
  if (source) { setSource(current, source); store.settings.quality = source.label; persist.settings(); }
  el.menuQuality.hidden = true;
});
el.menuSpeed.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-speed]');
  if (!btn) return;
  const speed = Number(btn.dataset.speed);
  vid.playbackRate = speed;
  store.settings.speed = speed; persist.settings();
  el.btnSpeed.textContent = btn.dataset.speed.replace(/\.?0+$/, '') + '×';
  $$('#menu-speed button').forEach((b) => b.classList.toggle('is-on', b === btn));
  el.menuSpeed.hidden = true;
});
document.addEventListener('click', (e) => {
  if (!e.target.closest('.menu-wrap')) closeMenus(null);
});
el.autoplay.checked = store.settings.autoplay;
el.autoplay.addEventListener('change', () => {
  store.settings.autoplay = el.autoplay.checked; persist.settings();
});
el.btnPip.addEventListener('click', async () => {
  try {
    if (document.pictureInPictureElement) await document.exitPictureInPicture();
    else await vid.requestPictureInPicture();
  } catch { toast('Картинка в картинке недоступна'); }
});
function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else el.player.requestFullscreen?.().catch(() => toast('Полный экран недоступен'));
}
el.btnFs.addEventListener('click', toggleFullscreen);

/* --- перемотка со спрайт-превью --- */
function seekRatio(e) {
  const r = el.seek.getBoundingClientRect();
  return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
}
function showSeekPreview(ratio) {
  if (!current || !vid.duration) return;
  const t = ratio * vid.duration;
  el.seekPreviewTime.textContent = fmtTime(t);
  const frames = current.spriteFrames || 12;
  const idx = Math.min(frames - 1, Math.floor(ratio * frames));
  const portrait = current.orientation === 'portrait';
  const fw = portrait ? 90 : 160, fh = portrait ? 160 : 90;
  const img = el.seekPreviewImg;
  if (current.sprite) {
    img.style.display = '';
    img.style.width = fw + 'px';
    img.style.height = fh + 'px';
    img.style.backgroundImage = `url("${current.sprite}")`;
    img.style.backgroundSize = `${fw * frames}px ${fh}px`;
    img.style.backgroundPosition = `-${idx * fw}px 0`;
  } else img.style.display = 'none';
  el.seekPreview.hidden = false;
  const r = el.seek.getBoundingClientRect();
  const half = portrait ? 50 : 86;
  el.seekPreview.style.left = Math.min(r.width - half, Math.max(half, ratio * r.width)) + 'px';
}
let seeking = false;
el.seek.addEventListener('pointerdown', (e) => {
  if (!vid.duration) return;
  seeking = true;
  el.seek.setPointerCapture(e.pointerId);
  const ratio = seekRatio(e);
  vid.currentTime = ratio * vid.duration;
  showSeekPreview(ratio);
});
el.seek.addEventListener('pointermove', (e) => {
  if (!vid.duration) return;
  const ratio = seekRatio(e);
  showSeekPreview(ratio);
  if (seeking) vid.currentTime = ratio * vid.duration;
});
const endSeek = () => { seeking = false; el.seekPreview.hidden = true; saveProgress(); };
el.seek.addEventListener('pointerup', endSeek);
el.seek.addEventListener('pointerleave', () => { if (!seeking) el.seekPreview.hidden = true; });

/* --- действия под плеером --- */
el.actLike.addEventListener('click', () => {
  if (!current) return;
  toggleIn(store.likes, current.id, persist.likes, 'Отмечено как понравившееся', 'Отметка убрана');
  syncWatchActions();
});
el.actFav.addEventListener('click', () => {
  if (!current) return;
  toggleIn(store.favs, current.id, persist.favs, 'Добавлено в избранное', 'Убрано из избранного');
  syncWatchActions(); updateNavBadges();
});
el.actLater.addEventListener('click', () => {
  if (!current) return;
  toggleIn(store.later, current.id, persist.later, 'Отложено на потом', 'Убрано из списка «Позже»');
  syncWatchActions(); updateNavBadges();
});
el.actShare.addEventListener('click', () => copyText(location.href.split('?')[0], 'Ссылка на видео скопирована'));
el.actShareTime.addEventListener('click', () => {
  if (!current) return;
  const sec = Math.floor(vid.currentTime || 0);
  const base = location.href.split('#')[0];
  const link = `${base}#/watch/${encodeURIComponent(current.id)}?t=${sec}`;
  copyText(link, `Ссылка с ${fmtTime(sec)} скопирована`);
});
el.actRemove.addEventListener('click', () => {
  if (!current || !isCustom(current.id)) return;
  store.custom = store.custom.filter((v) => v.id !== current.id);
  store.favs.delete(current.id); store.later.delete(current.id); store.likes.delete(current.id);
  persist.custom(); persist.favs(); persist.later(); persist.likes();
  rebuildIndex();
  toast('Видео удалено из ваших');
  location.hash = '#/';
});
el.watchTags.addEventListener('click', (e) => {
  const tag = e.target.closest('[data-tag]');
  if (!tag) return;
  const clean = tag.dataset.tag.toLowerCase();
  state.tags = [clean];
  state.query = ''; el.search.value = ''; el.searchClear.hidden = true;
  location.hash = LinkGen ? LinkGen.buildFilterHash(state) : '#/';
});
$('#back').addEventListener('click', () => {
  location.hash = LinkGen ? LinkGen.buildFilterHash(state) : '#/';
});

/* --- горячие клавиши плеера --- */
document.addEventListener('keydown', (e) => {
  if (el.viewWatch.hidden || !current) return;
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return;
  const d = vid.duration || 0;
  const handled = () => { e.preventDefault(); };
  switch (e.key) {
    case ' ': case 'k': handled(); togglePlay(); break;
    case 'ArrowRight': handled(); vid.currentTime = Math.min(d, vid.currentTime + 5); flash('⏩ 5 с'); break;
    case 'ArrowLeft': handled(); vid.currentTime = Math.max(0, vid.currentTime - 5); flash('⏪ 5 с'); break;
    case 'l': handled(); vid.currentTime = Math.min(d, vid.currentTime + 10); break;
    case 'j': handled(); vid.currentTime = Math.max(0, vid.currentTime - 10); break;
    case 'ArrowUp': handled(); vid.volume = Math.min(1, vid.volume + 0.1); vid.muted = false; syncVolumeUI(); break;
    case 'ArrowDown': handled(); vid.volume = Math.max(0, vid.volume - 0.1); syncVolumeUI(); break;
    case 'f': case 'F': handled(); toggleFullscreen(); break;
    case 't': case 'T': handled(); el.btnTheater.click(); break;
    case 'm': case 'M': handled(); vid.muted = !vid.muted; syncVolumeUI(); break;
    default:
      if (/^[0-9]$/.test(e.key) && d) { handled(); vid.currentTime = d * Number(e.key) / 10; }
  }
});

/* ---------------- добавление своих видео / ссылок ---------------- */
const addDialog = $('#add-dialog');
$('#add-open').addEventListener('click', () => {
  $('#add-error').hidden = true;
  if (typeof addDialog.showModal === 'function') addDialog.showModal();
  else addDialog.setAttribute('open', '');
});
$('#add-cancel')?.addEventListener('click', () => addDialog.close());
$('#add-cancel-btn')?.addEventListener('click', () => addDialog.close());

function probeVideo(src) {
  return new Promise((resolve, reject) => {
    const probe = document.createElement('video');
    probe.preload = 'metadata';
    probe.muted = true;
    probe.onerror = () => reject(new Error('probe'));
    probe.onloadedmetadata = () => {
      const info = { duration: Math.round(probe.duration) || 0, w: probe.videoWidth, h: probe.videoHeight, poster: '' };
      const grab = () => {
        try {
          const canvas = document.createElement('canvas');
          const scale = 480 / (probe.videoWidth || 480);
          canvas.width = 480;
          canvas.height = Math.max(2, Math.round((probe.videoHeight || 270) * scale));
          canvas.getContext('2d').drawImage(probe, 0, 0, canvas.width, canvas.height);
          info.poster = canvas.toDataURL('image/jpeg', 0.72);
        } catch { /* чужой домен без CORS */ }
        resolve(info);
      };
      probe.onseeked = grab;
      try { probe.currentTime = Math.min(1.5, (probe.duration || 2) / 3); } catch { grab(); }
      setTimeout(() => resolve(info), 2500);
    };
    probe.src = src;
  });
}

$('#add-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const title = $('#add-name').value.trim();
  const category = $('#add-cat').value.trim() || 'Моё';
  const rawTags = $('#add-tags').value.trim();
  const tags = rawTags ? rawTags.split(',').map((t) => t.trim().replace(/^#/, '')).filter(Boolean) : ['моё'];
  const url = $('#add-url').value.trim();
  const posterInput = $('#add-poster').value.trim();
  const file = $('#add-file').files[0];
  const err = $('#add-error');
  const fail = (text) => { err.textContent = text; err.hidden = false; };
  if (!title) return fail('Укажите название.');
  if (!url && !file) return fail('Дайте ссылку (на видео или страницу) или выберите файл с устройства.');
  if (url && LinkGen && !LinkGen.isSafeExternalUrl(url)) return fail('Ссылка должна начинаться с https:// или http://');
  if (posterInput && LinkGen && !LinkGen.isSafeExternalUrl(posterInput)) return fail('Ссылка на превью должна начинаться с https:// или http://');

  const looksLikeDirectVideo = Boolean(file) || /\.(mp4|webm|ogg|mov|m4v)(\?|$)/i.test(url);
  let info = { duration: 0, w: 0, h: 0, poster: '' };
  const src = file ? URL.createObjectURL(file) : url;

  if (looksLikeDirectVideo) {
    try { info = await probeVideo(src); } catch { /* добавим и без метаданных */ }
  }

  const autoPoster = LinkGen
    ? LinkGen.generatePreviewDataUrl({
      title, category,
      filterNote: file ? 'Файл' : LinkGen.hostLabel(url),
      tags, sourceName: category,
      orientation: info.h && info.w && info.h > info.w ? 'portrait' : 'landscape',
    })
    : FALLBACK_POSTER;

  const item = {
    id: 'my-' + Date.now().toString(36),
    title, category, tags,
    duration: info.duration,
    orientation: info.h && info.w && info.h > info.w ? 'portrait' : 'landscape',
    poster: posterInput || info.poster || autoPoster,
    sources: looksLikeDirectVideo ? [{ label: file ? 'Файл' : 'Авто', src }] : [],
    externalUrl: looksLikeDirectVideo ? '' : url,
    views: 0, likes: 0, rating: 0, addedDaysAgo: 0,
    description: file
      ? 'Ваше видео с устройства. Доступно до перезагрузки страницы.'
      : (looksLikeDirectVideo ? 'Ваше видео по ссылке.' : 'Внешняя ссылка с превью.'),
  };
  store.custom.push(item);
  persist.custom();
  rebuildIndex();
  if (state.category !== 'Все' && state.category !== category) state.category = 'Все';
  renderHome();
  addDialog.close();
  e.target.reset();
  toast(file ? 'Видео добавлено (до перезагрузки страницы)' : (looksLikeDirectVideo ? 'Видео добавлено' : 'Ссылка с превью добавлена'));
  if (looksLikeDirectVideo) location.hash = '#/watch/' + encodeURIComponent(item.id);
});

/* ---------------- управление источниками авто-ссылок ---------------- */
const sourcesDialog = $('#sources-dialog');
const sourcesListEl = $('#sources-list');
const srcTypeEl = $('#src-type');
const srcUrlEl = $('#src-url');
const srcPreviewEl = $('#src-preview');
const srcPreviewWrap = $('#src-preview-wrap');
const srcMappingWrap = $('#src-mapping-wrap');
const srcUrlPreviewEl = $('#src-url-preview');
let lastFocusedTemplateInput = srcUrlEl;

function renderSourcesList() {
  if (!sourcesListEl) return;
  const kindLabels = { builtin: 'Встроенный', template: 'Шаблон URL', feed: 'JSON / RSS API' };
  sourcesListEl.innerHTML = store.sources.map((s) => `
    <div class="source-item" data-source-id="${esc(s.id)}">
      <div class="source-item-info">
        <div class="source-item-top">
          <span class="source-item-name">${esc(s.name)}</span>
          <span class="source-kind">${esc(kindLabels[s.type] || s.type)}</span>
        </div>
        <div class="source-item-url" title="${esc(s.urlTemplate)}">${esc(s.urlTemplate)}</div>
      </div>
      <div class="source-item-controls">
        <label class="source-toggle">
          <input type="checkbox" data-src-toggle="${esc(s.id)}"${s.enabled ? ' checked' : ''}> Вкл
        </label>
        ${s.type !== 'builtin' ? `<button type="button" class="mini-btn" data-src-del="${esc(s.id)}" aria-label="Удалить источник">🗑</button>` : ''}
      </div>
    </div>
  `).join('');
}

function updateSourcePreview() {
  if (!LinkGen || !srcUrlPreviewEl) return;
  const tpl = srcUrlEl.value.trim();
  if (!tpl) { srcUrlPreviewEl.textContent = 'Введите шаблон URL выше…'; return; }
  srcUrlPreviewEl.textContent = LinkGen.expandTemplate(tpl, LinkGen.buildContext(state));
}

function syncSourceFormType() {
  const isFeed = srcTypeEl.value === 'feed';
  srcPreviewWrap.hidden = isFeed;
  srcMappingWrap.hidden = !isFeed;
  srcUrlEl.placeholder = isFeed
    ? 'https://api.example.com/videos.json?q={query}&cat={category}&sort={sort}'
    : 'https://example.com/search?q={query}&cat={category}&fmt={format}&len={length}&qual={quality}&sort={sort}';
}

function openSourcesDialog() {
  $('#src-error').hidden = true;
  renderSourcesList();
  syncSourceFormType();
  updateSourcePreview();
  if (typeof sourcesDialog.showModal === 'function') sourcesDialog.showModal();
  else sourcesDialog.setAttribute('open', '');
}

$('#sources-open')?.addEventListener('click', openSourcesDialog);
$('#sources-close')?.addEventListener('click', () => sourcesDialog.close());
srcTypeEl?.addEventListener('change', () => { syncSourceFormType(); updateSourcePreview(); });
srcUrlEl?.addEventListener('input', updateSourcePreview);
srcUrlEl?.addEventListener('focus', () => { lastFocusedTemplateInput = srcUrlEl; });
srcPreviewEl?.addEventListener('focus', () => { lastFocusedTemplateInput = srcPreviewEl; });

$('#preset-btns')?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-preset]');
  if (!btn) return;
  const p = btn.dataset.preset;
  if (p === 'template') {
    $('#src-name').value = 'Мой портал';
    srcTypeEl.value = 'template';
    srcUrlEl.value = 'https://example.com/search?q={query}&cat={category}&fmt={format}&len={length}&sort={sort}';
    srcPreviewEl.value = 'https://cdn.example.com/thumbs/{slug}.jpg';
  } else if (p === 'json') {
    $('#src-name').value = 'JSON Каталог';
    srcTypeEl.value = 'feed';
    srcUrlEl.value = 'https://api.example.com/videos.json?q={query}&tag={tag}&category={category}&sort={sort}';
    srcPreviewEl.value = '';
  } else if (p === 'rss') {
    $('#src-name').value = 'RSS Лента';
    srcTypeEl.value = 'feed';
    srcUrlEl.value = 'https://example.com/rss/{categorySlug}.xml?q={query}';
    srcPreviewEl.value = '';
  }
  syncSourceFormType();
  updateSourcePreview();
});

$('#var-chips')?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-var]');
  if (!btn) return;
  const target = (lastFocusedTemplateInput === srcPreviewEl && !srcPreviewWrap.hidden) ? srcPreviewEl : srcUrlEl;
  const token = btn.dataset.var;
  const start = target.selectionStart ?? target.value.length;
  const end = target.selectionEnd ?? target.value.length;
  target.value = target.value.slice(0, start) + token + target.value.slice(end);
  target.focus();
  const pos = start + token.length;
  try { target.setSelectionRange(pos, pos); } catch { /* noop */ }
  updateSourcePreview();
});

sourcesListEl?.addEventListener('change', (e) => {
  const box = e.target.closest('[data-src-toggle]');
  if (!box) return;
  const src = store.sources.find((s) => s.id === box.dataset.srcToggle);
  if (!src) return;
  src.enabled = box.checked;
  persist.sources();
  updateNavBadges();
  renderAutoLinks();
});

sourcesListEl?.addEventListener('click', (e) => {
  const del = e.target.closest('[data-src-del]');
  if (!del) return;
  store.sources = store.sources.filter((s) => s.id !== del.dataset.srcDel);
  persist.sources();
  renderSourcesList();
  updateNavBadges();
  renderAutoLinks();
  toast('Источник удалён');
});

$('#source-form')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('#src-name').value.trim();
  const type = srcTypeEl.value;
  const urlTemplate = srcUrlEl.value.trim();
  const previewTemplate = srcPreviewEl.value.trim();
  const err = $('#src-error');
  const fail = (text) => { err.textContent = text; err.hidden = false; };
  err.hidden = true;

  if (!name) return fail('Укажите название источника.');
  if (!urlTemplate) return fail('Укажите шаблон URL.');
  const expandedTest = LinkGen ? LinkGen.expandTemplate(urlTemplate, LinkGen.buildContext(state)) : urlTemplate;
  if (LinkGen && !LinkGen.isSafeExternalUrl(expandedTest)) {
    return fail('Шаблон URL должен начинаться с https:// или http://');
  }
  if (type === 'template' && previewTemplate) {
    const expandedPreview = LinkGen ? LinkGen.expandTemplate(previewTemplate, LinkGen.buildContext(state)) : previewTemplate;
    if (LinkGen && !LinkGen.isSafeExternalUrl(expandedPreview)) {
      return fail('Шаблон превью должен начинаться с https:// или http://');
    }
  }

  const mapping = type === 'feed' ? {
    items: $('#map-items').value.trim(),
    title: $('#map-title').value.trim() || 'title',
    url: $('#map-url').value.trim() || 'url',
    preview: $('#map-preview').value.trim() || 'poster',
    video: $('#map-video').value.trim() || 'video',
    tags: $('#map-tags').value.trim() || 'tags',
  } : undefined;

  store.sources.push({
    id: 'src-' + Date.now().toString(36),
    name, type, enabled: true, urlTemplate,
    previewTemplate: type === 'template' ? previewTemplate : '',
    mapping,
  });
  persist.sources();
  e.target.reset();
  syncSourceFormType();
  updateSourcePreview();
  renderSourcesList();
  updateNavBadges();
  renderAutoLinks();
  toast(`Источник «${name}» добавлен`);
});

$('#src-export')?.addEventListener('click', () => {
  const payload = JSON.stringify(store.sources.filter((s) => s.type !== 'builtin'), null, 2);
  const blob = new Blob([payload], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'afterdark-sources.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast('Список источников экспортирован');
});

const srcImportFile = $('#src-import-file');
$('#src-import-btn')?.addEventListener('click', () => srcImportFile?.click());
srcImportFile?.addEventListener('change', async () => {
  const file = srcImportFile.files[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    if (!Array.isArray(parsed)) throw new Error('bad');
    let added = 0;
    for (const raw of parsed) {
      if (!raw || !raw.name || !raw.urlTemplate) continue;
      if (raw.type !== 'template' && raw.type !== 'feed') continue;
      store.sources.push({
        id: 'src-' + Date.now().toString(36) + '-' + added,
        name: String(raw.name).slice(0, 40),
        type: raw.type,
        enabled: raw.enabled !== false,
        urlTemplate: String(raw.urlTemplate),
        previewTemplate: String(raw.previewTemplate || ''),
        mapping: raw.mapping && typeof raw.mapping === 'object' ? raw.mapping : undefined,
      });
      added++;
    }
    persist.sources();
    renderSourcesList();
    updateNavBadges();
    renderAutoLinks();
    toast(added ? `Импортировано источников: ${added}` : 'Подходящих источников в файле не найдено');
  } catch {
    toast('Не удалось прочитать JSON-файл источников');
  }
  srcImportFile.value = '';
});

/* ---------------- маршрутизация ---------------- */
function applyFilterState(parsed) {
  if (!parsed) return;
  state.nav = parsed.nav || 'home';
  state.category = parsed.category || 'Все';
  state.query = parsed.query || '';
  state.tags = Array.isArray(parsed.tags) ? parsed.tags : [];
  state.format = parsed.format || 'all';
  state.length = parsed.length || 'all';
  state.quality = parsed.quality || 'all';
  state.sort = parsed.sort || 'popular';
  el.search.value = state.query;
  el.searchClear.hidden = !state.query;
  $('#filter-format').value = state.format;
  $('#filter-quality').value = state.quality;
  $('#filter-length').value = state.length;
  $('#sort').value = state.sort;
  el.navBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.nav === state.nav));
  setViewMode(state.nav === 'links' ? 'links' : (state.mode === 'links' ? 'all' : state.mode), false);
}

function route() {
  const watchMatch = location.hash.match(/^#\/watch\/([^?]+)(?:\?(.*))?$/);
  if (watchMatch) {
    const id = decodeURIComponent(watchMatch[1]);
    const qs = new URLSearchParams(watchMatch[2] || '');
    const t = qs.has('t') ? Number(qs.get('t')) : null;
    openWatch(id, Number.isFinite(t) ? t : null);
    return;
  }
  const autoMatch = location.hash.match(/^#\/autowatch\/(.+)$/);
  if (autoMatch) {
    const item = autoItemsById.get(decodeURIComponent(autoMatch[1]));
    if (item && item.videoUrl) {
      videosById.set(item.id, {
        id: item.id,
        title: item.title,
        category: item.category || 'API',
        tags: item.tags || [],
        duration: item.duration || 0,
        orientation: item.orientation || 'landscape',
        poster: item.poster || item.fallbackPoster || FALLBACK_POSTER,
        sources: [{ label: 'Авто', src: item.videoUrl }],
        views: 0, likes: 0, rating: 0, addedDaysAgo: 0,
        description: `Источник: ${item.sourceName}`,
      });
      openWatch(item.id);
      return;
    }
    location.hash = '#/';
    return;
  }
  const parsed = LinkGen ? LinkGen.parseFilterHash(location.hash) : null;
  if (parsed) applyFilterState(parsed);
  if (!el.viewWatch.hidden) closeWatch();
  else renderHome(false);
}
window.addEventListener('hashchange', route);

/* ---------------- старт ---------------- */
(() => {
  const speed = store.settings.speed;
  el.btnSpeed.textContent = String(speed).replace(/\.?0+$/, '') + '×';
  $$('#menu-speed button').forEach((b) => b.classList.toggle('is-on', Number(b.dataset.speed) === speed));
})();
route();
syncPlayUI();
