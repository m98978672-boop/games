/* MiniForge catalog, friend activity preview, game detail dialogs, and local play history. */
const $ = (selector, root = document) => root.querySelector(selector);
const t = (key, values) => window.MiniForgeLocale?.t(key, values) || key;
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[ch]));
const state = { games: [], query: '', favorites: readSet('miniforge:favorites'), activeGame: null, ratings: new Map(), ratingApi: null, ratingLoading: false };
let toastTimer;

function readSet(key) { try { return new Set(JSON.parse(localStorage.getItem(key) || '[]')); } catch { return new Set(); } }
function readHistory() { try { const value = JSON.parse(localStorage.getItem('miniforge:history') || '[]'); return Array.isArray(value) ? value : []; } catch { return []; } }
function safeUrl(value) {
  try { const url = new URL(String(value || ''), document.baseURI); return ['https:', 'http:'].includes(url.protocol) ? url.href : ''; }
  catch { return ''; }
}
function byId(id) { return state.games.find(game => game.id === id); }
function categoryName(game) {
  const keys = { multiplayer: 'category_multiplayer', truck: 'category_truck', racing: 'category_racing', adventure: 'category_adventure', arcade: 'category_arcade', sandbox: 'category_sandbox' };
  return t(keys[game.genre] || 'category_game');
}
function gameDescription(game) {
  const english = window.MiniForgeLocale?.getLanguage() === 'en';
  return (english ? game.description_en : game.description) || game.description || t('description_missing');
}
function showToast(message) {
  const toast = $('#toast'); toast.textContent = message; toast.classList.add('visible');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('visible'), 3800);
}
let presenceLoading = false;
function loadPresence() {
  if (presenceLoading) return;
  presenceLoading = true;
  import('./presence.js').catch(() => { $('#presenceStatus').textContent = t('presence_failed'); });
}
function observeFriends() {
  const section = $('#friends'); if (!section) return;
  if (!('IntersectionObserver' in window)) { setTimeout(loadPresence, 250); return; }
  const observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) { observer.disconnect(); loadPresence(); }
  }, { rootMargin: '120px 0px' });
  observer.observe(section);
}

