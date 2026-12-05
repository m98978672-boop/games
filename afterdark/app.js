'use strict';
/* ============================================================================
   AfterDark Видео — аналог VK Видео / Mail.ru Видео с поиском по всему
   интернету без цензуры, всеми категориями, двойным плеером (HTML5 + iframe)
   и настраиваемыми источниками.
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
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* переполнено */ }
  },
};

/* ---------------- состояние ---------------- */
function loadSources() {
  const saved = ls.get('ad-sources-v2', null);
  if (Array.isArray(saved) && saved.length) {
    if (!saved.some((s) => s && s.id === 'builtin-platforms') && LinkGen) {
      return [...LinkGen.DEFAULT_SOURCES, ...saved];
    }
    return saved;
  }
  // Подхватываем старые пользовательские источники из ad-sources, если были
  const legacy = ls.get('ad-sources', []);
  const userLegacy = Array.isArray(legacy) ? legacy.filter((s) => s && s.type !== 'builtin') : [];
  return LinkGen ? [...LinkGen.DEFAULT_SOURCES.map((s) => Object.assign({}, s)), ...userLegacy] : userLegacy;
}

const store = {
  favs: new Set(ls.get('ad-favs', [])),
  likes: new Set(ls.get('ad-likes', [])),
  later: new Set(ls.get('ad-later', [])),
  queue: ls.get('ad-queue', []), // массив id / сохранённых объектов очереди
  searchHistory: ls.get('ad-search-hist', []), // последние поисковые запросы
  notes: ls.get('ad-notes', {}), // videoId -> [{ id, t, text, at }]
  progress: ls.get('ad-progress', {}), // id -> { t, at }
  settings: Object.assign({
    volume: 0.8, muted: false, speed: 1, quality: '',
    autoplay: true, theater: false, uncensored: true, adultFilter: 'all', viewDensity: 'grid',
  }, ls.get('ad-settings', {})),
  custom: ls.get('ad-custom', []).filter((v) => {
    if (!v) return false;
    if (v.sources && v.sources.length) return !String(v.sources[0].src).startsWith('blob:');
    return Boolean(v.externalUrl || v.embedUrl);
  }),
  sources: loadSources(),
};
const persist = {
  favs: () => ls.set('ad-favs', [...store.favs]),
  likes: () => ls.set('ad-likes', [...store.likes]),
  later: () => ls.set('ad-later', [...store.later]),
  queue: () => ls.set('ad-queue', store.queue.slice(0, 60)),
  searchHistory: () => ls.set('ad-search-hist', store.searchHistory.slice(0, 12)),
  notes: () => ls.set('ad-notes', store.notes),
  progress: () => ls.set('ad-progress', store.progress),
  settings: () => ls.set('ad-settings', store.settings),
  custom: () => ls.set('ad-custom', store.custom),
  sources: () => ls.set('ad-sources-v2', store.sources),
};

const FALLBACK_POSTER = 'data:image/svg+xml,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="270"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#17223a"/><stop offset="1" stop-color="#0e0e16"/></linearGradient></defs><rect width="480" height="270" fill="url(#g)"/><path d="M225 105l60 30-60 30z" fill="#2688eb"/></svg>');

const videosById = new Map();
const webVideosById = new Map();
const autoItemsById = new Map();
let webResults = [];
let webRawResults = [];
let webEngineCounts = {};
let activeProviderFilter = 'all';
let webPage = 0;
let heroVideo = null;
let current = null;
let miniVideoObj = null;
let shortsIndex = 0;
let shortsList = [];

function rebuildIndex() {
  videosById.clear();
  for (const v of [...(window.AFTERDARK_CATALOG || []), ...store.custom]) {
    if (!v.poster) v.poster = FALLBACK_POSTER;
    videosById.set(v.id, v);
  }
}
rebuildIndex();
const allLocalVideos = () => [...videosById.values()];
const findVideo = (id) => videosById.get(id) || webVideosById.get(id) || store.queue.find((q) => q && typeof q === 'object' && q.id === id) || null;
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
function initials(name) {
  const clean = String(name || 'V').trim();
  return (clean[0] || 'V').toUpperCase();
}

/* ---------------- элементы ---------------- */
const el = {
  agegate: $('#agegate'), app: $('#app'),
  sidebar: $('#sidebar'), sidebarBackdrop: $('#sidebar-backdrop'), menuToggle: $('#menu-toggle'),
  sideCats: $('#side-cats'), sourcesCount: $('#sources-count'),
  btnIncognito: $('#btn-incognito'), incognitoBar: $('#incognito-bar'),
  btnIncognitoWipe: $('#btn-incognito-wipe'), btnIncognitoExit: $('#btn-incognito-exit'),
  watchIncognitoBar: $('#watch-incognito-bar'), btnWatchWipe: $('#btn-watch-wipe'),
  btnUncensored: $('#btn-uncensored'),
  heroSpotlight: $('#hero-spotlight'), heroBg: $('#hero-bg'), heroBadges: $('#hero-badges'),
  heroTitle: $('#hero-title'), heroMeta: $('#hero-meta'), heroPlay: $('#hero-play'),
  heroQueue: $('#hero-queue'), heroFav: $('#hero-fav'), heroThumbWrap: $('#hero-thumb-wrap'), heroThumb: $('#hero-thumb'),
  catalogTitle: $('#catalog-title'), resultLine: $('#result-line'),
  chips: $('#chips'), trendingStrip: $('#trending-strip'), tagChips: $('#tag-chips'),
  activePills: $('#active-pills'), resetInline: $('#reset-filters-inline'),
  btnViewDensity: $('#btn-view-density'), btnShortsModal: $('#btn-shorts-modal'),
  urlQuickBar: $('#url-quick-bar'), urlQuickText: $('#url-quick-text'), urlQuickOpen: $('#url-quick-open'),
  copySelectionLink: $('#copy-selection-link'),
  viewTabs: $$('#view-tabs [data-mode]'),
  webSection: $('#web-section'), webTitle: $('#web-title'), webSub: $('#web-sub'),
  engineStatsBar: $('#engine-stats-bar'),
  webNotices: $('#web-notices'), webGrid: $('#web-grid'),
  loadMoreWrap: $('#load-more-wrap'), btnLoadMore: $('#btn-load-more'),
  autolinksSection: $('#autolinks-section'), autolinksSub: $('#autolinks-sub'),
  autolinksGrid: $('#autolinks-grid'), feedNotices: $('#feed-notices'),
  catalogWrap: $('#catalog-wrap'), localTitle: $('#local-title'), localSub: $('#local-sub'),
  grid: $('#grid'), empty: $('#empty'), emptyTitle: $('#empty-title'), emptyText: $('#empty-text'),
  searchForm: $('#search-form'), search: $('#search'), searchClear: $('#search-clear'), searchSuggest: $('#search-suggest'),
  navBtns: $$('[data-nav]'), favCount: $('#fav-count'), laterCount: $('#later-count'), queueCount: $('#queue-count'), histCount: $('#hist-count'),
  continueShelf: $('#continue-shelf'), continueRail: $('#continue-rail'),
  viewHome: $('#view-home'), viewWatch: $('#view-watch'),
  watchLayout: $('#watch-layout'), btnTheater: $('#btn-theater'), btnMirrorPlayer: $('#btn-mirror-player'), watchSourceLink: $('#watch-source-link'),
  ambientGlow: $('#ambient-glow'), embedMirrors: $('#embed-mirrors'),
  embedWrap: $('#embed-wrap'), embedFrame: $('#embed-frame'),
  embedLoader: $('#embed-loader'), embedLoaderText: $('#embed-loader-text'),
  embedLoaderActions: $('#embed-loader-actions'), btnEmbedFastMirror: $('#btn-embed-fast-mirror'), btnEmbedSkipNext: $('#btn-embed-skip-next'),
  player: $('#player'), video: $('#video'), bigplay: $('#bigplay'), flash: $('#flash'), spinner: $('#spinner'),
  seek: $('#seek'), seekPlayed: $('#seek-played'), seekBuffered: $('#seek-buffered'), seekDot: $('#seek-dot'),
  seekPreview: $('#seek-preview'), seekPreviewImg: $('#seek-preview-img'), seekPreviewTime: $('#seek-preview-time'),
  btnPlay: $('#btn-play'), btnNext: $('#btn-next'), btnMute: $('#btn-mute'), volume: $('#volume'), time: $('#time'),
  btnQuality: $('#btn-quality'), menuQuality: $('#menu-quality'),
  btnSpeed: $('#btn-speed'), menuSpeed: $('#menu-speed'),
  btnPip: $('#btn-pip'), btnFs: $('#btn-fs'), autoplay: $('#autoplay'),
  watchTitle: $('#watch-title'), watchChannel: $('#watch-channel'), watchViews: $('#watch-views'),
  watchAge: $('#watch-age'), watchRating: $('#watch-rating'), watchDesc: $('#watch-desc'),
  watchTags: $('#watch-tags'), keysHint: $('#keys-hint'),
  actLike: $('#act-like'), likeCount: $('#like-count'), actFav: $('#act-fav'), actLater: $('#act-later'),
  actQueue: $('#act-queue'), actMini: $('#act-mini'),
  actSaveWeb: $('#act-save-web'), actShare: $('#act-share'), actShareTime: $('#act-share-time'), actRemove: $('#act-remove'),
  notesForm: $('#notes-form'), noteInput: $('#note-input'), notesList: $('#notes-list'),
  queuePanel: $('#queue-panel'), queueList: $('#queue-list'), queueShuffle: $('#queue-shuffle'), queueClear: $('#queue-clear'),
  sideList: $('#side-list'), watchAutolinksHead: $('#watch-autolinks-head'), watchAutolinks: $('#watch-autolinks'), toast: $('#toast'),
  miniPlayer: $('#mini-player'), miniTitle: $('#mini-title'), miniExpand: $('#mini-expand'),
  miniClose: $('#mini-close'), miniFrame: $('#mini-frame'), miniVideo: $('#mini-video'),
  shortsModal: $('#shorts-modal'), shortsCounter: $('#shorts-counter'), shortsClose: $('#shorts-close'),
  shortsMedia: $('#shorts-media'), shortsTitle: $('#shorts-title'), shortsChannel: $('#shorts-channel'),
  shortsOpenFull: $('#shorts-open-full'), shortsFav: $('#shorts-fav'), shortsQueue: $('#shorts-queue'),
  shortsPrev: $('#shorts-prev'), shortsNext: $('#shorts-next'),
};

/* ---------------- тосты и буфер ---------------- */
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
  nav: 'home',       // home | web | trending | shorts | links | favorites | later | history | local
  mode: 'all',       // all | web | links | videos
  category: 'Все',
  query: '',
  tags: [],
  webEngine: 'all',  // all | peertube | archive | wikimedia
  format: 'all',
  length: 'all',
  quality: 'all',
  sort: 'popular',
  incognitoManual: false,
  adultFilter: (store.settings.adultFilter === 'safe' || store.settings.uncensored === false) ? 'safe' : 'all',
  uncensored: !(store.settings.adultFilter === 'safe' || store.settings.uncensored === false),
};

function isIncognito() {
  return Boolean(
    state.incognitoManual
    || state.adultFilter === 'only18'
    || state.category === '18+ Без фильтра'
    || (current && current.nsfw)
  );
}

function scrubAddressBar() {
  try {
    if (location.hash && location.hash !== '#/') {
      history.replaceState(null, '', '#/');
    }
  } catch { /* file:// */ }
}

function syncIncognitoUI() {
  const on = isIncognito();
  document.body.classList.toggle('is-incognito', on);
  if (el.btnIncognito) {
    el.btnIncognito.setAttribute('aria-pressed', String(on));
    el.btnIncognito.textContent = on ? '🕵 Инкогнито: ВКЛ' : '🕵 Инкогнито';
  }
  if (el.incognitoBar) el.incognitoBar.hidden = !on;
  if (el.watchIncognitoBar) el.watchIncognitoBar.hidden = !on;
  if (el.watchSourceLink && on) el.watchSourceLink.hidden = true;
  if (el.watchAutolinksHead) el.watchAutolinksHead.hidden = on;
  if (el.watchAutolinks) el.watchAutolinks.hidden = on;
  if (el.autolinksSection && on && state.nav !== 'links' && state.mode !== 'links') {
    el.autolinksSection.hidden = true;
  }
  if (on) {
    document.title = 'Видеоплеер';
    scrubAddressBar();
  } else if (el.viewWatch.hidden) {
    document.title = 'AfterDark Видео — поиск любых видео в интернете';
  }
}

/* Замена iframe новым DOM-узлом: браузер не добавляет запись в историю переходов (Назад / Ctrl+H) */
let embedSlowTimer = 0;
function clearEmbedLoader() {
  clearTimeout(embedSlowTimer);
  if (el.embedLoader) el.embedLoader.hidden = true;
  if (el.embedLoaderActions) el.embedLoaderActions.hidden = true;
}

