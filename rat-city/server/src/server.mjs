/* ============================================================
   RAT CITY — сервер комнат (server/src/server.mjs)
   ------------------------------------------------------------
   Что умеет фундамент:
   • WebSocket-комнаты: все крысы видят друг друга на карте;
   • «Общий выбор»: раз в 45–90 с сервер генерирует выбор тем же
     алгоритмом (src/core.js), выбирает окно 1 секунду и
     рассылает всем — кто успел, получает награду;
   • события города: чат-лента «кто что сделал»;
   • статика игры (index.html) — чтобы запускать локально и в
     превью без GitHub Pages.

   Запуск: node server/src/server.mjs
   Порт: 8787 (переопределяется PORT).
   Без сторонних зависимостей — чистый Node, чтобы ничего не
   ломалось при отсутствии npm-сети.
   ============================================================ */
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const CORE = require('../../src/core.js');
const WORLD = require('../../src/world.js');
const AVATAR = require('../../src/avatar.js');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GAME_ROOT = path.resolve(__dirname, '../..');        // rat-city/
const REPO_ROOT = path.resolve(GAME_ROOT, '..');            // корень репозитория (shared/engine.js)
const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '0.0.0.0';
const WORLD_SEED = Number(process.env.WORLD_SEED || 2026);

const WORLD_DATA = WORLD.generate(WORLD_SEED);

// ---------------------------------------------------------------- игроки
const players = new Map(); // id -> player state
let nextPlayerId = 1;

function makePlayer(id, hello) {
  const spawn = WORLD_DATA.spawn;
  const offset = () => (Math.random() - 0.5) * 220;
  return {
    id,
    name: String(hello?.name || 'Крыс').slice(0, 24),
    gangId: hello?.gangId || null,
    color: hello?.color || '#ffd166',
    look: AVATAR.normalize(hello?.look),
    facing: 1,
    phase: 0,
    walk: 0,
    x: spawn.x + offset(),
    y: spawn.y + offset(),
    districtId: CORE.districtAt(spawn.x, spawn.y).id,
    heat: 0,
    joinedAt: Date.now(),
    lastSeen: Date.now(),
    solved: 0,
    right: 0,
  };
}

function publicPlayer(p) {
  return {
    id: p.id, name: p.name, gangId: p.gangId, color: p.color,
    look: p.look, facing: p.facing, phase: p.phase, walk: p.walk,
    x: Math.round(p.x), y: Math.round(p.y), districtId: p.districtId, heat: p.heat,
  };
}

const sockets = new Map(); // id -> ws

// Голые TCP-сокеты из http 'upgrade' не имеют readyState (это поле
// WebSocket-объекта браузера). Проверяем именно то, что есть: writable.
function socketAlive(ws) {
  if (!ws) return false;
  if (typeof ws.readyState === 'number') return ws.readyState === 1;
  return ws.writable !== false && !ws.destroyed;
}

function broadcast(msg, exceptId) {
  const data = JSON.stringify(msg);
  for (const [id, ws] of sockets) {
    if (exceptId && id === exceptId) continue;
    if (socketAlive(ws)) {
      // Голый TCP-сокет не умеет ws.send(): отправляем готовый кадр.
      // Без этого чужие крысы не двигались и не меняли одежду.
      try { ws.write(encodeTextFrame(data)); } catch { /* клиент отвалился */ }
    }
  }
}

// ---------------------------------------------------------------- общий выбор
let currentChoice = null;
let nextChoiceAt = Date.now() + 12000;

function scheduleNextChoice(from = Date.now()) {
  nextChoiceAt = from + 45000 + Math.floor(Math.random() * 45000);
}

