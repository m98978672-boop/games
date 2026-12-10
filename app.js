/* PLAYVERSE — catalog UI. Games remain the source of truth in games.json. */
const GENRES = [
  { id: 'all', label: 'Все игры', icon: '✳' },
  { id: 'multiplayer', label: 'Мультиплеер', icon: '◎' },
  { id: 'racing', label: 'Гонки', icon: '↗' },
  { id: 'truck', label: 'Симуляторы', icon: '▰' },
  { id: 'adventure', label: 'Приключения', icon: '⌁' },
  { id: 'arcade', label: 'Аркады', icon: '✦' },
  { id: 'sandbox', label: 'Песочницы', icon: '▦' },
  { id: 'puzzle', label: 'Головоломки', icon: '◇' },
  { id: 'shooter', label: 'Шутеры', icon: '⊕' },
  { id: 'strategy', label: 'Стратегии', icon: '♟' },
  { id: 'survival', label: 'Выживание', icon: '⌁' },
  { id: 'sports', label: 'Спорт', icon: '◉' },
  { id: 'horror', label: 'Хоррор', icon: '☾' },
];
const CATEGORY_LABELS = {
  arcade: 'Аркады', racing: 'Гонки и авто', truck: 'Симуляторы', puzzle: 'Головоломки',
  shooter: 'Шутеры', strategy: 'Стратегии', adventure: 'Приключения', survival: 'Выживание',
  sports: 'Спорт', sandbox: 'Песочницы', horror: 'Хоррор', multiplayer: 'Мультиплеер',
};
const GAME_COPY = {
  roxtown: { subtitle: 'Большой город · машины · экшен', label: 'ГОРОДСКОЙ ЭКШЕН', color: 'orange', icon: '🏙️' },
  zimnik: { subtitle: 'Снежные трассы · грузовики · доставка', label: 'ЗИМНИЙ СИМУЛЯТОР', color: 'ice', icon: '🚚' },
};
const state = { games: [], query: '', genre: 'all', view: 'all', sort: 'featured', favorites: readFavorites() };
const $ = (selector, root = document) => root.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

function readFavorites() {
  try { return new Set(JSON.parse(localStorage.getItem('playverse:favorites') || '[]')); }
  catch { return new Set(); }
}
function saveFavorites() {
  try { localStorage.setItem('playverse:favorites', JSON.stringify([...state.favorites])); }
  catch { showToast('Избранное не удалось сохранить в этом браузере.'); }
}
function safeUrl(value) {
  try {
    const url = new URL(String(value || ''), document.baseURI);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
  } catch { return ''; }
}

