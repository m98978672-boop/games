// NexCoin Core — юнит-тесты (node --test core/test/core.test.js)
// Запускается без внешних зависимостей. Использует временные data.json.
process.env.NEXCOIN_DATA = require('path').join(__dirname, 'tmp-' + process.pid + '.json');
const os = require('os');
const fs = require('fs');
const path = require('path');
const http = require('http');

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

const sec = require('../security');
let store;

before(async () => {
  store = require('../store');
});
after(() => {
  try { fs.unlinkSync(process.env.NEXCOIN_DATA); } catch {}
  try { fs.unlinkSync(process.env.NEXCOIN_DATA + '.tmp'); } catch {}
});

function req(port, method, p, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const r = http.request({ host: '127.0.0.1', port, path: p, method, headers: { 'Content-Type': 'application/json', ...headers } }, res => {
      let txt = '';
      res.on('data', c => txt += c);
      res.on('end', () => resolve({ status: res.statusCode, json: safeParse(txt) }));
    });
    r.on('error', reject);
    if (data) r.write(data);
    r.end();
  });
}
function safeParse(t) { try { return JSON.parse(t); } catch { return {}; } }

let server, port;
before(async () => {
  const mod = require('../server');
  server = mod.server;
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  port = server.address().port;
});
after(async () => { await new Promise(r => server.close(r)); });

function httpServer() { return port; }

// ---------- security.js ----------
test('sha256 deterministisch', () => {
  assert.equal(sec.sha256('hello'), sec.sha256('hello'));
  assert.notEqual(sec.sha256('hello'), sec.sha256('world'));
});
test('hmac + verifyServerSignature: валидная подпись проходит, подделка — нет', () => {
  const key = 'demo-pro-key';
  const body = { bounty_id: 'b1', device_id: 'dev_x', amount: 1 };
  const nonce = 'abc123';
  const ts = Math.floor(Date.now() / 1000);
  const expected = sec.hmac(key, JSON.stringify(body) + nonce + ts);
  const okCheck = sec.verifyServerSignature({ serverApiKey: key, body, nonce, timestamp: ts, signature: expected });
  assert.equal(okCheck.ok, true);
  const bad = sec.verifyServerSignature({ serverApiKey: key, body, nonce, timestamp: ts, signature: 'deadbeef' });
  assert.equal(bad.ok, false);
});
test('verifyServerSignature отклоняет протухший timestamp', () => {
  const key = 'k';
  const old = Math.floor(Date.now() / 1000) - 120;
  const body = { bounty_id: 'b1', device_id: 'd', amount: 1 };
  const sig = sec.hmac(key, JSON.stringify(body) + 'n' + old);
  const check = sec.verifyServerSignature({ serverApiKey: key, body, nonce: 'n', timestamp: old, signature: sig });
  assert.equal(check.ok, false);
  assert.equal(check.reason, 'timestamp_expired');
});
test('deviceFingerprint стабилен', () => {
  const a = sec.deviceFingerprint({ hwid: 'abc', nickname: 'p' });
  const b = sec.deviceFingerprint({ hwid: 'abc', nickname: 'p' });
  assert.equal(a, b);
  assert.match(a, /^dev_/);
});
test('walletAddress стабильна и короткая', () => {
  const w = sec.walletAddress('dev_x');
  assert.match(w, /^NXC-[0-9A-F]{8}-[0-9A-F]{4}$/);
});

// ---------- store.js ----------
test('transfer token: одноразовый и одно-использующий', () => {
  store.state.transferTokens = {};
  const t = store.issueTransferToken('dev_a', 'bounty_1', 'srv_pro', 60000);
  assert.ok(t);
  const consumed = store.consumeTransferToken(t, 'dev_a');
  assert.equal(consumed.server_id, 'srv_pro');
  // повторное использование — отказ
  assert.equal(store.consumeTransferToken(t, 'dev_a'), null);
});
test('transfer token: чужая device_id не подтверждает', () => {
  store.state.transferTokens = {};
  const t = store.issueTransferToken('dev_owner', 'bounty_1', 'srv_pro', 60000);
  assert.equal(store.consumeTransferToken(t, 'dev_other'), null);
});