function openSharedChoice() {
  const kind = ['blink', 'quick', 'heist', 'moral'][Math.floor(Math.random() * 4)];
  const district = CORE.MAP.districts[Math.floor(Math.random() * CORE.MAP.districts.length)];
  const choice = CORE.generateChoice({
    kind,
    districtId: district.id,
    playerSeed: 'shared|' + Date.now(),
    time: Math.floor(Date.now() / 1000),
    note: 'shared-room',
  });
  currentChoice = {
    id: 'choice-' + crypto.randomBytes(4).toString('hex'),
    choice,
    openedAt: Date.now(),
    ttlMs: choice.ttlMs,
    claimed: 0,
  };
  broadcast({
    t: 'event',
    kind: 'choice',
    id: currentChoice.id,
    text: choice.text,
    districtName: choice.districtName,
    ttlMs: choice.ttlMs,
    kindLabel: choice.kind,
  });
  scheduleNextChoice(Date.now() + choice.ttlMs + 18000);
}

function claimSharedChoice(player, pickId) {
  if (!currentChoice) return { ok: false, reason: 'no-choice' };
  const elapsed = Date.now() - currentChoice.openedAt;
  if (elapsed > currentChoice.ttlMs) return { ok: false, reason: 'expired' };
  const result = CORE.resolveChoice(currentChoice.choice, pickId, CORE.DEFAULT_STATS, elapsed);
  const reward = Math.max(0, result.effect.cash);
  const heat = Math.max(0, result.effect.heat);
  player.solved += 1;
  if (result.correct) player.right += 1;
  currentChoice.claimed += 1;
  broadcast({
    t: 'event',
    kind: 'choice-result',
    name: player.name,
    text: reward > 0 ? `+${reward} ₽` : heat > 0 ? `розыск +${heat}` : 'прошёл мимо',
    correct: result.correct,
  });
  return { ok: true, reward, heat, correct: result.correct, lines: result.lines };
}

// ---------------------------------------------------------------- HTTP + WS
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.md': 'text/markdown; charset=utf-8',
};

async function serveStatic(req, res) {
  const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
  if (url.pathname === '/health' || url.pathname === '/api/health') {
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({
      ok: true,
      schema: 'rat-city-health/1',
      players: players.size,
      world: WORLD_DATA.summary(),
      choice: currentChoice ? { id: currentChoice.id, kind: currentChoice.choice.kind, claimed: currentChoice.claimed } : null,
      uptimeSec: Math.round(process.uptime()),
    }));
    return;
  }
  if (url.pathname === '/api/world') {
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({
      seed: WORLD_DATA.seed,
      size: WORLD_DATA.size,
      summary: WORLD_DATA.summary(),
      districts: WORLD_DATA.districts,
      pois: WORLD_DATA.pois.map((p) => ({ id: p.id, type: p.type, x: Math.round(p.x), y: Math.round(p.y), districtId: p.districtId })),
    }));
    return;
  }
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/' || rel === '') rel = '/index.html';
  // Два корня: сама игра (rat-city/) и общий движок (shared/).
  // В браузере URL не может содержать «..» (нормализуется), поэтому
  // префикс /shared/ отдаём из корня репозитория — так игра и движок
  // живут на одном порту, и WebSocket рядом.
  let abs;
  if (rel.startsWith('/shared/')) abs = path.normalize(path.join(REPO_ROOT, rel));
  else abs = path.normalize(path.join(GAME_ROOT, rel));
  const inGame = abs === GAME_ROOT || abs.startsWith(GAME_ROOT + path.sep);
  const inShared = abs === path.join(REPO_ROOT, 'shared') || abs.startsWith(path.join(REPO_ROOT, 'shared') + path.sep);
  const insideRoots = inGame || inShared;
  if (!insideRoots) { res.writeHead(403); res.end('forbidden'); return; }
  if (!existsSync(abs)) { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); res.end('not found'); return; }
  try {
    const data = await readFile(abs);
    const ext = path.extname(abs).toLowerCase();
    res.writeHead(200, { 'content-type': MIME[ext] || 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(data);
  } catch {
    res.writeHead(500); res.end('error');
  }
}

// Минимальный WebSocket-сервер (RFC 6455): handshake + текстовые кадры.
// Без внешних пакетов — фундамент должен запускаться «из коробки».
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function wsHandshake(req, socket) {
  const key = req.headers['sec-websocket-key'];
  if (!key) { socket.destroy(); return false; }
  const accept = crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    'Sec-WebSocket-Accept: ' + accept + '\r\n\r\n'
  );
  return true;
}

