// NexCoin Core — хранилище: кошельки, серверы, баунти, эскроу, блокчейн-журнал (hash chain)
const fs = require('fs');
const path = require('path');
const { sha256 } = require('./security');

const DATA_FILE = process.env.NEXCOIN_DATA || path.join(__dirname, 'data.json');

function emptyState() {
  return {
    servers: [],        // {id, name, address, version, apiKey, api_key_hash, online, players}
    wallets: {},        // device_id -> {device_id, address, nickname, balance, shards, energy, lastIp, created_at, frozen_until}
    bounties: [],       // {id, creator_device, title, description, reward, target_server_id, required, progress, status, created_at, accepted_by}
    ledger: [],         // {index, hash, prev_hash, type, from, to, amount, meta, ts}
    nonces: {},         // nonce -> ts (защита от replay)
    escrows: [],        // {id, from_device, to_device, server_id, items, status, created_at}
    mining: {},         // device_id -> {clicks, last_click, captcha_at}
    transferTokens: {}, // token -> {device_id, bounty_id, server_id, expires, consumed: false}
    stats: { totalSupply: 21000000, burned: 0, mined: 0 },
    orders: [],         // {id, side: 'bid'|'ask', device_id, price, amount, filled, status, created_at}
    trades: [],         // {id, bid_order, ask_order, price, amount, ts}
  };
}

let state = emptyState();
let lastHash = 'GENESIS_NEXCOIN';

function load() {
  try {
    // опц.: зеркало в Supabase (env-гейт, без падений). Проверяется асинхронно.
    if (process.env.NEXCOIN_SUPABASE_URL && process.env.NEXCOIN_SUPABASE_KEY) {
      try {
        const mirror = require('./supabase');
        mirror.check().then(ok => console.log('[supabase-mirror]', ok ? 'включено' : 'выключено (недоступен)')).catch(() => {});
      } catch (e) { console.error('[supabase-mirror] не запустилось:', e.message); }
    }
    if (fs.existsSync(DATA_FILE)) {
      state = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
      if (!state.nonces) state.nonces = {};
      if (!state.orders) state.orders = [];
      if (!state.trades) state.trades = [];
      if (!state.transferTokens) state.transferTokens = {};
      if (!state.stats) state.stats = { totalSupply: 21000000, burned: 0, mined: 0 };
      if (!state.ledger) state.ledger = [];
      if (state.ledger.length) lastHash = state.ledger[state.ledger.length - 1].hash;
      console.log('[store] loaded', state.ledger.length, 'ledger entries');
    }
  } catch (e) { console.error('[store] load error', e.message); }
}

// Атомарная запись: tmp + rename, чтобы крах посреди записи не сломал data.json
function save() {
  try {
    const tmp = DATA_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
    fs.renameSync(tmp, DATA_FILE);
  } catch (e) { console.error('[store] save error', e.message); }
  // зеркалим в Supabase (best-effort, асинхронно)
  try { require('./supabase').schedule(state); } catch {}
}

// Блокчейн-журнал: hash = sha256(prev_hash + JSON(сделки))
function addLedger(type, from, to, amount, meta = {}) {
  const entry = {
    index: state.ledger.length,
    prev_hash: lastHash,
    type, from, to, amount, meta,
    ts: Date.now(),
  };
  entry.hash = sha256(lastHash + JSON.stringify({ type, from, to, amount, meta, ts: entry.ts }));
  lastHash = entry.hash;
  state.ledger.push(entry);
  save();
  return entry;
}

function getWallet(deviceId) { return state.wallets[deviceId] || null; }

function ensureWallet(deviceId, nickname, ip) {
  if (!state.wallets[deviceId]) {
    const { walletAddress } = require('./security');
    state.wallets[deviceId] = {
      device_id: deviceId, address: walletAddress(deviceId), nickname: nickname || 'player',
      balance: 0, shards: 0, energy: 100, lastIp: ip || '', created_at: Date.now(), frozen_until: 0,
    };
    addLedger('wallet_create', 'system', deviceId, 0, { nickname });
  }
  if (ip) state.wallets[deviceId].lastIp = ip;
  // энергия и nonces не сохраняются напрямую — save() делается на каждом вызове маршрута
  return state.wallets[deviceId];
}

function getServer(id) { return state.servers.find(s => s.id === id) || null; }

// Одноразовый токен перехода: выпуск
function issueTransferToken(deviceId, bountyId, serverId, ttlMs = 5 * 60 * 1000) {
  const token = require('crypto').randomBytes(12).toString('hex');
  state.transferTokens[token] = { device_id: deviceId, bounty_id: bountyId, server_id: serverId, expires: Date.now() + ttlMs, consumed: false };
  save();
  return token;
}

// Одноразовый токен перехода: проверка и потребление. Возвращает токен или null.
function consumeTransferToken(token, deviceId) {
  const t = state.transferTokens[token];
  if (!t || t.consumed) return null;
  if (t.expires < Date.now()) return null;
  if (t.device_id && deviceId && t.device_id !== deviceId) return null; // чужой токен
  t.consumed = true;
  save();
  return t;
}

// Очистка мёртвых токенов (раз в N минут)
function sweepTransferTokens() {
  const now = Date.now();
  let changed = false;
  for (const k of Object.keys(state.transferTokens)) {
    if (state.transferTokens[k].expires < now || state.transferTokens[k].consumed) {
      delete state.transferTokens[k]; changed = true;
    }
  }
  if (changed) save();
}

module.exports = {
  state, load, save, addLedger, getWallet, ensureWallet, getServer,
  issueTransferToken, consumeTransferToken, sweepTransferTokens,
  get lastHash() { return lastHash; },
};
