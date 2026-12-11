/* MiniForge catalog, friend activity preview, game detail dialogs, and local play history. */
const $ = (selector, root = document) => root.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[ch]));
const state = { games: [], query: '', favorites: readSet('miniforge:favorites'), activeGame: null };
let toastTimer;

function readSet(key) { try { return new Set(JSON.parse(localStorage.getItem(key) || '[]')); } catch { return new Set(); } }
function readHistory() { try { const value = JSON.parse(localStorage.getItem('miniforge:history') || '[]'); return Array.isArray(value) ? value : []; } catch { return []; } }
function safeUrl(value) {
  try { const url = new URL(String(value || ''), document.baseURI); return ['https:', 'http:'].includes(url.protocol) ? url.href : ''; }
  catch { return ''; }
}
function byId(id) { return state.games.find(game => game.id === id); }
function categoryName(game) {
  const names = { multiplayer: 'МУЛЬТИПЛЕЕР', truck: 'СИМУЛЯТОР', racing: 'ГОНКИ', adventure: 'ПРИКЛЮЧЕНИЕ', arcade: 'АРКАДА' };
  return names[game.genre] || 'БРАУЗЕРНАЯ ИГРА';
}
function showToast(message) {
  const toast = $('#toast'); toast.textContent = message; toast.classList.add('visible');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('visible'), 3800);
}