function encodeTextFrame(text) {
  const payload = Buffer.from(text, 'utf8');
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.from([0x81, len]);
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81; header[1] = 126; header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81; header[1] = 127; header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

/**
 * Разбор кадра WebSocket (RFC 6455) из буфера.
 * Возвращает { frame, used } или null, если кадр ещё не пришёл целиком.
 * Важно НЕ возвращать «сколько прочитали» при неполном кадре: иначе
 * первый байт следующего кадра теряется и соединение молча умирает.
 */
function decodeFrame(buffer) {
  if (buffer.length < 2) return null;
  const b0 = buffer[0];
  const b1 = buffer[1];
  const opcode = b0 & 0x0f;
  const masked = (b1 & 0x80) !== 0;
  let len = b1 & 0x7f;
  let headLen = 2;
  if (len === 126) {
    if (buffer.length < 4) return null;
    len = buffer.readUInt16BE(2);
    headLen = 4;
  } else if (len === 127) {
    if (buffer.length < 10) return null;
    const big = buffer.readBigUInt64BE(2);
    if (big > BigInt(4 * 1024 * 1024)) return { frame: { type: 'too-big' }, used: buffer.length };
    len = Number(big);
    headLen = 10;
  }
  const maskLen = masked ? 4 : 0;
  if (buffer.length < headLen + maskLen + len) return null;
  let payload = buffer.subarray(headLen + maskLen, headLen + maskLen + len);
  if (masked) {
    const mask = buffer.subarray(headLen, headLen + 4);
    const out = Buffer.alloc(len);
    for (let i = 0; i < len; i++) out[i] = payload[i] ^ mask[i % 4];
    payload = out;
  }
  const used = headLen + maskLen + len;
  if (opcode === 0x8) return { frame: { type: 'close' }, used };
  if (opcode === 0x1) return { frame: { type: 'text', text: payload.toString('utf8') }, used };
  if (opcode === 0x9) return { frame: { type: 'ping' }, used };
  if (opcode === 0xa) return { frame: { type: 'pong' }, used };
  // Бинарные кадры и продолжения игра не использует — пропускаем целиком.
  return { frame: { type: 'skip' }, used };
}

const server = http.createServer((req, res) => {
  serveStatic(req, res).catch(() => { res.writeHead(500); res.end('error'); });
});

server.on('upgrade', (req, socket) => {
  if (!req.url.startsWith('/ws')) { socket.destroy(); return; }
  if (!wsHandshake(req, socket)) return;

  const id = 'rat-' + nextPlayerId++;
  const player = makePlayer(id, null);
  players.set(id, player);
  sockets.set(id, socket);
  const state = { buffer: Buffer.alloc(0), open: true };

  const send = (msg) => { if (state.open) socket.write(encodeTextFrame(JSON.stringify(msg))); };
  send({ t: 'welcome', selfId: id, schema: 'rat-city-room/1', players: [...players.values()].map(publicPlayer) });
  broadcast({ t: 'event', kind: 'joined', name: player.name }, id);

  socket.on('data', (chunk) => {
    state.buffer = Buffer.concat([state.buffer, chunk]);
    let guard = 0;
    while (guard++ < 200) {
      const decoded = decodeFrame(state.buffer);
      if (!decoded) break; // кадр ещё не целиком — ждём следующий chunk
      state.buffer = state.buffer.subarray(decoded.used);
      const frame = decoded.frame;
      if (frame.type === 'close') { socket.destroy(); return; }
      if (frame.type === 'too-big') { socket.destroy(); return; }
      if (frame.type !== 'text') continue;
      let msg;
      try { msg = JSON.parse(frame.text); } catch { return; }
      if (!msg || typeof msg.t !== 'string') return;
      player.lastSeen = Date.now();
      if (msg.t === 'hello') {
        player.name = String(msg.name || player.name).slice(0, 24);
        player.gangId = msg.gangId || player.gangId;
        if (msg.color) player.color = String(msg.color).slice(0, 12);
        // Внешний вид приходит от клиента, но сервер его нормализует:
        // неизвестные предметы/цвета отбрасываются, поля ограничены.
        player.look = AVATAR.normalize(msg.look);
        broadcast({ t: 'event', kind: 'joined', name: player.name }, id);
        broadcast({ t: 'look', id: player.id, name: player.name, look: player.look, facing: player.facing }, id);
      } else if (msg.t === 'look') {
        player.look = AVATAR.normalize(msg.look);
        broadcast({ t: 'look', id: player.id, name: player.name, look: player.look, facing: player.facing }, id);
      } else if (msg.t === 'pos') {
        if (Number.isFinite(msg.x)) player.x = Math.max(0, Math.min(WORLD_DATA.size, msg.x));
        if (Number.isFinite(msg.y)) player.y = Math.max(0, Math.min(WORLD_DATA.size, msg.y));
        player.districtId = CORE.districtAt(player.x, player.y).id;
        if (Number.isFinite(msg.heat)) player.heat = Math.max(0, Math.min(100, Math.round(msg.heat)));
        if (Number.isFinite(msg.facing)) player.facing = msg.facing < 0 ? -1 : 1;
        if (Number.isFinite(msg.phase)) player.phase = Math.round(msg.phase * 100) / 100;
        if (Number.isFinite(msg.walk)) player.walk = Math.max(-1, Math.min(1, msg.walk));
        broadcast({
          t: 'pos', id: player.id,
          x: Math.round(player.x), y: Math.round(player.y),
          districtId: player.districtId, heat: player.heat,
          name: player.name, color: player.color,
          look: player.look, facing: player.facing, phase: player.phase, walk: player.walk,
        }, id);
      } else if (msg.t === 'claim') {
        const res = claimSharedChoice(player, msg.pick === 'ignore' ? 'ignore' : 'act');
        send({ t: 'claim-result', ok: res.ok, ...res });
      } else if (msg.t === 'ping') {
        send({ t: 'pong', at: Date.now() });
      }
    }
  });

  const drop = () => {
    if (!state.open) return;
    state.open = false;
    players.delete(id);
    sockets.delete(id);
    broadcast({ t: 'left', id, name: player.name });
  };
  socket.on('close', drop);
  socket.on('error', drop);
  socket.on('end', drop);
});

// Комната тикает даже без игроков: выборы живут в расписании.
setInterval(() => {
  if (!currentChoice && Date.now() >= nextChoiceAt && players.size > 0) openSharedChoice();
  if (currentChoice && Date.now() - currentChoice.openedAt > currentChoice.ttlMs + 15000) {
    currentChoice = null;
    scheduleNextChoice();
  }
  // Чистим «молчащие» сокеты
  const now = Date.now();
  for (const [id, ws] of sockets) {
    const p = players.get(id);
    if (p && now - p.lastSeen > 180000) { try { ws.destroy(); } catch { /* уже закрыт */ } }
  }
}, 1000).unref?.();

server.listen(PORT, HOST, () => {
  console.log(`RAT CITY сервер комнат: http://localhost:${PORT}/`);
  console.log(`Мир: ${WORLD_DATA.summary().buildings} зданий, ${WORLD_DATA.summary().pois} точек, ${WORLD_DATA.summary().districts} районов`);
  console.log(`WebSocket: ws://localhost:${PORT}/ws`);
});

export { server, players, openSharedChoice, currentChoice, WORLD_DATA };