function mountCleanIframe(kind, url, opts = {}) {
  const isMini = kind === 'mini';
  const cur = isMini ? el.miniFrame : el.embedFrame;
  if (!cur) return;
  if (!isMini) clearEmbedLoader();

  const attachLoadTracking = (frame) => {
    if (isMini || !url || !el.embedLoader) return;
    el.embedLoader.hidden = false;
    if (el.embedLoaderText) el.embedLoaderText.textContent = `Загружаем видео (${opts.provider || 'плеер'})…`;
    if (el.embedLoaderActions) el.embedLoaderActions.hidden = true;
    const hideLoader = () => { clearEmbedLoader(); };
    frame.addEventListener?.('load', hideLoader, { once: true });
    embedSlowTimer = setTimeout(() => {
      if (!el.embedLoader || el.embedLoader.hidden) return;
      if (el.embedLoaderText) {
        el.embedLoaderText.textContent = opts.hasMirrors
          ? 'Основной плеер отвечает медленно — попробуйте быстрое зеркало:'
          : 'Сервер видео отвечает медленно — подождите или откройте следующее видео:';
      }
      if (el.btnEmbedFastMirror) el.btnEmbedFastMirror.hidden = !opts.hasMirrors;
      if (el.embedLoaderActions) el.embedLoaderActions.hidden = false;
    }, 4500);
  };

  if (cur.parentNode && typeof cur.parentNode.replaceChild === 'function') {
    const fresh = document.createElement('iframe');
    fresh.id = cur.id;
    fresh.title = cur.title || 'Видеоплеер';
    fresh.loading = 'eager';
    fresh.referrerPolicy = 'strict-origin-when-cross-origin';
    fresh.allowFullscreen = true;
    fresh.setAttribute('allow', cur.getAttribute?.('allow') || 'autoplay; fullscreen; picture-in-picture; encrypted-media');
    attachLoadTracking(fresh);
    if (url) {
      fresh.src = url;
      fresh.hidden = false;
    } else if (isMini) {
      fresh.hidden = true;
    }
    cur.parentNode.replaceChild(fresh, cur);
    if (isMini) el.miniFrame = fresh;
    else el.embedFrame = fresh;
    return;
  }
  attachLoadTracking(cur);
  if (url) {
    cur.src = url;
    cur.hidden = false;
  } else {
    cur.removeAttribute?.('src');
    if (isMini) cur.hidden = true;
  }
}

function navigateToWatch(id, startAtSec = null) {
  const v = findVideo(id);
  if (isIncognito() || v?.nsfw) {
    openWatch(id, startAtSec);
    return;
  }
  location.hash = `#/watch/${encodeURIComponent(id)}${startAtSec ? `?t=${Math.floor(startAtSec)}` : ''}`;
}

function wipeIncognitoSession() {
  closeMiniPlayer();
  closeShortsModal();
  if (!el.viewWatch.hidden) closeWatch();
  state.incognitoManual = false;
  state.adultFilter = 'all';
  state.uncensored = true;
  state.category = 'Все';
  state.query = '';
  state.tags = [];
  if (el.search) el.search.value = '';
  if (el.searchClear) el.searchClear.hidden = true;
  if (el.searchSuggest) el.searchSuggest.hidden = true;
  webResults = [];
  webRawResults = [];
  webEngineCounts = {};
  webVideosById.clear();
  LinkGen?.clearFeedCache();
  store.settings.adultFilter = 'all';
  store.settings.uncensored = true;
  persist.settings();
  scrubAddressBar();
  syncUncensoredUI();
  syncIncognitoUI();
  renderAll(true, false);
  toast('Приватная сессия очищена и скрыта');
}

function setAdultFilter(mode, trigger = true) {
  const valid = ['all', 'only18', 'safe'].includes(mode) ? mode : 'all';
  state.adultFilter = valid;
  state.uncensored = valid !== 'safe';
  // Режим only18 никогда не пишем в localStorage, чтобы не оставлять следов после закрытия вкладки
  store.settings.adultFilter = valid === 'only18' ? 'all' : valid;
  store.settings.uncensored = valid !== 'safe';
  persist.settings();
  syncUncensoredUI();
  syncIncognitoUI();
  if (trigger) {
    LinkGen?.clearFeedCache();
    renderAll(true);
  }
}

function syncUncensoredUI() {
  const mode = state.adultFilter || (state.uncensored ? 'all' : 'safe');
  el.btnUncensored.setAttribute('aria-pressed', String(mode !== 'safe'));
  el.btnUncensored.textContent = mode === 'only18'
    ? '🔞 Только 18+ (API)'
    : (mode === 'safe' ? '🔒 Безопасный' : '🔓 Без цензуры');
  const sel = $('#filter-age');
  if (sel) sel.value = mode;
}
syncUncensoredUI();
syncIncognitoUI();

el.btnIncognito?.addEventListener('click', () => {
  if (isIncognito() && !state.incognitoManual && (state.adultFilter === 'only18' || state.category === '18+ Без фильтра')) {
    wipeIncognitoSession();
    return;
  }
  state.incognitoManual = !state.incognitoManual;
  syncIncognitoUI();
  toast(state.incognitoManual
    ? '🕵 Инкогнито включён: история, запросы, прогресс и URL не сохраняются'
    : 'Режим инкогнито выключен');
});
el.btnIncognitoWipe?.addEventListener('click', wipeIncognitoSession);
el.btnIncognitoExit?.addEventListener('click', wipeIncognitoSession);
el.btnWatchWipe?.addEventListener('click', wipeIncognitoSession);

el.btnUncensored.addEventListener('click', () => {
  const next = state.adultFilter === 'all' ? 'only18' : (state.adultFilter === 'only18' ? 'safe' : 'all');
  setAdultFilter(next, true);
  const msg = next === 'only18'
    ? '🕵 Инкогнито + 18+: только видео с серверной меткой 18+, без сохранения истории'
    : (next === 'safe' ? 'Включён безопасный поиск (18+ скрыты)' : 'Показываются все видео (без цензуры)');
  toast(msg);
});

const QUICK_TAGS = [
  'кино', 'музыка', 'игры', 'приколы', 'аниме', 'спорт', 'космос',
  'авто', 'подкаст', 'новости', 'природа', 'рецепты', '18+', '9:16',
];

function allCategories() {
  const list = LinkGen ? LinkGen.CATEGORIES : [{ id: 'Все', label: 'Все видео', icon: '✦' }];
  const ids = new Set(list.map((c) => c.id));
  const extra = [];
  for (const v of allLocalVideos()) {
    if (v.category && !ids.has(v.category)) {
      ids.add(v.category);
      extra.push({ id: v.category, label: v.category, icon: '•' });
    }
  }
  return [...list, ...extra];
}

function populateAddCategories() {
  const sel = $('#add-cat');
  if (!sel) return;
  const cats = allCategories().filter((c) => c.id !== 'Все');
  sel.innerHTML = cats.map((c) => `<option value="${esc(c.id)}">${esc(c.icon ? `${c.icon} ${c.label}` : c.label)}</option>`).join('')
    + '<option value="Моё">💾 Моё</option>';
}
populateAddCategories();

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
  const cats = (LinkGen ? LinkGen.CATEGORIES : []).filter((c) => c.id !== 'Все');
  el.sideCats.innerHTML = cats.map((c) => `
    <button type="button" class="side-cat-btn${state.category === c.id ? ' is-active' : ''}" data-sidecat="${esc(c.id)}">
      <span>${esc(c.icon)} ${esc(c.label)}</span>
    </button>`).join('');
}

el.sideCats?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-sidecat]');
  if (!btn) return;
  state.category = btn.dataset.sidecat;
  if (state.category === '18+ Без фильтра') {
    setAdultFilter('only18', false);
  } else if (state.adultFilter === 'only18') {
    setAdultFilter('all', false);
  }
  if (['favorites', 'later', 'queue', 'history', 'local'].includes(state.nav)) setNav('home', false);
  if (!el.viewWatch.hidden) navigateToHome(true);
  else renderAll(true);
  closeMobileSidebar();
});

/* ---------------- чипсы категорий, тегов и фильтров ---------------- */
function renderChips() {
  const cats = LinkGen ? LinkGen.CATEGORIES : [{ id: 'Все', label: 'Все видео', icon: '✦' }];
  el.chips.innerHTML = cats.map((c) =>
    `<button type="button" class="chip${c.id === state.category ? ' is-active' : ''}" data-cat="${esc(c.id)}"><span>${esc(c.icon)}</span> ${esc(c.label)}</button>`
  ).join('');
}

function renderTagChips() {
  if (!el.tagChips) return;
  const activeSet = new Set(state.tags);
  el.tagChips.innerHTML = QUICK_TAGS.map((t) =>
    `<button type="button" class="tag-chip${activeSet.has(t) ? ' is-active' : ''}" data-qtag="${esc(t)}">#${esc(t)}</button>`
  ).join('');
}

function toggleTagFilter(tag) {
  const clean = String(tag || '').trim().toLowerCase().replace(/^#/, '');
  if (!clean) return;
  const idx = state.tags.indexOf(clean);
  if (idx >= 0) state.tags.splice(idx, 1);
  else state.tags.push(clean);
  renderAll(true);
}

function renderActivePills() {
  const pills = [];
  if (state.category !== 'Все') pills.push({ type: 'cat', label: `Категория: ${state.category}` });
  if (state.query.trim()) pills.push({ type: 'query', label: `Запрос: «${state.query.trim()}»` });
  for (const t of state.tags) pills.push({ type: 'tag', val: t, label: `#${t}` });
  if (state.webEngine !== 'all') pills.push({ type: 'engine', label: `Индекс: ${state.webEngine}` });
  if (state.adultFilter === 'only18') pills.push({ type: 'age', label: '🔞 Только 18+ (метки API)' });
  if (state.adultFilter === 'safe') pills.push({ type: 'age', label: '🔒 Только безопасные' });
  if (state.format !== 'all') pills.push({ type: 'format', label: state.format === 'portrait' ? '9:16' : '16:9' });
  if (state.quality !== 'all') pills.push({ type: 'quality', label: 'HD 720p+' });
  if (state.length !== 'all') pills.push({ type: 'length', label: { short: 'Короткие', mid: 'Средние', long: 'Длинные' }[state.length] });
  el.activePills.innerHTML = pills.map((p) =>
    `<span class="active-pill">${esc(p.label)}<button type="button" data-clear-pill="${esc(p.type)}" data-val="${esc(p.val || '')}" aria-label="Убрать">×</button></span>`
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
  if (clearPill === 'engine') { state.webEngine = 'all'; $('#filter-engine').value = 'all'; }
  if (clearPill === 'age') { setAdultFilter('all', false); }
  if (clearPill === 'format') { state.format = 'all'; $('#filter-format').value = 'all'; }
  if (clearPill === 'quality') { state.quality = 'all'; $('#filter-quality').value = 'all'; }
  if (clearPill === 'length') { state.length = 'all'; $('#filter-length').value = 'all'; }
  renderAll(true);
});

/* ---------------- история поиска, очередь и плотность сетки ---------------- */
function recordSearchHistory(q) {
  if (isIncognito()) return;
  const clean = String(q || '').trim();
  if (!clean || clean.length < 2 || LinkGen?.isSafeExternalUrl(clean)) return;
  store.searchHistory = [clean, ...store.searchHistory.filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, 12);
  persist.searchHistory();
}

function addToQueue(v) {
  if (!v || !v.id) return false;
  if (store.queue.some((x) => (typeof x === 'object' ? x.id : x) === v.id)) {
    toast('Уже в очереди');
    return false;
  }
  const snap = Object.assign({}, v);
  store.queue.push(snap);
  webVideosById.set(v.id, snap);
  persist.queue();
  updateNavBadges();
  renderQueuePanel();
  toast(`В очереди: ${v.title}`);
  return true;
}

function removeFromQueue(id) {
  store.queue = store.queue.filter((x) => (typeof x === 'object' ? x.id : x) !== id);
  persist.queue();
  updateNavBadges();
  renderQueuePanel();
}

function queueVideos() {
  return store.queue.map((x) => (typeof x === 'object' ? x : findVideo(x))).filter(Boolean);
}

function applyViewDensity() {
  const isList = store.settings.viewDensity === 'list';
  el.webGrid?.classList.toggle('is-list', isList);
  el.grid?.classList.toggle('is-list', isList);
  if (el.btnViewDensity) {
    el.btnViewDensity.textContent = isList ? '▦ Сетка' : '☰ Список';
    el.btnViewDensity.setAttribute('aria-pressed', String(isList));
  }
}
applyViewDensity();
el.btnViewDensity?.addEventListener('click', () => {
  store.settings.viewDensity = store.settings.viewDensity === 'list' ? 'grid' : 'list';
  persist.settings();
  applyViewDensity();
});

/* ---------------- полоса трендовых запросов ---------------- */
function normalizeTrendItem(t) {
  if (typeof t === 'string') return { label: t, q: t };
  return { label: String(t?.label || t?.q || ''), q: String(t?.q || t?.label || '') };
}

function renderTrendingStrip() {
  if (!el.trendingStrip || !LinkGen?.TRENDING_QUERIES) return;
  el.trendingStrip.innerHTML = LinkGen.TRENDING_QUERIES.map((raw) => {
    const t = normalizeTrendItem(raw);
    if (!t.q) return '';
    return `<button type="button" class="trend-chip" data-trend="${esc(t.q)}">🔥 ${esc(t.label)}</button>`;
  }).join('');
}
renderTrendingStrip();
el.trendingStrip?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-trend]');
  if (!btn) return;
  const q = btn.dataset.trend;
  state.query = q;
  el.search.value = q;
  el.searchClear.hidden = false;
  if (state.adultFilter === 'only18') setAdultFilter('all', false);
  if (state.category === '18+ Без фильтра') state.category = 'Все';
  recordSearchHistory(q);
  if (['favorites', 'later', 'queue', 'history', 'local', 'links'].includes(state.nav)) setNav('home', false);
  renderAll(true);
});

