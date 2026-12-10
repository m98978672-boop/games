/* Универсальный адаптер площадок (Яндекс Игры SDK v2, itch.io, CrazyGames, VK Play, Y8)
   Обеспечивает прохождение модерации: LoadingAPI.ready(), GameplayAPI, автопаузу звука и чистый UI */
(function (global) {
  'use strict';

  var state = {
    platform: 'standalone',
    ysdk: null,
    readySent: false,
    gameplayActive: false,
    visibilityCallbacks: []
  };

  function isPortalMode() {
    if (global.__BG_FORCE_PORTAL__) return true;
    try {
      var search = (global.location && global.location.search) || '';
      if (search.indexOf('platform=yandex') !== -1 || search.indexOf('platform=portal') !== -1) return true;
      var host = (global.location && global.location.hostname) || '';
      if (/yandex\.|playhop\.|itch\.zone|hwcdn\.net|crazygames\.|vkplay\.|y8\.com/i.test(host)) return true;
    } catch (e) { void e; }
    return Boolean(global.YaGames);
  }

  function init() {
    if (typeof document !== 'undefined') {
      document.addEventListener('contextmenu', function (ev) {
        if (ev.target && (ev.target.tagName === 'CANVAS' || ev.target.closest('.bg-arena-stage, .bg-rope-stage'))) {
          ev.preventDefault();
        }
      });

      document.addEventListener('visibilitychange', function () {
        var hidden = Boolean(document.hidden);
        for (var i = 0; i < state.visibilityCallbacks.length; i++) {
          try { state.visibilityCallbacks[i](hidden); } catch (e) { void e; }
        }
      });
      global.addEventListener('blur', function () {
        for (var i = 0; i < state.visibilityCallbacks.length; i++) {
          try { state.visibilityCallbacks[i](true); } catch (e) { void e; }
        }
      });
      global.addEventListener('focus', function () {
        if (typeof document !== 'undefined' && !document.hidden) {
          for (var i = 0; i < state.visibilityCallbacks.length; i++) {
            try { state.visibilityCallbacks[i](false); } catch (e) { void e; }
          }
        }
      });

      if (isPortalMode()) {
        state.platform = 'portal';
        var ext = document.querySelectorAll('[data-hide-in-portal]');
        for (var j = 0; j < ext.length; j++) {
          ext[j].setAttribute('hidden', '');
        }
      }
    }

    if (global.YaGames && typeof global.YaGames.init === 'function') {
      return global.YaGames.init().then(function (ysdk) {
        state.ysdk = ysdk;
        state.platform = 'yandex';
        try {
          var lang = ysdk.environment && ysdk.environment.i18n && ysdk.environment.i18n.lang;
          if (lang) {
            global.__BG_SDK_LANG__ = lang;
            if (global.BG_I18N) global.BG_I18N.setLang(lang.indexOf('ru') === 0 ? 'ru' : 'en');
          }
        } catch (e) { void e; }
        return state;
      }).catch(function () {
        return state;
      });
    }

    return Promise.resolve(state);
  }

  function notifyGameReady() {
    if (state.readySent) return;
    state.readySent = true;
    try {
      if (state.ysdk && state.ysdk.features && state.ysdk.features.LoadingAPI) {
        state.ysdk.features.LoadingAPI.ready();
      }
    } catch (e) { void e; }
  }

  function gameplayStart() {
    if (state.gameplayActive) return;
    state.gameplayActive = true;
    try {
      if (state.ysdk && state.ysdk.features && state.ysdk.features.GameplayAPI) {
        state.ysdk.features.GameplayAPI.start();
      }
    } catch (e) { void e; }
  }

  function gameplayStop() {
    if (!state.gameplayActive) return;
    state.gameplayActive = false;
    try {
      if (state.ysdk && state.ysdk.features && state.ysdk.features.GameplayAPI) {
        state.ysdk.features.GameplayAPI.stop();
      }
    } catch (e) { void e; }
  }

  function onVisibilityChange(fn) {
    if (typeof fn === 'function') state.visibilityCallbacks.push(fn);
  }

  global.BGPlatform = {
    init: init,
    notifyGameReady: notifyGameReady,
    gameplayStart: gameplayStart,
    gameplayStop: gameplayStop,
    onVisibilityChange: onVisibilityChange,
    isPortalMode: isPortalMode,
    getState: function () { return state; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
