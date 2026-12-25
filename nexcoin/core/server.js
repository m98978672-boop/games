// NexCoin Core — Ядро-Биржа (Node.js, без зависимостей)
// Запуск: node core/server.js  -> http://0.0.0.0:8788
// Сайт отдаётся из ../web, API — /api/*
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const store = require('./store');
const sec = require('./security');

const PORT = process.env.PORT || 8788;
const HOST = '0.0.0.0';
const WEB_DIR = path.join(__dirname, '..', 'web');
store.load();

function json(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, X-NexCoin-Key', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' });
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', c => data += c);
    req.on('end', () => { try { resolve(data ? JSON.parse(data) : {}); } catch { resolve({}); } });
  });
}
function clientIp(req) {
  return (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
}
function uid(p) { return p + '_' + crypto.randomBytes(6).toString('hex'); }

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
  const url = new URL(req.url, `http://${req.headers.host}`);
  const p = url.pathname;
  if (req.method === 'OPTIONS') return json(res, 200, { ok: true });

  // Статика сайта
  if (p === '/' || p === '/index.html') {
    const f = path.join(WEB_DIR, 'index.html');
    if (fs.existsSync(f)) { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(fs.readFileSync(f)); }
  }
  if (p === '/app.js') { const f = path.join(WEB_DIR, 'app.js'); if (fs.existsSync(f)) { res.writeHead(200, { 'Content-Type': 'application/javascript' }); return res.end(fs.readFileSync(f)); } }
  if (p === '/style.css') { const f = path.join(WEB_DIR, 'style.css'); if (fs.existsSync(f)) { res.writeHead(200, { 'Content-Type': 'text/css' }); return res.end(fs.readFileSync(f)); } }

  if (p === '/health') return json(res, 200, { ok: true, service: 'nexcoin-core', ts: Date.now(), ledger: store.state.ledger.length });

  // --- Серверы: список твоих серверов ---
  if (p === '/api/servers' && req.method === 'GET') {
    return json(res, 200, { ok: true, servers: store.state.servers.map(s => ({ id: s.id, name: s.name, address: s.address, version: s.version, online: s.online, players: s.players })) }); // apiKey НИКОГДА не отдаётся
  }
  if (p === '/api/servers/register' && req.method === 'POST') {
    const b = await readBody(req);
    if (!b.name || !b.address) return json(res, 400, { ok: false, error: 'name и address обязательны' });
    const id = b.id || uid('srv');
    const apiKey = b.api_key || crypto.randomBytes(16).toString('hex');
    const existing = store.getServer(id);
    if (existing) return json(res, 409, { ok: false, error: 'server already exists' });
    store.state.servers.push({ id, name: b.name, address: b.address, version: b.version || '1.21', apiKey: apiKey, api_key_hash: sec.sha256(apiKey), online: true, players: 0 });
    store.addLedger('server_register', 'system', id, 0, { name: b.name });
    store.save();
    return json(res, 200, { ok: true, id, api_key: apiKey, note: 'сохрани api_key в config плагина, он нужен для подписи событий' });
  }

  // --- Кошелёк ---
  if (p === '/api/wallets' && req.method === 'POST') {
    const b = await readBody(req);
    const deviceId = b.device_id || sec.deviceFingerprint(b);
    const vpn = sec.vpnCheck({ knownDevice: store.getWallet(deviceId), ip: clientIp(req), asn: b.asn });
    const w = store.ensureWallet(deviceId, b.nickname, clientIp(req));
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
    // Выбор сервера: ANY или конкретный из списка твоих серверов
    const target = b.target_server_id || 'ANY';
    if (target !== 'ANY' && !store.getServer(target)) return json(res, 400, { ok: false, error: 'target_server_id не найден в списке серверов. Сначала зарегистрируй сервер.' });
    const creator = store.ensureWallet(b.creator_device, b.nickname, clientIp(req));
    if (creator.balance < b.reward) return json(res, 402, { ok: false, error: 'не хватает монет' });
    if (creator.frozen_until > Date.now()) return json(res, 403, { ok: false, error: 'кошелёк заморожен' });
    creator.balance -= b.reward; // заморозка в эскроу
    const bounty = {
      id: uid('bounty'), creator_device: b.creator_device, title: b.title, description: b.description || '',
      reward: b.reward, target_server_id: target, required: b.required || 1, progress: 0,
      type: b.type || 'kill', status: 'open', created_at: Date.now(), accepted_by: null,
    };
    store.state.bounties.push(bounty);
    store.addLedger('bounty_create_escrow', b.creator_device, 'escrow', b.reward, { bounty_id: bounty.id, target_server_id: target });
    store.save();
    return json(res, 200, { ok: true, bounty });
  }
  if (p.match(/^\/api\/bounty\/[^/]+\/accept$/) && req.method === 'POST') {
    const id = p.split('/')[3]; const b = await readBody(req);
    const bounty = store.state.bounties.find(x => x.id === id);
    if (!bounty) return json(res, 404, { ok: false, error: 'bounty not found' });
    if (bounty.status !== 'open') return json(res, 409, { ok: false, error: 'уже взято' });
    // Мод/плагин обязан передать текущий сервер исполнителя.
    // Если баунти привязан к серверу, а исполнитель не на нём — отказ.
    // Используй кнопку "Перейти на сервер из задания" (1 клик).
    if (bounty.target_server_id !== 'ANY') {
      if (!b.current_server_id) return json(res, 400, { ok: false, error: 'current_server_id обязателен для привязаного к серверу баунти. Сначала перейди на сервер задания.' });
      if (b.current_server_id !== bounty.target_server_id) {
        return json(res, 403, { ok: false, error: 'WRONG_SERVER', expected: bounty.target_server_id, got: b.current_server_id, note: 'перейди на сервер задания кнопкой "Перейти на сервер", потом возьми задание' });
      }
    }
    bounty.status = 'in_progress'; bounty.accepted_by = b.device_id;
    store.ensureWallet(b.device_id, b.nickname, clientIp(req));
    store.save();
    return json(res, 200, { ok: true, bounty });
  }
  // Прогресс: плагин шлёт событие с подписью, Ядро проверяет сервер
  if (p.match(/^\/api\/bounty\/[^/]+\/progress$/) && req.method === 'POST') {
    const id = p.split('/')[3]; const b = await readBody(req);
    const bounty = store.state.bounties.find(x => x.id === id);
    if (!bounty) return json(res, 404, { ok: false, error: 'bounty not found' });
    if (bounty.status !== 'in_progress') return json(res, 409, { ok: false, error: 'не взято' });
    if (bounty.accepted_by !== b.device_id) return json(res, 403, { ok: false, error: 'не ты взял баунти' });
    const srv = store.getServer(b.server_id);
    if (!srv) return json(res, 400, { ok: false, error: 'неизвестный сервер' });
    // Проверка подписи СЕРВЕРНЫМ КЛЮЧОМ, который Ядро хранит для этого сервера.
    // Ключ из BODY клиента НЕ принимаем никогда.
    // Replay: nonce должен быть свежим
    if (b.nonce && store.state.nonces[b.nonce] && Date.now() - store.state.nonces[b.nonce] < 60000) {
      return json(res, 409, { ok: false, error: 'replay_nonce' });
    }
    const check = sec.verifyServerSignature({ serverApiKey: srv.apiKey || '', body: { bounty_id: id, device_id: b.device_id, amount: b.amount }, nonce: b.nonce, timestamp: b.timestamp, signature: b.signature });
    if (!check.ok) return json(res, 403, { ok: false, error: 'bad_signature', reason: check.reason });
    if (b.nonce) store.state.nonces[b.nonce] = Date.now();
    // ГЛАВНАЯ ПРОВЕРКА: сервер события == сервер из квеста
    if (bounty.target_server_id !== 'ANY' && bounty.target_server_id !== b.server_id) {
      store.addLedger('bounty_wrong_server', b.device_id, 'system', 0, { bounty_id: id, expected: bounty.target_server_id, got: b.server_id });
      return json(res, 403, { ok: false, error: 'WRONG_SERVER', expected: bounty.target_server_id, got: b.server_id, note: 'квест нужно выполнять на указанном сервере' });
    }
    bounty.progress += (b.amount || 1);
    if (bounty.progress >= bounty.required) {
      bounty.status = 'completed';
      const worker = store.ensureWallet(b.device_id, b.nickname, clientIp(req));
      const fee = Math.floor(bounty.reward * 0.05); // 5% сжигается
      const payout = bounty.reward - fee;
      worker.balance += payout;
      store.state.stats.burned += fee;
      store.addLedger('bounty_payout', 'escrow', b.device_id, payout, { bounty_id: id, fee_burned: fee, server_id: b.server_id });
    } else {
      store.addLedger('bounty_progress', b.server_id, b.device_id, 0, { bounty_id: id, progress: bounty.progress, required: bounty.required });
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
    const token = crypto.randomBytes(12).toString('hex');
    store.state.transferTokens[token] = { device_id: deviceId, bounty_id: id, server_id: srv.id, expires: Date.now() + 5 * 60 * 1000 };
    store.save();
    return json(res, 200, {
      ok: true,
      server_id: srv.id, server_name: srv.name, server_address: srv.address,
      token, expires_in_sec: 300,
      // Что делает мод/плагин по кнопке "Перейти":
      bungee_command: `/server ${srv.id}`,
      direct_command: `/nexcoin join ${token}`,
      note: 'Мод по кнопке шлёт direct_command на текущий сервер, плагин проверяет токен в Ядре и делает /server или connect.',
    });
  }

  // --- Майнинг-кликер ---
  if (p === '/api/mining/click' && req.method === 'POST') {
    const b = await readBody(req);
    const w = store.ensureWallet(b.device_id, b.nickname, clientIp(req));
    const now = Date.now();
    const m = store.state.mining[b.device_id] || { clicks: 0, last_click: 0, captcha_at: 0 };
    if (now - m.last_click < 200) return json(res, 429, { ok: false, error: 'too fast, max 5/сек' });
    // Энергия: 1 клик = 1 энергия, реген 1/сек
    const regen = Math.floor((now - (m.last_click || now)) / 1000);
    w.energy = Math.min(100, w.energy + regen);
    if (w.energy < 1) return json(res, 429, { ok: false, error: 'нет энергии' });
    w.energy -= 1; m.last_click = now; m.clicks += 1;
    // Капча каждые 50 кликов
    if (m.clicks % 50 === 0) {
      m.captcha_at = now;
      store.state.mining[b.device_id] = m; store.save();
      return json(res, 200, { ok: true, captcha: true, question: 'кликни по алмазу за 3 сек', clicks: m.clicks });
    }
    w.shards += 1;
    if (w.shards >= 100) { w.shards -= 100; w.balance += 1; store.state.stats.mined += 1; store.addLedger('mining_reward', 'system', b.device_id, 1, { clicks: m.clicks }); }
    store.state.mining[b.device_id] = m; store.save();
    return json(res, 200, { ok: true, balance: w.balance, shards: w.shards, energy: w.energy, clicks: m.clicks });
  }

  // --- Эскроу для обмена вещей ---
  if (p === '/api/exchange/escrow' && req.method === 'POST') {
    const b = await readBody(req);
    if (!b.from_device || !b.to_device || !b.server_id) return json(res, 400, { ok: false, error: 'from_device, to_device, server_id обязательны' });
    const escrow = { id: uid('escrow'), from_device: b.from_device, to_device: b.to_device, server_id: b.server_id, items: b.items || [], status: 'waiting_confirm', created_at: Date.now() };
    store.state.escrows.push(escrow);
    store.addLedger('escrow_create', b.from_device, 'escrow', 0, { escrow_id: escrow.id, items: escrow.items });
    store.save();
    return json(res, 200, { ok: true, escrow });
  }

  // --- Dev-only faucet (gated by NEXCOIN_ADMIN_KEY env) ---
  if (p === '/api/dev/faucet' && req.method === 'POST') {
    const adminKey = process.env.NEXCOIN_ADMIN_KEY;
    const b = await readBody(req);
    if (!adminKey || b.admin_key !== adminKey) return json(res, 403, { ok: false, error: 'admin key required' });
    const amount = Math.min(10000, Math.max(0, Number(b.amount) || 0));
    const w = store.ensureWallet(b.device_id, b.nickname, clientIp(req));
    w.balance += amount;
    store.addLedger('dev_faucet', 'system', b.device_id, amount, { note: 'dev faucet' });
    store.save();
    return json(res, 200, { ok: true, balance: w.balance });
  }

  // --- Заказная книга: обнаружение цены ---
  // Модель: аукцион по ордерам. bid = покупатель готов заплатить до P за N NXC;
  // ask = продавец требует минимум P за N NXC. Сделка исполняется когда bestAsk <= bestBid,
  // цена сделки = цена лежащего (resting) ордера ask. Фейс 5% бурится.
  // Система единственная валюта: ledger record + implied price, без настоящих переводов денег.
  // Реальный обмен вещей — в /api/exchange/escrow.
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
    const creator = store.ensureWallet(b.device_id, b.nickname, clientIp(req));
    if (b.side === 'ask') {
      // Ask: заморозка монет (seller escrow) до исполнения
      if (creator.balance < b.amount) return json(res, 402, { ok: false, error: 'не хватает монет для ask' });
      creator.balance -= b.amount;
    }
    const order = { id: uid('ord'), side: b.side, device_id: b.device_id, price: Number(b.price), amount: Number(b.amount), filled: 0, status: 'open', created_at: Date.now() };
    store.state.orders.push(order);
    store.addLedger('order_create', b.device_id, 'escrow', b.side === 'ask' ? b.amount : 0, { order_id: order.id, side: b.side });
    store.save();
    return json(res, 200, { ok: true, order });
  }
  if (p.match(/^\/api\/order\/[^/]+\/cancel$/) && req.method === 'POST') {
    const id = p.split('/')[3]; const b = await readBody(req);
    const order = store.state.orders.find(o => o.id === id);
    if (!order) return json(res, 404, { ok: false, error: 'order not found' });
    if (order.device_id !== b.device_id) return json(res, 403, { ok: false, error: 'не твой ордер' });
    if (order.status !== 'open') return json(res, 409, { ok: false, error: 'уже исполнен/отменён' });
    order.status = 'cancelled';
    if (order.side === 'ask') {
      // Возврат невыполненного эскроу
      const seller = store.getWallet(order.device_id);
      if (seller) seller.balance += order.amount - order.filled;
      store.addLedger('order_cancel_refund', 'escrow', order.device_id, order.amount - order.filled, { order_id: order.id });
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
        const qty = Math.min(bestBid.amount - bestBid.filled, bestAsk.amount - bestAsk.filled);
        const price = bestAsk.price;
        const fee = Math.floor(qty * price * 0.05);
        const buyer = store.getWallet(bestBid.device_id);
        const seller = store.getWallet(bestAsk.device_id);
        // Покупатель: платит qty*price (в его кошельке уже нет — он получил монеты из escrow)
        // Т.к. у ask escrow seller'а — у нас не храним монеты напрямую,
        // моделируем: buyer платит qty*price (от его баланса), получает qty монет.
        // Seller: получается qty*price - fee (комиссия бурится)
        if (buyer) { buyer.balance -= qty * price; buyer.balance += qty; }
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
  // Verify hash chain integrity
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
});

server.listen(PORT, HOST, () => {
  console.log(`[nexcoin-core] listening on http://${HOST}:${PORT}`);
  console.log(`[nexcoin-core] web: http://${HOST}:${PORT}/  api: /api/servers, /api/bounty, /api/mining/click`);
});
