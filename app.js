/* MiniForge homepage: games from games.json; Studio/Settings are local-first UI prototypes. */
const CATEGORIES = [
  { id: 'all', name: 'Все игры' },
  { id: 'multiplayer', name: 'Мультиплеер' },
  { id: 'truck', name: 'Симуляторы' },
  { id: 'racing', name: 'Гонки' },
  { id: 'adventure', name: 'Приключения' },
  { id: 'arcade', name: 'Аркады' },
  { id: 'sandbox', name: 'Песочницы' },
  { id: 'puzzle', name: 'Головоломки' },
];
const GAME_META = {
  roxtown: { description: 'Городской хаос и перестрелки', tag: 'МУЛЬТИПЛЕЕР', small: 'Открытый город · машины' },
  zimnik: { description: 'Зимние трассы и грузоперевозки', tag: 'СИМУЛЯТОР', small: 'Снежные дороги · грузовики' },
};
const state = { games: [], query: '', genre: 'all', sort: 'featured', favorites: loadSet('miniforge:favorites'), libraryQuery: '', librarySelected: null };
const $ = (selector, root = document) => root.querySelector(selector);
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[ch]));

function loadSet(key) {
  try { return new Set(JSON.parse(localStorage.getItem(key) || '[]')); } catch { return new Set(); }
}
function safeUrl(value) {
  try { const url = new URL(String(value || ''), document.baseURI); return ['https:', 'http:'].includes(url.protocol) ? url.href : ''; }
  catch { return ''; }
}
function saveFavorites() {
  try { localStorage.setItem('miniforge:favorites', JSON.stringify([...state.favorites])); } catch { showToast('Не удалось сохранить избранное в этом браузере.'); }
}