/* ---------------- баннер Hero Spotlight ---------------- */
function renderHeroSpotlight() {
  if (!el.heroSpotlight) return;
  const hideHero = Boolean(state.query.trim()) || !['home', 'web', 'trending'].includes(state.nav) || !webResults.length;
  if (hideHero) {
    el.heroSpotlight.hidden = true;
    heroVideo = null;
    return;
  }
  const pick = webResults.find((v) => v.poster && !String(v.poster).startsWith('data:')) || webResults[0];
  if (!pick) {
    el.heroSpotlight.hidden = true;
    return;
  }
  heroVideo = pick;
  el.heroSpotlight.hidden = false;
  el.heroBg.style.backgroundImage = `url("${pick.poster.replace(/"/g, '')}")`;
  el.heroThumb.src = pick.poster;
  el.heroThumb.dataset.fallback = pick.fallbackPoster || FALLBACK_POSTER;
  el.heroTitle.textContent = pick.title;
  el.heroMeta.textContent = `${pick.channel || pick.provider || 'Интернет'} • ${fmtNum(pick.views)} просм.${pick.duration ? ` • ${fmtTime(pick.duration)}` : ''}`;
  el.heroBadges.innerHTML = `
    <span class="hero-pill">✦ В фокусе</span>
    ${pick.provider ? `<span class="hero-pill is-blue">${esc(pick.provider)}</span>` : ''}
    ${pick.nsfw ? '<span class="hero-pill">18+</span>' : ''}`;
  el.heroFav.textContent = store.favs.has(pick.id) ? '★ В избранном' : '★ Избранное';
  bindPreviewFallbacks(el.heroSpotlight);
}

el.heroPlay?.addEventListener('click', () => {
  if (heroVideo) navigateToWatch(heroVideo.id);
});
el.heroThumbWrap?.addEventListener('click', () => {
  if (heroVideo) navigateToWatch(heroVideo.id);
});
el.heroQueue?.addEventListener('click', () => {
  if (heroVideo) addToQueue(heroVideo);
});
el.heroFav?.addEventListener('click', () => {
  if (!heroVideo) return;
  if (!videosById.has(heroVideo.id)) saveWebVideoToLibrary(heroVideo);
  toggleIn(store.favs, heroVideo.id, persist.favs, 'Добавлено в избранное', 'Убрано из избранного');
  el.heroFav.textContent = store.favs.has(heroVideo.id) ? '★ В избранном' : '★ Избранное';
  updateNavBadges();
});

/* ---------------- живые подсказки поиска (YouTube Suggest + история) ---------------- */
let suggestReqSeq = 0;
function buildSuggestHTML(q, remoteSuggestions = []) {
  const clean = q.toLowerCase().replace(/^#/, '');
  const items = [];
  if (!clean) {
    if (store.searchHistory.length) {
      for (const h of store.searchHistory.slice(0, 6)) {
        items.push({ kind: 'История', label: `↺ ${h}`, action: 'search', val: h });
      }
    }
    for (const raw of (LinkGen?.TRENDING_QUERIES || []).slice(0, 5)) {
      const t = normalizeTrendItem(raw);
      if (t.q) items.push({ kind: 'В тренде', label: `🔥 ${t.label}`, action: 'search', val: t.q });
    }
  } else {
    items.push({
      kind: state.uncensored ? 'Интернет · без цензуры' : 'Интернет',
      label: `Найти «${q}» по всему интернету`,
      action: 'search',
      val: q,
      isAction: true,
    });
    for (const rs of remoteSuggestions) {
      if (rs.toLowerCase() === clean) continue;
      items.push({ kind: 'YouTube подсказка', label: rs, action: 'search', val: rs });
      if (items.length >= 7) break;
    }
    for (const cat of (LinkGen ? LinkGen.CATEGORIES : [])) {
      if (cat.id !== 'Все' && cat.label.toLowerCase().includes(clean)) {
        items.push({ kind: 'Категория', label: `${cat.icon} ${cat.label}`, action: 'cat', val: cat.id });
      }
    }
    for (const t of QUICK_TAGS) {
      if (t.includes(clean)) items.push({ kind: 'Тег', label: `#${t}`, action: 'tag', val: t });
    }
    for (const v of [...webResults, ...allLocalVideos()]) {
      if (v.title.toLowerCase().includes(clean)) {
        items.push({ kind: v.provider || 'Видео', label: v.title, action: 'watch', val: v.id });
      }
      if (items.length >= 10) break;
    }
  }
  return items.map((it) => `
    <button type="button" class="suggest-item${it.isAction ? ' is-action' : ''}" role="option"
            data-sug-act="${esc(it.action)}" data-sug-val="${esc(it.val)}">
      <span>${esc(it.label)}</span>
      <span class="suggest-kind">${esc(it.kind)}</span>
    </button>`).join('');
}

function renderSuggest() {
  const q = el.search.value.trim();
  const html = buildSuggestHTML(q, []);
  if (!html) {
    el.searchSuggest.hidden = true;
    el.search.setAttribute('aria-expanded', 'false');
    return;
  }
  el.searchSuggest.innerHTML = html;
  el.searchSuggest.hidden = false;
  el.search.setAttribute('aria-expanded', 'true');

  if (q.length >= 2 && LinkGen?.fetchSearchSuggestions) {
    const seq = ++suggestReqSeq;
    LinkGen.fetchSearchSuggestions(q).then((list) => {
      if (seq !== suggestReqSeq || el.searchSuggest.hidden || el.search.value.trim() !== q) return;
      if (list && list.length) el.searchSuggest.innerHTML = buildSuggestHTML(q, list);
    }).catch(() => {});
  }
}

el.searchSuggest?.addEventListener('mousedown', (e) => {
  const btn = e.target.closest('[data-sug-act]');
  if (!btn) return;
  e.preventDefault();
  const { sugAct, sugVal } = btn.dataset;
  el.searchSuggest.hidden = true;
  if (sugAct === 'search') {
    state.query = sugVal;
    el.search.value = sugVal;
    el.searchClear.hidden = !sugVal;
    recordSearchHistory(sugVal);
    if (['favorites', 'later', 'queue', 'history', 'local', 'links'].includes(state.nav)) setNav('home', false);
    if (state.mode === 'videos' || state.mode === 'links') setViewMode('all', false);
    if (!el.viewWatch.hidden) navigateToHome(true);
    else renderAll(true);
  } else if (sugAct === 'cat') {
    state.category = sugVal;
    state.query = ''; el.search.value = ''; el.searchClear.hidden = true;
    renderAll(true);
  } else if (sugAct === 'tag') {
    state.query = ''; el.search.value = ''; el.searchClear.hidden = true;
    if (!state.tags.includes(sugVal)) state.tags.push(sugVal);
    renderAll(true);
  } else if (sugAct === 'watch') {
    navigateToWatch(sugVal);
  }
});
document.addEventListener('click', (e) => {
  if (!e.target.closest('.search')) {
    el.searchSuggest.hidden = true;
    el.search.setAttribute('aria-expanded', 'false');
  }
});

/* ---------------- карточки видео ---------------- */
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

function cardHTML(v, opts = {}) {
  const inRail = Boolean(opts.inRail);
  const isWeb = Boolean(opts.isWeb);
  const ratio = progressOf(v);
  const q = qualityBadge(v);
  const hasPlayable = (Array.isArray(v.sources) && v.sources.length > 0 && v.sources[0].src) || Boolean(v.embedUrl);
  const isExternalOnly = !hasPlayable && Boolean(v.externalUrl);
  const href = isExternalOnly ? v.externalUrl : `#/watch/${encodeURIComponent(v.id)}`;
  const extAttrs = isExternalOnly ? ' target="_blank" rel="noopener noreferrer"' : '';
  const channel = v.channel || v.category || 'AfterDark';
  const hoverSrc = Array.isArray(v.sources) && v.sources[0]?.src ? v.sources[0].src : '';

  return `<article class="card${v.orientation === 'portrait' ? ' is-portrait' : ''}" data-card="${esc(v.id)}">
    <a class="card-link" href="${esc(href)}"${extAttrs} aria-label="${esc(v.title)}">
      <div class="thumb">
        <img src="${esc(v.poster)}"${v.fallbackPoster ? ` data-fallback="${esc(v.fallbackPoster)}"` : ''} alt="" loading="lazy" decoding="async" width="480" height="270">
        ${hoverSrc ? `<video muted loop playsinline preload="none" data-src="${esc(hoverSrc)}" aria-hidden="true"></video>` : ''}
        ${isWeb && v.provider ? `<span class="badge-web" data-prov="${esc(v.provider)}">${esc(v.provider)}</span>` : (q ? `<span class="badge-q">${esc(q)}</span>` : '')}
        ${v.nsfw ? `<span class="badge-nsfw" title="${esc(v.nsfwReason || 'Пометка 18+ от API')}">18+</span>` : (isExternalOnly ? `<span class="badge-ext">↗ ${esc(LinkGen ? LinkGen.hostLabel(v.externalUrl) : 'Сайт')}</span>` : '')}
        ${v.orientation === 'portrait' ? '<span class="badge-vert">9:16</span>' : ''}
        ${v.duration ? `<span class="badge-dur">${fmtTime(v.duration)}</span>` : ''}
        ${ratio ? `<span class="card-progress"><i style="width:${(ratio * 100).toFixed(1)}%"></i></span>` : ''}
      </div>
      <div class="card-body">
        <div class="card-title">${esc(v.title)}</div>
        <div class="channel-row">
          <span class="channel-ava" aria-hidden="true">${esc(initials(channel))}</span>
          <span class="channel-name">${esc(channel)}</span>
        </div>
        <div class="card-meta"><span>${fmtNum(v.views)} просм.</span><span>•</span><span>${fmtAgo(v.addedDaysAgo)}</span>${v.rating ? `<span>•</span><span>★ ${Number(v.rating).toFixed(1)}</span>` : ''}</div>
      </div>
    </a>
    <div class="card-actions">
      <button type="button" class="mini-btn" data-action="queue" data-id="${esc(v.id)}" title="Добавить в очередь">＋ Очередь</button>
      <button type="button" class="mini-btn" data-action="fav" data-id="${esc(v.id)}" aria-pressed="${store.favs.has(v.id)}">${store.favs.has(v.id) ? '★' : '☆'}</button>
      <button type="button" class="mini-btn" data-action="later" data-id="${esc(v.id)}" aria-pressed="${store.later.has(v.id)}">${store.later.has(v.id) ? '◷ ✓' : '◷'}</button>
      ${v.channel ? `<button type="button" class="mini-btn" data-action="channel" data-channel="${esc(v.channel)}" title="Найти видео канала">Канал</button>` : ''}
      ${isWeb ? `<button type="button" class="mini-btn" data-action="save-web" data-id="${esc(v.id)}" title="Сохранить в локальную библиотеку">💾</button>` : ''}
      ${isCustom(v.id) ? `<button type="button" class="mini-btn" data-action="del-custom" data-id="${esc(v.id)}" title="Удалить">🗑</button>` : ''}
      ${inRail ? `<button type="button" class="mini-btn" data-action="drop" data-id="${esc(v.id)}">✕</button>` : ''}
    </div>
  </article>`;
}

function bindPreviewFallbacks(root) {
  $$('img[data-fallback]', root).forEach((img) => {
    img.addEventListener('error', () => {
      const fb = img.dataset.fallback;
      if (fb && img.src !== fb) img.src = fb;
    }, { once: true });
  });
}

/* ---------------- живой поиск видео по интернету ---------------- */
let webAbort = null;

function renderEngineStatsBar() {
  if (!el.engineStatsBar) return;
  const entries = Object.entries(webEngineCounts).filter(([, c]) => c > 0);
  if (!entries.length) {
    el.engineStatsBar.hidden = true;
    return;
  }
  const total = webRawResults.length;
  el.engineStatsBar.hidden = false;
  el.engineStatsBar.innerHTML =
    `<button type="button" class="eng-pill${activeProviderFilter === 'all' ? ' is-active' : ''}" data-prov-filter="all">Все источники <b>${total}</b></button>`
    + entries.map(([name, count]) =>
      `<button type="button" class="eng-pill${activeProviderFilter === name ? ' is-active' : ''}" data-prov-filter="${esc(name)}">${esc(name)} <b>${count}</b></button>`
    ).join('');
}

function rerenderWebGridFiltered() {
  const ranked = LinkGen?.rankAndFilterVideos
    ? LinkGen.rankAndFilterVideos(webRawResults, state, activeProviderFilter)
    : webRawResults;
  webResults = ranked;
  el.webGrid.innerHTML = ranked.length
    ? ranked.map((v) => cardHTML(v, { isWeb: true })).join('')
    : '<p class="modal-note">По текущим фильтрам ничего не найдено. Сбросьте фильтр источника или длины.</p>';
  bindPreviewFallbacks(el.webGrid);
  applyViewDensity();
  renderHeroSpotlight();
  renderEngineStatsBar();
}

el.engineStatsBar?.addEventListener('click', (e) => {
  const pill = e.target.closest('[data-prov-filter]');
  if (!pill) return;
  activeProviderFilter = pill.dataset.provFilter;
  rerenderWebGridFiltered();
});

function renderSkeletons(count = 8) {
  return Array.from({ length: count }, () => `
    <div class="skeleton-card" aria-hidden="true">
      <div class="skeleton-thumb"></div>
      <div class="skeleton-line"></div>
      <div class="skeleton-line short"></div>
    </div>`).join('');
}

async function runWebSearch(append = false) {
  if (!LinkGen || !el.webGrid) return;
  const showWeb = (state.mode === 'all' || state.mode === 'web')
    && !['links', 'favorites', 'later', 'queue', 'history', 'local'].includes(state.nav);
  el.webSection.hidden = !showWeb;
  if (!showWeb) {
    if (el.heroSpotlight) el.heroSpotlight.hidden = true;
    return;
  }

  if (webAbort) webAbort.abort();
  webAbort = new AbortController();
  const { signal } = webAbort;

  if (!append) {
    webPage = 0;
    webResults = [];
    webRawResults = [];
    webEngineCounts = {};
    activeProviderFilter = 'all';
    el.webGrid.innerHTML = renderSkeletons(8);
    el.loadMoreWrap.hidden = true;
    el.webNotices.hidden = true;
    if (el.engineStatsBar) el.engineStatsBar.hidden = true;
  } else {
    el.btnLoadMore.disabled = true;
    el.btnLoadMore.textContent = 'Загружаем…';
  }

  const ctx = LinkGen.buildContext(state);
  const label = ctx.cleanQuery
    ? `по запросу «${ctx.cleanQuery}»`
    : (ctx.categoryLabel !== 'Все' ? `в категории «${ctx.categoryLabel}»` : 'популярное со всего интернета');
  const modeLabel = state.adultFilter === 'only18'
    ? 'строгий фильтр 18+ · только серверные метки NSFW/Explicit'
    : (state.uncensored ? 'без цензуры' : 'безопасный поиск');
  el.webTitle.textContent = ctx.cleanQuery
    ? `Результаты: «${ctx.cleanQuery}»`
    : (state.adultFilter === 'only18' ? '🔞 Видео с пометкой 18+ (API)' : 'Видео из интернета');
  el.webSub.textContent = `Автопоиск ${label} (${modeLabel})…`;
  el.webGrid.classList.toggle('is-shorts', state.nav === 'shorts');

  const seenOnGrid = new Set(append ? webRawResults.map((x) => x.id) : []);

  const onBatch = (batch, stats, counts) => {
    if (signal.aborted || !Array.isArray(batch) || !batch.length) return;
    const unique = batch.filter((x) => x && !seenOnGrid.has(x.id));
    if (!unique.length) return;
    for (const item of unique) {
      seenOnGrid.add(item.id);
      webVideosById.set(item.id, item);
      webRawResults.push(item);
    }
    if (counts) webEngineCounts = Object.assign({}, counts);
    else {
      webEngineCounts = {};
      for (const it of webRawResults) {
        const p = it.provider || 'Интернет';
        webEngineCounts[p] = (webEngineCounts[p] || 0) + 1;
      }
    }
    rerenderWebGridFiltered();
    const statsStr = stats && stats.length ? ` (${stats.join(' · ')})` : '';
    el.webSub.textContent = `Найдено ${webRawResults.length} видео ${label}${statsStr}`;
    el.loadMoreWrap.hidden = webRawResults.length < 6;
    el.webNotices.hidden = true;
  };

  const res = await LinkGen.searchInternetVideos(state, webPage, signal, onBatch);
  if (res.aborted || signal.aborted) return;

  el.btnLoadMore.disabled = false;
  el.btnLoadMore.textContent = 'Загрузить ещё видео';

  const fresh = res.items || [];
  if (fresh.length) {
    onBatch(fresh, res.stats, res.counts);
  }

  const statsStr = res.stats && res.stats.length ? ` (${res.stats.join(' · ')})` : '';
  if (webRawResults.length) {
    el.webSub.textContent = `Найдено ${webRawResults.length} видео ${label}${statsStr}`;
    el.loadMoreWrap.hidden = fresh.length < 4;
    el.webNotices.hidden = true;
  } else if (state.adultFilter === 'only18') {
    webRawResults = [];
    webResults = [];
    if (el.heroSpotlight) el.heroSpotlight.hidden = true;
    el.webGrid.innerHTML = `<div class="compact-empty" style="grid-column:1/-1">
      <span>По этому запросу открытые API не вернули видео с подтверждённой серверной пометкой <b>18+ / NSFW / Explicit</b> (обычные ролики скрыты).</span>
      <div style="display:flex;gap:0.45rem;flex-wrap:wrap">
        <button class="btn btn-sm btn-primary" type="button" data-action="feed-18">🔞 Общая лента 18+</button>
        <button class="btn btn-sm" type="button" data-action="broaden-age">🌐 Искать по всем видео</button>
      </div>
    </div>`;
    el.webSub.textContent = `0 видео с официальной пометкой 18+ ${label}`;
    el.loadMoreWrap.hidden = true;
    el.webNotices.hidden = true;
  } else {
    const fallbackLocal = allLocalVideos();
    const matchedLocal = filteredLocal();
    const pick = matchedLocal.length ? matchedLocal : fallbackLocal;
    webRawResults = pick;
    webResults = pick;
    el.webGrid.innerHTML = pick.map((v) => cardHTML(v, { isWeb: false })).join('');
    bindPreviewFallbacks(el.webGrid);
    applyViewDensity();
    renderHeroSpotlight();
    el.webSub.textContent = navigator.onLine === false
      ? 'Нет подключения к интернету — показаны локальные видео'
      : `Показаны доступные видео ${label}`;
    el.loadMoreWrap.hidden = true;
    el.webNotices.hidden = true;
  }
}

el.btnLoadMore?.addEventListener('click', () => {
  webPage += 1;
  runWebSearch(true);
});
$('#web-refresh')?.addEventListener('click', () => {
  LinkGen?.clearFeedCache();
  runWebSearch(false);
  toast('Поиск в интернете обновлён');
});

/* ---------------- карточки всех видеохостингов и своих источников ---------------- */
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
async function renderAutoLinks() {
  if (!LinkGen || !el.autolinksGrid) return;
  const forceShowLinks = state.nav === 'links' || state.mode === 'links';
  const showAuto = (forceShowLinks || !isIncognito())
    && (state.mode === 'all' || state.mode === 'links')
    && !['favorites', 'later', 'queue', 'history', 'local'].includes(state.nav);
  el.autolinksSection.hidden = !showAuto;
  if (!showAuto) return;

  const isPrimary = state.nav === 'links' || state.mode === 'links';
  el.autolinksSection.classList.toggle('is-primary', isPrimary);

  const enabled = store.sources.filter((s) => s && s.enabled);
  const ctx = LinkGen.buildContext(state);
  el.autolinksSub.textContent = `Запрос: «${ctx.query}» · ${state.uncensored ? 'без цензуры' : 'безопасный поиск'} · активных источников: ${enabled.length}`;

  autoItemsById.clear();
  const syncCards = [];
  const feedSources = [];

  for (const src of enabled) {
    if (src.type === 'feed') feedSources.push(src);
    else syncCards.push(...LinkGen.generateTemplateCards(src, state));
  }
  for (const item of syncCards) autoItemsById.set(item.id, item);

  el.autolinksGrid.innerHTML = syncCards.length
    ? syncCards.map((item) => autoCardHTML(item)).join('')
    : '<p class="modal-note">Источники отключены. Включите их в «⚙ Источники».</p>';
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
    if (res.error) notices.push(`<div class="feed-notice"><span><b>${esc(res.source.name)}:</b> ${esc(res.error)}</span><a href="${esc(res.url)}" target="_blank" rel="noopener noreferrer">Открыть ↗</a></div>`);
    else if (res.items.length) extraCards.push(...res.items);
  }
  if (notices.length) { el.feedNotices.innerHTML = notices.join(''); el.feedNotices.hidden = false; }
  if (extraCards.length) {
    for (const item of extraCards) autoItemsById.set(item.id, item);
    el.autolinksGrid.insertAdjacentHTML('beforeend', extraCards.map((item) => autoCardHTML(item)).join(''));
    bindPreviewFallbacks(el.autolinksGrid);
  }
}

