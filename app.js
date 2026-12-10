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
const state = { games: [], query: '', genre: 'all', sort: 'featured', favorites: loadSet('miniforge:favorites') };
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
  if (action === 'notifications') { toggleNotifications(); return; }
  if (action === 'close-notifications') { toggleNotifications(false); return; }
  if (action === 'studio' || action === 'create') { openStudio(); return; }
  if (action === 'settings') { openSettings(); return; }
  if (action === 'share') { shareToTelegram(); return; }
  const portalTab = event.target.closest('[data-portal-tab]');
  if (portalTab) { event.preventDefault(); portalTab.dataset.portalTab === 'chat' ? openCommunity() : closeCommunity(); return; }
  const genre = event.target.closest('[data-genre]');
  if (genre) { state.genre = genre.dataset.genre; renderCatalog(); return; }
  const favorite = event.target.closest('[data-fav]');
  if (favorite) {
    const id = favorite.dataset.fav;
    state.favorites.has(id) ? state.favorites.delete(id) : state.favorites.add(id);
    saveFavorites(); renderCatalog(); return;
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
  if (event.key === 'Escape') closeCommunity();
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); $('#searchInput').focus(); }
});
syncTelegramApp();
loadCatalog();
