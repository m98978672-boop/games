/* ============================================================
   RAT CITY — сеть (src/net.js)
   ------------------------------------------------------------
   Клиент WebSocket к серверу комнат (server/src/server.mjs).
   Главное правило: игра НИКОГДА не ломается без сети.
   • Нет сервера / нет Telegram / открыли с телефона в метро —
     включается «офлайн-город»: карта, экономика и выборы
     считаются локально тем же ядром (src/core.js).
   • Есть сервер — синхронизируем позицию, видим других крыс,
     ловим общие события и выборы от комнаты.
   ============================================================ */
(function (root) {
  'use strict';

  function hasWs() {
    return typeof WebSocket === 'function';
  }

  function defaultUrl() {
    if (typeof location === 'undefined' || !location.hostname) return null;
    var proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    // 1) Тот же origin: сервер комнат сам отдаёт index.html, поэтому /ws
    //    рядом. Так работает и локально, и в превью за прокси.
    // 2) Если игру открыли с обычного статического хостинга (GitHub Pages),
    //    пробуем стандартный порт 8787 того же хоста.
    // 3) Не вышло — офлайн-город, игра не ломается.
    if (location.port) return proto + '//' + location.host + '/ws';
    return proto + '//' + location.hostname + ':8787/ws';
  }

  function create(opts) {
    var o = opts || {};
    var url = o.url || defaultUrl();
    var state = {
      url: url,
      online: false,
      everConnected: false,
      connecting: false,
      selfId: null,
      players: {},
      lastError: null,
      attempts: 0,
      nextRetryAt: 0,
    };
    var ws = null;
    var listeners = {};
    var sendQueue = [];

    function on(type, fn) {
      (listeners[type] || (listeners[type] = [])).push(fn);
      return function off() {
        listeners[type] = listeners[type].filter(function (f) { return f !== fn; });
      };
    }
    function emit(type, payload) {
      (listeners[type] || []).forEach(function (fn) {
        try { fn(payload); } catch (err) { console.warn('[RatCity net]', err); }
      });
    }

    function send(msg) {
      if (ws && ws.readyState === 1) {
        ws.send(JSON.stringify(msg));
        return true;
      }
      if (sendQueue.length < 40) sendQueue.push(msg);
      return false;
    }

    function flush() {
      var q = sendQueue;
      sendQueue = [];
      q.forEach(function (m) { try { ws.send(JSON.stringify(m)); } catch (e) { void e; } });
    }

    function connect() {
      if (!hasWs() || !url) { state.lastError = 'нет WebSocket в этой среде'; return; }
      if (state.connecting) return;
      state.connecting = true;
      emit('status', { online: false, connecting: true, url: url });
      var socket;
      try {
        socket = new WebSocket(url);
      } catch (err) {
        state.connecting = false;
        state.lastError = String(err && err.message || err);
        emit('status', { online: false, connecting: false, error: state.lastError });
        return;
      }
      ws = socket;

      socket.onopen = function () {
        state.connecting = false;
        state.online = true;
        state.everConnected = true;
        state.attempts = 0;
        state.lastError = null;
        emit('status', { online: true, connecting: false, url: url });
        send({ t: 'hello', name: o.name || 'Крыс', gangId: o.gangId || null, color: o.color || '#ffd166' });
        flush();
      };

      socket.onmessage = function (event) {
        var msg;
        try { msg = JSON.parse(event.data); } catch (e) { void e; return; }
        if (!msg || !msg.t) return;
        if (msg.t === 'welcome') {
          state.selfId = msg.selfId || null;
          state.players = {};
          (msg.players || []).forEach(function (p) { state.players[p.id] = p; });
          emit('welcome', msg);
        } else if (msg.t === 'snapshot') {
          state.players = {};
          (msg.players || []).forEach(function (p) { state.players[p.id] = p; });
          emit('snapshot', msg);
        } else if (msg.t === 'pos') {
          state.players[msg.id] = Object.assign(state.players[msg.id] || {}, msg);
          emit('pos', msg);
        } else if (msg.t === 'look') {
          state.players[msg.id] = Object.assign(state.players[msg.id] || {}, msg);
          emit('look', msg);
        } else if (msg.t === 'left') {
          delete state.players[msg.id];
          emit('left', msg);
        } else if (msg.t === 'event') {
          emit('event', msg);
        } else {
          emit(msg.t, msg);
        }
      };

      socket.onclose = function () {
        state.connecting = false;
        var was = state.online;
        state.online = false;
        state.attempts += 1;
        var delay = Math.min(15000, 800 * Math.pow(1.6, state.attempts));
        state.nextRetryAt = Date.now() + delay;
        emit('status', { online: false, connecting: false, url: url, retryInMs: delay, wasOnline: was });
      };

      socket.onerror = function () {
        state.lastError = 'сервер комнат недоступен';
        emit('status', { online: false, connecting: false, error: state.lastError, url: url });
      };
    }

    /** Отправить позицию (только если онлайн). */
    function pushPos(x, y, extra) {
      if (!state.online) return false;
      return send(Object.assign({ t: 'pos', x: Math.round(x), y: Math.round(y) }, extra || {}));
    }

    /** Ближайший сервер пробуем переподключить по расписанию. */
    function tickRetry() {
      if (state.online || state.connecting) return;
      if (Date.now() >= state.nextRetryAt && state.attempts < 8) connect();
    }

    return {
      state: state,
      on: on,
      connect: connect,
      close: function () { if (ws) ws.close(); },
      send: send,
      pushPos: pushPos,
      tickRetry: tickRetry,
      hasWs: hasWs,
    };
  }

  root.RatCityNet = { create: create, defaultUrl: defaultUrl };
})(typeof window !== 'undefined' ? window : globalThis);
