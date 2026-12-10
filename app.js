/* GAMES·HUB — Магазин и Библиотека в стиле Steam.
   Каталог живёт в games.json (сейчас пуст), избранное — в localStorage. */
const CATEGORIES = [
  { id: 'arcade',      name: 'Аркады',         icon: '🕹️', hue: 190 },
  { id: 'racing',      name: 'Гонки и авто',   icon: '🏎️', hue: 24  },
  { id: 'truck',       name: 'Грузовики',      icon: '🚚', hue: 36  },
  { id: 'puzzle',      name: 'Головоломки',    icon: '🧩', hue: 95  },
  { id: 'shooter',     name: 'Шутеры',         icon: '🎯', hue: 0   },
  { id: 'strategy',    name: 'Стратегии',      icon: '♟️', hue: 265 },
  { id: 'adventure',   name: 'Приключения',    icon: '🗺️', hue: 140 },
  { id: 'survival',    name: 'Выживание',      icon: '🔥', hue: 14  },
  { id: 'sports',      name: 'Спорт',          icon: '⚽', hue: 115 },
  { id: 'sandbox',     name: 'Песочницы',      icon: '🏗️', hue: 55  },
  { id: 'horror',      name: 'Хоррор',         icon: '👻', hue: 280 },
  { id: 'multiplayer', name: 'Мультиплеер',    icon: '🌐', hue: 210 },
];
const GENRE_BY_ID = Object.fromEntries(CATEGORIES.map(c => [c.id, c]));

const FAVS_KEY = 'games-hub:favs';
const state = {
  games: [],
  query: '',
  genre: 'all',
  sort: 'name',
  favOnly: false,
  libraryQuery: '',
  favorites: new Set(JSON.parse(localStorage.getItem(FAVS_KEY) || '[]')),
  view: 'store',
};

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const saveFavs = () => localStorage.setItem(FAVS_KEY, JSON.stringify([...state.favorites]));
const genreHue = (id) => (GENRE_BY_ID[id]?.hue ?? 210);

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
  const q = state.query.trim().toLowerCase();
  const list = state.games.filter(g => {
    const matchesQuery = !q ||
      (g.title || '').toLowerCase().includes(q) ||
      (g.tags || []).some(t => String(t).toLowerCase().includes(q));
    const matchesGenre = state.genre === 'all' || g.genre === state.genre;
    const matchesFav = !state.favOnly || state.favorites.has(g.id);
    return matchesQuery && matchesGenre && matchesFav;
  });
  return [...list].sort(by[state.sort] || by.name);
};

const favoriteGames = () => {
  const q = state.libraryQuery.trim().toLowerCase();
  return state.games.filter(g => state.favorites.has(g.id) &&
    (!q || (g.title || '').toLowerCase().includes(q)));
};