async function loadGames() {
  try {
    const response = await fetch('games.json', { cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    state.games = Array.isArray(data.games) ? data.games : [];
  } catch (error) {
    console.warn('Не удалось загрузить каталог PLAYVERSE:', error);
    state.games = [];
  }
  render();
}

function filteredGames() {
  const games = state.games.filter(game => {
    const copy = GAME_COPY[game.id] || {};
    const haystack = [game.title, game.genre, copy.subtitle, ...(game.tags || [])].join(' ').toLocaleLowerCase('ru');
    return (!state.query || haystack.includes(state.query)) &&
      (state.genre === 'all' || game.genre === state.genre) &&
      (state.view !== 'favorites' || state.favorites.has(game.id));
  });
  const sorters = {
    featured: (a, b) => (a.id === 'roxtown' ? -1 : 0) - (b.id === 'roxtown' ? -1 : 0),
    name: (a, b) => String(a.title).localeCompare(String(b.title), 'ru'),
    newest: (a, b) => String(b.added || '').localeCompare(String(a.added || '')),
  };
  return games.sort(sorters[state.sort] || sorters.featured);
}

function renderGenres() {
  const present = GENRES.filter(item => item.id !== 'all' && state.games.some(game => game.genre === item.id));
  const unknown = [...new Set(state.games.map(game => game.genre).filter(id => id && !GENRES.some(item => item.id === id)))].map(id => ({ id, label: CATEGORY_LABELS[id] || id, icon: '✦' }));
  const genres = [...present, ...unknown];
  $('#genreNav').innerHTML = genres.map(item => {
    const count = state.games.filter(game => game.genre === item.id).length;
    return `<button class="genre-link ${state.genre === item.id ? 'selected' : ''}" type="button" data-genre="${esc(item.id)}"><span>${item.icon}</span>${esc(item.label)}<small>${count}</small></button>`;
  }).join('');
  $('#filterPills').innerHTML = [GENRES[0], ...genres].map(item => `<button type="button" class="filter-pill ${state.genre === item.id ? 'selected' : ''}" data-genre="${esc(item.id)}">${item.icon} ${esc(item.label)}</button>`).join('');
}

function renderGames() {
  const games = filteredGames();
  const grid = $('#gameGrid');
  grid.hidden = !games.length;
  $('#emptyState').hidden = games.length > 0;
  grid.innerHTML = games.map((game, index) => {
    const copy = GAME_COPY[game.id] || { subtitle: 'Открой этот игровой мир', label: 'БРАУЗЕРНАЯ ИГРА', color: 'violet', icon: '🎮' };
    const cover = safeUrl(game.cover);
    const href = safeUrl(game.url);
    const category = CATEGORY_LABELS[game.genre] || game.genre || 'Игра';
    const liked = state.favorites.has(game.id);
    return `<article class="game-card ${copy.color}" style="--card-order:${index}" data-id="${esc(game.id)}">
      <a class="game-cover" href="${esc(href || '#discover')}" aria-label="Открыть игру ${esc(game.title)}">
        ${cover ? `<img src="${esc(cover)}" alt="Обложка игры ${esc(game.title)}" loading="lazy">` : `<div class="cover-placeholder">${copy.icon}</div>`}
        <span class="cover-glow"></span><span class="game-type"><i></i>${esc(copy.label)}</span>
        <span class="cover-arrow" aria-hidden="true">↗</span>
      </a>
      <div class="game-card-info"><div class="game-card-heading"><div><a class="game-title" href="${esc(href || '#discover')}">${esc(game.title)}</a><div class="game-subtitle">${esc(copy.subtitle)}</div></div>
        <button type="button" class="favorite-button ${liked ? 'liked' : ''}" data-fav="${esc(game.id)}" aria-label="${liked ? 'Убрать из' : 'Добавить в'} избранное" aria-pressed="${liked}">${liked ? '♥' : '♡'}</button></div>
        <div class="game-card-bottom"><span class="genre-tag">${esc(category)}</span><a class="play-button" href="${esc(href || '#discover')}">Играть <span>→</span></a></div>
      </div>
    </article>`;
  }).join('');
  $('#catalogTitle').textContent = state.view === 'favorites' ? 'Твоё избранное' : state.genre === 'all' ? 'Игры для тебя' : (GENRES.find(g => g.id === state.genre)?.label || 'Игры');
  $('#catalogSubtitle').textContent = state.view === 'favorites'
    ? 'Сохранённые игры всегда под рукой на этом устройстве.'
    : `${games.length} ${games.length === 1 ? 'игра' : games.length > 1 && games.length < 5 ? 'игры' : 'игр'} доступно в каталоге.`;
}

function renderNav() {
  document.querySelectorAll('[data-view]').forEach(link => link.classList.toggle('active', link.dataset.view === state.view || (link.dataset.view === 'home' && state.view === 'all')));
  const breadcrumb = state.view === 'favorites' ? 'ИЗБРАННОЕ' : state.genre === 'all' ? 'ГЛАВНАЯ' : 'КАТАЛОГ';
  $('#breadcrumbTitle').textContent = breadcrumb;
}
function render() {
  renderGenres();
  renderGames();
  renderNav();
  const heroFavorite = $('.hero-favorite');
  if (heroFavorite) {
    const liked = state.favorites.has('roxtown');
    heroFavorite.classList.toggle('is-favorite', liked);
    heroFavorite.setAttribute('aria-pressed', String(liked));
    heroFavorite.setAttribute('aria-label', `${liked ? 'Убрать RoxTown Carnage из' : 'Добавить RoxTown Carnage в'} избранное`);
    heroFavorite.textContent = liked ? '♥' : '♡';
  }
  $('#gameTotal').textContent = String(state.games.length).padStart(2, '0');
  $('#favoriteCount').textContent = String(state.favorites.size);
}

let toastTimer;
function showToast(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('visible'), 3200);
}
function shareToTelegram() {
  const url = `https://t.me/share/url?url=${encodeURIComponent(location.href.split('#')[0])}&text=${encodeURIComponent('Зацени PLAYVERSE — браузерные игры и Telegram Mini Apps 🎮')}`;
  const webApp = window.Telegram?.WebApp;
  if (webApp?.openTelegramLink) webApp.openTelegramLink(url);
  else window.open(url, '_blank', 'noopener,noreferrer');
}
function openCommunity() {
  const panel = $('#portal-chat-panel');
  const frame = $('#ratmesEmbedFrame');
  if (!panel) return;
  if (frame && !frame.src && frame.dataset.src) frame.src = frame.dataset.src;
  panel.hidden = false;
  document.body.classList.add('portal-chat-open');
}
function closeCommunity() {
  const panel = $('#portal-chat-panel');
  if (!panel) return;
  panel.hidden = true;
  document.body.classList.remove('portal-chat-open');
}
function syncTelegramApp() {
  const webApp = window.Telegram?.WebApp;
  if (!webApp) return;
  try {
    webApp.ready();
    webApp.expand();
    webApp.setHeaderColor?.('#111116');
    webApp.setBackgroundColor?.('#111116');
    const firstName = webApp.initDataUnsafe?.user?.first_name;
    if (firstName) {
      $('#userName').textContent = firstName;
      $('#userAvatar').textContent = [...firstName][0].toLocaleUpperCase('ru');
    }
  } catch (error) { console.debug('Telegram WebApp не инициализирован:', error); }
}

$('#searchInput').addEventListener('input', event => { state.query = event.target.value.trim().toLocaleLowerCase('ru'); renderGames(); });
$('#sortSelect').addEventListener('change', event => { state.sort = event.target.value; renderGames(); });
$('#resetFilters').addEventListener('click', () => { state.query = ''; state.genre = 'all'; state.view = 'all'; $('#searchInput').value = ''; render(); });
document.addEventListener('click', event => {
  const community = event.target.closest('[data-portal-tab]');
  if (community) {
    event.preventDefault();
    community.dataset.portalTab === 'chat' ? openCommunity() : closeCommunity();
    return;
  }
  const share = event.target.closest('[data-action="share"]');
  if (share) { event.preventDefault(); shareToTelegram(); return; }
  const favorite = event.target.closest('[data-fav]');
  if (favorite) {
    const id = favorite.dataset.fav;
    state.favorites.has(id) ? state.favorites.delete(id) : state.favorites.add(id);
    saveFavorites(); render(); return;
  }
  const genre = event.target.closest('[data-genre]');
  if (genre) { state.genre = genre.dataset.genre; state.view = 'all'; render(); $('#discover').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  const viewLink = event.target.closest('[data-view]');
  if (viewLink) {
    event.preventDefault();
    state.view = viewLink.dataset.view === 'favorites' ? 'favorites' : 'all';
    if (state.view === 'all') state.genre = 'all';
    render();
    if (viewLink.dataset.view === 'home') window.scrollTo({ top: 0, behavior: 'smooth' });
    else $('#discover').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') closeCommunity();
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); $('#searchInput').focus(); }
});

syncTelegramApp();
loadGames();