/* ---------------- локальный и библиотечный каталог ---------------- */
function filteredLocal() {
  let list = allLocalVideos();
  if (state.nav === 'favorites') list = [...allLocalVideos(), ...webResults.filter((w) => !videosById.has(w.id))].filter((v) => store.favs.has(v.id));
  if (state.nav === 'later') list = [...allLocalVideos(), ...webResults.filter((w) => !videosById.has(w.id))].filter((v) => store.later.has(v.id));
  if (state.nav === 'queue') list = queueVideos();
  if (state.nav === 'history') list = allLocalVideos().filter((v) => Boolean(store.progress[v.id]));
  if (state.nav === 'shorts') list = list.filter((v) => v.orientation === 'portrait');

  if (state.format !== 'all') list = list.filter((v) => v.orientation === state.format);
  if (state.quality === 'hd') list = list.filter((v) => isHD(v));

  const tokens = LinkGen
    ? LinkGen.parseQueryTokens(state.query, state.tags)
    : { words: state.query.trim() ? [state.query.trim().toLowerCase()] : [], tags: state.tags };

  if (tokens.words.length || tokens.tags.length) {
    list = list.filter((v) => {
      const hay = `${v.title} ${v.category} ${(v.tags || []).join(' ')} ${v.description || ''}`.toLowerCase();
      return tokens.words.every((w) => hay.includes(w)) && tokens.tags.every((t) => hay.includes(t));
    });
  }
  const by = {
    popular: (a, b) => b.views - a.views,
    new: (a, b) => a.addedDaysAgo - b.addedDaysAgo,
    rating: (a, b) => b.rating - a.rating,
    long: (a, b) => b.duration - a.duration,
    short: (a, b) => a.duration - b.duration,
    az: (a, b) => a.title.localeCompare(b.title, 'ru'),
  }[state.sort];
  return state.nav === 'queue' ? list : list.sort(by);
}

const NAV_TITLES = {
  home: 'Главная — видео со всего интернета',
  web: 'Поиск видео в интернете',
  trending: 'В тренде сейчас',
  shorts: 'Короткие 9:16',
  links: 'Поиск по всем видеохостингам',
  favorites: 'Избранное',
  later: 'Смотреть позже',
  queue: 'Очередь воспроизведения',
  history: 'История просмотра',
  local: 'Сохранённые и локальные видео',
};

function syncUrlHash(syncHash = false) {
  if (isIncognito()) {
    scrubAddressBar();
    return;
  }
  if (!LinkGen || !syncHash) return;
  if (el.viewWatch.hidden && !location.hash.startsWith('#/watch/')) {
    try { history.replaceState(null, '', LinkGen.buildFilterHash(state)); } catch { /* file:// */ }
  }
}

function renderLocalGrid() {
  const isLibrary = ['favorites', 'later', 'queue', 'history', 'local'].includes(state.nav);
  const showLocal = isLibrary || state.mode === 'videos' || (state.mode === 'all' && state.nav !== 'links' && state.nav !== 'web');
  el.catalogWrap.hidden = !showLocal;
  if (!showLocal) return;

  const list = filteredLocal();
  el.grid.classList.toggle('is-shorts', state.nav === 'shorts');
  el.localTitle.textContent = isLibrary ? (NAV_TITLES[state.nav] || 'Библиотека') : 'Сохранённые и локальные ролики';
  el.grid.innerHTML = list.map((v) => cardHTML(v)).join('');
  bindPreviewFallbacks(el.grid);
  applyViewDensity();

  const showEmpty = list.length === 0 && (isLibrary || state.mode === 'videos');
  el.empty.hidden = !showEmpty;
  if (!isLibrary && state.mode === 'all' && list.length === 0) {
    el.catalogWrap.hidden = true;
  }
}

function renderContinue() {
  const items = allLocalVideos()
    .filter((v) => progressOf(v) > 0)
    .sort((a, b) => (store.progress[b.id]?.at || 0) - (store.progress[a.id]?.at || 0))
    .slice(0, 12);
  el.continueShelf.hidden = items.length === 0 || state.nav !== 'home' || Boolean(state.query.trim());
  el.continueRail.innerHTML = items.map((v) => cardHTML(v, { inRail: true })).join('');
}

function updateNavBadges() {
  el.favCount.hidden = store.favs.size === 0;
  el.favCount.textContent = store.favs.size;
  el.laterCount.hidden = store.later.size === 0;
  el.laterCount.textContent = store.later.size;
  if (el.queueCount) {
    el.queueCount.hidden = store.queue.length === 0;
    el.queueCount.textContent = store.queue.length;
  }
  const histLen = Object.keys(store.progress).length;
  el.histCount.hidden = histLen === 0;
  el.histCount.textContent = histLen;
  if (el.sourcesCount) el.sourcesCount.textContent = store.sources.filter((s) => s && s.enabled).length;
}

