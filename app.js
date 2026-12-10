/* GAMES·HUB — витрина игр. Каталог и относительные ссылки на запуск живут в games.json. */
const CATEGORIES = [
  { id: 'arcade',    name: 'Аркады',        icon: '🕹️' },
  { id: 'racing',    name: 'Гонки и авто',  icon: '🏎️' },
  { id: 'truck',     name: 'Грузовики',     icon: '🚚' },
  { id: 'puzzle',    name: 'Головоломки',   icon: '🧩' },
  { id: 'shooter',   name: 'Шутеры',        icon: '🎯' },
  { id: 'strategy',  name: 'Стратегии',     icon: '♟️' },
  { id: 'adventure', name: 'Приключения',   icon: '🗺️' },
  { id: 'survival',  name: 'Выживание',     icon: '🔥' },
  { id: 'sports',    name: 'Спорт',         icon: '⚽' },
  { id: 'sandbox',   name: 'Песочницы',     icon: '🏗️' },
  { id: 'horror',    name: 'Хоррор',        icon: '👻' },
  { id: 'multiplayer', name: 'Мультиплеер', icon: '🌐' },
];

const state = {
  games: [],
  query: '',
  genre: 'all',
  sort: 'name',
  favOnly: false,
  favorites: new Set(JSON.parse(localStorage.getItem('games-hub:favs') || '[]')),
};

const $ = (sel, root = document) => root.querySelector(sel);

async function loadCatalog() {
  try {
    const res = await fetch('games.json', { cache: 'no-store' });
    if (!res.ok) throw new Error(res.status);
    const data = await res.json();
    state.games = Array.isArray(data.games) ? data.games : [];
  } catch (e) {
    console.warn('Каталог не загрузился, витрина пуста:', e);
    state.games = [];
  }
}

const filteredGames = () => {
  const by = {
    name: (a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'ru'),
    added: (a, b) => String(b.added || '').localeCompare(String(a.added || '')),
    genre: (a, b) => String(a.genre || '').localeCompare(String(b.genre || '')),
  };
  const list = state.games.filter(g => {
    const matchesQuery = !state.query ||
      (g.title || '').toLowerCase().includes(state.query) ||
      (g.tags || []).some(t => String(t).toLowerCase().includes(state.query));
    const matchesGenre = state.genre === 'all' || g.genre === state.genre;
    const matchesFav = !state.favOnly || state.favorites.has(g.id);
    return matchesQuery && matchesGenre && matchesFav;
  });
  return [...list].sort(by[state.sort] || by.name);
};

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeGameUrl = (value) => {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  try {
    const url = new URL(raw, document.baseURI);
    return url.protocol === 'http:' || url.protocol === 'https:' ? raw : '';
  } catch { return ''; }
};
const saveFavs = () => localStorage.setItem('games-hub:favs', JSON.stringify([...state.favorites]));

function renderControls() {
  const select = $('#genreSelect');
  select.innerHTML = `<option value="all">Все категории (${state.games.length})</option>` +
    CATEGORIES.map(c => {
      const n = state.games.filter(g => g.genre === c.id).length;
      return `<option value="${c.id}">${c.icon} ${esc(c.name)} (${n})</option>`;
    }).join('');
  select.value = state.genre;
  $('#genreChips').innerHTML = [`<button class="chip ${state.genre === 'all' ? 'active' : ''}" data-genre="all">Все</button>`,
    ...CATEGORIES.map(c => `<button class="chip ${state.genre === c.id ? 'active' : ''}" data-genre="${c.id}">${c.icon} ${esc(c.name)}</button>`)].join('');
}

function renderGrid() {
  const grid = $('#gameGrid');
  const empty = $('#emptyState');
  const list = filteredGames();
  grid.hidden = list.length === 0;
  empty.hidden = list.length !== 0;
  grid.innerHTML = list.map(g => {
    const title = esc(g.title), href = safeGameUrl(g.url);
    const launch = href
      ? `<a class="play-link" href="${esc(href)}" aria-label="Играть в ${title}">Играть <span aria-hidden="true">→</span></a>`
      : '';
    return `
    <article class="card" data-id="${esc(g.id)}">
      <div class="cover">${g.cover ? `<img src="${esc(g.cover)}" alt="Обложка ${title}" style="width:100%;height:100%;object-fit:cover">` : '🎮'}</div>
      <div class="card-body">
        <div class="card-title">${href ? `<a href="${esc(href)}">${title}</a>` : title}</div>
        <div class="card-meta">${esc((CATEGORIES.find(c => c.id === g.genre) || {}).name || g.genre || 'Без категории')}${g.added ? ` · ${esc(g.added)}` : ''}</div>
        <div class="card-foot">
          <span class="pill">${esc(g.status || 'в каталоге')}</span>
          <div class="card-actions">
            ${launch}
            <button class="star ${state.favorites.has(g.id) ? 'on' : ''}" data-fav="${esc(g.id)}" aria-label="В избранное">★</button>
          </div>
        </div>
      </div>
    </article>`;
  }).join('');
}

function renderCategories() {
  $('#categoryBoard').innerHTML = CATEGORIES.map(c => {
    const n = state.games.filter(g => g.genre === c.id).length;
    return `<div class="cat"><span class="count">${n}</span><span class="ico">${c.icon}</span><b>${esc(c.name)}</b><small>полка витрины</small></div>`;
  }).join('');
}

function renderFavorites() { $('#favCount').textContent = state.favorites.size; }
function renderStats() { $('[data-stat="games"]').textContent = state.games.length; $('[data-stat="cats"]').textContent = CATEGORIES.length; }
function renderAll() { renderControls(); renderGrid(); renderCategories(); renderFavorites(); renderStats(); }

document.addEventListener('click', e => {
  const chip = e.target.closest('.chip');
  if (chip) { state.genre = chip.dataset.genre; renderAll(); return; }
  const star = e.target.closest('[data-fav]');
  if (star) {
    const id = star.dataset.fav;
    state.favorites.has(id) ? state.favorites.delete(id) : state.favorites.add(id);
    saveFavs(); renderAll();
  }
});

$('#searchInput').addEventListener('input', e => { state.query = e.target.value.trim().toLowerCase(); renderGrid(); });
$('#genreSelect').addEventListener('change', e => { state.genre = e.target.value; renderAll(); });
$('#sortSelect').addEventListener('change', e => { state.sort = e.target.value; renderGrid(); });
$('#favToggle').addEventListener('click', e => {
  state.favOnly = !state.favOnly;
  e.currentTarget.setAttribute('aria-pressed', String(state.favOnly));
  renderGrid();
});

(async () => { await loadCatalog(); renderAll(); })();

/* Вкладка «Общение» — RatMes поверх витрины (единый режим портала). */
const chatPanel = document.getElementById('portal-chat-panel');
const ratmesFrame = document.getElementById('ratmesEmbedFrame');
function openChatPortal() {
  if (!chatPanel) return;
  if (ratmesFrame && !ratmesFrame.src && ratmesFrame.dataset.src) ratmesFrame.src = ratmesFrame.dataset.src;
  chatPanel.hidden = false;
  document.body.classList.add('portal-chat-open');
}
function closeChatPortal() {
  if (!chatPanel) return;
  chatPanel.hidden = true;
  document.body.classList.remove('portal-chat-open');
}
document.querySelectorAll('[data-portal-tab]').forEach((el) => {
  el.addEventListener('click', (e) => {
    e.preventDefault();
    if (el.dataset.portalTab === 'chat') openChatPortal(); else closeChatPortal();
  });
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeChatPortal(); });
