/* Games — вход через Telegram.
   • Открыли сайт внутри Telegram (Mini App) → вход выполняется автоматически
     по данным Telegram.WebApp.initDataUnsafe.user.
   • В обычном браузере → если владелец задал имя бота в GAMES_TELEGRAM_BOT
     (создаётся в @BotFather, домен m98978672-boop.github.io), показывается
     официальный виджет Telegram Login.
   • Сайт статический: подписи Telegram на сервере не проверяются, профиль
     хранится только локально в браузере (localStorage, ключ games:tg-user). */
(function () {
  'use strict';

  var GAMES_TELEGRAM_BOT = ''; // например: 'MyGamesBot' (без @). Пусто — виджет выключен.

  var SESSION_KEY = 'games:tg-user';
  var btn = document.querySelector('[data-tg-login]');
  var pop = document.querySelector('[data-tg-login-pop]');
  if (!btn) return;

  function readSession() {
    try {
      var raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      var user = JSON.parse(raw);
      return user && user.id ? user : null;
    } catch (err) {
      return null;
    }
  }
  function writeSession(user) {
    try { localStorage.setItem(SESSION_KEY, JSON.stringify(user)); } catch (err) { /* приватный режим — живём без сохранения */ }
  }
  function clearSession() {
    try { localStorage.removeItem(SESSION_KEY); } catch (err) { /* noop */ }
  }
  function safeAvatarUrl(value) {
    if (!value) return '';
    try {
      var url = new URL(String(value));
      return (url.protocol === 'https:' || url.protocol === 'http:') ? url.href : '';
    } catch (err) { return ''; }
  }
  function toast(message) {
    var host = document.getElementById('toast-host');
    if (!host) return;
    var item = document.createElement('div');
    item.className = 'toast-msg';
    item.textContent = message;
    host.appendChild(item);
    setTimeout(function () { if (item.parentNode) item.parentNode.removeChild(item); }, 3200);
  }
  function telegramWebApp() {
    return (typeof window !== 'undefined' && window.Telegram && window.Telegram.WebApp) ? window.Telegram.WebApp : null;
  }
  function escapeHTML(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function defaultGlyph() {
    return '<svg class="tg-plane" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="currentColor" d="M21.9 2.1a1 1 0 0 0-1.3-1.2L1.6 9.1a1 1 0 0 0 .2 1.9l4.6 1.6 2 6.3a1 1 0 0 0 1.7.3l2.6-2.9 4.6 3.4a1 1 0 0 0 1.6-.6L23.7 3a1 1 0 0 0-.2-.9zM8.3 11.4l9.6-6.7-7.4 8.4-.4 3.6-1.9-4.7z"/></svg>';
  }
  function renderLoggedOut() {
    btn.classList.remove('is-logged-in');
    btn.innerHTML = defaultGlyph() + '<span class="nav-icon-label">Войти</span>';
    btn.setAttribute('title', 'Войти через Telegram');
    btn.setAttribute('aria-label', 'Войти через Telegram');
  }
  function renderLoggedIn(user) {
    btn.classList.add('is-logged-in');
    var name = escapeHTML([user.first_name, user.last_name].filter(Boolean).join(' ').trim() || user.username || 'Telegram');
    var avatar = safeAvatarUrl(user.photo_url || user.photo);
    var inner = avatar
      ? '<img class="tg-avatar" src="' + escapeHTML(avatar) + '" alt="" loading="lazy" referrerpolicy="no-referrer">'
      : '<span class="tg-avatar tg-avatar-letter" aria-hidden="true">' + escapeHTML((user.first_name || user.username || 'T')[0].toUpperCase()) + '</span>';
    btn.innerHTML = inner + '<span class="nav-icon-label">' + name + '</span>';
    btn.setAttribute('title', 'Вы вошли как ' + name + ' · нажмите, чтобы выйти');
    btn.setAttribute('aria-label', 'Вы вошли как ' + name + '. Нажмите, чтобы выйти');
  }
  function render(session) { if (session) renderLoggedIn(session); else renderLoggedOut(); }

  function setPopover(open) {
    if (!pop) return;
    pop.hidden = !open;
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  function togglePopover() { if (pop) setPopover(pop.hidden); }

  function signOut(notify) {
    clearSession();
    setPopover(false);
    renderLoggedOut();
    if (notify !== false) toast('Вы вышли из аккаунта Telegram.');
  }
  function signIn(user, source) {
    var session = {
      id: user.id,
      first_name: user.first_name || '',
      last_name: user.last_name || '',
      username: user.username || '',
      photo_url: safeAvatarUrl(user.photo_url || user.photo || ''),
      signed_via: source || 'telegram',
      signed_at: new Date().toISOString(),
    };
    writeSession(session);
    setPopover(false);
    renderLoggedIn(session);
    toast('Вы вошли как ' + (session.first_name || session.username || 'пользователь Telegram') + '.');
  }

  /* Официальный виджет Telegram Login (https://core.telegram.org/widgets/login).
     Домен m98978672-boop.github.io должен быть привязан к боту через /setdomain. */
  function mountWidget() {
    if (!pop) return;
    var slot = pop.querySelector('[data-tg-widget-slot]');
    if (!slot || slot.dataset.mounted === '1') return;
    slot.dataset.mounted = '1';
    window.onTelegramAuth = function (user) { if (user && user.id) signIn(user, 'widget'); };
    var script = document.createElement('script');
    script.async = true;
    script.src = 'https://telegram.org/js/telegram-widget.js?22';
    script.setAttribute('data-telegram-login', GAMES_TELEGRAM_BOT);
    script.setAttribute('data-size', 'large');
    script.setAttribute('data-radius', '8');
    script.setAttribute('data-userpic', 'true');
    script.setAttribute('data-onauth', 'onTelegramAuth(user)');
    script.setAttribute('data-request-access', 'write');
    slot.appendChild(script);
  }

  btn.addEventListener('click', function () {
    if (readSession()) { signOut(true); return; }
    if (telegramWebApp()) { toast('Откройте Games через бота в Telegram — вход выполнится автоматически.'); return; }
    if (GAMES_TELEGRAM_BOT) { mountWidget(); }
    togglePopover();
  });
  if (pop) {
    var close = pop.querySelector('[data-tg-login-close]');
    if (close) close.addEventListener('click', function () { setPopover(false); btn.focus(); });
    pop.addEventListener('click', function (event) { event.stopPropagation(); });
    document.addEventListener('click', function (event) { if (event.target && event.target.closest && event.target.closest('[data-tg-login]')) return; setPopover(false); });
    document.addEventListener('keydown', function (event) { if (event.key === 'Escape') setPopover(false); });
  }

  // Автовход внутри Telegram Mini App
  var tg = telegramWebApp();
  if (tg) {
    try { tg.ready(); } catch (err) { /* noop */ }
    var user = tg.initDataUnsafe && tg.initDataUnsafe.user;
    if (user && user.id && String(tg.initData || '').trim()) {
      var current = readSession();
      if (!current || String(current.id) !== String(user.id)) signIn(user, 'webapp');
    }
  }
  render(readSession());
})();