function checkUrlQuickBar() {
  if (!el.urlQuickBar || !LinkGen) return;
  const q = state.query.trim();
  const isUrl = LinkGen.isSafeExternalUrl(q);
  if (!isUrl) {
    el.urlQuickBar.hidden = true;
    return;
  }
  const embed = LinkGen.parseVideoEmbedUrl(q);
  const direct = /\.(mp4|webm|ogg|mov|m4v)(\?|$)/i.test(q);
  if (embed || direct) {
    el.urlQuickText.textContent = embed
      ? `Распознано видео ${embed.platform} — можно сразу включить во встроенном плеере.`
      : 'Обнаружен прямой видеофайл — можно сразу воспроизвести в плеере.';
    el.urlQuickBar.hidden = false;
  } else {
    el.urlQuickBar.hidden = true;
  }
}

function playPastedUrl(rawUrl) {
  if (!LinkGen || !LinkGen.isSafeExternalUrl(rawUrl)) return false;
  const embed = LinkGen.parseVideoEmbedUrl(rawUrl);
  const direct = /\.(mp4|webm|ogg|mov|m4v)(\?|$)/i.test(rawUrl);
  if (!embed && !direct) return false;
  const id = 'quick-' + Date.now().toString(36);
  const title = embed ? `Видео с ${embed.platform}` : LinkGen.hostLabel(rawUrl);
  const poster = embed?.poster || LinkGen.generatePreviewDataUrl({ title, category: 'Видео', sourceName: embed ? embed.platform : 'Видео' });
  const item = {
    id, title, category: 'Моё', tags: ['ссылка'], duration: 0,
    orientation: embed?.orientation || 'landscape',
    poster, fallbackPoster: poster,
    sources: direct ? [{ label: 'Авто', src: rawUrl }] : [],
    embedUrl: embed ? embed.embedUrl : '',
    externalUrl: rawUrl,
    channel: embed ? embed.platform : LinkGen.hostLabel(rawUrl),
    provider: embed ? embed.platform : 'Прямой поток',
    views: 0, likes: 0, rating: 5, addedDaysAgo: 0,
    description: `Открыто по прямой ссылке: ${rawUrl}`,
  };
  webVideosById.set(id, item);
  navigateToWatch(id);
  return true;
}

el.urlQuickOpen?.addEventListener('click', () => playPastedUrl(state.query.trim()));

function renderAll(triggerWebSearch = false, syncHash = true) {
  el.catalogTitle.textContent = state.query.trim()
    ? `Поиск: «${state.query.trim()}»`
    : (state.category !== 'Все' ? `${state.category} — видео` : (NAV_TITLES[state.nav] || 'Главная'));
  el.resultLine.textContent = state.uncensored
    ? 'Автопоиск без цензуры · YouTube · Dailymotion · HD Клипы · PeerTube · Odysee · Archive · Wikimedia · Rutube · Coub'
    : 'Безопасный автопоиск включён · переключить можно в шапке';

  renderChips();
  renderTagChips();
  renderActivePills();
  checkUrlQuickBar();
  renderSideCategories();
  updateNavBadges();
  renderContinue();
  renderLocalGrid();
  renderAutoLinks();
  syncIncognitoUI();
  syncUrlHash(syncHash);
  if (triggerWebSearch) runWebSearch(false);
}

function toggleIn(set, id, persistFn, onText, offText) {
  const on = !set.has(id);
  if (on) set.add(id); else set.delete(id);
  persistFn();
  toast(on ? onText : offText);
  return on;
}

function saveWebVideoToLibrary(v) {
  if (!v) return;
  if (store.custom.some((x) => x.id === v.id)) { toast('Уже сохранено в «Сохранённые»'); return; }
  const copy = Object.assign({}, v, { addedDaysAgo: 0 });
  store.custom.push(copy);
  persist.custom();
  rebuildIndex();
  toast('Видео сохранено в «Сохранённые»');
}

/* Делегирование кнопок на карточках + приватный перехват переходов в инкогнито */
document.addEventListener('click', (e) => {
  const watchAnchor = e.target.closest('a[href^="#/watch/"]');
  if (watchAnchor && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
    const rawHref = watchAnchor.getAttribute('href') || '';
    const m = rawHref.match(/^#\/watch\/([^?]+)(?:\?(.*))?$/);
    if (m) {
      const targetId = decodeURIComponent(m[1]);
      const targetVid = findVideo(targetId);
      if (isIncognito() || targetVid?.nsfw) {
        e.preventDefault();
        const qs = new URLSearchParams(m[2] || '');
        const t = qs.has('t') ? Number(qs.get('t')) : null;
        openWatch(targetId, Number.isFinite(t) ? t : null);
        return;
      }
    }
  }
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const { action, id } = btn.dataset;
  if (action === 'broaden-age') {
    if (state.category === '18+ Без фильтра') state.category = 'Все';
    setAdultFilter('all', true);
    toast('Показываются все видео (без цензуры)');
    return;
  }
  if (action === 'feed-18') {
    state.query = '';
    if (el.search) el.search.value = '';
    if (el.searchClear) el.searchClear.hidden = true;
    setAdultFilter('only18', true);
    return;
  }
  if (action === 'queue') {
    const v = findVideo(id);
    if (v) addToQueue(v);
    return;
  }
  if (action === 'channel') {
    const ch = btn.dataset.channel;
    if (ch) {
      state.query = ch;
      el.search.value = ch;
      el.searchClear.hidden = false;
      recordSearchHistory(ch);
      if (!el.viewWatch.hidden) navigateToHome(true);
      else renderAll(true);
      toast(`Поиск канала: ${ch}`);
    }
    return;
  }
  if (action === 'fav') {
    const v = findVideo(id);
    if (v && !videosById.has(id)) saveWebVideoToLibrary(v);
    toggleIn(store.favs, id, persist.favs, 'Добавлено в избранное', 'Убрано из избранного');
  }
  if (action === 'later') {
    const v = findVideo(id);
    if (v && !videosById.has(id)) saveWebVideoToLibrary(v);
    toggleIn(store.later, id, persist.later, 'Отложено на потом', 'Убрано из списка «Позже»');
  }
  if (action === 'save-web') {
    saveWebVideoToLibrary(findVideo(id));
  }
  if (action === 'drop') { delete store.progress[id]; persist.progress(); }
  if (action === 'del-custom') {
    store.custom = store.custom.filter((v) => v.id !== id);
    store.favs.delete(id); store.later.delete(id); store.likes.delete(id);
    persist.custom(); persist.favs(); persist.later(); persist.likes();
    rebuildIndex();
    toast('Удалено из сохранённых');
  }
  if (action === 'copy-auto') {
    const item = autoItemsById.get(id);
    if (item) copyText(absoluteUrlFor(item.url), 'Ссылка скопирована');
    return;
  }
  if (action === 'save-auto') {
    const item = autoItemsById.get(id);
    if (!item) return;
    const savedUrl = item.kind === 'external' ? item.url : absoluteUrlFor(item.url);
    const hasDirect = Boolean(item.videoUrl);
    store.custom.push({
      id: 'link-' + Date.now().toString(36),
      title: item.title,
      category: item.category || 'Моё',
      tags: item.tags?.length ? item.tags : ['ссылка'],
      duration: item.duration || 0,
      orientation: item.orientation || 'landscape',
      poster: item.poster || item.fallbackPoster || FALLBACK_POSTER,
      sources: hasDirect ? [{ label: 'Авто', src: item.videoUrl }] : [],
      externalUrl: hasDirect ? '' : savedUrl,
      channel: item.sourceName,
      views: 0, likes: 0, rating: 0, addedDaysAgo: 0,
      description: `Источник: ${item.sourceName}`,
    });
    persist.custom();
    rebuildIndex();
    toast('Сохранено в каталог');
  }
  if (current && id === current.id) syncWatchActions();
  renderAll(false, false);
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
  else if (nav === 'web') setViewMode('web', false);
  else if (['favorites', 'later', 'queue', 'history', 'local'].includes(nav)) setViewMode('videos', false);
  else setViewMode('all', false);

  el.navBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.nav === nav));
  if (doRender) {
    if (!el.viewWatch.hidden) navigateToHome(true);
    else renderAll(true);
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
  if (doRender) renderAll(mode === 'web' || mode === 'all');
}

el.navBtns.forEach((btn) => btn.addEventListener('click', () => setNav(btn.dataset.nav)));
el.viewTabs.forEach((tab) => tab.addEventListener('click', () => {
  if (['favorites', 'later', 'history', 'local', 'links'].includes(state.nav) && tab.dataset.mode !== 'links') {
    state.nav = 'home';
    el.navBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.nav === 'home'));
  }
  setViewMode(tab.dataset.mode);
}));

el.chips.addEventListener('click', (e) => {
  const chip = e.target.closest('[data-cat]');
  if (!chip) return;
  state.category = chip.dataset.cat;
  if (state.category === '18+ Без фильтра') {
    setAdultFilter('only18', false);
  } else if (state.adultFilter === 'only18') {
    setAdultFilter('all', false);
  }
  renderAll(true);
});
el.tagChips?.addEventListener('click', (e) => {
  const chip = e.target.closest('[data-qtag]');
  if (!chip) return;
  toggleTagFilter(chip.dataset.qtag);
});

el.copySelectionLink?.addEventListener('click', () => {
  copyText(absoluteUrlFor(LinkGen ? LinkGen.buildFilterHash(state) : location.hash), 'Ссылка на поиск скопирована');
});
$('#autolinks-refresh')?.addEventListener('click', () => {
  LinkGen?.clearFeedCache();
  renderAutoLinks();
  toast('Источники обновлены');
});
$('#autolinks-manage')?.addEventListener('click', () => openSourcesDialog());
$('#side-sources-open')?.addEventListener('click', () => { closeMobileSidebar(); openSourcesDialog(); });
$('#mnav-sources')?.addEventListener('click', () => openSourcesDialog());

let searchTimer = 0;
el.searchForm.addEventListener('submit', (e) => {
  e.preventDefault();
  clearTimeout(searchTimer);
  el.searchSuggest.hidden = true;
  state.query = el.search.value.trim();
  recordSearchHistory(state.query);
  if (playPastedUrl(state.query)) return;
  if (state.query && ['favorites', 'later', 'queue', 'history', 'local', 'links'].includes(state.nav)) setNav('home', false);
  if (state.query && (state.mode === 'videos' || state.mode === 'links')) setViewMode('all', false);
  if (!el.viewWatch.hidden) navigateToHome(true);
  else renderAll(true);
});
el.search.addEventListener('input', () => {
  el.searchClear.hidden = !el.search.value.trim();
  renderSuggest();
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    state.query = el.search.value.trim();
    if (state.query && ['favorites', 'later', 'queue', 'history', 'local', 'links'].includes(state.nav)) setNav('home', false);
    if (state.query && (state.mode === 'videos' || state.mode === 'links')) setViewMode('all', false);
    if (el.viewWatch.hidden) renderAll(true);
  }, 420);
});
el.search.addEventListener('focus', renderSuggest);
el.search.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { el.searchSuggest.hidden = true; el.search.blur(); }
});
el.searchClear.addEventListener('click', () => {
  clearTimeout(searchTimer);
  el.search.value = ''; state.query = ''; el.searchClear.hidden = true;
  el.searchSuggest.hidden = true;
  renderAll(true); el.search.focus();
});

$('#filter-engine').addEventListener('change', (e) => { state.webEngine = e.target.value; activeProviderFilter = 'all'; renderAll(true); });
$('#filter-age')?.addEventListener('change', (e) => { setAdultFilter(e.target.value, true); });
$('#filter-format').addEventListener('change', (e) => { state.format = e.target.value; if (webRawResults.length) rerenderWebGridFiltered(); renderAll(false); });
$('#filter-quality').addEventListener('change', (e) => { state.quality = e.target.value; renderAll(false); });
$('#filter-length').addEventListener('change', (e) => { state.length = e.target.value; if (webRawResults.length) rerenderWebGridFiltered(); renderAll(false); });
$('#sort').addEventListener('change', (e) => { state.sort = e.target.value; if (webRawResults.length) rerenderWebGridFiltered(); renderAll(false); });

