/* ============================================================
   GTR — кооперативная сеть через Supabase Realtime (src/coop.js)
   ------------------------------------------------------------
   Зачем: игра живёт на GitHub Pages, а сервер комнат (server/src)
   на Pages не запустится. Раньше клиент пробовал ws://<host>:8787 —
   из Telegram это всегда офлайн, и чужих крыс никто не видел.

   Здесь тот же протокол игры (hello / pos / look / bye / event),
   но транспортом служит Supabase Realtime broadcast: публичный канал,
   сообщения эфемерные, в базу ничего не пишется.

   Кадры — Phoenix-протокол Supabase, версия 1.0.0 (JSON):
     • join:      {topic: 'realtime:<ch>', event: 'phx_join',
                   payload: {config: {broadcast: {self: false, ack: false},
                                      presence: {enabled: false}},
                             access_token: <anon>}, ref, join_ref}
     • broadcast: {topic, event: 'broadcast',
                   payload: {type: 'broadcast', event: '<имя>', payload: <данные>},
                   ref, join_ref}
     • входящий:  event === 'broadcast',
                  payload.payload — наши данные
     • heartbeat: {topic: 'phoenix', event: 'heartbeat', payload: {}, ref}

   Anon-ключ публичный по дизайну Supabase (он и так ездит в каждом
   браузере на любом сайте, использующем Realtime). Таблицы здесь не
   читаются, поэтому RLS не участвует.

   API совпадает с RatCityNet.create(): state / on / connect / close /
   send / pushPos / tickRetry / hasWs.
   ============================================================ */