async function loadCatalog() {
  try {
    const response = await fetch('games.json', { cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json(); state.games = Array.isArray(data.games) ? data.games : [];
  } catch (error) { console.warn('Каталог MiniForge недоступен:', error); state.games = []; }
  renderGames(); renderHistory();
}
function renderGames() {
  const list = state.games.filter(game => {
    const haystack = [game.title, game.description, game.genre, ...(game.tags || [])].join(' ').toLowerCase();
    return !state.query || haystack.includes(state.query);
  });
  const track = $('#gameGrid'); track.innerHTML = list.map(game => {
    const cover = safeUrl(game.cover), title = esc(game.title), liked = state.favorites.has(game.id);
    return `<article class="game-card" data-game-card="${esc(game.id)}">
      <button type="button" class="game-card-open" data-details="${esc(game.id)}" aria-label="Подробнее об игре ${title}">
        <span class="game-title">${title}</span>
        <span class="game-cover">${cover ? `<img src="${esc(cover)}" alt="Обложка ${title}" loading="lazy">` : '<span class="cover-placeholder">🎮</span>'}<span class="game-type">${categoryName(game)}</span></span>
        <span class="game-summary">${esc(game.description || 'Открой новый игровой мир')}</span>
      </button>
      <div class="game-actions"><span class="game-author-hint">${(game.authors || []).length ? `Автор: ${esc(game.authors[0])}` : 'Автор не указан'}</span><button type="button" class="game-play-small" data-play-game="${esc(game.id)}">▶ Играть</button></div>
      <button type="button" class="favorite-button ${liked ? 'active' : ''}" data-fav="${esc(game.id)}" aria-label="${liked ? 'Убрать из избранного' : 'В избранное'}" aria-pressed="${liked}">${liked ? '♥' : '♡'}</button>
    </article>`;
  }).join('');
  track.hidden = list.length === 0;
  $('#emptyState').hidden = list.length > 0;
  document.querySelectorAll('.friend-tile[data-friend]').forEach(tile => { tile.hidden = !!state.query && !tile.textContent.toLowerCase().includes(state.query); });
}
function formatDate(time) {
  const date = new Date(time || Date.now());
  return `Недавно · ${date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`;
}
function renderHistory() {
  const history = readHistory().filter(entry => byId(entry.id));
  const track = $('#recentTrack'), empty = $('#recentEmpty'), clear = $('#clearHistory');
  track.innerHTML = history.map(entry => {
    const game = byId(entry.id), cover = safeUrl(game.cover);
    return `<button type="button" class="recent-card" data-play-game="${esc(game.id)}" aria-label="Продолжить ${esc(game.title)}">${cover ? `<img src="${esc(cover)}" alt="" loading="lazy">` : ''}<span class="recent-card-copy"><strong>${esc(game.title)}</strong><small>${formatDate(entry.playedAt)}</small></span><span class="recent-card-play">▶</span></button>`;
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
  if (!game || !url) { showToast('Ссылка на эту игру пока не настроена.'); return; }
  savePlay(game);
  const opened = window.open(url, '_blank');
  if (!opened) showToast('Браузер заблокировал новую вкладку. Разреши всплывающие окна для MiniForge.');
  else { opened.opener = null; showToast(`Открыл ${game.title} в новой вкладке. История обновлена; закрой вкладку игры, чтобы вернуться.`); }
}
function showGameDetails(id) {
  const game = byId(id); if (!game) return;
  $('#gameModalCover').src = safeUrl(game.cover) || '';
  $('#gameModalCover').alt = `Обложка ${game.title}`;
  $('#gameModalGenre').textContent = categoryName(game).replaceAll('МУЛЬТИПЛЕЕР','МУЛЬТИПЛЕЕР').toLocaleUpperCase('ru');
  $('#gameModalTitle').textContent = game.title;
  $('#gameModalDescription').textContent = game.description || 'Описание пока не добавлено.';
  const authors = Array.isArray(game.authors) && game.authors.length ? game.authors.join(', ') : 'Не указан в каталоге';
  $('#gameModalAuthors').textContent = authors;
  $('#gameModalSource').href = safeUrl(game.sourceUrl) || 'https://github.com/m98978672-boop/games';
  $('#gameModalPlay').dataset.playGame = game.id;
  const dialog = $('#gameModal'); if (!dialog.open) dialog.showModal();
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
  renderHistory(); showToast(`Ты вышел из ${game.title}. Запись в истории сохранена.`);
}

$('#searchInput').addEventListener('input', event => { state.query = event.target.value.trim().toLowerCase(); renderGames(); });
$('#resetFilters').addEventListener('click', () => { $('#searchInput').value = ''; state.query = ''; renderGames(); });
$('#darkModeToggle').addEventListener('change', event => { document.body.classList.toggle('dark-mode', event.target.checked); try { localStorage.setItem('miniforge:dark-mode', String(event.target.checked)); } catch {} });
$('#noticeToggle').addEventListener('change', event => { $('.notification-strip').hidden = !event.target.checked; if (!event.target.checked) toggleNotifications(false); });
try { $('#darkModeToggle').checked = localStorage.getItem('miniforge:dark-mode') === 'true'; document.body.classList.toggle('dark-mode', $('#darkModeToggle').checked); } catch {}
$('#clearHistory').addEventListener('click', () => { try { localStorage.removeItem('miniforge:history'); localStorage.removeItem('miniforge:active-play'); } catch {} renderHistory(); showToast('История игр очищена.'); });

document.addEventListener('click', event => {
  const action = event.target.closest('[data-action]')?.dataset.action;
  if (action === 'notifications') { toggleNotifications(); return; }
  if (action === 'close-notifications') { toggleNotifications(false); return; }
  if (action === 'settings') { $('#settingsModal').showModal(); return; }
  if (action === 'share') { shareToTelegram(); return; }
  if (action === 'open-studio') { window.location.href = 'studio/index.html?new=1'; return; }
  const portal = event.target.closest('[data-portal-tab]');
  if (portal) { event.preventDefault(); portal.dataset.portalTab === 'chat' ? openCommunity() : closeCommunity(); return; }
  const scroller = event.target.closest('[data-scroll-track]');
  if (scroller) { const track = document.getElementById(scroller.dataset.scrollTrack); track?.scrollBy({ left: (scroller.dataset.direction === 'left' ? -1 : 1) * track.clientWidth * .8, behavior: 'smooth' }); return; }
  const favorite = event.target.closest('[data-fav]');
  if (favorite) { const id = favorite.dataset.fav; state.favorites.has(id) ? state.favorites.delete(id) : state.favorites.add(id); try { localStorage.setItem('miniforge:favorites', JSON.stringify([...state.favorites])); } catch {} renderGames(); return; }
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
loadCatalog();