function resetAllFilters() {
  Object.assign(state, {
    category: 'Все', query: '', tags: [], webEngine: 'all', adultFilter: 'all', uncensored: true,
    format: 'all', length: 'all', quality: 'all', sort: 'popular',
  });
  store.settings.adultFilter = 'all';
  store.settings.uncensored = true;
  persist.settings();
  syncUncensoredUI();
  el.search.value = ''; el.searchClear.hidden = true;
  $('#filter-engine').value = 'all';
  $('#filter-format').value = 'all';
  $('#filter-quality').value = 'all';
  $('#filter-length').value = 'all';
  $('#sort').value = 'popular';
  renderAll(true);
}
$('#reset-filters')?.addEventListener('click', resetAllFilters);
$('#reset-filters-inline')?.addEventListener('click', resetAllFilters);
$('#clear-history').addEventListener('click', () => {
  store.progress = {}; persist.progress(); renderAll(false); toast('История очищена');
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

/* ---------------- плеер (HTML5 + Embed iframe) ---------------- */
const vid = el.video;

function applyTheater(on) {
  el.watchLayout.classList.toggle('is-theater', Boolean(on));
  el.btnTheater.setAttribute('aria-pressed', String(Boolean(on)));
  el.btnTheater.textContent = on ? '▭ Обычный' : '▭ Театр';
}
applyTheater(store.settings.theater);
el.btnTheater.addEventListener('click', () => {
  store.settings.theater = !store.settings.theater;
  persist.settings();
  applyTheater(store.settings.theater);
});

function upNext() {
  if (!current) return [];
  const qList = queueVideos().filter((v) => v.id !== current.id);
  const pool = [...qList, ...webResults, ...allLocalVideos()].filter((v) =>
    v.id !== current.id && ((v.sources && v.sources.length) || v.embedUrl)
  );
  const seen = new Set();
  return pool.filter((v) => !seen.has(v.id) && seen.add(v.id)).slice(0, 12);
}

function renderQueuePanel() {
  if (!el.queuePanel || !el.queueList) return;
  const qList = queueVideos();
  el.queuePanel.hidden = qList.length === 0;
  if (!qList.length) return;
  el.queueList.innerHTML = qList.map((v) => `
    <div class="side-card">
      <a class="side-thumb" href="#/watch/${encodeURIComponent(v.id)}">
        <img src="${esc(v.poster)}"${v.fallbackPoster ? ` data-fallback="${esc(v.fallbackPoster)}"` : ''} alt="" loading="lazy" decoding="async">
        ${v.duration ? `<span class="badge-dur">${fmtTime(v.duration)}</span>` : ''}
      </a>
      <span style="min-width:0;display:flex;flex-direction:column;gap:0.2rem">
        <a class="side-title" href="#/watch/${encodeURIComponent(v.id)}">${esc(v.title)}</a>
        <span class="side-meta">${esc(v.channel || v.provider || '')} <button type="button" class="mini-btn" data-qremove="${esc(v.id)}" style="margin-left:0.3rem">✕</button></span>
      </span>
    </div>`).join('');
  bindPreviewFallbacks(el.queueList);
}

el.queueList?.addEventListener('click', (e) => {
  const rm = e.target.closest('[data-qremove]');
  if (rm) { e.preventDefault(); removeFromQueue(rm.dataset.qremove); }
});
el.queueClear?.addEventListener('click', () => {
  store.queue = [];
  persist.queue();
  updateNavBadges();
  renderQueuePanel();
  toast('Очередь очищена');
});
el.queueShuffle?.addEventListener('click', () => {
  for (let i = store.queue.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [store.queue[i], store.queue[j]] = [store.queue[j], store.queue[i]];
  }
  persist.queue();
  renderQueuePanel();
  toast('Очередь перемешана');
});

let relatedAbort = null;
function renderSideListHTML(list) {
  el.sideList.innerHTML = list.map((v) => `
    <a class="side-card${v.orientation === 'portrait' ? ' is-portrait' : ''}" href="#/watch/${encodeURIComponent(v.id)}">
      <span class="side-thumb"><img src="${esc(v.poster)}"${v.fallbackPoster ? ` data-fallback="${esc(v.fallbackPoster)}"` : ''} alt="" loading="lazy" decoding="async">${v.duration ? `<span class="badge-dur">${fmtTime(v.duration)}</span>` : ''}</span>
      <span><span class="side-title">${esc(v.title)}</span>
      <span class="side-meta">${esc(v.channel || v.provider || v.category || '')} • ${fmtNum(v.views)} просм.</span></span>
    </a>`).join('');
  bindPreviewFallbacks(el.sideList);
  el.btnNext.disabled = list.length === 0;
}

function renderSide() {
  renderQueuePanel();
  const baseList = upNext();
  renderSideListHTML(baseList);

  if (LinkGen?.searchRelatedVideos && current) {
    if (relatedAbort) relatedAbort.abort();
    relatedAbort = new AbortController();
    const watchId = current.id;
    LinkGen.searchRelatedVideos(current, state.uncensored, relatedAbort.signal).then((rel) => {
      if (!current || current.id !== watchId || !Array.isArray(rel) || !rel.length) return;
      for (const r of rel) webVideosById.set(r.id, r);
      const merged = [];
      const seen = new Set([watchId]);
      for (const item of [...rel, ...baseList]) {
        if (!item || seen.has(item.id)) continue;
        seen.add(item.id);
        merged.push(item);
        if (merged.length >= 12) break;
      }
      renderSideListHTML(merged);
    }).catch(() => {});
  }

  if (LinkGen && current && el.watchAutolinks) {
    if (isIncognito()) {
      el.watchAutolinks.innerHTML = '';
      el.watchAutolinks.hidden = true;
      if (el.watchAutolinksHead) el.watchAutolinksHead.hidden = true;
    } else {
      el.watchAutolinks.hidden = false;
      if (el.watchAutolinksHead) el.watchAutolinksHead.hidden = false;
      const relState = {
        category: current.category || 'Все',
        query: current.title.split(/\s+/).slice(0, 4).join(' '),
        tags: [],
        uncensored: state.uncensored,
      };
      const cards = LinkGen.generateTemplateCards(LinkGen.DEFAULT_SOURCES[0], relState).slice(0, 5);
      el.watchAutolinks.innerHTML = cards.map((item) => `
        <a class="side-card" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">
          <span class="side-thumb"><img src="${esc(item.poster)}" alt="" loading="lazy" decoding="async"></span>
          <span><span class="side-title">${esc(item.title)}</span>
          <span class="side-meta">${esc(item.sourceName)} • ${esc(item.filterNote)}</span></span>
        </a>`).join('');
    }
  }
}

/* ---------------- локальные заметки с таймкодами ---------------- */
function renderNotes() {
  if (!el.notesList || !current) return;
  const list = store.notes[current.id] || [];
  if (!list.length) {
    el.notesList.innerHTML = '<p class="modal-note" style="margin:0">Пока нет заметок. Введите текст выше — таймкод привяжется автоматически.</p>';
    return;
  }
  el.notesList.innerHTML = list.map((n) => `
    <div class="note-item">
      <div class="note-body">
        <button type="button" class="note-time" data-seek-note="${Number(n.t) || 0}">${fmtTime(n.t || 0)}</button>
        <span class="note-text">${esc(n.text)}</span>
      </div>
      <button type="button" class="mini-btn" data-del-note="${esc(n.id)}" aria-label="Удалить заметку">✕</button>
    </div>`).join('');
}

el.notesForm?.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!current || !el.noteInput) return;
  const text = el.noteInput.value.trim();
  if (!text) return;
  const t = (!el.player.hidden && vid.currentTime) ? Math.floor(vid.currentTime) : 0;
  const list = store.notes[current.id] || [];
  list.unshift({ id: 'n-' + Date.now().toString(36), t, text, at: Date.now() });
  store.notes[current.id] = list.slice(0, 40);
  persist.notes();
  el.noteInput.value = '';
  renderNotes();
  toast('Заметка сохранена');
});

el.notesList?.addEventListener('click', (e) => {
  if (!current) return;
  const seekBtn = e.target.closest('[data-seek-note]');
  if (seekBtn && !el.player.hidden) {
    try { vid.currentTime = Number(seekBtn.dataset.seekNote) || 0; vid.play().catch(() => {}); } catch { /* noop */ }
    return;
  }
  const delBtn = e.target.closest('[data-del-note]');
  if (delBtn) {
    store.notes[current.id] = (store.notes[current.id] || []).filter((n) => n.id !== delBtn.dataset.delNote);
    persist.notes();
    renderNotes();
  }
});

/* ---------------- плавающий мини-плеер ---------------- */
function closeMiniPlayer() {
  if (!el.miniPlayer) return;
  miniVideoObj = null;
  el.miniPlayer.hidden = true;
  mountCleanIframe('mini', '');
  if (el.miniVideo) { el.miniVideo.pause(); el.miniVideo.removeAttribute('src'); el.miniVideo.load(); el.miniVideo.hidden = true; }
}

function openMiniPlayer(v, startAt = 0) {
  if (!v || !el.miniPlayer) return;
  closeMiniPlayer();
  miniVideoObj = v;
  el.miniTitle.textContent = v.title;
  const hasHtml5 = Array.isArray(v.sources) && v.sources.length > 0 && v.sources[0].src;
  if (hasHtml5) {
    mountCleanIframe('mini', '');
    el.miniVideo.hidden = false;
    el.miniVideo.src = pickSource(v).src;
    el.miniVideo.addEventListener('loadedmetadata', function seekMini() {
      el.miniVideo.removeEventListener('loadedmetadata', seekMini);
      if (startAt > 0) { try { el.miniVideo.currentTime = startAt; } catch { /* noop */ } }
      el.miniVideo.play().catch(() => {});
    });
  } else if (v.embedUrl) {
    el.miniVideo.hidden = true;
    mountCleanIframe('mini', v.embedUrl);
  } else {
    return;
  }
  el.miniPlayer.hidden = false;
}

el.miniClose?.addEventListener('click', closeMiniPlayer);
el.miniExpand?.addEventListener('click', () => {
  if (!miniVideoObj) return;
  const targetId = miniVideoObj.id;
  const t = !el.miniVideo.hidden ? Math.floor(el.miniVideo.currentTime || 0) : 0;
  closeMiniPlayer();
  navigateToWatch(targetId, t > 2 ? t : null);
});

/* ---------------- полноэкранная лента Shorts / Reels ---------------- */
function renderShortsSlide() {
  if (!el.shortsModal || !shortsList.length) return;
  const v = shortsList[shortsIndex];
  if (!v) return;
  el.shortsCounter.textContent = `${shortsIndex + 1} / ${shortsList.length}`;
  el.shortsTitle.textContent = v.title;
  el.shortsChannel.textContent = `${v.channel || v.provider || 'Интернет'} • ${fmtNum(v.views)} просм.`;
  el.shortsFav.textContent = store.favs.has(v.id) ? '★ В избранном' : '★ Избранное';
  const hasHtml5 = Array.isArray(v.sources) && v.sources.length > 0 && v.sources[0].src;
  if (hasHtml5) {
    el.shortsMedia.innerHTML = `<video src="${esc(v.sources[0].src)}" controls autoplay loop playsinline></video>`;
  } else if (v.embedUrl) {
    el.shortsMedia.innerHTML = `<iframe src="${esc(v.embedUrl)}" title="${esc(v.title)}" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen allow="autoplay; fullscreen; picture-in-picture"></iframe>`;
  } else {
    el.shortsMedia.innerHTML = `<img src="${esc(v.poster)}" alt="" style="width:100%;height:100%;object-fit:cover">`;
  }
}

function openShortsModal() {
  const pool = [...webResults, ...allLocalVideos()].filter((v) =>
    v && ((v.sources && v.sources.length) || v.embedUrl)
  );
  if (!pool.length) { toast('Сначала дождитесь загрузки видео'); return; }
  shortsList = pool.slice(0, 30);
  shortsIndex = 0;
  el.shortsModal.hidden = false;
  renderShortsSlide();
}

function closeShortsModal() {
  if (!el.shortsModal) return;
  el.shortsModal.hidden = true;
  if (el.shortsMedia) el.shortsMedia.innerHTML = '';
}