const capsuleCard = (g, { filled } = {}) => {
  const cat = GENRE_BY_ID[g.genre];
  const hue = genreHue(g.genre);
  const fav = state.favorites.has(g.id);
  return `
    <article class="capsule" data-id="${esc(g.id)}">
      <div class="capsule-cover" style="background:linear-gradient(140deg, hsl(${hue} 45% 22%), hsl(${hue} 55% 12%))">
        <span class="capsule-genre">${cat ? esc(cat.name) : 'Игра'}</span>
        ${g.cover ? `<img src="${esc(g.cover)}" alt="" loading="lazy" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:3px 3px 0 0">` : (cat ? cat.icon : '🎮')}
        <button class="capsule-fav ${fav ? 'on' : ''}" type="button" data-fav="${esc(g.id)}" aria-label="${fav ? 'Убрать из' : 'Добавить в'} желаемое" aria-pressed="${fav}">★</button>
      </div>
      <div class="capsule-body">
        <span class="capsule-title">${esc(g.title || 'Без названия')}</span>
        <span class="capsule-meta">${cat ? esc(cat.icon + ' ' + cat.name) : ''}</span>
      </div>
    </article>`;
};

function renderChipsAndSelect() {
  const select = $('#genreSelect');
  select.innerHTML = `<option value="all">Все полки (${state.games.length})</option>` +
    CATEGORIES.map(c => {
      const n = state.games.filter(g => g.genre === c.id).length;
      return `<option value="${c.id}">${c.icon} ${esc(c.name)} (${n})</option>`;
    }).join('');
  select.value = state.genre;
  $('#genreChips').innerHTML = [`<button class="chip ${state.genre === 'all' ? 'active' : ''}" data-genre="all">Все полки</button>`,
    ...CATEGORIES.map(c => `<button class="chip ${state.genre === c.id ? 'active' : ''}" data-genre="${c.id}">${c.icon} ${esc(c.name)}</button>`)].join('');
}

function renderStore() {
  renderChipsAndSelect();
  const list = filteredGames();
  $('#resultCount').textContent = String(list.length);
  const grid = $('#gameGrid');
  const empty = $('#emptyState');
  grid.hidden = list.length === 0;
  empty.hidden = list.length !== 0;
  grid.innerHTML = list.map(g => capsuleCard(g)).join('');
}

function renderLibrary() {
  const all = favoriteGames();
  const list = $('#libraryList');
  const emptyNote = $('#libraryEmptyNote');
  const pad = $('#libraryPad');
  const grid = $('#libraryGrid');
  emptyNote.hidden = all.length !== 0;
  pad.hidden = all.length !== 0;
  grid.hidden = all.length === 0;
  list.innerHTML = all.map(g => {
    const cat = GENRE_BY_ID[g.genre];
    const hue = genreHue(g.genre);
    return `
      <li class="library-item" data-id="${esc(g.id)}">
        <span class="library-item-icon" style="background:linear-gradient(140deg, hsl(${hue} 45% 22%), hsl(${hue} 55% 12%))">${cat ? cat.icon : '🎮'}</span>
        <span class="library-item-text">
          <span class="library-item-title">${esc(g.title || 'Без названия')}</span>
          <span class="library-item-genre">${cat ? esc(cat.name) : ''}</span>
        </span>
        <button class="library-item-remove" type="button" data-fav="${esc(g.id)}" aria-label="Убрать из библиотеки">✕</button>
      </li>`;
  }).join('');
  grid.innerHTML = all.map(g => capsuleCard(g)).join('');
}

function renderAll() { renderStore(); renderLibrary(); }

function showView(name) {
  state.view = name;
  $('#view-store').hidden = name !== 'store';
  $('#view-library').hidden = name !== 'library';
  $$('.mainnav-btn[data-view]').forEach(btn => {
    const active = btn.dataset.view === name;
    btn.classList.toggle('is-active', active);
    if (active) btn.setAttribute('aria-current', 'page'); else btn.removeAttribute('aria-current');
  });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function toggleFavorite(id) {
  if (state.favorites.has(id)) state.favorites.delete(id); else state.favorites.add(id);
  saveFavs();
  renderAll();
}

/* ── События ── */
$('#searchInput').addEventListener('input', (e) => { state.query = e.target.value; renderStore(); });
$('#librarySearch').addEventListener('input', (e) => { state.libraryQuery = e.target.value; renderLibrary(); });
$('#genreSelect').addEventListener('change', (e) => { state.genre = e.target.value; renderAll(); });
$('#sortSelect').addEventListener('change', (e) => { state.sort = e.target.value; renderStore(); });
$('#favToggle').addEventListener('click', () => {
  state.favOnly = !state.favOnly;
  $('#favToggle').setAttribute('aria-pressed', String(state.favOnly));
  renderStore();
});
$('#genreChips').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-genre]'); if (!btn) return;
  state.genre = btn.dataset.genre; renderAll();
});
document.addEventListener('click', (e) => {
  const favBtn = e.target.closest('[data-fav]');
  if (favBtn) { e.preventDefault(); toggleFavorite(favBtn.dataset.fav); return; }
  const viewBtn = e.target.closest('[data-view]');
  if (viewBtn) { showView(viewBtn.dataset.view); return; }
  const goto = e.target.closest('[data-goto-view]');
  if (goto) { showView(goto.dataset.gotoView); return; }
});

/* ── Вкладка «Общение» — RatMes поверх витрины ── */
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

/* ── Старт ── */
loadCatalog().then(renderAll);
