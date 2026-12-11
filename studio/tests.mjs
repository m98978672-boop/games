import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('./studio.js', import.meta.url), 'utf8');
const multiplayerSource = await readFile(new URL('./multiplayer-runtime.js', import.meta.url), 'utf8');
const migration = await readFile(new URL('../supabase/migrations/20261211112434_miniforge_game_servers.sql', import.meta.url), 'utf8');
const start = source.indexOf('function buildGameHTML(');
const end = source.indexOf('\nfunction hitObject', start);
assert(start >= 0 && end > start, 'standalone HTML builder must exist');
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const exportWindow = {};
new Function('window', multiplayerSource)(exportWindow);
const buildGameHTML = new Function('h', 'window', `${source.slice(start, end)}; return buildGameHTML`)(escapeHtml, exportWindow);
const project = {
  id: 'test-game', name: 'Тест </script>', background: '#cbe9f5', ground: '#9bd779', levelName: 'Уровень 1',
  objects: [
    { id: 'player', type: 'player', name: 'Игрок', x: 30, y: 30, w: 26, h: 34, color: '#8068dc' },
    { id: 'coin', type: 'coin', name: 'Монета', x: 30, y: 40, w: 20, h: 20, color: '#f2bd42' },
    { id: 'floor', type: 'platform', name: 'Земля', x: 0, y: 330, w: 640, h: 30, color: '#8cc76e' },
  ],
  rules: [{ event: 'coin', action: 'score', value: '5' }],
  code: "game.on('coin', () => game.addScore(2));",
};
const html = buildGameHTML(project);
assert.match(html, /<title>Тест &lt;\/script&gt;<\/title>/);
assert.doesNotMatch(html, /<script[^>]+src=/i, 'export is self-contained and does not depend on external scripts');
assert.match(html, /Игровые серверы/);
assert.match(multiplayerSource, /miniforge_list_game_servers/);
assert.match(multiplayerSource, /realtime\/v1\/websocket/);
const dataTag = html.match(/<script type="application\/json" id="project">([\s\S]*?)<\/script>/);
assert(dataTag, 'project data must be embedded safely');
assert.deepEqual(JSON.parse(dataTag[1]), project, 'serialized project must round-trip exactly');
const scripts = [...html.matchAll(/<script(.*?)>([\s\S]*?)<\/script>/g)];
const gameScript = scripts.find(match => !match[1].includes('application/json') && match[2].includes('ArrowLeft'));
const multiplayerScript = scripts.find(match => match[2].includes('window.MiniForgeMultiplayerRuntime='));
assert(multiplayerScript, 'export must embed its realtime room client');
assert(gameScript, 'export must contain its own game runtime');
new Function(gameScript[2]);
assert.match(gameScript[2], /ArrowLeft/);
assert.match(gameScript[2], /data-key/);
assert.match(gameScript[2], /multiplayer\.send/);