el.btnShortsModal?.addEventListener('click', openShortsModal);
el.shortsClose?.addEventListener('click', closeShortsModal);
el.shortsPrev?.addEventListener('click', () => {
  if (!shortsList.length) return;
  shortsIndex = (shortsIndex - 1 + shortsList.length) % shortsList.length;
  renderShortsSlide();
});
el.shortsNext?.addEventListener('click', () => {
  if (!shortsList.length) return;
  shortsIndex = (shortsIndex + 1) % shortsList.length;
  renderShortsSlide();
});
el.shortsOpenFull?.addEventListener('click', () => {
  const v = shortsList[shortsIndex];
  closeShortsModal();
  if (v) navigateToWatch(v.id);
});
el.shortsFav?.addEventListener('click', () => {
  const v = shortsList[shortsIndex];
  if (!v) return;
  if (!videosById.has(v.id)) saveWebVideoToLibrary(v);
  toggleIn(store.favs, v.id, persist.favs, 'Добавлено в избранное', 'Убрано из избранного');
  el.shortsFav.textContent = store.favs.has(v.id) ? '★ В избранном' : '★ Избранное';
  updateNavBadges();
});
el.shortsQueue?.addEventListener('click', () => {
  const v = shortsList[shortsIndex];
  if (v) addToQueue(v);
});
document.addEventListener('keydown', (e) => {
  if (!el.shortsModal || el.shortsModal.hidden) return;
  if (e.key === 'Escape') { e.preventDefault(); closeShortsModal(); }
  else if (e.key === 'ArrowDown' || e.key === 'j') { e.preventDefault(); el.shortsNext?.click(); }
  else if (e.key === 'ArrowUp' || e.key === 'k') { e.preventDefault(); el.shortsPrev?.click(); }
});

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
  const v = findVideo(id);
  if (!v) { navigateToHome(false); return; }
  // Если в сохранённой карточке была только внешняя ссылка — пробуем встроить её прямо внутрь плеера
  if (!v.embedUrl && (!v.sources || !v.sources.length) && v.externalUrl && LinkGen) {
    const parsedEmb = LinkGen.parseVideoEmbedUrl(v.externalUrl);
    if (parsedEmb?.embedUrl) {
      v.embedUrl = parsedEmb.embedUrl;
      if (parsedEmb.mirrorEmbedUrl) v.mirrorEmbedUrl = parsedEmb.mirrorEmbedUrl;
      if (parsedEmb.pipedEmbedUrl) v.pipedEmbedUrl = parsedEmb.pipedEmbedUrl;
    }
  }
  const hasHtml5 = Array.isArray(v.sources) && v.sources.length > 0 && v.sources[0].src;
  const hasEmbed = !hasHtml5 && Boolean(v.embedUrl);
  if (!hasHtml5 && !hasEmbed) {
    if (isIncognito()) {
      toast('В режиме инкогнито внешние переходы отключены — выберите ролик со встроенным плеером');
      return;
    }
    if (v.externalUrl) window.open(v.externalUrl, '_blank', 'noopener,noreferrer');
    location.hash = '#/';
    return;
  }

  saveProgress();
  closeMiniPlayer();
  current = v;
  el.viewHome.hidden = true;
  el.viewWatch.hidden = false;
  syncIncognitoUI();
  if (!isIncognito()) {
    document.title = `${v.title} — AfterDark Видео`;
  }
  if (el.ambientGlow) {
    el.ambientGlow.style.backgroundImage = v.poster ? `url("${String(v.poster).replace(/"/g, '')}")` : 'none';
  }

  let activeMirror = 'main';
  const hasMirrors = Boolean(v.mirrorEmbedUrl || v.pipedEmbedUrl);
  const applyEmbedMirror = (which) => {
    activeMirror = which;
    const url = which === 'invidious'
      ? (v.mirrorEmbedUrl || v.embedUrl)
      : (which === 'piped' ? (v.pipedEmbedUrl || v.mirrorEmbedUrl || v.embedUrl) : v.embedUrl);
    mountCleanIframe('main', url, { provider: v.provider || v.category || 'плеер', hasMirrors });
    if (el.embedMirrors) {
      $$('[data-mirror]', el.embedMirrors).forEach((b) => b.classList.toggle('is-active', b.dataset.mirror === which));
    }
    if (el.btnMirrorPlayer) {
      el.btnMirrorPlayer.textContent = which === 'main' ? '🔁 Зеркало плеера' : '🔁 Оригинал плеера';
    }
  };

  if (hasEmbed) {
    vid.pause();
    vid.removeAttribute('src');
    vid.load();
    el.player.hidden = true;
    el.embedWrap.hidden = false;
    el.embedWrap.classList.toggle('is-portrait', v.orientation === 'portrait');
    applyEmbedMirror('main');
    el.actShareTime.hidden = true;
    el.keysHint.hidden = true;
    if (el.btnEmbedFastMirror) {
      el.btnEmbedFastMirror.onclick = () => {
        const next = activeMirror === 'main'
          ? (v.pipedEmbedUrl ? 'piped' : 'invidious')
          : (activeMirror === 'piped' && v.mirrorEmbedUrl ? 'invidious' : 'main');
        applyEmbedMirror(next);
        toast('Переключено на быстрое зеркало');
      };
    }
    if (el.btnEmbedSkipNext) {
      el.btnEmbedSkipNext.onclick = () => {
        const next = upNext()[0];
        if (next) navigateToWatch(next.id);
        else toast('Нет следующего видео в списке');
      };
    }
    if (el.embedMirrors) {
      el.embedMirrors.hidden = !hasMirrors;
      $$('[data-mirror]', el.embedMirrors).forEach((btn) => {
        if (btn.dataset.mirror === 'invidious') btn.hidden = !v.mirrorEmbedUrl;
        if (btn.dataset.mirror === 'piped') btn.hidden = !v.pipedEmbedUrl;
        btn.onclick = () => {
          applyEmbedMirror(btn.dataset.mirror);
          toast(`Плеер: ${btn.textContent}`);
        };
      });
    }
    if (el.btnMirrorPlayer) {
      el.btnMirrorPlayer.hidden = !hasMirrors;
      el.btnMirrorPlayer.onclick = () => {
        const next = activeMirror === 'main' ? (v.mirrorEmbedUrl ? 'invidious' : 'piped') : 'main';
        applyEmbedMirror(next);
        toast(next === 'main' ? 'Включён основной плеер' : 'Включено зеркало плеера');
      };
    }
  } else {
    mountCleanIframe('main', '');
    el.embedWrap.hidden = true;
    if (el.embedMirrors) el.embedMirrors.hidden = true;
    if (el.btnMirrorPlayer) el.btnMirrorPlayer.hidden = true;
    el.player.hidden = false;
    el.player.classList.toggle('is-portrait', v.orientation === 'portrait');
    vid.poster = v.poster;
    buildQualityMenu(v);
    setSource(v, pickSource(v), false);
    el.actShareTime.hidden = false;
    el.keysHint.hidden = false;
  }

  el.watchTitle.textContent = v.title;
  el.watchChannel.textContent = v.channel || v.provider || v.category || 'AfterDark';
  el.watchViews.textContent = `${fmtNum(v.views)} просмотров`;
  el.watchAge.textContent = fmtAgo(v.addedDaysAgo);
  el.watchRating.textContent = v.provider ? `Источник: ${v.provider}` : `★ ${Number(v.rating || 0).toFixed(1)} · ${v.category}`;
  el.watchDesc.textContent = v.description || 'Описание отсутствует.';
  el.watchTags.innerHTML = (v.tags || []).map((t) => `<button type="button" class="tag" data-tag="${esc(t)}">#${esc(t)}</button>`).join('');

  if (!isIncognito() && v.externalUrl && LinkGen?.isSafeExternalUrl(v.externalUrl)) {
    el.watchSourceLink.href = v.externalUrl;
    el.watchSourceLink.hidden = false;
  } else {
    el.watchSourceLink.hidden = true;
  }

  el.actRemove.hidden = !isCustom(v.id);
  el.actSaveWeb.hidden = videosById.has(v.id);
  syncWatchActions();
  renderNotes();
  renderSide();

  if (hasHtml5) {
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
  }
  window.scrollTo({ top: 0 });
}

function closeWatch() {
  saveProgress();
  vid.pause();
  vid.removeAttribute('src');
  vid.load();
  mountCleanIframe('main', '');
  if (el.embedMirrors) el.embedMirrors.hidden = true;
  if (el.btnMirrorPlayer) el.btnMirrorPlayer.hidden = true;
  current = null;
  el.viewWatch.hidden = true;
  el.viewHome.hidden = false;
  syncIncognitoUI();
  if (!isIncognito()) {
    document.title = 'AfterDark Видео — поиск любых видео в интернете';
  }
  renderAll(false, false);
}

function syncWatchActions() {
  if (!current) return;
  const liked = store.likes.has(current.id);
  el.actLike.setAttribute('aria-pressed', String(liked));
  el.likeCount.textContent = fmtNum((current.likes || 0) + (liked ? 1 : 0));
  const fav = store.favs.has(current.id);
  el.actFav.setAttribute('aria-pressed', String(fav));
  el.actFav.textContent = fav ? '★ В избранном' : '★ В избранное';
  const later = store.later.has(current.id);
  el.actLater.setAttribute('aria-pressed', String(later));
  el.actLater.textContent = later ? '◷ В списке «Позже»' : '◷ Смотреть позже';
  el.actSaveWeb.hidden = videosById.has(current.id);
}

function saveProgress() {
  if (isIncognito() || current?.nsfw) return;
  if (!current || el.player.hidden || !vid.duration || !isFinite(vid.duration)) return;
  const t = vid.currentTime || 0;
  if (vid.ended || t >= vid.duration - 2) delete store.progress[current.id];
  else if (t > 2) store.progress[current.id] = { t: Math.floor(t), at: Date.now() };
  persist.progress();
}
setInterval(() => { if (current && !el.player.hidden && !vid.paused) saveProgress(); }, 5000);
window.addEventListener('pagehide', saveProgress);
document.addEventListener('visibilitychange', () => { if (document.hidden) saveProgress(); });

/* --- HTML5 плеер --- */
function syncPlayUI() {
  const playing = !vid.paused && !vid.ended;
  el.btnPlay.textContent = playing ? '⏸' : '▶';
  el.bigplay.classList.toggle('is-off', playing);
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
    if (next) { toast(`Далее: ${next.title}`); navigateToWatch(next.id); }
  }
});
vid.addEventListener('waiting', () => { el.spinner.hidden = false; });
vid.addEventListener('playing', () => { el.spinner.hidden = true; });
vid.addEventListener('error', () => { el.spinner.hidden = true; if (current && !el.player.hidden) toast('Не удалось загрузить поток.'); });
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
  } catch { /* noop */ }
});
function syncTimeUI() {
  const d = vid.duration || current?.duration || 0;
  const t = vid.currentTime || 0;
  el.time.textContent = `${fmtTime(t)} / ${fmtTime(d)}`;
  const ratio = d ? t / d : 0;
  el.seekPlayed.style.width = (ratio * 100) + '%';
  el.seekDot.style.left = (ratio * 100) + '%';
  el.seek.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
}
function syncVolumeUI() {
  el.btnMute.textContent = vid.muted || vid.volume === 0 ? '🔇' : vid.volume < 0.5 ? '🔉' : '🔊';
  el.volume.value = vid.muted ? 0 : vid.volume;
}

el.bigplay.addEventListener('click', togglePlay);
vid.addEventListener('click', togglePlay);
vid.addEventListener('dblclick', toggleFullscreen);
el.btnPlay.addEventListener('click', togglePlay);
el.btnNext.addEventListener('click', () => {
  const next = upNext()[0];
  if (next) navigateToWatch(next.id);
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
  const open = el.menuQuality.hidden; closeMenus(el.menuQuality); el.menuQuality.hidden = !open;
});
el.btnSpeed.addEventListener('click', () => {
  const open = el.menuSpeed.hidden; closeMenus(el.menuSpeed); el.menuSpeed.hidden = !open;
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
  vid.playbackRate = speed; store.settings.speed = speed; persist.settings();
  el.btnSpeed.textContent = btn.dataset.speed.replace(/\.?0+$/, '') + '×';
  $$('#menu-speed button').forEach((b) => b.classList.toggle('is-on', b === btn));
  el.menuSpeed.hidden = true;
});
document.addEventListener('click', (e) => { if (!e.target.closest('.menu-wrap')) closeMenus(null); });
el.autoplay.checked = store.settings.autoplay;
el.autoplay.addEventListener('change', () => { store.settings.autoplay = el.autoplay.checked; persist.settings(); });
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

/* Перемотка со спрайт-превью */
function seekRatio(e) {
  const r = el.seek.getBoundingClientRect();
  return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
}
function showSeekPreview(ratio) {
  if (!current || !vid.duration) return;
  el.seekPreviewTime.textContent = fmtTime(ratio * vid.duration);
  const frames = current.spriteFrames || 12;
  const idx = Math.min(frames - 1, Math.floor(ratio * frames));
  const portrait = current.orientation === 'portrait';
  const fw = portrait ? 90 : 160, fh = portrait ? 160 : 90;
  const img = el.seekPreviewImg;
  if (current.sprite) {
    img.style.display = '';
    img.style.width = fw + 'px'; img.style.height = fh + 'px';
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
  seeking = true; el.seek.setPointerCapture(e.pointerId);
  const ratio = seekRatio(e); vid.currentTime = ratio * vid.duration; showSeekPreview(ratio);
});
el.seek.addEventListener('pointermove', (e) => {
  if (!vid.duration) return;
  const ratio = seekRatio(e); showSeekPreview(ratio);
  if (seeking) vid.currentTime = ratio * vid.duration;
});
const endSeek = () => { seeking = false; el.seekPreview.hidden = true; saveProgress(); };
el.seek.addEventListener('pointerup', endSeek);
el.seek.addEventListener('pointerleave', () => { if (!seeking) el.seekPreview.hidden = true; });

/* Действия под плеером */
el.actLike.addEventListener('click', () => {
  if (!current) return;
  toggleIn(store.likes, current.id, persist.likes, 'Понравилось', 'Отметка убрана');
  syncWatchActions();
});
el.actFav.addEventListener('click', () => {
  if (!current) return;
  if (!videosById.has(current.id)) saveWebVideoToLibrary(current);
  toggleIn(store.favs, current.id, persist.favs, 'Добавлено в избранное', 'Убрано из избранного');
  syncWatchActions(); updateNavBadges();
});
el.actLater.addEventListener('click', () => {
  if (!current) return;
  if (!videosById.has(current.id)) saveWebVideoToLibrary(current);
  toggleIn(store.later, current.id, persist.later, 'Отложено на потом', 'Убрано из списка «Позже»');
  syncWatchActions(); updateNavBadges();
});
el.actQueue?.addEventListener('click', () => {
  if (!current) return;
  addToQueue(current);
});
el.actMini?.addEventListener('click', () => {
  if (!current) return;
  const snap = current;
  const t = (!el.player.hidden && vid.currentTime) ? Math.floor(vid.currentTime) : 0;
  navigateToHome(false);
  setTimeout(() => openMiniPlayer(snap, t), 40);
});
el.watchChannel?.addEventListener('click', () => {
  if (!current) return;
  const ch = current.channel || current.provider || '';
  if (!ch) return;
  state.query = ch;
  el.search.value = ch;
  el.searchClear.hidden = false;
  recordSearchHistory(ch);
  navigateToHome(true);
});
el.actSaveWeb.addEventListener('click', () => {
  if (!current) return;
  saveWebVideoToLibrary(current);
  syncWatchActions();
});
el.actShare.addEventListener('click', () => {
  const link = current?.externalUrl || location.href.split('?')[0];
  copyText(link, 'Ссылка скопирована');
});
el.actShareTime.addEventListener('click', () => {
  if (!current) return;
  const sec = Math.floor(vid.currentTime || 0);
  const link = `${location.href.split('#')[0]}#/watch/${encodeURIComponent(current.id)}?t=${sec}`;
  copyText(link, `Ссылка с ${fmtTime(sec)} скопирована`);
});
el.actRemove.addEventListener('click', () => {
  if (!current || !isCustom(current.id)) return;
  store.custom = store.custom.filter((v) => v.id !== current.id);
  store.favs.delete(current.id); store.later.delete(current.id); store.likes.delete(current.id);
  persist.custom(); persist.favs(); persist.later(); persist.likes();
  rebuildIndex();
  toast('Видео удалено');
  location.hash = '#/';
});
el.watchTags.addEventListener('click', (e) => {
  const tag = e.target.closest('[data-tag]');
  if (!tag) return;
  state.query = tag.dataset.tag;
  el.search.value = state.query;
  el.searchClear.hidden = false;
  navigateToHome(true);
});
$('#back').addEventListener('click', () => {
  if (isIncognito() || !location.hash.startsWith('#/watch/')) {
    closeWatch();
  } else {
    location.hash = LinkGen ? LinkGen.buildFilterHash(state) : '#/';
  }
});

