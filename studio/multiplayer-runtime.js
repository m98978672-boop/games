/* MiniForge realtime rooms: public RPC server directory + Supabase Realtime Broadcast. */
(function (global) {
  'use strict';
  global.MiniForgeMultiplayerRuntime = function MiniForgeMultiplayerRuntime(config) {
    const API = config.supabase || {
      url: 'https://cuhfnzgytndyntpbnbda.supabase.co',
      restUrl: 'https://cuhfnzgytndyntpbnbda.supabase.co/rest/v1',
      key: 'sb_publishable_e_wAa_4GG_81zYOcpGE1-A_j6iNnoKn',
    };
    const gameId = String(config.gameId || 'game').toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'game';
    const playerKey = `miniforge:server-player:${gameId}`;
    const peers = new Map();
    const listeners = new Set();
    const state = { server: null, socket: null, status: 'offline', heartbeat: 0, socketHeartbeat: 0, lastBroadcast: 0, retry: 0 };
    const get = selector => document.querySelector(selector);
    const safeName = value => String(value || '').replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, 24);
    function id() {
      try {
        let value = localStorage.getItem(playerKey);
        if (!value) { value = crypto.randomUUID(); localStorage.setItem(playerKey, value); }
        return value;
      } catch {
        if (global.crypto?.randomUUID) return global.crypto.randomUUID();
        const hex = () => Math.floor(Math.random() * 0x100000000).toString(16).padStart(8, '0');
        return `${hex()}-${hex().slice(0, 4)}-4${hex().slice(1, 4)}-8${hex().slice(1, 4)}-${hex()}${hex().slice(0, 4)}`;
      }
    }
    const playerId = id();
    function playerName() {
      let value = '';
      try { value = localStorage.getItem('miniforge:player-name') || localStorage.getItem('ratmes-cloud-display-name') || ''; } catch {}
      return safeName(value || `Игрок-${playerId.slice(0, 4)}`) || 'Игрок';
    }
    async function rpc(name, body = {}) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
      try {
        const response = await fetch(`${API.restUrl}/rpc/${name}`, {
          method: 'POST',
          headers: { apikey: API.key, Authorization: `Bearer ${API.key}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(body), signal: controller.signal,
        });
        const payload = await response.json().catch(() => null);
        if (!response.ok) throw new Error(payload?.message || payload?.hint || `Server error ${response.status}`);
        return payload;
      } finally { clearTimeout(timer); }
    }
    function status(message, tone = '') {
      const target = get('#serverStatus'); if (target) { target.textContent = message; target.dataset.tone = tone; }
      notify({ status: state.status, server: state.server, message });
    }
    function notify(value) { for (const fn of listeners) { try { fn(value); } catch {} } }
    function players() {
      const now = Date.now();
      for (const [key, value] of peers) if (now - value.receivedAt > 12_000) peers.delete(key);
      return [...peers.values()].map(({ receivedAt, ...value }) => value);
    }
    function decode(message) {
      let data;
      try { data = JSON.parse(message.data); } catch { return; }
      if (data.event === 'phx_reply' && data.payload?.status === 'ok' && state.socket?.readyState === WebSocket.OPEN) {
        state.status = 'online';
        clearInterval(state.socketHeartbeat);
        state.socketHeartbeat = setInterval(() => {
          if (state.socket?.readyState === WebSocket.OPEN) {
            const ref = String(Date.now());
            state.socket.send(JSON.stringify({ topic: 'phoenix', event: 'phx_heartbeat', payload: {}, ref, join_ref: '1' }));
          }
        }, 25_000);
        status(`В сети · ${state.server.server_name}`, 'ok');
        sendPacket('broadcast', { id: playerId, name: playerName(), x: 65, y: 280, score: 0 });
      }
      if (data.event === 'broadcast') {
        const packet = data.payload || {};
        const incoming = packet.payload || {};
        if (packet.event !== 'player-state' || incoming.id === playerId || !incoming.id) return;
        const x = Number(incoming.x), y = Number(incoming.y), score = Number(incoming.score);
        if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 640 || y < 0 || y > 360) return;
        peers.set(incoming.id, { id: incoming.id, name: safeName(incoming.name) || 'Игрок', x, y,
          score: Number.isFinite(score) ? Math.max(0, Math.min(1_000_000, score)) : 0,
          receivedAt: Date.now() });
        notify({ status: state.status, server: state.server, players: players() });
      }
      if (data.event === 'phx_close' || data.event === 'phx_error') disconnected();
    }
    function sendPacket(event, payload) {
      const socket = state.socket;
      if (!socket || socket.readyState !== WebSocket.OPEN) return false;
      try { socket.send(JSON.stringify({ topic: `realtime:miniforge-server-${state.server.server_id}`, event,
        payload: { type: 'broadcast', event: 'player-state', payload }, ref: null })); return true; }
      catch { return false; }
    }
    function connect() {
      if (!state.server) return;
      if (state.socket) { try { state.socket.close(); } catch {} }
      const topic = `realtime:miniforge-server-${state.server.server_id}`;
      const endpoint = API.url.replace(/^https:/, 'wss:').replace(/^http:/, 'ws:')
        + `/realtime/v1/websocket?apikey=${encodeURIComponent(API.key)}&vsn=1.0.0`;
      const socket = new WebSocket(endpoint); state.socket = socket;
      socket.onopen = () => {
        state.retry = 0;
        socket.send(JSON.stringify({ topic, event: 'phx_join', payload: { config: {
          broadcast: { ack: false, self: false }, presence: { enabled: false }, private: false,
        }, access_token: API.key }, ref: '1', join_ref: '1' }));
        state.status = 'connecting'; status('Подключаем realtime-канал…');
      };
      socket.onmessage = decode;
      socket.onerror = () => { state.status = 'reconnecting'; status('Связь с сервером прервана. Переподключаемся…', 'warn'); };
      socket.onclose = () => disconnected();
    }
    function disconnected() {
      if (!state.server || state.status === 'leaving') return;
      state.status = 'reconnecting'; clearInterval(state.socketHeartbeat);
      if (state.socket?.readyState === WebSocket.OPEN) state.socket.close();
      clearTimeout(state.retry);
      state.retry = setTimeout(connect, 2500);
    }
    function startHeartbeat() {
      clearInterval(state.heartbeat);
      state.heartbeat = setInterval(async () => {
        if (!state.server) return;
        try {
          const count = await rpc('miniforge_heartbeat_game_server', { p_server_id: state.server.server_id, p_player_id: playerId });
          state.server.player_count = count;
          notify({ status: state.status, server: state.server, players: players() });
        } catch (error) { status(`Сервер не отвечает: ${error.message}`, 'warn'); }
      }, 10_000);
    }
    async function joinServer(server) {
      if (state.server) await leaveServer(false);
      status('Подключаемся к серверу…');
      const joined = await rpc('miniforge_join_game_server', { p_server_id: server.server_id, p_player_id: playerId, p_player_name: playerName() });
      state.server = joined; state.status = 'connecting'; peers.clear(); connect(); startHeartbeat();
      return joined;
    }
    async function createServer(name, maxPlayers) {
      if (state.server) await leaveServer(false);
      const created = await rpc('miniforge_create_game_server', {
        p_game_id: gameId, p_server_name: safeName(name) || `${config.gameName || 'MiniForge'} · ${playerName()}`,
        p_owner_id: playerId, p_owner_name: playerName(), p_max_players: Math.max(2, Math.min(16, Number(maxPlayers) || 8)),
      });
      state.server = created; state.status = 'connecting'; peers.clear(); connect(); startHeartbeat();
      return created;
    }
    async function leaveServer(closeDialog = true) {
      const server = state.server;
      if (!server) return;
      state.status = 'leaving'; clearInterval(state.heartbeat); clearTimeout(state.retry);
      const socket = state.socket; state.socket = null; state.server = null; peers.clear();
      try { socket?.close(1000, 'left server'); } catch {}
      try { await rpc('miniforge_leave_game_server', { p_server_id: server.server_id, p_player_id: playerId }); } catch {}
      state.status = 'offline'; status('Не подключён · можно играть одному', '');
      if (closeDialog) notify({ status: state.status, server: null, players: [] });
    }
    async function listServers() { return await rpc('miniforge_list_game_servers', { p_game_id: gameId }) || []; }
    function send(stateValue) {
      const now = performance.now();
      if (!state.server || now - state.lastBroadcast < 90) return;
      state.lastBroadcast = now;
      sendPacket('broadcast', { id: playerId, name: playerName(),
        x: Math.max(0, Math.min(640, Number(stateValue.x) || 0)),
        y: Math.max(0, Math.min(360, Number(stateValue.y) || 0)),
        score: Math.max(0, Math.min(1_000_000, Number(stateValue.score) || 0)) });
    }
    async function refreshServerList() {
      const list = get('#serverList'); if (!list) return;
      list.replaceChildren();
      const loading = document.createElement('p'); loading.textContent = 'Ищем активные серверы…'; list.append(loading);
      try {
        const servers = await listServers(); list.replaceChildren();
        if (!servers.length) { const empty = document.createElement('p'); empty.textContent = 'Пока нет серверов. Создай свой и пригласи друзей.'; list.append(empty); return; }
        for (const server of servers) {
          const row = document.createElement('div'); row.className = 'server-row';
          const info = document.createElement('span');
          const title = document.createElement('b'); title.textContent = server.server_name;
          const detail = document.createElement('small'); detail.textContent = `${server.owner_name} · ${server.player_count}/${server.max_players} игроков`;
          info.append(title, detail);
          const button = document.createElement('button'); button.type = 'button'; button.textContent = 'Войти';
          button.disabled = Number(server.player_count) >= Number(server.max_players);
          button.onclick = async () => { try { await joinServer(server); get('#serverDialog')?.close(); } catch (error) { status(error.message, 'error'); refreshServerList(); } };
          row.append(info, button); list.append(row);
        }
      } catch (error) { list.replaceChildren(); const failed = document.createElement('p'); failed.textContent = `Не удалось загрузить список: ${error.message}`; list.append(failed); }
    }
    function openServers() { get('#serverDialog')?.showModal(); return refreshServerList(); }
    function bind() {
      get('#serversButton')?.addEventListener('click', openServers);
      get('#refreshServers')?.addEventListener('click', refreshServerList);
      get('#createServer')?.addEventListener('click', async () => {
        try {
          const name = get('#serverName')?.value || '';
          const max = get('#serverCapacity')?.value || 8;
          await createServer(name, max); get('#serverDialog')?.close();
        } catch (error) { status(error.message, 'error'); }
      });
      get('#leaveServer')?.addEventListener('click', () => { leaveServer(); get('#serverDialog')?.close(); });
      get('#serverDialog')?.addEventListener('close', () => { if (state.server) status(`В сети · ${state.server.server_name}`, 'ok'); });
      window.addEventListener('pagehide', () => {
        if (!state.server) return;
        const body = JSON.stringify({ p_server_id: state.server.server_id, p_player_id: playerId });
        try { navigator.sendBeacon(`${API.restUrl}/rpc/miniforge_leave_game_server?apikey=${encodeURIComponent(API.key)}`, new Blob([body], { type: 'application/json' })); } catch {}
        try { state.socket?.close(1000, 'page closed'); } catch {}
      });
    }
    bind();
    const api = { id: playerId, name: playerName, get server() { return state.server; }, get status() { return state.status; },
      players, onChange(fn) { if (typeof fn === 'function') listeners.add(fn); return () => listeners.delete(fn); },
      send, createServer, joinServer, leaveServer, listServers, openServers };
    config.onReady?.(api);
    return api;
  };
})(window);