(function (root) {
  'use strict';

  var SUPABASE_URL = 'https://cuhfnzgytndyntpbnbda.supabase.co';
  var SUPABASE_ANON =
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN1aGZuemd5dG5keW50cGJuYmRhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTM4ODEzODQsImV4cCI6MjEwOTQ1NzM4NH0.r0n1PEV3437Fr_z2cRP1jD6kEN5qfiAZ55xYx5imH6U';
  var CHANNEL = 'gtr-city-v1';
  var TOPIC = 'realtime:' + CHANNEL;
  var WS_URL = SUPABASE_URL.replace(/^http/, 'ws') +
    '/realtime/v1/websocket?apikey=' + encodeURIComponent(SUPABASE_ANON) + '&vsn=1.0.0';
  var POS_MS = 100;        // своя позиция — не чаще 10 Гц
  var HEARTBEAT_MS = 25000; // Realtime рвёт молчащий сокет ~через 60 с
  var MAX_PLAYERS = 60;

  function now() { return Date.now(); }

  function makeId() {
    return 'r' + Math.random().toString(36).slice(2, 8) + now().toString(36).slice(-4);
  }

  function create(opts) {
    var o = opts || {};
    var id = o.id || makeId();
    var me = {
      name: o.name || 'Крыс',
      gangId: o.gangId || 'tail',
      look: o.look || null,
    };

    var state = {
      url: WS_URL,
      online: false,
      everConnected: false,
      connecting: false,
      selfId: id,
      players: {},
      lastError: null,
      attempts: 0,
      nextRetryAt: 0,
      transport: 'supabase-realtime',
      channel: CHANNEL,
    };

    var listeners = {};
    var ws = null;
    var heartbeat = null;
    var joined = false;
    var wantClose = false;
    var ref = 0;
    var joinRef = null;
    var lastPosAt = 0;
    var lastSent = { x: null, y: null };

    function on(type, fn) {
      (listeners[type] || (listeners[type] = [])).push(fn);
      return function off() {
        listeners[type] = listeners[type].filter(function (f) { return f !== fn; });
      };
    }

    function emit(type, payload) {
      (listeners[type] || []).forEach(function (fn) {
        try { fn(payload); } catch (err) { console.warn('[GTR coop]', err); }
      });
    }

    function push(frame) {
      if (!ws || ws.readyState !== 1) return false;
      try {
        ws.send(JSON.stringify(frame));
        return true;
      } catch (err) {
        void err;
        return false;
      }
    }

    /* Пользовательское сообщение уходит вложенным в broadcast-кадр. */
    function sendRaw(msg) {
      if (!joined) return false;
      return push({
        topic: TOPIC,
        event: 'broadcast',
        payload: { type: 'broadcast', event: msg.t, payload: msg },
        ref: String(++ref),
        join_ref: joinRef,
      });
    }

    function join() {
      joinRef = String(++ref);
      push({
        topic: TOPIC,
        event: 'phx_join',
        payload: {
          config: {
            broadcast: { self: false, ack: false },
            presence: { enabled: false },
            postgres_changes: [],
          },
          access_token: SUPABASE_ANON,
        },
        ref: joinRef,
        join_ref: joinRef,
      });
    }

    function hello() {
      sendRaw({ t: 'hello', id: id, name: me.name, gangId: me.gangId, look: me.look });
    }

    function announce() {
      hello();
      // Второй hello через секунду: те, кто вошёл раньше, ответят своим,
      // и крыса появится у них на улице, даже если первый кадр потерялся.
      setTimeout(function () { if (state.online) hello(); }, 1200);
    }

    function connect() {
      if (state.connecting || wantClose) return;
      if (typeof WebSocket !== 'function') {
        state.lastError = 'нет WebSocket в этой среде';
        emit('status', { online: false, connecting: false, error: state.lastError, url: WS_URL });
        return;
      }
      state.connecting = true;
      joined = false;
      emit('status', { online: false, connecting: true, url: WS_URL });

      var socket;
      try {
        socket = new WebSocket(WS_URL);
      } catch (err) {
        state.connecting = false;
        state.lastError = String((err && err.message) || err);
        emit('status', { online: false, connecting: false, error: state.lastError, url: WS_URL });
        return;
      }
      ws = socket;

      socket.onopen = function () {
        state.connecting = false;
        state.everConnected = true;
        state.attempts = 0;
        state.lastError = null;
        join();
        if (heartbeat) clearInterval(heartbeat);
        heartbeat = setInterval(function () {
          if (ws && ws.readyState === 1) {
            push({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(++ref) });
          }
        }, HEARTBEAT_MS);
      };

      socket.onmessage = function (event) {
        var frame;
        try { frame = JSON.parse(event.data); } catch (err) { void err; return; }
        if (!frame || !frame.event) return;

        if (frame.event === 'phx_reply') {
          var st = frame.payload && frame.payload.status;
          if (frame.topic === TOPIC && st === 'ok' && !joined) {
            joined = true;
            state.online = true;
            state.connecting = false;
            emit('status', { online: true, connecting: false, url: WS_URL });
            emit('welcome', {
              players: Object.keys(state.players).map(function (k) { return state.players[k]; }),
            });
            announce();
          } else if (st === 'error') {
            state.lastError = 'Realtime отклонил канал: ' +
              ((frame.payload && frame.payload.response && frame.payload.response.reason) || 'unknown');
            emit('status', { online: false, connecting: false, error: state.lastError, url: WS_URL });
          }
          return;
        }

        if (frame.event !== 'broadcast') return;
        var inner = frame.payload;
        if (!inner || inner.type !== 'broadcast') return;
        var msg = inner.payload;
        if (!msg || !msg.t || msg.id === id) return;

        if (msg.t === 'hello') {
          var fresh = !state.players[msg.id];
          state.players[msg.id] = Object.assign(state.players[msg.id] || {}, {
            id: msg.id, name: msg.name || 'Крыс', gangId: msg.gangId,
            look: msg.look || null, facing: msg.facing || 1,
          });
          // Отвечаем: новичок должен увидеть нас, а не только мы его.
          if (state.online) hello();
          if (fresh) emit('join', state.players[msg.id]);
          emit('hello', state.players[msg.id]);
        } else if (msg.t === 'pos') {
          var p = state.players[msg.id] || { id: msg.id, name: msg.name || 'Крыс' };
          p.x = msg.x;
          p.y = msg.y;
          if (msg.facing != null) p.facing = msg.facing;
          if (msg.walk != null) p.walk = msg.walk;
          if (msg.phase != null) p.phase = msg.phase;
          if (msg.look) p.look = msg.look;
          if (msg.name) p.name = msg.name;
          state.players[msg.id] = p;
          emit('pos', msg);
        } else if (msg.t === 'look') {
          state.players[msg.id] = Object.assign(state.players[msg.id] || { id: msg.id }, msg);
          emit('look', msg);
        } else if (msg.t === 'bye') {
          delete state.players[msg.id];
          emit('left', { id: msg.id });
        } else if (msg.t === 'event') {
          emit('event', msg);
        }
      };

      socket.onclose = function () {
        state.connecting = false;
        joined = false;
        var was = state.online;
        state.online = false;
        if (heartbeat) { clearInterval(heartbeat); heartbeat = null; }
        if (wantClose) return;
        state.attempts += 1;
        var delay = Math.min(15000, 800 * Math.pow(1.6, state.attempts));
        state.nextRetryAt = now() + delay;
        emit('status', {
          online: false, connecting: false, url: WS_URL,
          retryInMs: delay, wasOnline: was,
        });
      };

      socket.onerror = function () {
        state.lastError = 'Realtime недоступен';
        emit('status', { online: false, connecting: false, error: state.lastError, url: WS_URL });
      };
    }

    /* Позиция: не чаще 10 Гц и только при реальном сдвиге — иначе канал
       забивается холостыми кадрами по 60 крыс. */
    function pushPos(x, y, extra) {
      if (!state.online || !joined) return false;
      var t = now();
      if (t - lastPosAt < POS_MS) return false;
      var moved = lastSent.x == null ||
        Math.abs(x - lastSent.x) > 0.6 || Math.abs(y - lastSent.y) > 0.6;
      if (!moved && t - lastPosAt < 500) return false;
      lastPosAt = t;
      lastSent.x = x;
      lastSent.y = y;
      return sendRaw(Object.assign({
        t: 'pos', id: id, x: Math.round(x), y: Math.round(y), name: me.name,
        look: me.look,
      }, extra || {}));
    }

    function send(msg) {
      if (!msg || !msg.t) return false;
      if (msg.t === 'hello') {
        me.look = msg.look || me.look;
        me.name = msg.name || me.name;
        me.gangId = msg.gangId || me.gangId;
      }
      if (msg.t === 'pos') return pushPos(msg.x, msg.y, msg);
      return sendRaw(msg);
    }

    function tickRetry() {
      if (state.online || state.connecting) return;
      if (now() >= state.nextRetryAt && state.attempts < 8) connect();
    }

    /* Уход по-хорошему: остальные сразу убирают крысу с улицы. */
    function close() {
      wantClose = true;
      if (state.online) sendRaw({ t: 'bye', id: id });
      if (heartbeat) { clearInterval(heartbeat); heartbeat = null; }
      try { if (ws) ws.close(); } catch (err) { void err; }
      state.online = false;
      state.players = {};
    }

    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('pagehide', function () {
        if (state.online) sendRaw({ t: 'bye', id: id });
      });
      window.addEventListener('online', function () {
        state.nextRetryAt = 0;
        state.attempts = 0;
        if (!state.online) connect();
      });
    }

    return {
      state: state,
      on: on,
      connect: connect,
      close: close,
      send: send,
      pushPos: pushPos,
      tickRetry: tickRetry,
      hasWs: function () { return typeof WebSocket === 'function'; },
      transport: 'supabase-realtime',
      channel: CHANNEL,
      maxPlayers: MAX_PLAYERS,
    };
  }

  root.RatCityCoop = {
    create: create,
    CHANNEL: CHANNEL,
    TOPIC: TOPIC,
    SUPABASE_URL: SUPABASE_URL,
    wsUrl: function () { return WS_URL; },
  };
})(typeof window !== 'undefined' ? window : globalThis);