async function loadCatalog() {
  try {
    const response = await fetch('games.json', { cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    state.games = Array.isArray(data.games) ? data.games : [];
  } catch (error) {
    console.warn('Каталог MiniForge недоступен:', error);
    state.games = [];
  }
  renderCatalog();
  renderLibrary();
}
function renderFilters() {
  const present = CATEGORIES.filter(item => item.id === 'all' || state.games.some(game => game.genre === item.id));
  const extra = [...new Set(state.games.map(game => game.genre).filter(id => id && !CATEGORIES.some(item => item.id === id)))].map(id => ({ id, name: id }));
  $('#filterPills').innerHTML = [...present, ...extra].map(item => `<button type="button" class="category-pill ${state.genre === item.id ? 'active' : ''}" data-genre="${escapeHTML(item.id)}">${escapeHTML(item.name)}</button>`).join('');
}
function filteredGames() {
  const list = state.games.filter(game => {
    const meta = GAME_META[game.id] || {};
    const haystack = [game.title, game.genre, meta.description, ...(game.tags || [])].join(' ').toLowerCase();
    return (!state.query || haystack.includes(state.query)) && (state.genre === 'all' || game.genre === state.genre);
  });
  const sorters = {
    featured: (a,b) => (a.id === 'roxtown' ? -1 : 0) - (b.id === 'roxtown' ? -1 : 0),
    name: (a,b) => String(a.title).localeCompare(String(b.title),'ru'),
    newest: (a,b) => String(b.added || '').localeCompare(String(a.added || '')),
  };
  return list.sort(sorters[state.sort] || sorters.featured);
}
function renderCatalog() {
  renderFilters();
  const games = filteredGames();
  const grid = $('#gameGrid');
  grid.hidden = games.length === 0;
  $('#emptyState').hidden = games.length > 0;
  grid.innerHTML = games.map(game => {
    const href = safeUrl(game.url);
    const cover = safeUrl(game.cover);
    const meta = GAME_META[game.id] || { description: 'Открой новый игровой мир', tag: 'БРАУЗЕРНАЯ ИГРА', small: 'Играй прямо в браузере' };
    const title = escapeHTML(game.title);
    const category = escapeHTML(meta.tag);
    const liked = state.favorites.has(game.id);
    return `<article class="game-card" data-id="${escapeHTML(game.id)}">
      <a class="game-cover" href="${escapeHTML(href || '#games')}" data-launch="${escapeHTML(game.id)}" aria-label="Играть: ${title}">
        ${cover ? `<img src="${escapeHTML(cover)}" alt="${title}" loading="lazy">` : '<span class="cover-placeholder">🎮</span>'}
        <span class="cover-gradient"></span><span class="game-label">${category}</span>
        <span class="game-card-copy"><span><strong>${title}</strong><small>${escapeHTML(meta.small)}</small></span><span class="play-button">▶ Играть</span></span>
      </a>
      <div class="card-meta"><span>${escapeHTML(meta.description)}</span><button type="button" class="favorite-button ${liked ? 'active' : ''}" data-fav="${escapeHTML(game.id)}" aria-label="${liked ? 'Убрать из избранного' : 'Добавить в избранное'}" aria-pressed="${liked}">${liked ? '♥' : '♡'}</button></div>
    </article>`;
  }).join('');
}


/* ── Библиотека (Steam-вид) ───────────────────────── */
const libraryGames = () => {
  const q = state.libraryQuery;
  return state.games.filter(game => {
    if (!q) return true;
    const meta = GAME_META[game.id] || {};
    const haystack = [game.title, game.genre, meta.description, ...(game.tags || [])].join(' ').toLowerCase();
    return haystack.includes(q);
  });
};
function genreLabel(game) {
  const item = CATEGORIES.find(c => c.id === game.genre);
  return item ? item.name : (game.genre || 'Игра');
}
function renderLibrary() {
  const list = $('#libraryList');
  if (!list) return;
  const games = libraryGames();
  $('#libraryCount').textContent = String(state.games.length);
  $('#librarySideCount').textContent = String(state.games.length);
  $('#libraryEmptyNote').hidden = games.length !== 0;
  if (state.librarySelected && !games.some(g => g.id === state.librarySelected)) state.librarySelected = null;
  if (!state.librarySelected && games.length) state.librarySelected = games[0].id;
  list.innerHTML = games.map(game => {
    const meta = GAME_META[game.id] || { small: 'Играй прямо в браузере' };
    const selected = game.id === state.librarySelected;
    const icon = game.genre === 'truck' ? '🚚' : game.genre === 'multiplayer' ? '🏙️' : '🎮';
    return `<li><button class="library-item ${selected ? 'selected' : ''}" type="button" data-library-select="${escapeHTML(game.id)}" aria-pressed="${selected}"><span class="library-item-icon">${icon}</span><span class="library-item-text"><span class="library-item-title">${escapeHTML(game.title)}</span><span class="library-item-genre">${escapeHTML(genreLabel(game))}</span></span><span class="library-item-caret" aria-hidden="true">→</span></button></li>`;
  }).join('');
  const detail = $('#libraryDetail');
  const current = state.games.find(g => g.id === state.librarySelected);
  if (!current && state.libraryQuery) {
    detail.innerHTML = `<div class="library-pad"><div class="library-pad-glyph">⌕</div><h3>Ничего не нашлось</h3><p>По фильтру «${escapeHTML(state.libraryQuery)}» в библиотеке пусто.</p><button class="button-ghost" type="button" data-library-clear>Сбросить фильтр</button></div>`;
    return;
  }
  if (!state.games.length) {
    detail.innerHTML = `<div class="library-pad"><div class="library-pad-glyph">🎮</div><h3>В библиотеке пусто</h3><p>Игры появятся здесь, как появятся в каталоге.</p><button class="button-lime" type="button" data-action="close-library">Открыть Магазин <span>→</span></button></div>`;
    return;
  }
  if (!current) { detail.innerHTML = ''; return; }
  const meta = GAME_META[current.id] || { description: 'Открой новый игровой мир', tag: 'БРАУЗЕРНАЯ ИГРА', small: 'Играй прямо в браузере' };
  const cover = safeUrl(current.cover);
  const href = safeUrl(current.url);
  const liked = state.favorites.has(current.id);
  detail.innerHTML = `
    <div class="library-hero" ${cover ? `style="background-image:linear-gradient(100deg,rgba(18,20,24,.86),rgba(18,20,24,.38) 55%,transparent),url('${escapeHTML(cover)}')"` : ''}>
      <div class="library-hero-copy">
        <span class="library-kicker">${escapeHTML(meta.tag)}</span>
        <h2>${escapeHTML(current.title)}</h2>
        <p>${escapeHTML(meta.small)}</p>
        <div class="library-hero-actions">
          <a class="library-play" href="${escapeHTML(href || '#games')}">▶ Играть сейчас</a>
          <button class="library-fav ${liked ? 'active' : ''}" type="button" data-fav="${escapeHTML(current.id)}" aria-pressed="${liked}">${liked ? '♥ В избранном' : '♡ В избранное'}</button>
        </div>
      </div>
    </div>
    <div class="library-meta-row"><span class="library-genre">${escapeHTML(genreLabel(current))}</span><span>${escapeHTML(meta.description)}</span>${current.added ? `<span>В каталоге с ${escapeHTML(current.added)}</span>` : ''}<span class="library-meta-note">Браузер · без установки</span></div>`;
}
function openLibrary() {
  const panel = $('#libraryPanel');
  if (!panel) return;
  state.libraryQuery = '';
  const input = $('#librarySearch'); if (input) input.value = '';
  renderLibrary();
  panel.hidden = false;
  document.body.classList.add('library-open');
}
function closeLibrary() {
  const panel = $('#libraryPanel'); if (!panel) return;
  panel.hidden = true;
  document.body.classList.remove('library-open');
}

function showToast(message) {
  const toast = $('#toast'); toast.textContent = message; toast.classList.add('visible');
  clearTimeout(showToast.timer); showToast.timer = setTimeout(() => toast.classList.remove('visible'), 3000);
}
function openStudio() {
  updateDraftCount();
  const dialog = $('#studioModal');
  if (!dialog.open) dialog.showModal();
}
function openSettings() { const dialog = $('#settingsModal'); if (!dialog.open) dialog.showModal(); }
function updateDraftCount() {
  let drafts = [];
  try { drafts = JSON.parse(localStorage.getItem('miniforge:drafts') || '[]'); } catch {}
  $('#draftCount').textContent = `${drafts.length} черновика на устройстве`;
}
function shareToTelegram() {
  const share = `https://t.me/share/url?url=${encodeURIComponent(location.href.split('#')[0])}&text=${encodeURIComponent('Залетай в MiniForge — играть и создавать игры!')}`;
  if (window.Telegram?.WebApp?.openTelegramLink) window.Telegram.WebApp.openTelegramLink(share);
  else window.open(share, '_blank', 'noopener,noreferrer');
}
function syncTelegramApp() {
  const webApp = window.Telegram?.WebApp;
  if (!webApp) return;
  try {
    webApp.ready(); webApp.expand();
    webApp.setHeaderColor?.('#f4f5f7'); webApp.setBackgroundColor?.('#f4f5f7');
    const name = webApp.initDataUnsafe?.user?.first_name;
    if (name) { $('#userName').textContent = name; $('#userAvatar').textContent = [...name][0].toLocaleUpperCase('ru'); }
  } catch (error) { console.debug('Telegram WebApp bridge unavailable:', error); }
}

function toggleNotifications(force) {
  const popover = $('#notificationPopover');
  const open = typeof force === 'boolean' ? force : popover.hidden;
  popover.hidden = !open;
}
function openCommunity() {
  const panel = $('#portal-chat-panel'), frame = $('#ratmesEmbedFrame');
  if (!panel) return;
  if (!frame.src && frame.dataset.src) frame.src = frame.dataset.src;
  panel.hidden = false; document.body.classList.add('community-open');
}
function closeCommunity() {
  const panel = $('#portal-chat-panel'); if (!panel) return;
  panel.hidden = true; document.body.classList.remove('community-open');
}

$('#searchInput').addEventListener('input', event => {
  state.query = event.target.value.trim().toLowerCase();
  renderCatalog();
  document.querySelectorAll('.friend-card').forEach(card => { card.hidden = !!state.query && !card.textContent.toLowerCase().includes(state.query); });
});
$('#sortSelect').addEventListener('change', event => { state.sort = event.target.value; renderCatalog(); });
$('#resetFilters').addEventListener('click', () => { state.query = ''; state.genre = 'all'; $('#searchInput').value = ''; document.querySelectorAll('.friend-card').forEach(card => card.hidden = false); renderCatalog(); });
$('#librarySearch').addEventListener('input', event => { state.libraryQuery = event.target.value.trim().toLowerCase(); renderLibrary(); });
$('#darkModeToggle').addEventListener('change', event => {
  document.body.classList.toggle('dark-mode', event.target.checked);
  try { localStorage.setItem('miniforge:dark-mode', String(event.target.checked)); } catch {}
});
$('#noticeToggle').addEventListener('change', event => {
  $('.notification-strip').hidden = !event.target.checked;
  if (!event.target.checked) toggleNotifications(false);
});
try { $('#darkModeToggle').checked = localStorage.getItem('miniforge:dark-mode') === 'true'; document.body.classList.toggle('dark-mode', $('#darkModeToggle').checked); } catch {}

$('#createProjectForm').addEventListener('submit', event => {
  event.preventDefault();
  const name = $('#projectName').value.trim();
  if (!name) return;
  let drafts = [];
  try { drafts = JSON.parse(localStorage.getItem('miniforge:drafts') || '[]'); } catch {}
  drafts.unshift({ name, type: 'web-game', createdAt: new Date().toISOString() });
  try { localStorage.setItem('miniforge:drafts', JSON.stringify(drafts.slice(0, 30))); } catch {}
  $('#projectName').value = '';
  updateDraftCount();
  $('#studioModal').close();
  showToast(`Черновик «${name}» сохранён на этом устройстве. Редактор проекта ещё не подключён.`);
});

document.addEventListener('click', event => {
  const action = event.target.closest('[data-action]')?.dataset.action;
  if (action === 'library') { openLibrary(); return; }
  if (action === 'close-library') { closeLibrary(); return; }
  if (action === 'notifications') { toggleNotifications(); return; }
  if (action === 'close-notifications') { toggleNotifications(false); return; }
  if (action === 'studio' || action === 'create') { openStudio(); return; }
  if (action === 'settings') { openSettings(); return; }
  if (action === 'share') { shareToTelegram(); return; }
  const libraryClear = event.target.closest('[data-library-clear]');
  if (libraryClear) { state.libraryQuery = ''; $('#librarySearch').value = ''; renderLibrary(); return; }
  const libraryItem = event.target.closest('[data-library-select]');
  if (libraryItem) { state.librarySelected = libraryItem.dataset.librarySelect; renderLibrary(); return; }
  const portalTab = event.target.closest('[data-portal-tab]');
  if (portalTab) { event.preventDefault(); portalTab.dataset.portalTab === 'chat' ? openCommunity() : closeCommunity(); return; }
  const genre = event.target.closest('[data-genre]');
  if (genre) { state.genre = genre.dataset.genre; renderCatalog(); return; }
  const favorite = event.target.closest('[data-fav]');
  if (favorite) {
    const id = favorite.dataset.fav;
    state.favorites.has(id) ? state.favorites.delete(id) : state.favorites.add(id);
    saveFavorites(); renderCatalog(); renderLibrary(); return;
  }
  const launch = event.target.closest('[data-launch]');
  if (launch) { try { localStorage.setItem('miniforge:last-played', launch.dataset.launch); } catch {} }
  const scrollLink = event.target.closest('[data-scroll]');
  if (scrollLink) {
    event.preventDefault();
    document.querySelectorAll('.section-tab').forEach(tab => tab.classList.remove('active'));
    scrollLink.classList.add('active');
    $(scrollLink.dataset.scroll === 'friends' ? '#friends' : '#games').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  if (!event.target.closest('.notification-popover') && !event.target.closest('[data-action="notifications"]')) toggleNotifications(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') { closeCommunity(); closeLibrary(); }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); $('#searchInput').focus(); }
});
syncTelegramApp();
loadCatalog();
