'use strict';
/* ============================================================================
   AfterDark — приложение каталога 18+.
   Один классический скрипт без сборки и зависимостей: данные — catalog.js,
   состояние (избранное, прогресс, настройки, свои видео) — localStorage.
   Видео не грузится, пока его не откроют: в сетке только WebP-постеры,
   превью при наведении — самый лёгкий файл ролика.
   ========================================================================== */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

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
const store = {
  favs: new Set(ls.get('ad-favs', [])),
  likes: new Set(ls.get('ad-likes', [])),
  later: new Set(ls.get('ad-later', [])),
  progress: ls.get('ad-progress', {}), // id -> { t, at }
  settings: Object.assign({ volume: 0.8, muted: false, speed: 1, quality: '', autoplay: true }, ls.get('ad-settings', {})),
  // Файлы с устройства живут только до перезагрузки (blob:) — такие записи при старте отбрасываем.
  custom: ls.get('ad-custom', []).filter((v) => v && v.sources && !String(v.sources[0].src).startsWith('blob:')),
};
const persist = {
  favs: () => ls.set('ad-favs', [...store.favs]),
  likes: () => ls.set('ad-likes', [...store.likes]),
  later: () => ls.set('ad-later', [...store.later]),
  progress: () => ls.set('ad-progress', store.progress),
  settings: () => ls.set('ad-settings', store.settings),
  custom: () => ls.set('ad-custom', store.custom),
};

const FALLBACK_POSTER = 'data:image/svg+xml,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="270"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2a1230"/><stop offset="1" stop-color="#12121f"/></linearGradient></defs><rect width="480" height="270" fill="url(#g)"/><path d="M225 105l60 30-60 30z" fill="#ff3d6e"/></svg>');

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

/* ---------------- элементы ---------------- */
const el = {
  agegate: $('#agegate'), app: $('#app'),
  grid: $('#grid'), empty: $('#empty'), resultLine: $('#result-line'),
  chips: $('#chips'), search: $('#search'), searchClear: $('#search-clear'),
  navBtns: $$('.nav-btn'), favCount: $('#fav-count'), laterCount: $('#later-count'),
  continueShelf: $('#continue-shelf'), continueRail: $('#continue-rail'),
  viewHome: $('#view-home'), viewWatch: $('#view-watch'),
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
  actShare: $('#act-share'), actRemove: $('#act-remove'),
  sideList: $('#side-list'), toast: $('#toast'),
};

/* ---------------- тосты ---------------- */
let toastTimer = 0;
function toast(text) {
  el.toast.textContent = text;
  el.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.toast.hidden = true; }, 2600);
}

/* ---------------- каталог: фильтры ---------------- */
const state = { nav: 'home', category: 'Все', query: '', format: 'all', length: 'all', sort: 'popular' };

