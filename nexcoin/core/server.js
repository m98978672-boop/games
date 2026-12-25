// NexCoin Core — Ядро-Биржа (Node.js, без зависимостей)
// Запуск: node core/server.js  -> http://0.0.0.0:8788
// Сайт отдаётся из ../web, API — /api/*
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const store = require('./store');
const sec = require('./security');

const PORT = Number(process.env.PORT || 8788);
const HOST = process.env.HOST || '0.0.0.0';
const WEB_DIR = path.join(__dirname, '..', 'web');
const DOWNLOADS_DIR = path.join(__dirname, '..', 'downloads');
const INSTALLER_DIR = path.join(__dirname, '..', 'client-mod', 'installer');
store.load();

// ---------- Константы ----------
const MAX_BODY = 64 * 1024;           // 64 КБ — больше значит злоумышленник
const RATE_LIMIT_WINDOW = 60 * 1000;  // окно 60с
const RATE_LIMIT_MAX = 240;           // запросов на IP за окно (все маршруты)
const RATE_LIMIT_KEEP = 8 * 60 * 1000; // храним инфо 8 минут, потом пруним

function json(res, code, obj, headers = {}) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, X-NexCoin-Key',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    ...headers,
  });
  res.end(body);
}

// Чтение тела с лимитом — иначе бесконечный поток = DoS
function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    let size = 0;
    req.on('data', c => {
      size += c.length;
      if (size > MAX_BODY) { req.destroy(); reject(new Error('body_too_large')); return; }
      data += c;
    });
    req.on('end', () => { try { resolve(data ? JSON.parse(data) : {}); } catch { resolve({}); } });
    req.on('error', () => resolve({}));
  });
}

function clientIp(req) {
  const xff = req.headers['x-forwarded-for'];
  return (xff ? xff.split(',')[0] : (req.socket.remoteAddress || '')).trim();
}

function uid(p) { return p + '_' + crypto.randomBytes(6).toString('hex'); }
function isPosInt(n) { return Number.isFinite(n) && n >= 1 && Number.isInteger(n); }
function isPosNum(n) { return Number.isFinite(n) && n > 0; }
function str(s, max = 200) { return String(s == null ? '' : s).slice(0, max).trim(); }

// ---------- Rate limit (скользящее окно по IP) ----------
const rateLog = new Map(); // ip -> [ts,...]
function rateLimit(ip) {
  const now = Date.now();
  let arr = rateLog.get(ip) || [];
  arr = arr.filter(t => now - t < RATE_LIMIT_WINDOW);
  if (arr.length >= RATE_LIMIT_MAX) { rateLog.set(ip, arr); return false; }
  arr.push(now);
  rateLog.set(ip, arr);
  if (Math.random() < 0.05) { // прун 5% от запросов
    for (const [k, v] of rateLog) {
      const kept = v.filter(t => now - t < RATE_LIMIT_KEEP);
      if (!kept.length) rateLog.delete(k); else rateLog.set(k, kept);
    }
  }
  return true;
}

// ---------- Публичные ответы (без apiKey!) ----------
function serverView(s) {
  return { id: s.id, name: s.name, address: s.address, version: s.version, online: s.online, players: s.players };
}