const contextElements = ['#serversButton', '#refreshServers', '#createServer', '#leaveServer', '#serverDialog', '#serverName', '#serverCapacity'];
const elements = Object.fromEntries(contextElements.map(selector => [selector, {
  addEventListener() {}, hidden: true, showModal() {}, close() {}, value: selector === '#serverCapacity' ? '8' : 'Test server',
}]));
elements['#project'] = { textContent: dataTag[1] };
elements['#game'] = { width: 640, height: 360, getContext: () => context2d };
for (const selector of ['#score', '#message', '#finishTitle', '#finishText', '#serverStatus']) elements[selector] = { textContent: '', dataset: {} };
elements['#onlinePlayers'] = { textContent: '1', dataset: {} };
elements['#finish'] = { hidden: true };
elements['#restart'] = { onclick: null };
elements['#again'] = { onclick: null };
const context2d = { fillRect() {}, beginPath() {}, ellipse() {}, fill() {}, arc() {}, moveTo() {}, lineTo() {}, closePath() {}, strokeText() {}, fillText() {} };
const listeners = {};
const document = { querySelector: selector => elements[selector], querySelectorAll: () => [], createElement: () => ({}) };
const window = { addEventListener: (name, fn) => { listeners[name] = fn; }, crypto: { randomUUID: () => 'test-player-uuid' } };
let frame;
const context = { document, window, localStorage: { getItem: () => null, setItem() {} }, crypto: window.crypto, performance: { now: () => 20 }, requestAnimationFrame: fn => { frame = fn; }, setTimeout: () => 1, clearTimeout() {} };
vm.createContext(context);
vm.runInContext(multiplayerScript[2], context);
vm.runInContext(gameScript[2], context);
assert.equal(typeof frame, 'function', 'runtime should start its animation loop');
frame();
assert.equal(elements['#score'].textContent, 'Очки: 8', 'coin collision must execute both custom code and configured rule');
assert.equal(elements['#onlinePlayers'].textContent, '1', 'offline mode starts with only the local player');
assert.match(multiplayerSource, /addEventListener\('pagehide'/, 'server client attempts cleanup on page exit');
assert.match(multiplayerSource, /miniforge_create_game_server/);
assert.match(multiplayerSource, /miniforge_heartbeat_game_server/);
assert.match(migration, /ENABLE ROW LEVEL SECURITY/);
assert.match(migration, /REVOKE ALL ON TABLE public\.miniforge_game_servers/);
assert.match(migration, /miniforge_create_game_server/);
assert.match(migration, /miniforge_join_game_server/);
assert.match(migration, /max_players BETWEEN 2 AND 16/);

const callbacks = {};
const controls = Object.fromEntries(['#serversButton', '#refreshServers', '#createServer', '#leaveServer', '#serverDialog', '#serverName', '#serverCapacity', '#serverStatus', '#serverList']
  .map(selector => [selector, { hidden: false, value: selector === '#serverCapacity' ? '4' : 'Test room', dataset: {}, children: [],
    addEventListener(name, fn) { callbacks[`${selector}:${name}`] = fn; },
    showModal() {}, close() { callbacks['#serverDialog:close']?.(); }, replaceChildren(...children) { this.children = children; }, append(child) { this.children.push(child); } }]));
const rpcCalls = [];
const socketList = [];
class MockSocket {
  static OPEN = 1;
  constructor(url) { this.url = url; this.readyState = 0; this.sent = []; socketList.push(this); }
  send(value) { this.sent.push(JSON.parse(value)); }
  close() { this.readyState = 3; this.onclose?.(); }
}
const rpcValues = {
  miniforge_list_game_servers: [{ server_id: 'room-uuid', server_name: 'Test room', owner_name: 'Host', player_count: 1, max_players: 4 }],
  miniforge_create_game_server: { server_id: 'room-uuid', server_name: 'Test room', player_count: 1, max_players: 4 },
  miniforge_join_game_server: { server_id: 'room-uuid', server_name: 'Test room', player_count: 2, max_players: 4 },
  miniforge_heartbeat_game_server: 1,
  miniforge_leave_game_server: true,
};
const mpWindow = { addEventListener() {}, crypto: { randomUUID: () => 'player-uuid' }, MiniForgeMultiplayerRuntime: null };
const mpContext = {
  window: mpWindow, document: { querySelector: selector => controls[selector], createElement: () => ({ className: '', append() {}, set textContent(value) { this.text = value; }, set type(value) { this.kind = value; } }) },
  localStorage: { getItem: () => null, setItem() {} }, crypto: mpWindow.crypto, WebSocket: MockSocket, performance: { now: () => 200 },
  fetch: async (url, options) => { const name = String(url).split('/rpc/')[1]; rpcCalls.push({ name, args: JSON.parse(options.body) }); return { ok: true, json: async () => rpcValues[name] }; },
  AbortController, setTimeout: () => 1, clearTimeout() {}, setInterval: () => 2, clearInterval() {}, navigator: { sendBeacon() {} }, Blob,
};
vm.createContext(mpContext);
vm.runInContext(multiplayerSource, mpContext);
const mpApi = mpWindow.MiniForgeMultiplayerRuntime({ gameId: 'test-game', gameName: 'Test game' });
await callbacks['#serversButton:click']();
assert.equal(rpcCalls[0].name, 'miniforge_list_game_servers', 'server browser reads live server list');
assert.equal(controls['#serverList'].children[0].className, 'server-row');
await callbacks['#createServer:click']();
assert.equal(rpcCalls[1].name, 'miniforge_create_game_server', 'create server uses backend RPC');
assert.equal(rpcCalls[1].args.p_game_id, 'test-game');
assert.equal(socketList.length, 1, 'hosting opens a realtime websocket room');
assert.match(socketList[0].url, /realtime\/v1\/websocket/);
socketList[0].readyState = MockSocket.OPEN;
socketList[0].onopen();
socketList[0].onmessage({ data: JSON.stringify({ event: 'phx_reply', payload: { status: 'ok' } }) });
socketList[0].onmessage({ data: JSON.stringify({ event: 'broadcast', payload: { event: 'player-state', payload: { id: 'remote-uuid', name: 'Friend', x: 120, y: 210, score: 3 } } }) });
assert.equal(mpApi.players()[0].name, 'Friend', 'realtime broadcast exposes remote players to the exported game');
mpApi.send({ x: 100, y: 210, score: 3 });
assert.ok(socketList[0].sent.some(message => message.event === 'broadcast' && message.payload.event === 'player-state'), 'player state is broadcast to the room');
await mpApi.leaveServer();
assert.equal(rpcCalls.at(-1).name, 'miniforge_leave_game_server');
assert.equal(mpApi.status, 'offline');
await mpApi.joinServer({ server_id: 'room-uuid' });
assert.equal(rpcCalls.at(-1).name, 'miniforge_join_game_server', 'joining a listed server registers the guest on the backend');
assert.equal(socketList.length, 2, 'joining a room opens its realtime websocket channel');
await mpApi.leaveServer();
assert.equal(mpApi.status, 'offline');
console.log('MiniForge Studio: standalone export, collisions, server browser, room hosting, and realtime player sync passed.');