function categories() {
  return ['Все', ...new Set(allVideos().map((v) => v.category))];
}
function renderChips() {
  el.chips.innerHTML = categories().map((c) =>
    `<button type="button" class="chip${c === state.category ? ' is-active' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('');
}
function filtered() {
  let list = allVideos();
  if (state.nav === 'favorites') list = list.filter((v) => store.favs.has(v.id));
  if (state.nav === 'later') list = list.filter((v) => store.later.has(v.id));
  if (state.category !== 'Все') list = list.filter((v) => v.category === state.category);
  if (state.format !== 'all') list = list.filter((v) => v.orientation === state.format);
  if (state.length === 'short') list = list.filter((v) => v.duration <= 15);
  if (state.length === 'mid') list = list.filter((v) => v.duration > 15 && v.duration <= 60);
  if (state.length === 'long') list = list.filter((v) => v.duration > 60);
  if (state.query) {
    const q = state.query.toLowerCase();
    list = list.filter((v) => (v.title + ' ' + v.category + ' ' + (v.tags || []).join(' ')).toLowerCase().includes(q));
  }
  const by = {
    popular: (a, b) => b.views - a.views,
    new: (a, b) => a.addedDaysAgo - b.addedDaysAgo,
    rating: (a, b) => b.rating - a.rating,
    long: (a, b) => b.duration - a.duration,
    short: (a, b) => a.duration - b.duration,
    az: (a, b) => a.title.localeCompare(b.title, 'ru'),
  }[state.sort];
  return list.sort(by);
}

/* ---------------- карточки ---------------- */
function progressOf(v) {
  const p = store.progress[v.id];
  if (!p || !v.duration) return 0;
  const ratio = p.t / v.duration;
  return ratio > 0.02 && ratio < 0.97 ? ratio : 0;
}
function qualityBadge(v) {
  const labels = v.sources.map((s) => s.label);
  return labels.includes('720p') || labels.includes('1080p') || labels.includes('2160p')
    ? labels[labels.length - 1] : '';
}
function cardHTML(v, inRail = false) {
  const ratio = progressOf(v);
  const q = qualityBadge(v);
  return `<article class="card${v.orientation === 'portrait' ? ' is-portrait' : ''}" data-card="${esc(v.id)}">
    <a class="card-link" href="#/watch/${encodeURIComponent(v.id)}" aria-label="${esc(v.title)}">
      <div class="thumb">
        <img src="${esc(v.poster)}" alt="" loading="lazy" decoding="async" width="480" height="270">
        <video muted loop playsinline preload="none" data-src="${esc(v.sources[0].src)}" aria-hidden="true"></video>
        ${q ? `<span class="badge-q">${esc(q)}</span>` : ''}
        ${v.orientation === 'portrait' ? '<span class="badge-vert">9:16</span>' : ''}
        <span class="badge-dur">${fmtTime(v.duration)}</span>
        ${ratio ? `<span class="card-progress"><i style="width:${(ratio * 100).toFixed(1)}%"></i></span>` : ''}
      </div>
      <div class="card-body">
        <div class="card-title">${esc(v.title)}</div>
        <div class="card-meta"><span>${fmtNum(v.views)} просмотров</span><span>•</span><span>${fmtAgo(v.addedDaysAgo)}</span><span>•</span><span>★ ${Number(v.rating || 0).toFixed(1)}</span>${ratio ? '<span>•</span><span>осталось ' + fmtTime(v.duration - (store.progress[v.id]?.t || 0)) + '</span>' : ''}</div>
      </div>
    </a>
    <div class="card-actions">
      <button type="button" class="mini-btn" data-action="fav" data-id="${esc(v.id)}" aria-pressed="${store.favs.has(v.id)}">${store.favs.has(v.id) ? '★ В избранном' : '★ Избранное'}</button>
      <button type="button" class="mini-btn" data-action="later" data-id="${esc(v.id)}" aria-pressed="${store.later.has(v.id)}">${store.later.has(v.id) ? '◷ В списке' : '◷ Позже'}</button>
      ${inRail ? `<button type="button" class="mini-btn" data-action="drop" data-id="${esc(v.id)}">✕ Убрать</button>` : ''}
    </div>
  </article>`;
}

function renderGrid() {
  const list = filtered();
  el.grid.innerHTML = list.map((v) => cardHTML(v)).join('');
  el.empty.hidden = list.length > 0;
  const navName = { home: 'видео', favorites: 'в избранном', later: 'в списке «Позже»' }[state.nav];
  el.resultLine.textContent = list.length
    ? `${list.length} ${plural(list.length, ['ролик', 'ролика', 'роликов'])} ${state.nav === 'home' ? 'в каталоге' : navName}${state.query ? ` по запросу «${state.query}»` : ''}`
    : '';
  renderChips();
  updateNavBadges();
}
function renderContinue() {
  const items = allVideos()
    .filter((v) => progressOf(v) > 0)
    .sort((a, b) => (store.progress[b.id]?.at || 0) - (store.progress[a.id]?.at || 0))
    .slice(0, 12);
  el.continueShelf.hidden = items.length === 0 || state.nav !== 'home';
  el.continueRail.innerHTML = items.map((v) => cardHTML(v, true)).join('');
}
function renderHome() { renderGrid(); renderContinue(); }
function updateNavBadges() {
  el.favCount.hidden = store.favs.size === 0;
  el.favCount.textContent = store.favs.size;
  el.laterCount.hidden = store.later.size === 0;
  el.laterCount.textContent = store.later.size;
}
function toggleIn(set, id, persistFn, onText, offText) {
  const on = !set.has(id);
  if (on) set.add(id); else set.delete(id);
  persistFn();
  toast(on ? onText : offText);
  return on;
}

/* Делегирование: кнопки на карточках */
document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const { action, id } = btn.dataset;
  if (action === 'fav') toggleIn(store.favs, id, persist.favs, 'Добавлено в избранное', 'Убрано из избранного');
  if (action === 'later') toggleIn(store.later, id, persist.later, 'Отложено на потом', 'Убрано из списка «Позже»');
  if (action === 'drop') { delete store.progress[id]; persist.progress(); }
  if (current && (id === current.id)) syncWatchActions();
  renderHome();
  if (current) renderSide();
});

/* Живое превью при наведении: только мышь, один ролик за раз, задержка 350 мс */
if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
  let timer = 0, activeCard = null;
  const stop = (card) => {
    if (!card) return;
    const vid = card.querySelector('video');
    card.querySelector('.thumb')?.classList.remove('is-preview');
    if (vid) { vid.pause(); }
  };
  document.addEventListener('mouseover', (e) => {
    const card = e.target.closest('[data-card]');
    if (card === activeCard) return;
    stop(activeCard);
    activeCard = card;
    clearTimeout(timer);
    if (!card) return;
    timer = setTimeout(() => {
      const vid = card.querySelector('video');
      if (!vid || activeCard !== card) return;
      if (!vid.src && vid.dataset.src) vid.src = vid.dataset.src;
      card.querySelector('.thumb')?.classList.add('is-preview');
      vid.play().catch(() => card.querySelector('.thumb')?.classList.remove('is-preview'));
    }, 350);
  });
}

/* ---------------- навигация и фильтры ---------------- */
el.navBtns.forEach((btn) => btn.addEventListener('click', () => {
  state.nav = btn.dataset.nav;
  el.navBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
  if (!el.viewWatch.hidden) location.hash = '#/';
  renderHome();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}));
el.chips.addEventListener('click', (e) => {
  const chip = e.target.closest('[data-cat]');
  if (!chip) return;
  state.category = chip.dataset.cat;
  renderGrid();
});
let searchTimer = 0;
el.search.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    state.query = el.search.value.trim();
    el.searchClear.hidden = !state.query;
    renderGrid();
  }, 80);
});
el.searchClear.addEventListener('click', () => {
  el.search.value = ''; state.query = ''; el.searchClear.hidden = true;
  renderGrid(); el.search.focus();
});
$('#filter-format').addEventListener('change', (e) => { state.format = e.target.value; renderGrid(); });
$('#filter-length').addEventListener('change', (e) => { state.length = e.target.value; renderGrid(); });
$('#sort').addEventListener('change', (e) => { state.sort = e.target.value; renderGrid(); });
$('#reset-filters').addEventListener('click', () => {
  Object.assign(state, { category: 'Все', query: '', format: 'all', length: 'all' });
  el.search.value = ''; el.searchClear.hidden = true;
  $('#filter-format').value = 'all'; $('#filter-length').value = 'all';
  renderHome();
});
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
  el.search.focus();
});

/* ---------------- плеер ---------------- */
let current = null;
const vid = el.video;

function upNext() {
  if (!current) return [];
  const rest = allVideos().filter((v) => v.id !== current.id);
  const sameCat = rest.filter((v) => v.category === current.category);
  const others = rest.filter((v) => v.category !== current.category).sort((a, b) => b.views - a.views);
  return [...sameCat, ...others].slice(0, 12);
}
function renderSide() {
  const list = upNext();
  el.sideList.innerHTML = list.map((v) => `
    <a class="side-card${v.orientation === 'portrait' ? ' is-portrait' : ''}" href="#/watch/${encodeURIComponent(v.id)}">
      <span class="side-thumb"><img src="${esc(v.poster)}" alt="" loading="lazy" decoding="async"><span class="badge-dur">${fmtTime(v.duration)}</span></span>
      <span><span class="side-title">${esc(v.title)}</span>
      <span class="side-meta">${fmtNum(v.views)} просмотров • ★ ${Number(v.rating || 0).toFixed(1)}</span></span>
    </a>`).join('');
  el.btnNext.disabled = list.length === 0;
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
    if (t > 0) { try { vid.currentTime = t; } catch { /* рано — браузер сам разберётся */ } }
    if (wasPlaying) vid.play().catch(() => {});
  });
}
function buildQualityMenu(v) {
  el.menuQuality.innerHTML = v.sources.map((s) =>
    `<button type="button" role="menuitem" data-label="${esc(s.label)}">${esc(s.label)}</button>`).join('');
}

function openWatch(id, autoplay = true) {
  const v = videosById.get(id);
  if (!v) { location.hash = '#/'; return; }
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
    const p = store.progress[v.id];
    if (p && p.t > 3 && vid.duration && p.t < vid.duration - 4) {
      try { vid.currentTime = p.t; } catch { /* noop */ }
      toast(`Продолжаем с ${fmtTime(p.t)}`);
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
  document.title = 'AfterDark 18+ — видео быстро и удобно';
  renderHome();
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

/* --- управление --- */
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
  } catch { toast('Картинка в картинке недоступна для этого видео'); }
});
function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else el.player.requestFullscreen?.().catch(() => toast('Полный экран недоступен'));
}
el.btnFs.addEventListener('click', toggleFullscreen);

/* --- перемотка: мышь, палец, спрайт-превью --- */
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
  const half = (portrait ? 50 : 86);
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
el.actShare.addEventListener('click', async () => {
  const url = location.href;
  try {
    await navigator.clipboard.writeText(url);
    toast('Ссылка скопирована');
  } catch {
    toast(url);
  }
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
  state.query = tag.dataset.tag;
  el.search.value = state.query;
  el.searchClear.hidden = false;
  location.hash = '#/';
});
$('#back').addEventListener('click', () => { location.hash = '#/'; });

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
    case 'm': case 'M': handled(); vid.muted = !vid.muted; syncVolumeUI(); break;
    default:
      if (/^[0-9]$/.test(e.key) && d) { handled(); vid.currentTime = d * Number(e.key) / 10; }
  }
});

/* ---------------- добавление своих видео ---------------- */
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
$('#add-cancel').addEventListener('click', closeAddDialog);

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
        } catch { /* чужой домен без CORS — останемся без постера */ }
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
  const url = $('#add-url').value.trim();
  const file = $('#add-file').files[0];
  const err = $('#add-error');
  const fail = (text) => { err.textContent = text; err.hidden = false; };
  if (!title) return fail('Укажите название.');
  if (!url && !file) return fail('Дайте ссылку на файл или выберите файл с устройства.');

  const src = file ? URL.createObjectURL(file) : url;
  let info = { duration: 0, w: 0, h: 0, poster: '' };
  try { info = await probeVideo(src); } catch { /* добавим и без метаданных */ }

  const item = {
    id: 'my-' + Date.now().toString(36),
    title,
    category: 'Моё',
    tags: ['своё видео'],
    duration: info.duration,
    orientation: info.h && info.w && info.h > info.w ? 'portrait' : 'landscape',
    poster: info.poster || '',
    sources: [{ label: file ? 'Файл' : 'Авто', src }],
    views: 0, likes: 0, rating: 0, addedDaysAgo: 0,
    description: file ? 'Ваше видео с устройства. Доступно до перезагрузки страницы.' : 'Ваше видео по ссылке.',
  };
  store.custom.push(item);
  persist.custom();
  rebuildIndex();
  if (state.category !== 'Все' && state.category !== 'Моё') state.category = 'Все';
  renderHome();
  closeAddDialog();
  e.target.reset();
  toast(file ? 'Видео добавлено (до перезагрузки страницы)' : 'Видео добавлено');
  location.hash = '#/watch/' + encodeURIComponent(item.id);
});

/* ---------------- маршрутизация ---------------- */
function route() {
  const match = location.hash.match(/^#\/watch\/(.+)$/);
  if (match) openWatch(decodeURIComponent(match[1]));
  else if (!el.viewWatch.hidden) closeWatch();
  else renderHome();
}
window.addEventListener('hashchange', route);

/* ---------------- старт ---------------- */
el.speedInit = (() => {
  const speed = store.settings.speed;
  el.btnSpeed.textContent = String(speed).replace(/\.?0+$/, '') + '×';
  $$('#menu-speed button').forEach((b) => b.classList.toggle('is-on', Number(b.dataset.speed) === speed));
})();
renderHome();
route();
syncPlayUI();