// Seed: демо-серверы, если пусто
if (!store.state.servers.length) {
  store.state.servers.push(
    { id: 'srv_pro', name: 'PRO — Выживание', address: 'pro.nexcoin.ru:25565', version: '1.21', apiKey: 'demo-pro-key', api_key_hash: sec.sha256('demo-pro-key'), online: true, players: 42 },
    { id: 'srv_lite', name: 'LITE — Для новичков', address: 'lite.nexcoin.ru:25566', version: '1.20.1', apiKey: 'demo-lite-key', api_key_hash: sec.sha256('demo-lite-key'), online: true, players: 18 },
    { id: 'srv_bedrock', name: 'BEDROCK — PE', address: 'pe.nexcoin.ru:19132', version: 'Bedrock 1.21', apiKey: 'demo-bedrock-key', api_key_hash: sec.sha256('demo-bedrock-key'), online: true, players: 7 },
  );
  store.save();
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const p = url.pathname;

    const ip = clientIp(req);
    if (!rateLimit(ip) && p.startsWith('/api/')) {
      return json(res, 429, { ok: false, error: 'rate_limited', retry_after_sec: 60 });
    }
    if (req.method === 'OPTIONS') return json(res, 200, { ok: true });

    // Статика сайта
    if (p === '/' || p === '/index.html') {
      const f = path.join(WEB_DIR, 'index.html');
      if (fs.existsSync(f)) { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'X-Content-Type-Options': 'nosniff' }); return res.end(fs.readFileSync(f)); }
    } else if (p === '/app.js') { const f = path.join(WEB_DIR, 'app.js'); if (fs.existsSync(f)) { res.writeHead(200, { 'Content-Type': 'application/javascript', 'X-Content-Type-Options': 'nosniff' }); return res.end(fs.readFileSync(f)); } }
    else if (p === '/install.html') { const f = path.join(WEB_DIR, 'install.html'); if (fs.existsSync(f)) { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'X-Content-Type-Options': 'nosniff' }); return res.end(fs.readFileSync(f)); } }
    else if (p === '/style.css') { const f = path.join(WEB_DIR, 'style.css'); if (fs.existsSync(f)) { res.writeHead(200, { 'Content-Type': 'text/css', 'X-Content-Type-Options': 'nosniff' }); return res.end(fs.readFileSync(f)); } }

    // --- Скачиваемые файлы (установщик мода) ---
    if (p.startsWith('/downloads/')) {
      const name = path.basename(decodeURIComponent(p.slice('/downloads/'.length).split('?')[0]));
      if (!/^[\w.\-]+$/.test(name)) return json(res, 400, { ok: false, error: 'invalid_filename' });
      const f = path.resolve(DOWNLOADS_DIR, name);
      if (!f.startsWith(DOWNLOADS_DIR) || !fs.existsSync(f) || !fs.statSync(f).isFile()) {
        return json(res, 404, { ok: false, error: 'download_not_found' });
      }
      const isZip = /\.zip$/i.test(name);
      return res.writeHead(200, {
        'Content-Type': isZip ? 'application/zip' : 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${name}"`,
        'Content-Length': fs.statSync(f).size,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      }).end(fs.readFileSync(f));
    }

    // --- Установочные файлы для автоустановки (мод) ---
    if (p.startsWith('/installer/')) {
      const name = path.basename(decodeURIComponent(p.slice('/installer/'.length).split('?')[0]));
      if (!/^[\w.\-]+$/.test(name)) return json(res, 400, { ok: false, error: 'invalid_filename' });
      // скрипты — из installer/, а INSTALL.txt — из корня client-mod/
      const candidates = [path.resolve(INSTALLER_DIR, name), path.resolve(__dirname, '..', 'client-mod', name)];
      const f = candidates.find(c => fs.existsSync(c) && fs.statSync(c).isFile());
      if (!f) return json(res, 404, { ok: false, error: 'installer_not_found' });
      res.writeHead(200, {
        'Content-Type': /\.bat$/i.test(name) ? 'application/x-msdownload' : 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      return res.end(fs.readFileSync(f));
    }

    if (p === '/health') return json(res, 200, { ok: true, service: 'nexcoin-core', ts: Date.now(), ledger: store.state.ledger.length });

    // --- Серверы ---
    if (p === '/api/servers' && req.method === 'GET') {
      return json(res, 200, { ok: true, servers: store.state.servers.map(serverView) }); // apiKey НИКОГДА не отдаётся
    }
    if (p === '/api/servers/register' && req.method === 'POST') {
      const b = await readBody(req);
      if (!b.name || !b.address) return json(res, 400, { ok: false, error: 'name и address обязательны' });
      const id = b.id || uid('srv');
      const apiKey = b.api_key || crypto.randomBytes(16).toString('hex');
      if (store.getServer(id)) return json(res, 409, { ok: false, error: 'server already exists' });
      store.state.servers.push({ id, name: str(b.name, 80), address: str(b.address, 200), version: str(b.version || '1.21', 20), apiKey, api_key_hash: sec.sha256(apiKey), online: true, players: 0 });
      store.addLedger('server_register', 'system', id, 0, { name: b.name });
      store.save();
      return json(res, 200, { ok: true, id, api_key: apiKey, note: 'сохрани api_key в config плагина, он нужен для подписи событий' });
    }

    // --- Кошельки ---
    if (p === '/api/wallets' && req.method === 'POST') {
      const b = await readBody(req);
      const deviceId = str(b.device_id || sec.deviceFingerprint(b), 80);
      const vpn = sec.vpnCheck({ knownDevice: store.getWallet(deviceId), ip, asn: b.asn });
      const w = store.ensureWallet(deviceId, str(b.nickname, 32), ip);
      store.save();
      return json(res, 200, { ok: true, device_id: deviceId, address: w.address, balance: w.balance, shards: w.shards, energy: w.energy, vpn });
    }
    if (p.startsWith('/api/wallets/') && req.method === 'GET') {
      const deviceId = decodeURIComponent(p.split('/')[3]);
      const w = store.getWallet(deviceId);
      if (!w) return json(res, 404, { ok: false, error: 'wallet not found' });
      return json(res, 200, { ok: true, wallet: w });
    }

    // --- Баунти: создание с выбором сервера ---
    if (p === '/api/bounty' && req.method === 'GET') {
      const target = url.searchParams.get('target_server_id');
      let list = store.state.bounties;
      if (target) list = list.filter(b => b.target_server_id === target || b.target_server_id === 'ANY');
      return json(res, 200, { ok: true, bounties: list });
    }
    if (p === '/api/bounty' && req.method === 'POST') {
      const b = await readBody(req);
      if (!b.creator_device || !b.reward || !b.title) return json(res, 400, { ok: false, error: 'creator_device, reward, title обязательны' });
      const reward = Number(b.reward);
      if (!isPosInt(reward) || reward < 1 || reward > 100000) return json(res, 400, { ok: false, error: 'reward должен быть целым числом 1–100000' });
      if (!isPosInt(Number(b.required))) return json(res, 400, { ok: false, error: 'required должен быть целым >= 1' });
      const target = b.target_server_id || 'ANY';
      if (target !== 'ANY' && !store.getServer(target)) return json(res, 400, { ok: false, error: 'target_server_id не найден в списке серверов. Сначала зарегистрируй сервер.' });
      const creator = store.ensureWallet(str(b.creator_device, 80), str(b.nickname, 32), ip);
      if (creator.balance < reward) return json(res, 402, { ok: false, error: 'не хватает монет' });
      if (creator.frozen_until > Date.now()) return json(res, 403, { ok: false, error: 'кошелёк заморожен' });
      creator.balance -= reward; // заморозка в эскроу
      const bounty = {
        id: uid('bounty'), creator_device: creator.device_id, title: str(b.title, 80), description: str(b.description, 300),
        reward, target_server_id: target, required: Number(b.required), progress: 0,
        type: str(b.type || 'kill', 20), status: 'open', created_at: Date.now(), accepted_by: null,
      };
      store.state.bounties.push(bounty);
      store.addLedger('bounty_create_escrow', creator.device_id, 'escrow', reward, { bounty_id: bounty.id, target_server_id: target });
      store.save();
      return json(res, 200, { ok: true, bounty });
    }
    if (p.match(/^\/api\/bounty\/[^/]+\/accept$/) && req.method === 'POST') {
      const id = p.split('/')[3]; const b = await readBody(req);
      const bounty = store.state.bounties.find(x => x.id === id);
      if (!bounty) return json(res, 404, { ok: false, error: 'bounty not found' });
      if (bounty.status !== 'open') return json(res, 409, { ok: false, error: 'уже взято' });
      // Мод/плагин обязан передать текущий сервер исполнителя.
      if (bounty.target_server_id !== 'ANY') {
        if (!b.current_server_id) return json(res, 400, { ok: false, error: 'current_server_id обязателен для привязанного к серверу баунти. Сначала перейди на сервер задания.' });
        if (b.current_server_id !== bounty.target_server_id) {
          return json(res, 403, { ok: false, error: 'WRONG_SERVER', expected: bounty.target_server_id, got: b.current_server_id, note: 'перейди на сервер задания кнопкой "Перейти на сервер", потом возьми задание' });
        }
      }
      bounty.status = 'in_progress'; bounty.accepted_by = str(b.device_id || '', 80);
      store.ensureWallet(bounty.accepted_by, str(b.nickname, 32), ip);
      store.save();
      return json(res, 200, { ok: true, bounty });
    }
    // Прогресс: плагин шлёт подписанное событие, Ядро проверяет сервер
    if (p.match(/^\/api\/bounty\/[^/]+\/progress$/) && req.method === 'POST') {
      const id = p.split('/')[3]; const b = await readBody(req);
      const bounty = store.state.bounties.find(x => x.id === id);
      if (!bounty) return json(res, 404, { ok: false, error: 'bounty not found' });
      if (bounty.status !== 'in_progress') return json(res, 409, { ok: false, error: 'не взято' });
      const deviceId = str(b.device_id || '', 80);
      if (bounty.accepted_by !== deviceId) return json(res, 403, { ok: false, error: 'не ты взял баунти' });
      const amount = Number(b.amount);
      if (!isPosInt(amount)) return json(res, 400, { ok: false, error: 'amount должно быть целым >= 1' });
      const srv = store.getServer(b.server_id || (bounty.target_server_id !== 'ANY' ? bounty.target_server_id : null));
      if (!srv) return json(res, 400, { ok: false, error: 'неизвестный сервер' });
      // Replay: nonce не должен повторяться
      if (b.nonce && store.state.nonces[b.nonce] && Date.now() - store.state.nonces[b.nonce] < 60000) {
        return json(res, 409, { ok: false, error: 'replay_nonce' });
      }
      const check = sec.verifyServerSignature({ serverApiKey: srv.apiKey || '', body: { bounty_id: id, device_id: deviceId, amount }, nonce: b.nonce, timestamp: b.timestamp, signature: b.signature });
      if (!check.ok) return json(res, 403, { ok: false, error: 'bad_signature', reason: check.reason });
      // ГЛАВНАЯ ПРОВЕРКА: сервер события == сервер из квеста
      if (bounty.target_server_id !== 'ANY' && bounty.target_server_id !== b.server_id) {
        store.addLedger('bounty_wrong_server', deviceId, 'system', 0, { bounty_id: id, expected: bounty.target_server_id, got: b.server_id });
        return json(res, 403, { ok: false, error: 'WRONG_SERVER', expected: bounty.target_server_id, got: b.server_id, note: 'квест нужно выполнять на указанном сервере' });
      }
      if (b.nonce) store.state.nonces[b.nonce] = Date.now();
      bounty.progress += amount;
      if (bounty.progress >= bounty.required) {
        bounty.status = 'completed';
        const worker = store.ensureWallet(deviceId, str(b.nickname, 32), ip);
        const fee = Math.floor(bounty.reward * 0.05); // 5% сжигается
        const payout = bounty.reward - fee;
        worker.balance += payout;
        store.state.stats.burned += fee;
        store.addLedger('bounty_payout', 'escrow', deviceId, payout, { bounty_id: id, fee_burned: fee, server_id: b.server_id });
      } else {
        store.addLedger('bounty_progress', b.server_id, deviceId, 0, { bounty_id: id, progress: bounty.progress, required: bounty.required });
      }
      store.save();
      return json(res, 200, { ok: true, bounty });
    }
    // Переход на сервер из задания в 1 клик
    if (p.match(/^\/api\/bounty\/[^/]+\/transfer$/) && req.method === 'GET') {
      const id = p.split('/')[3];
      const deviceId = url.searchParams.get('device_id');
      const bounty = store.state.bounties.find(x => x.id === id);
      if (!bounty) return json(res, 404, { ok: false, error: 'bounty not found' });
      if (bounty.target_server_id === 'ANY') return json(res, 400, { ok: false, error: 'для этого баунти сервер не указан — любой подойдёт' });
      const srv = store.getServer(bounty.target_server_id);
      if (!srv) return json(res, 404, { ok: false, error: 'сервер не найден' });
      const token = store.issueTransferToken(deviceId, id, srv.id, 5 * 60 * 1000);
      return json(res, 200, {
        ok: true,
        server_id: srv.id, server_name: srv.name, server_address: srv.address,
        token, expires_in_sec: 300,
        bungee_command: `/server ${srv.id}`,
        direct_command: `/nexcoin join ${token}`,
        note: 'Мод по кнопке шлёт direct_command на текущий сервер, плагин проверяет токен в Ядре и делает /server или connect.',
      });
    }
    // Одноразовая проверка токена перехода (для плагинов)
    if (p === '/api/transfer/verify' && req.method === 'GET') {
      const token = url.searchParams.get('token');
      const deviceId = url.searchParams.get('device_id');
      if (!token) return json(res, 400, { ok: false, error: 'token required' });
      const tok = store.consumeTransferToken(token, deviceId);
      if (!tok) return json(res, 403, { ok: false, error: 'invalid_or_expired_token' });
      const srv = store.getServer(tok.server_id);
      if (!srv) return json(res, 404, { ok: false, error: 'server not found' });
      const bounty = store.state.bounties.find(x => x.id === tok.bounty_id);
      store.addLedger('transfer_token_used', tok.device_id || 'unknown', srv.id, 0, { bounty_id: tok.bounty_id, server_id: srv.id });
      store.save();
      return json(res, 200, {
        ok: true,
        server_id: srv.id, server_name: srv.name, server_address: srv.address, server_version: srv.version,
        bounty_id: tok.bounty_id, bounty_title: bounty ? bounty.title : null,
        command: `/nexcoin join ${token}`,
        note: 'Плагин выполнил transfer. Токен одноразовый.',
      });
    }

    // --- Майнинг-кликер ---
    if (p === '/api/mining/click' && req.method === 'POST') {
      const b = await readBody(req);
      const deviceId = str(b.device_id || sec.deviceFingerprint(b), 80);
      const w = store.ensureWallet(deviceId, str(b.nickname, 32), ip);
      const now = Date.now();
      const m = store.state.mining[deviceId] || { clicks: 0, last_click: 0, captcha_at: 0 };
      if (now - m.last_click < 150) return json(res, 429, { ok: false, error: 'too fast, max 6/сек' });
      m.last_click = now; m.clicks += 1;
      w.shards += 1;
      // 10 осколков = 1 NXC
      while (w.shards >= 10) {
        w.shards -= 10; w.balance += 1; store.state.stats.mined += 1;
        store.addLedger('mining_reward', 'system', deviceId, 1, { clicks: m.clicks });
      }
      store.state.mining[deviceId] = m; store.save();
      const captcha = m.clicks % 50 === 0; // мягкое предупреждение каждые 50 кликов — не блокируется
      return json(res, 200, {
        ok: true,
        balance: w.balance, shards: w.shards, clicks: m.clicks,
        captcha: captcha ? { question: 'кликни по алмазу!' } : undefined,
        message: captcha ? '⚠️ Капча: кликни по алмазу!' : '⛏️ майнинг...',
      });
    }

    // --- Эскроу для обмена вещей + подтверждение ---
    if (p === '/api/exchange/escrow' && req.method === 'POST') {
      const b = await readBody(req);
      if (!b.from_device || !b.to_device || !b.server_id) return json(res, 400, { ok: false, error: 'from_device, to_device, server_id обязательны' });
      const from = str(b.from_device, 80); const to = str(b.to_device, 80);
      if (from === to) return json(res, 400, { ok: false, error: 'from_device и to_device не могут совпадать' });
      const srv = store.getServer(str(b.server_id, 80));
      if (!srv) return json(res, 404, { ok: false, error: 'server not found' });
      const items = Array.isArray(b.items) ? b.items.slice(0, 20).map(i => str(i, 100)) : [];
      const escrow = { id: uid('escrow'), from_device: from, to_device: to, server_id: srv.id, items, status: 'waiting_confirm', confirmed: [], created_at: Date.now() };
      store.state.escrows.push(escrow);
      store.addLedger('escrow_create', from, 'escrow', 0, { escrow_id: escrow.id, items: items });
      store.save();
      return json(res, 200, { ok: true, escrow });
    }
    if (p.match(/^\/api\/exchange\/escrow\/[^/]+\/confirm$/) && req.method === 'POST') {
      const id = p.split('/')[4]; const b = await readBody(req);
      const escrow = store.state.escrows.find(x => x.id === id);
      if (!escrow) return json(res, 404, { ok: false, error: 'escrow not found' });
      const deviceId = str(b.device_id || '', 80);
      if (escrow.status === 'completed') return json(res, 409, { ok: false, error: 'already completed' });
      if (deviceId !== escrow.from_device && deviceId !== escrow.to_device) return json(res, 403, { ok: false, error: 'не участник обмена' });
      if (!escrow.confirmed) escrow.confirmed = [];
      if (escrow.confirmed.includes(deviceId)) return json(res, 409, { ok: false, error: 'already confirmed by you' });
      escrow.confirmed.push(deviceId);
      if (escrow.confirmed.length >= 2) {
        escrow.status = 'completed';
        store.addLedger('escrow_complete', escrow.from_device, escrow.to_device, 0, { escrow_id: escrow.id, items: escrow.items });
      }
      store.save();
      return json(res, 200, { ok: true, escrow, completed: escrow.status === 'completed' });
    }

    // --- Dev-only faucet (gated by NEXCOIN_ADMIN_KEY env) ---
    if (p === '/api/dev/faucet' && req.method === 'POST') {
      const adminKey = process.env.NEXCOIN_ADMIN_KEY;
      const b = await readBody(req);
      if (!adminKey || b.admin_key !== adminKey) return json(res, 403, { ok: false, error: 'admin key required' });
      const amount = Math.min(10000, Math.max(0, Number(b.amount) || 0));
      if (!isPosNum(amount)) return json(res, 400, { ok: false, error: 'amount must be positive' });
      const deviceId = str(b.device_id, 80);
      const w = store.ensureWallet(deviceId, str(b.nickname, 32), ip);
      w.balance += amount;
      store.addLedger('dev_faucet', 'system', deviceId, amount, { note: 'dev faucet' });
      store.save();
      return json(res, 200, { ok: true, balance: w.balance });
    }

    // --- Заказная книга: обнаружение цены ---
    if (p === '/api/orders' && req.method === 'GET') {
      const side = url.searchParams.get('side');
      let list = store.state.orders.filter(o => o.status === 'open');
      if (side) list = list.filter(o => o.side === side);
      return json(res, 200, { ok: true, orders: list.slice(0, 100) });
    }
    if (p === '/api/order' && req.method === 'POST') {
      const b = await readBody(req);
      if (!b.device_id || !b.side || !b.price || !b.amount) return json(res, 400, { ok: false, error: 'device_id, side, price, amount обязательны' });
      if (!['bid', 'ask'].includes(b.side)) return json(res, 400, { ok: false, error: 'side: bid|ask' });
      const price = Number(b.price);
      const amount = Number(b.amount);
      if (!isPosNum(price)) return json(res, 400, { ok: false, error: 'price должен быть > 0' });
      if (!isPosInt(amount)) return json(res, 400, { ok: false, error: 'amount должен быть целым >= 1' });
      if (price > 1000000 || amount > 1000000) return json(res, 400, { ok: false, error: 'слишком большая сумма' });
      const deviceId = str(b.device_id, 80);
      const creator = store.ensureWallet(deviceId, str(b.nickname, 32), ip);
      const order = { id: uid('ord'), side: b.side, device_id: deviceId, price, amount, filled: 0, status: 'open', created_at: Date.now() };
      if (b.side === 'ask') {
        // Ask: владелец кладёт монеты в эскроу
        if (creator.balance < amount) return json(res, 402, { ok: false, error: 'не хватает монет для ask' });
        creator.balance -= amount; // эскроу монет (заморожены до исполнения или отмены)
        store.addLedger('order_create_escrow', deviceId, 'escrow', amount, { order_id: order.id, side: 'ask' });
      } else {
        // Bid: покупатель замораживает деньги qty*price
        const total = amount * price;
        if (creator.balance < total) return json(res, 402, { ok: false, error: 'не хватает монет для bid' });
        creator.balance -= total;
        store.addLedger('order_create_escrow', deviceId, 'escrow', total, { order_id: order.id, side: 'bid', price });
      }
      store.state.orders.push(order);
      store.save();
      return json(res, 200, { ok: true, order });
    }
    if (p.match(/^\/api\/order\/[^/]+\/cancel$/) && req.method === 'POST') {
      const id = p.split('/')[3]; const b = await readBody(req);
      const order = store.state.orders.find(o => o.id === id);
      if (!order) return json(res, 404, { ok: false, error: 'order not found' });
      if (order.device_id !== str(b.device_id || '', 80)) return json(res, 403, { ok: false, error: 'не твой ордер' });
      if (order.status !== 'open') return json(res, 409, { ok: false, error: 'уже исполнен/отменён' });
      order.status = 'cancelled';
      const remaining = order.amount - order.filled;
      if (remaining > 0) {
        const creator = store.getWallet(order.device_id);
        if (creator) {
          if (order.side === 'ask') {
            // Возврат невыполненных замороженных монет
            creator.balance += remaining;
            store.addLedger('order_cancel_refund', 'escrow', order.device_id, remaining, { order_id: order.id, side: 'ask' });
          } else {
            // Возврат невыполненной суммы денег за bid
            const money = remaining * order.price;
            creator.balance += money;
            store.addLedger('order_cancel_refund', 'escrow', order.device_id, money, { order_id: order.id, side: 'bid' });
          }
        }
      }
      store.save();
      return json(res, 200, { ok: true, order });
    }
    // Кросс-матч лучших ордеров
    function matchOrders() {
      let trade = null;
      for (;;) {
        const open = store.state.orders.filter(o => o.status === 'open');
        const bestBid = open.filter(o => o.side === 'bid').sort((a, b) => b.price - a.price || a.created_at - b.created_at)[0];
        const bestAsk = open.filter(o => o.side === 'ask').sort((a, b) => a.price - b.price || a.created_at - b.created_at)[0];
        if (bestBid && bestAsk && bestBid.price >= bestAsk.price && bestBid.device_id !== bestAsk.device_id) {
          const remainingBid = bestBid.amount - bestBid.filled;
          const remainingAsk = bestAsk.amount - bestAsk.filled;
          const qty = Math.min(remainingBid, remainingAsk);
          const price = bestAsk.price;
          const fee = Math.floor(qty * price * 0.05);
          const buyer = store.getWallet(bestBid.device_id);
          const seller = store.getWallet(bestAsk.device_id);
          // Покупатель: заплатил qty*price на момент размещения (заморозка). Получает qty монет.
          // Остаток bid (remainingBid - qty монет по bestBid.price) — возврат в кошелёк.
          if (buyer) {
            buyer.balance += qty; // получает монеты
            const leftover = (remainingBid - qty) * bestBid.price;
            if (leftover > 0) {
              buyer.balance += leftover;
              store.addLedger('bid_leftover_refund', 'escrow', bestBid.device_id, leftover, { bid_order_id: bestBid.id, price: bestBid.price });
            }
          }
          // Продавец: получил qty*price - fee (комиссия бурится). Замороженные монеты (qty из эскроу) —
          // уже списаны при размещении; они уходят покупателю.
          if (seller) seller.balance += qty * price - fee;
          bestBid.filled += qty; bestAsk.filled += qty;
          bestBid.status = bestBid.filled >= bestBid.amount ? 'filled' : bestBid.status;
          bestAsk.status = bestAsk.filled >= bestAsk.amount ? 'filled' : bestAsk.status;
          trade = { id: uid('trade'), bid_order: bestBid.id, ask_order: bestAsk.id, price, amount: qty, ts: Date.now() };
          store.state.trades.push(trade);
          store.state.stats.burned += fee;
          store.addLedger('trade', bestAsk.device_id, bestBid.device_id, qty * price, { trade_id: trade.id, price, amount: qty, fee_burned: fee });
          store.save();
        } else { break; }
      }
      return trade;
    }
    if (p === '/api/match' && req.method === 'POST') {
      return json(res, 200, { ok: true, trade: matchOrders() });
    }
    // Обнаруженная цена: EMA из последних 10 сделок, иначе mid(best bid/ask), иначе 1.00
    if (p === '/api/price' && req.method === 'GET') {
      const trades = store.state.trades.slice(-10);
      const open = store.state.orders.filter(o => o.status === 'open');
      const bestBid = open.filter(o => o.side === 'bid').sort((a, b) => b.price - a.price)[0];
      const bestAsk = open.filter(o => o.side === 'ask').sort((a, b) => a.price - b.price)[0];
      let price, source;
      if (trades.length) {
        const ma = trades.reduce((s, t) => s + t.price, 0) / trades.length;
        price = Math.round(ma * 1000) / 1000; source = 'trade_ema';
      } else if (bestBid && bestAsk) { price = (bestBid.price + bestAsk.price) / 2; source = 'mid'; }
      else if (bestAsk) { price = bestAsk.price; source = 'ask'; }
      else if (bestBid) { price = bestBid.price; source = 'bid'; }
      else { price = 1.0; source = 'default'; }
      return json(res, 200, { ok: true, price, best_bid: bestBid ? bestBid.price : null, best_ask: bestAsk ? bestAsk.price : null, source, trades: trades.length });
    }

    if (p === '/api/ledger' && req.method === 'GET') {
      const limit = Math.min(100, Number(url.searchParams.get('limit') || 50));
      return json(res, 200, { ok: true, ledger: store.state.ledger.slice(-limit).reverse(), last_hash: store.lastHash });
    }
    // Проверка целостности цепочки хэшей
    if (p === '/api/ledger/verify' && req.method === 'GET') {
      const ledger = store.state.ledger;
      let prev = 'GENESIS_NEXCOIN';
      let ok = true;
      for (const e of ledger) {
        const expected = sec.sha256(prev + JSON.stringify({ type: e.type, from: e.from, to: e.to, amount: e.amount, meta: e.meta, ts: e.ts }));
        if (e.hash !== expected || e.prev_hash !== prev) { ok = false; break; }
        prev = e.hash;
      }
      return json(res, 200, { ok: true, chain_ok: ok, entries: ledger.length });
    }

    if (p === '/api/stats' && req.method === 'GET') {
      return json(res, 200, { ok: true, stats: store.state.stats, wallets: Object.keys(store.state.wallets).length, servers: store.state.servers.length, bounties: store.state.bounties.length, last_hash: store.lastHash });
    }

    return json(res, 404, { ok: false, error: 'not found', path: p });
  } catch (err) {
    return json(res, 500, { ok: false, error: 'internal_error' });
  }
});

function start() {
  server.listen(PORT, HOST, () => {
    console.log(`[nexcoin-core] listening on http://${HOST}:${PORT}`);
  });
  // Корректное завершение
  function shutdown(signal) {
    console.log(`[nexcoin-core] ${signal} received, saving...`);
    try { store.save(); } catch (e) { /* best effort */ }
    process.exit(0);
  }
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
  return server;
}
if (require.main === module) start();
module.exports = { server, start };