// ---------- API end-to-end ----------
test('faucet: 403 без ключа, 200 с правым', async () => {
  const p = httpServer();
  const bad = await req(p, 'POST', '/api/dev/faucet', { device_id: 'dev_test', amount: 100 });
  assert.equal(bad.status, 403);
  process.env.NEXCOIN_ADMIN_KEY = 'test-admin';
  const ok = await req(p, 'POST', '/api/dev/faucet', { device_id: 'dev_test', nickname: 'T', amount: 100, admin_key: 'test-admin' });
  assert.equal(ok.status, 200);
  assert.equal(ok.json.balance, 100);
});
test('серверы: GET список без apiKey, register возвращает ключ', async () => {
  const p = httpServer();
  const list = await req(p, 'GET', '/api/servers');
  assert.equal(list.status, 200);
  assert.ok(list.json.servers.length >= 3);
  assert.ok(!list.json.servers[0].apiKey, 'apiKey не должен уходить в API');
  const reg = await req(p, 'POST', '/api/servers/register', { name: 'TEST', address: 't.example.ru:25565', version: '1.21' });
  assert.equal(reg.status, 200);
  assert.ok(reg.json.api_key);
});
test('баунти: создание с привязкой к серверу, accept с WRONG_SERVER, прогресс, выплата', async () => {
  const p = httpServer();
  // Дай монеты
  await req(p, 'POST', '/api/dev/faucet', { device_id: 'dev_boss', nickname: 'Boss', amount: 100, admin_key: process.env.NEXCOIN_ADMIN_KEY });
  const created = await req(p, 'POST', '/api/bounty', { creator_device: 'dev_boss', nickname: 'Boss', title: 'Тест', reward: 25, required: 2, target_server_id: 'srv_pro' });
  assert.equal(created.status, 200);
  const bountyId = created.json.bounty.id;
  // Wrong server accept
  const acceptBad = await req(p, 'POST', `/api/bounty/${bountyId}/accept`, { device_id: 'dev_w', nickname: 'W', current_server_id: 'srv_lite' });
  assert.equal(acceptBad.status, 403);
  assert.equal(acceptBad.json.error, 'WRONG_SERVER');
  // Correct accept
  const accept = await req(p, 'POST', `/api/bounty/${bountyId}/accept`, { device_id: 'dev_w', nickname: 'W', current_server_id: 'srv_pro' });
  assert.equal(accept.status, 200);
  // Прогресс подписанным сервером
  const srv = store.getServer('srv_pro');
  const ts = Math.floor(Date.now() / 1000);
  const nonce = 'nonce-1';
  const body = { bounty_id: bountyId, device_id: 'dev_w', amount: 1 };
  const sig = sec.hmac(srv.apiKey, JSON.stringify(body) + nonce + ts);
  const prog = await req(p, 'POST', `/api/bounty/${bountyId}/progress`, { server_id: 'srv_pro', device_id: 'dev_w', amount: 1, nonce, timestamp: ts, signature: sig });
  assert.equal(prog.status, 200);
  assert.equal(prog.json.bounty.progress, 1);
  const nonce2 = 'nonce-2';
  const sig2 = sec.hmac(srv.apiKey, JSON.stringify({ bounty_id: bountyId, device_id: 'dev_w', amount: 1 }) + nonce2 + ts);
  const done = await req(p, 'POST', `/api/bounty/${bountyId}/progress`, { server_id: 'srv_pro', device_id: 'dev_w', amount: 1, nonce: nonce2, timestamp: ts, signature: sig2 });
  assert.equal(done.status, 200);
  assert.equal(done.json.bounty.status, 'completed');
  // executor баланс: 0 + 24 (25 - 1 burn fee 5% = 1.25 -> 1)
  const w = await req(p, 'GET', '/api/wallets/dev_w');
  assert.equal(w.json.wallet.balance, 24);
});
test('ledger/verify + ledger: цепная целостность', async () => {
  const p = httpServer();
  const v = await req(p, 'GET', '/api/ledger/verify');
  assert.equal(v.status, 200);
  assert.equal(v.json.chain_ok, true);
});
test('transfer: токен одноразовый и проверяется', async () => {
  const p = httpServer();
  const b = await req(p, 'GET', '/api/bounty/does-not-exist/transfer?device_id=x');
  assert.equal(b.status, 404);
  // создадим баунти с привязкой к серверу
  await req(p, 'POST', '/api/dev/faucet', { device_id: 'dev_boss2', nickname: 'B2', amount: 100, admin_key: process.env.NEXCOIN_ADMIN_KEY });
  const created = await req(p, 'POST', '/api/bounty', { creator_device: 'dev_boss2', nickname: 'B2', title: 'T', reward: 10, required: 1, target_server_id: 'srv_pro' });
  const bountyId = created.json.bounty.id;
  const tr = await req(p, 'GET', `/api/bounty/${bountyId}/transfer?device_id=dev_w2`);
  assert.equal(tr.status, 200);
  assert.ok(tr.json.token);
  const verify = await req(p, 'GET', `/api/transfer/verify?token=${tr.json.token}&device_id=dev_w2`);
  assert.equal(verify.status, 200);
  assert.equal(verify.json.server_id, 'srv_pro');
  // Повторный verify — отказ
  const re = await req(p, 'GET', `/api/transfer/verify?token=${tr.json.token}&device_id=dev_w2`);
  assert.equal(re.status, 403);
});
test('ордерный матч: bid + ask исполняются, деньги двигаются корректно', async () => {
  const p = httpServer();
  await req(p, 'POST', '/api/dev/faucet', { device_id: 'dev_buyer', amount: 1000, admin_key: process.env.NEXCOIN_ADMIN_KEY });
  await req(p, 'POST', '/api/dev/faucet', { device_id: 'dev_seller', amount: 100, admin_key: process.env.NEXCOIN_ADMIN_KEY });
  const bid = await req(p, 'POST', '/api/order', { device_id: 'dev_buyer', side: 'bid', price: 10, amount: 10 });
  assert.equal(bid.status, 200);
  const ask = await req(p, 'POST', '/api/order', { device_id: 'dev_seller', side: 'ask', price: 9, amount: 10 });
  assert.equal(ask.status, 200);
  // Покупатель заморозил 100 (10 * 10), продавец 10 монет
  const match = await req(p, 'POST', '/api/match');
  assert.equal(match.status, 200);
  assert.ok(match.json.trade, 'сделка должна исполниться');
  const buyer = (await req(p, 'GET', '/api/wallets/dev_buyer')).json.wallet;
  const seller = (await req(p, 'GET', '/api/wallets/dev_seller')).json.wallet;
  // Покупатель: 1000 - 100 + 10 (монеты) = 910
  assert.equal(buyer.balance, 910);
  // Продавец: 100 - 10 (эскроу) + (10*9 - fee 4) = 100
  assert.equal(seller.balance, 100 - 10 + 86);
  // Цена эмитируется из сделок
  const price = await req(p, 'GET', '/api/price');
  assert.equal(price.status, 200);
  assert.equal(price.json.source, 'trade_ema');
});
