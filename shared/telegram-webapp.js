/* Games — локальный мост Telegram Mini App.
   Замена внешнему https://telegram.org/js/telegram-web-app.js (запрещён правилу
   bughunt #609 и конвенции roxtown: чужой ворованный скрипт в цепочку поставки
   не пускаем). Реализует клиентскую часть протокола:
     • разбирает tgWebAppData / tgWebAppVersion / tgWebAppPlatform /
       tgWebAppThemeParams / tgWebAppStartParam из location.hash;
     • предоставляет window.Telegram.WebApp: initData, initDataUnsafe,
       themeParams, colorScheme, BackButton, HapticFeedback, ready/expand/close,
       setHeaderColor/setBackgroundColor/setBottomBarColor,
       openTelegramLink/openLink, isVersionAtLeast;
     • шлёт команды в родительское окно через postMessage.

   ВАЖНО ПРО БЕЗОПАСНОСТЬ: initDataUnsafe — это данные интерфейса, а не
   доказательство подлинности. Статический хостинг не может проверить
   подпись Telegram (для этого нужен сервер с bot token), поэтому витрина
   использует их только как отображаемое имя/аватар. Чувствительные
   операции, если появятся, обязаны проверять подпись на сервере. */
(function () {
  'use strict';

  var params = new URLSearchParams();
  try {
    var hash = String(window.location.hash || '').replace(/^#/, '');
    if (hash) params = new URLSearchParams(hash);
  } catch (error) { /* пустой hash — обычная веб-версия */ }

  function qs(key) { return params.get(key) || ''; }

  var version = qs('tgWebAppVersion');
  var platform = qs('tgWebAppPlatform');
  var startParam = qs('tgWebAppStartParam');
  var initData = qs('tgWebAppData');

  var themeParams = {};
  try {
    var themeRaw = qs('tgWebAppThemeParams');
    if (themeRaw) themeParams = JSON.parse(themeRaw);
  } catch (error) { themeParams = {}; }

  var initDataUnsafe = {};
  try {
    if (initData) {
      var inner = new URLSearchParams(initData);
      var userRaw = inner.get('user');
      if (userRaw) initDataUnsafe.user = JSON.parse(userRaw);
      var chatRaw = inner.get('chat');
      if (chatRaw) initDataUnsafe.chat = JSON.parse(chatRaw);
      var receiverRaw = inner.get('receiver');
      if (receiverRaw) initDataUnsafe.receiver = JSON.parse(receiverRaw);
      var authDate = inner.get('auth_date');
      if (authDate) initDataUnsafe.auth_date = Number(authDate) || authDate;
      if (inner.get('chat_instance')) initDataUnsafe.chat_instance = inner.get('chat_instance');
      if (inner.get('chat_type')) initDataUnsafe.chat_type = inner.get('chat_type');
      if (inner.get('query_id')) initDataUnsafe.query_id = inner.get('query_id');
      if (inner.get('start_param')) initDataUnsafe.start_param = inner.get('start_param');
      if (inner.get('hash')) initDataUnsafe.hash = inner.get('hash');
      if (inner.get('signature')) initDataUnsafe.signature = inner.get('signature');
    }
  } catch (error) { initDataUnsafe = {}; }

  function isHexDark(value) {
    if (!value) return false;
    var hex = String(value).replace('#', '').trim();
    if (hex.length === 3) hex = hex.split('').map(function (c) { return c + c; }).join('');
    if (!/^[0-9a-fA-F]{6}$/.test(hex)) return false;
    var r = parseInt(hex.slice(0, 2), 16) / 255;
    var g = parseInt(hex.slice(2, 4), 16) / 255;
    var b = parseInt(hex.slice(4, 6), 16) / 255;
    // относительная яркость (WCAG)
    var luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return luminance < 0.5;
  }
  var colorScheme = themeParams && themeParams.bg_color && isHexDark(themeParams.bg_color) ? 'dark' : 'light';

  function postEvent(eventType, data) {
    try {
      var message = Object.assign({ eventType: eventType }, data || {});
      window.parent.postMessage(JSON.stringify(message), '*');
    } catch (error) { /* не в iframe — команда просто никуда не уходит */ }
  }

  var backButtonHandlers = [];
  window.addEventListener('message', function (event) {
    try {
      var data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
      if (data && data.eventType === 'back_button_pressed') {
        backButtonHandlers.slice().forEach(function (handler) {
          try { handler(); } catch (error) { /* noop */ }
        });
      }
    } catch (error) { /* чужое сообщение — игнорируем */ }
  });

  var backButton = {
    isVisible: false,
    show: function () { this.isVisible = true; postEvent('web_app_setup_back_button', { is_visible: true }); },
    hide: function () { this.isVisible = false; postEvent('web_app_setup_back_button', { is_visible: false }); },
    onClick: function (handler) { if (typeof handler === 'function' && backButtonHandlers.indexOf(handler) === -1) backButtonHandlers.push(handler); },
    offClick: function (handler) { backButtonHandlers = backButtonHandlers.filter(function (h) { return h !== handler; }); },
  };

  var haptic = {
    impactOccurred: function (style) { postEvent('web_app_trigger_haptic_impact', { impact_style: style || 'medium' }); },
    notificationOccurred: function (type) { postEvent('web_app_trigger_haptic_notification', { notification_type: type || 'success' }); },
    selectionChanged: function () { postEvent('web_app_trigger_haptic_selection_change', {}); },
  };

  function isVersionAtLeast(required) {
    var parse = function (v) { return String(v || '0').split('.').map(function (n) { return parseInt(n, 10) || 0; }); };
    var current = parse(version);
    var target = parse(required);
    var length = Math.max(current.length, target.length);
    for (var i = 0; i < length; i += 1) {
      var a = current[i] || 0;
      var b = target[i] || 0;
      if (a > b) return true;
      if (a < b) return false;
    }
    return true;
  }

  var webApp = {
    initData: initData,
    initDataUnsafe: initDataUnsafe,
    version: version || 'unknown',
    platform: platform || 'unknown',
    colorScheme: colorScheme,
    themeParams: themeParams,
    startParam: startParam || '',
    BackButton: backButton,
    HapticFeedback: haptic,
    isVersionAtLeast: isVersionAtLeast,
    ready: function () { postEvent('web_app_ready', {}); },
    expand: function () { postEvent('web_app_expand', {}); },
    close: function () { postEvent('web_app_close', {}); },
    setHeaderColor: function (color) { postEvent('web_app_set_header_color', { color: color }); },
    setBackgroundColor: function (color) { postEvent('web_app_set_background_color', { color: color }); },
    setBottomBarColor: function (color) { postEvent('web_app_set_bottom_bar_color', { color: color }); },
    openTelegramLink: function (url) { postEvent('web_app_open_tg_link', { url: url }); },
    openLink: function (url) { window.open(url, '_blank', 'noopener,noreferrer'); },
    requestFullscreen: function () { postEvent('web_app_request_fullscreen', {}); },
    exitFullscreen: function () { postEvent('web_app_exit_fullscreen', {}); },
    disableVerticalSwipes: function () { postEvent('web_app_set_swipe_behavior', { allow_vertical_swipe: false }); },
    enableVerticalSwipes: function () { postEvent('web_app_set_swipe_behavior', { allow_vertical_swipe: true }); },
  };

  window.Telegram = window.Telegram || {};
  window.Telegram.WebApp = window.Telegram.WebApp || webApp;
})();