async function verifyLaunchPage(game) {
  const url = safeUrl(game.url);
  if (!url) return false;
  const parsed = new URL(url);
  if (parsed.origin !== location.origin) return false;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  try {
    const response = await fetch(url, { cache: 'no-store', redirect: 'follow', signal: controller.signal });
    if (!response.ok || !/text\/html/i.test(response.headers.get('content-type') || '')) return false;
    const html = await response.text();
    return html.length > 80 && /<(?:!doctype\s+html|html|body)\b/i.test(html);
  } catch { return false; }
  finally { clearTimeout(timeout); }
}
async function loadRatings() {
  try {
    const module = await import('./game-ratings.js');
    state.ratingApi = module;
    const rows = await module.loadGameRatings();
    state.ratings = new Map(rows.map(row => [row.gameId, row]));
  } catch (error) { console.warn('Оценки игр временно недоступны:', error); }
  renderGames();
  if (state.activeGame) renderGameRating(state.activeGame);
}
async function loadCatalog() {
  try {
    const response = await fetch('games.json');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    const catalog = Array.isArray(data.games) ? data.games : [];
    const availability = await Promise.all(catalog.map(verifyLaunchPage));
    const rejected = catalog.filter((_, index) => !availability[index]);
    if (rejected.length) console.warn('Скрыты игры: страница запуска недоступна или не является HTML:', rejected.map(game => game.id));
    state.games = catalog.filter((_, index) => availability[index]);
  } catch (error) { console.warn('Каталог MiniForge недоступен:', error); state.games = []; }
  renderGames(); renderHistory();
  void loadRatings();
}
function renderGames() {
  const list = state.games.filter(game => {
    const haystack = [game.title, game.description, game.description_en, game.genre, ...(game.tags || [])].join(' ').toLowerCase();
    return !state.query || haystack.includes(state.query);
  });
  const ranked = state.ratingApi ? state.ratingApi.sortGamesByCommunityRating(list, state.ratings) : list;
  const track = $('#gameGrid'); track.innerHTML = ranked.map(game => {
    const cover = safeUrl(game.cover), title = esc(game.title), liked = state.favorites.has(game.id);
    const stats = state.ratings.get(game.id) || { likes: 0, dislikes: 0 };
    const rating = state.ratingApi?.positiveRating(stats);
    const ratingText = rating === null || rating === undefined ? '—' : `${rating}%`;
    return `<article class="game-card" data-game-card="${esc(game.id)}">
      <button type="button" class="game-card-open" data-details="${esc(game.id)}" aria-label="${esc(t('details_game', { title: game.title }))}">
        <span class="game-title">${title}</span>
        <span class="game-cover">${cover ? `<img src="${esc(cover)}" alt="${esc(t('cover_title', { title: game.title }))}" loading="lazy" decoding="async" fetchpriority="low">` : '<span class="cover-placeholder">🎮</span>'}<span class="game-type">${categoryName(game)}</span></span>
        <span class="game-summary">${esc(gameDescription(game))}</span>
      </button>
      <div class="game-actions"><span class="game-author-hint">${(game.authors || []).length ? esc(t('author_prefix', { name: game.authors[0] })) : t('author_unknown')}</span><span class="game-rating-chip" title="${esc(t('player_rating'))}">👍 ${ratingText}</span><button type="button" class="game-play-small" data-play-game="${esc(game.id)}">${esc(t('play'))}</button></div>
      <button type="button" class="favorite-button ${liked ? 'active' : ''}" data-fav="${esc(game.id)}" aria-label="${liked ? t('favorite_remove') : t('favorite_add')}" aria-pressed="${liked}">${liked ? '♥' : '♡'}</button>
    </article>`;
  }).join('');
  track.hidden = list.length === 0;
  $('#emptyState').hidden = list.length > 0;
  document.querySelectorAll('.friend-tile[data-friend]').forEach(tile => { tile.hidden = !!state.query && !tile.textContent.toLowerCase().includes(state.query); });
}
function formatDate(time) {
  const date = new Date(time || Date.now());
  const locale = window.MiniForgeLocale?.getLanguage() === 'en' ? 'en-US' : 'ru-RU';
  return `${t('recently')} · ${date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}`;
}
function renderHistory() {
  const history = readHistory().filter(entry => byId(entry.id));
  const track = $('#recentTrack'), empty = $('#recentEmpty'), clear = $('#clearHistory');
  track.innerHTML = history.map(entry => {
    const game = byId(entry.id), cover = safeUrl(game.cover);
    return `<button type="button" class="recent-card" data-play-game="${esc(game.id)}" aria-label="${esc(t('continue_game', { title: game.title }))}">${cover ? `<img src="${esc(cover)}" alt="" loading="lazy" decoding="async" fetchpriority="low">` : ''}<span class="recent-card-copy"><strong>${esc(game.title)}</strong><small>${formatDate(entry.playedAt)}</small></span><span class="recent-card-play">▶</span></button>`;
  }).join('');
  track.hidden = history.length === 0;
  empty.hidden = history.length > 0;
  clear.hidden = history.length === 0;
}
function savePlay(game) {
  const history = readHistory().filter(item => item.id !== game.id);
  history.unshift({ id: game.id, playedAt: Date.now() });
  try {
    localStorage.setItem('miniforge:history', JSON.stringify(history.slice(0, 12)));
    localStorage.setItem('miniforge:active-play', JSON.stringify({ id: game.id, openedAt: Date.now() }));
  } catch {}
  renderHistory();
}
function launchGame(id) {
  const game = byId(id), url = game && safeUrl(game.url);
  if (!game || !url) { showToast(t('launch_unavailable')); return; }
  savePlay(game);
  const opened = window.open(url, '_blank');
  if (!opened) showToast(t('popup_blocked'));
  else { opened.opener = null; showToast(t('launch_success', { game: game.title })); }
}
function showGameDetails(id) {
  const game = byId(id); if (!game) return;
  state.activeGame = id;
  $('#gameModalCover').src = safeUrl(game.cover) || '';
  $('#gameModalCover').alt = t('details_game', { title: game.title });
  $('#gameModalGenre').textContent = categoryName(game);
  $('#gameModalTitle').textContent = game.title;
  $('#gameModalDescription').textContent = gameDescription(game);
  const authors = Array.isArray(game.authors) && game.authors.length ? game.authors.join(', ') : t('author_not_listed');
  $('#gameModalAuthors').textContent = authors;
  $('#gameModalSource').href = safeUrl(game.sourceUrl) || 'https://github.com/m98978672-boop/games';
  $('#gameModalPlay').dataset.playGame = game.id;
  renderGameRating(id);
  const dialog = $('#gameModal'); if (!dialog.open) dialog.showModal();
}
function renderGameRating(gameId) {
  const stats = state.ratings.get(gameId) || { likes: 0, dislikes: 0, myVote: 0 };
  const total = stats.likes + stats.dislikes;
  const percent = state.ratingApi?.positiveRating(stats);
  $('#gameRatingPercent').textContent = percent === null || percent === undefined ? '—' : `${percent}%`;
  $('#gameRatingCount').textContent = total ? t('rating_votes_count', { count: total }) : t('rating_no_votes');
  $('#gameLikes').textContent = String(stats.likes);
  $('#gameDislikes').textContent = String(stats.dislikes);
  document.querySelectorAll('#gameModal [data-vote]').forEach(button => {
    const vote = Number(button.dataset.vote);
    button.setAttribute('aria-pressed', String(stats.myVote === vote));
    button.disabled = state.ratingLoading || !state.ratingApi;
  });
}
function toggleNotifications(force) {
  const popover = $('#notificationPopover');
  const open = typeof force === 'boolean' ? force : popover.hidden;
  popover.hidden = !open;
}
function shareToTelegram() {
  const url = `https://t.me/share/url?url=${encodeURIComponent(location.href.split('#')[0])}&text=${encodeURIComponent('Залетай в MiniForge — выбирай игру и присоединяйся!')}`;
  if (window.Telegram?.WebApp?.openTelegramLink) window.Telegram.WebApp.openTelegramLink(url);
  else window.open(url, '_blank', 'noopener,noreferrer');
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
function syncTelegram() {
  const webApp = window.Telegram?.WebApp; if (!webApp) return;
  try { webApp.ready(); webApp.expand(); webApp.setHeaderColor?.('#f3f5f7'); webApp.setBackgroundColor?.('#f3f5f7'); const name = webApp.initDataUnsafe?.user?.first_name; if (name) { $('#userName').textContent = name; $('#userAvatar').textContent = [...name][0].toLocaleUpperCase('ru'); } } catch (e) { console.debug('Telegram WebApp bridge unavailable:', e); }
}
function updateVisitReturn() {
  if (document.visibilityState !== 'visible') return;
  let active;
  try { active = JSON.parse(localStorage.getItem('miniforge:active-play') || 'null'); } catch {}
  if (!active || Date.now() - active.openedAt < 2500) return;
  const game = byId(active.id); if (!game) return;
  try { localStorage.removeItem('miniforge:active-play'); } catch {}
  const history = readHistory();
  const entry = history.find(item => item.id === active.id);
  if (entry) { entry.returnedAt = Date.now(); try { localStorage.setItem('miniforge:history', JSON.stringify(history)); } catch {} }
  renderHistory(); showToast(t('game_returned', { game: game.title }));
}

$('#searchInput').addEventListener('input', event => { state.query = event.target.value.trim().toLowerCase(); renderGames(); });
$('#resetFilters').addEventListener('click', () => { $('#searchInput').value = ''; state.query = ''; renderGames(); });
const THEME_COLORS = { light: '#f4f5f7', dark: '#17191e', forest: '#152019', ocean: '#14212c' };
function applyTheme(theme, persist = false) {
  const allowed = Object.hasOwn(THEME_COLORS, theme) ? theme : 'light';
  document.body.dataset.theme = allowed;
  document.body.classList.toggle('dark-mode', allowed !== 'light');
  const picker = $('#themeSelect'); if (picker) picker.value = allowed;
  const meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.content = THEME_COLORS[allowed];
  if (persist) { try { localStorage.setItem('miniforge:theme', allowed); } catch {} }
}
let savedTheme = 'light';
try { savedTheme = localStorage.getItem('miniforge:theme') || (localStorage.getItem('miniforge:dark-mode') === 'true' ? 'dark' : 'light'); } catch {}
applyTheme(savedTheme);
$('#themeSelect').addEventListener('change', event => applyTheme(event.target.value, true));
$('#noticeToggle').addEventListener('change', event => { $('.notification-strip').hidden = !event.target.checked; if (!event.target.checked) toggleNotifications(false); });
window.addEventListener('miniforge:localechange', () => { renderGames(); renderHistory(); });
$('#clearHistory').addEventListener('click', () => { try { localStorage.removeItem('miniforge:history'); localStorage.removeItem('miniforge:active-play'); } catch {} renderHistory(); showToast(t('history_cleared')); });

document.addEventListener('click', async event => {
  const action = event.target.closest('[data-action]')?.dataset.action;
  if (action === 'notifications') { toggleNotifications(); return; }
  if (action === 'close-notifications') { toggleNotifications(false); return; }
  if (action === 'settings') { loadPresence(); $('#settingsModal').showModal(); return; }
  if (action === 'share') { shareToTelegram(); return; }
  if (action === 'open-studio') { window.location.href = 'studio/index.html?new=1'; return; }
  const portal = event.target.closest('[data-portal-tab]');
  if (portal) { event.preventDefault(); portal.dataset.portalTab === 'chat' ? openCommunity() : closeCommunity(); return; }
  const scroller = event.target.closest('[data-scroll-track]');
  if (scroller) { const track = document.getElementById(scroller.dataset.scrollTrack); track?.scrollBy({ left: (scroller.dataset.direction === 'left' ? -1 : 1) * track.clientWidth * .8, behavior: 'smooth' }); return; }
  const favorite = event.target.closest('[data-fav]');
  if (favorite) { const id = favorite.dataset.fav; state.favorites.has(id) ? state.favorites.delete(id) : state.favorites.add(id); try { localStorage.setItem('miniforge:favorites', JSON.stringify([...state.favorites])); } catch {} renderGames(); return; }
  const voteButton = event.target.closest('#gameModal [data-vote]');
  if (voteButton) {
    const gameId = state.activeGame;
    if (!gameId || !state.ratingApi || state.ratingLoading) return;
    const current = state.ratings.get(gameId)?.myVote || 0;
    const vote = Number(voteButton.dataset.vote);
    state.ratingLoading = true; renderGameRating(gameId);
    try {
      const stats = await state.ratingApi.voteForGame(gameId, current === vote ? 0 : vote);
      state.ratings.set(gameId, stats);
      renderGames(); renderGameRating(gameId);
      showToast(t('rating_vote_saved'));
    } catch (error) { console.warn('Не удалось сохранить оценку игры:', error); showToast(t('rating_failed')); }
    finally { state.ratingLoading = false; renderGameRating(gameId); }
    return;
  }
  const play = event.target.closest('[data-play-game]');
  if (play) { event.preventDefault(); const modal = $('#gameModal'); if (modal.open) modal.close(); launchGame(play.dataset.playGame); return; }
  const details = event.target.closest('[data-details]');
  if (details) { showGameDetails(details.dataset.details); return; }
  if (!event.target.closest('.notification-popover') && !event.target.closest('[data-action="notifications"]')) toggleNotifications(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') closeCommunity();
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); $('#searchInput').focus(); }
});
window.addEventListener('focus', updateVisitReturn);
document.addEventListener('visibilitychange', updateVisitReturn);
syncTelegram();
observeFriends();
loadCatalog();
