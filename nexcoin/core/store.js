// NexCoin Core — хранилище: кошельки, серверы, баунти, эскроу, блокчейн-журнал (hash chain)
const fs = require('fs');
const path = require('path');
const { sha256 } = require('./security');

const DATA_FILE = path.join(__dirname, 'data.json');

function emptyState() {
  return {
    servers: [],        // {id, name, address, version, apiKey, api_key_hash, online, players}
    // apiKey — runtime-only (never exposed via GET). api_key_hash — for display.
    wallets: {},        // device_id -> {device_id, address, nickname, balance, shards, energy, lastIp, created_at, frozen_until}
    bounties: [],       // {id, creator_device, title, description, reward, target_server_id, required, progress, status, created_at, accepted_by}
    ledger: [],         // {index, hash, prev_hash, type, from, to, amount, meta, ts}
    nonces: {},         // nonce -> ts (защита от replay)
    escrows: [],        // {id, from_device, to_device, server_id, items, status, created_at}
    mining: {},         // device_id -> {clicks, last_click, captcha_at}
    transferTokens: {}, // token -> {device_id, bounty_id, server_id, expires}
    stats: { totalSupply: 21000000, burned: 0, mined: 0 },
    orders: [],          // {id, side: 'bid'|'ask', device_id, price, amount, filled, status, created_at}
    trades: [],         // {id, bid_order, ask_order, price, amount, ts}
  };
}

let state = emptyState();
let lastHash = 'GENESIS_NEXCOIN';

function load() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      state = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
      if (state.ledger && state.ledger.length) lastHash = state.ledger[state.ledger.length - 1].hash;
      console.log('[store] loaded', state.ledger.length, 'ledger entries');
    }
  } catch (e) { console.error('[store] load error', e.message); }
}
function save() {
  try { fs.writeFileSync(DATA_FILE, JSON.stringify(state, null, 2)); } catch (e) { console.error('[store] save error', e.message); }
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
  save();
  return state.wallets[deviceId];
}

function getServer(id) { return state.servers.find(s => s.id === id) || null; }

module.exports = { state, load, save, addLedger, getWallet, ensureWallet, getServer, get lastHash() { return lastHash; } };