document.addEventListener('keydown', (e) => {
  if (el.viewWatch.hidden || !current) return;
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return;
  if (e.key === 't' || e.key === 'T') { e.preventDefault(); el.btnTheater.click(); return; }
  if (el.player.hidden) return;
  const d = vid.duration || 0;
  const handled = () => e.preventDefault();
  switch (e.key) {
    case ' ': case 'k': handled(); togglePlay(); break;
    case 'ArrowRight': handled(); vid.currentTime = Math.min(d, vid.currentTime + 5); flash('⏩ 5 с'); break;
    case 'ArrowLeft': handled(); vid.currentTime = Math.max(0, vid.currentTime - 5); flash('⏪ 5 с'); break;
    case 'l': handled(); vid.currentTime = Math.min(d, vid.currentTime + 10); break;
    case 'j': handled(); vid.currentTime = Math.max(0, vid.currentTime - 10); break;
    case 'ArrowUp': handled(); vid.volume = Math.min(1, vid.volume + 0.1); vid.muted = false; syncVolumeUI(); break;
    case 'ArrowDown': handled(); vid.volume = Math.max(0, vid.volume - 0.1); syncVolumeUI(); break;
    case 'f': case 'F': handled(); toggleFullscreen(); break;
    case 'm': case 'M': handled(); vid.muted = !vid.muted; syncVolumeUI(); break;
    default:
      if (/^[0-9]$/.test(e.key) && d) { handled(); vid.currentTime = d * Number(e.key) / 10; }
  }
});

/* ---------------- добавление видео / встраивание любой ссылки ---------------- */
const addDialog = $('#add-dialog');
/* Открытие уже умело работать без <dialog> (браузер без showModal — атрибут
   open), а закрытие звало close() напрямую: кнопка «Отмена» роняла страницу
   с `addDialog.close is not a function` там, где <dialog> не реализован.
   Теперь обе стороны ходят через одну пару функций. */
function openAddDialog() {
  if (typeof addDialog.showModal === 'function') addDialog.showModal();
  else addDialog.setAttribute('open', '');
}
function closeAddDialog() {
  if (typeof addDialog.close === 'function') addDialog.close();
  else addDialog.removeAttribute('open');
}
$('#add-open').addEventListener('click', () => {
  $('#add-error').hidden = true;
  openAddDialog();
});
$('#add-cancel')?.addEventListener('click', closeAddDialog);
$('#add-cancel-btn')?.addEventListener('click', closeAddDialog);

$('#add-url')?.addEventListener('input', () => {
  const url = $('#add-url').value.trim();
  if (!url || !LinkGen) return;
  const embed = LinkGen.parseVideoEmbedUrl(url);
  if (embed) {
    if (embed.poster && !$('#add-poster').value.trim()) $('#add-poster').value = embed.poster;
    if (!$('#add-name').value.trim()) $('#add-name').value = `Видео с ${embed.platform}`;
  }
});

function probeVideo(src) {
  return new Promise((resolve, reject) => {
    const probe = document.createElement('video');
    probe.preload = 'metadata'; probe.muted = true;
    probe.onerror = () => reject(new Error('probe'));
    probe.onloadedmetadata = () => {
      const info = { duration: Math.round(probe.duration) || 0, w: probe.videoWidth, h: probe.videoHeight, poster: '' };
      const grab = () => {
        try {
          const canvas = document.createElement('canvas');
          const scale = 480 / (probe.videoWidth || 480);
          canvas.width = 480;
          canvas.height = Math.max(2, Math.round((probe.videoHeight || 270) * scale));
          const ctx2d = canvas.getContext('2d');
          if (ctx2d) {
            ctx2d.drawImage(probe, 0, 0, canvas.width, canvas.height);
            info.poster = canvas.toDataURL('image/jpeg', 0.72);
          }
        } catch { /* CORS */ }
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
  const category = $('#add-cat').value || 'Моё';
  const rawTags = $('#add-tags').value.trim();
  const tags = rawTags ? rawTags.split(',').map((t) => t.trim().replace(/^#/, '')).filter(Boolean) : ['видео'];
  const url = $('#add-url').value.trim();
  const posterInput = $('#add-poster').value.trim();
  const file = $('#add-file').files[0];
  const err = $('#add-error');
  const fail = (text) => { err.textContent = text; err.hidden = false; };
  if (!title) return fail('Укажите название.');
  if (!url && !file) return fail('Вставьте ссылку на видео или выберите файл с устройства.');
  if (url && LinkGen && !LinkGen.isSafeExternalUrl(url)) return fail('Ссылка должна начинаться с https:// или http://');
  if (posterInput && LinkGen && !LinkGen.isSafeExternalUrl(posterInput)) return fail('Превью должно начинаться с https:// или http://');

  const embed = !file && url && LinkGen ? LinkGen.parseVideoEmbedUrl(url) : null;
  const looksLikeDirectVideo = Boolean(file) || /\.(mp4|webm|ogg|mov|m4v)(\?|$)/i.test(url);
  let info = { duration: 0, w: 0, h: 0, poster: '' };
  const src = file ? URL.createObjectURL(file) : url;

  if (looksLikeDirectVideo) {
    try { info = await probeVideo(src); } catch { /* noop */ }
  }

  const orientation = embed?.orientation || (info.h && info.w && info.h > info.w ? 'portrait' : 'landscape');
  const autoPoster = LinkGen
    ? LinkGen.generatePreviewDataUrl({
      title, category,
      sourceName: embed ? embed.platform : (file ? 'Файл' : LinkGen.hostLabel(url)),
      tags, orientation,
    })
    : FALLBACK_POSTER;

  const item = {
    id: 'my-' + Date.now().toString(36),
    title, category, tags,
    duration: info.duration,
    orientation,
    poster: posterInput || embed?.poster || info.poster || autoPoster,
    fallbackPoster: autoPoster,
    sources: looksLikeDirectVideo ? [{ label: file ? 'Файл' : 'Авто', src }] : [],
    embedUrl: embed ? embed.embedUrl : '',
    externalUrl: file ? '' : url,
    channel: embed ? embed.platform : (file ? 'Моё устройство' : (LinkGen ? LinkGen.hostLabel(url) : 'Ссылка')),
    provider: embed ? embed.platform : '',
    views: 0, likes: 0, rating: 5.0, addedDaysAgo: 0,
    description: embed ? `Встроенный плеер ${embed.platform}.` : (file ? 'Локальный файл с устройства.' : 'Добавленная ссылка.'),
  };

  store.custom.push(item);
  persist.custom();
  rebuildIndex();
  renderAll(false);
  closeAddDialog();
  e.target.reset();
  toast(embed ? `Встроен плеер ${embed.platform}` : (looksLikeDirectVideo ? 'Видео добавлено' : 'Ссылка добавлена'));
  if (looksLikeDirectVideo || embed) location.hash = '#/watch/' + encodeURIComponent(item.id);
});

/* ---------------- управление источниками ---------------- */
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
        ${s.type !== 'builtin' ? `<button type="button" class="mini-btn" data-src-del="${esc(s.id)}" aria-label="Удалить">🗑</button>` : ''}
      </div>
    </div>`).join('');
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
}

function openSourcesDialog() {
  $('#src-error').hidden = true;
  renderSourcesList();
  syncSourceFormType();
  updateSourcePreview();
  if (typeof sourcesDialog.showModal === 'function') sourcesDialog.showModal();
  else sourcesDialog.setAttribute('open', '');
}

function closeSourcesDialog() {
  if (typeof sourcesDialog.close === 'function') sourcesDialog.close();
  else sourcesDialog.removeAttribute('open');
}

$('#sources-open')?.addEventListener('click', openSourcesDialog);
$('#sources-close')?.addEventListener('click', closeSourcesDialog);
srcTypeEl?.addEventListener('change', () => { syncSourceFormType(); updateSourcePreview(); });
srcUrlEl?.addEventListener('input', updateSourcePreview);
srcUrlEl?.addEventListener('focus', () => { lastFocusedTemplateInput = srcUrlEl; });
srcPreviewEl?.addEventListener('focus', () => { lastFocusedTemplateInput = srcPreviewEl; });

$('#preset-btns')?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-preset]');
  if (!btn) return;
  const p = btn.dataset.preset;
  if (p === 'template') {
    $('#src-name').value = 'Свой видеосайт';
    srcTypeEl.value = 'template';
    srcUrlEl.value = 'https://example.com/search?q={query}&cat={category}&safe={safe}&sort={sort}';
    srcPreviewEl.value = 'https://cdn.example.com/thumbs/{slug}.jpg';
  } else if (p === 'json') {
    $('#src-name').value = 'JSON Видео API';
    srcTypeEl.value = 'feed';
    srcUrlEl.value = 'https://api.example.com/videos.json?q={query}&nsfw={nsfw}&sort={sort}';
    srcPreviewEl.value = '';
  } else if (p === 'rss') {
    $('#src-name').value = 'RSS Видеолента';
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
  try { target.setSelectionRange(start + token.length, start + token.length); } catch { /* noop */ }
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
  if (!name) return fail('Укажите название.');
  if (!urlTemplate) return fail('Укажите шаблон URL.');
  const testUrl = LinkGen ? LinkGen.expandTemplate(urlTemplate, LinkGen.buildContext(state)) : urlTemplate;
  if (LinkGen && !LinkGen.isSafeExternalUrl(testUrl)) return fail('URL должен начинаться с https:// или http://');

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
  a.href = URL.createObjectURL(blob); a.download = 'afterdark-sources.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast('Источники экспортированы');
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
      if (!raw || !raw.name || !raw.urlTemplate || (raw.type !== 'template' && raw.type !== 'feed')) continue;
      store.sources.push({
        id: 'src-' + Date.now().toString(36) + '-' + added,
        name: String(raw.name).slice(0, 40),
        type: raw.type, enabled: raw.enabled !== false,
        urlTemplate: String(raw.urlTemplate),
        previewTemplate: String(raw.previewTemplate || ''),
        mapping: raw.mapping && typeof raw.mapping === 'object' ? raw.mapping : undefined,
      });
      added++;
    }
    persist.sources(); renderSourcesList(); updateNavBadges(); renderAutoLinks();
    toast(added ? `Импортировано источников: ${added}` : 'Нет подходящих записей');
  } catch { toast('Ошибка чтения JSON'); }
  srcImportFile.value = '';
});

/* ---------------- маршрутизация ---------------- */
function applyFilterState(parsed) {
  if (!parsed) return;
  state.nav = parsed.nav || 'home';
  state.category = parsed.category || 'Все';
  state.query = parsed.query || '';
  state.tags = Array.isArray(parsed.tags) ? parsed.tags : [];
  state.webEngine = parsed.webEngine || 'all';
  if (parsed.adultFilter && ['all', 'only18', 'safe'].includes(parsed.adultFilter)) {
    state.adultFilter = parsed.adultFilter;
    state.uncensored = parsed.adultFilter !== 'safe';
    syncUncensoredUI();
  }
  state.format = parsed.format || 'all';
  state.length = parsed.length || 'all';
  state.quality = parsed.quality || 'all';
  state.sort = parsed.sort || 'popular';
  el.search.value = state.query;
  el.searchClear.hidden = !state.query;
  $('#filter-engine').value = state.webEngine;
  $('#filter-format').value = state.format;
  $('#filter-quality').value = state.quality;
  $('#filter-length').value = state.length;
  $('#sort').value = state.sort;
  el.navBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.nav === state.nav));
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
      webVideosById.set(item.id, {
        id: item.id, title: item.title, category: item.category || 'API',
        tags: item.tags || [], duration: item.duration || 0, orientation: item.orientation || 'landscape',
        poster: item.poster || item.fallbackPoster || FALLBACK_POSTER,
        sources: [{ label: 'Авто', src: item.videoUrl }],
        channel: item.sourceName, provider: 'API',
        views: 0, likes: 0, rating: 4.5, addedDaysAgo: 0,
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
  else renderAll(true, false);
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
