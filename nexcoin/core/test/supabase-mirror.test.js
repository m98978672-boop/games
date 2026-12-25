// Тест зеркала Supabase — против локального HTTP-фейка (без реальных ключей).
const test = require('node:test');
const assert = require('node:assert');
const http = require('http');
const path = require('path');
const fs = require('fs');
const os = require('os');

function startFake() {
  const rows = { servers: [], wallets: [], bounties: [], escrows: [], ledger: [] };
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (req.method === 'POST' && u.pathname === '/rest/v1/nexcoin_ledger') {
      let b = ''; req.on('data', c => b += c); req.on('end', () => {
        const arr = JSON.parse(b || '[]');
        rows.ledger.push(...arr);
        res.writeHead(201, { 'content-type': 'application/json' });
        res.end('[]');
      });
      return;
    }
    if (req.method === 'POST') {
      let b = ''; req.on('data', c => b += c); req.on('end', () => {
        const table = u.pathname.replace('/rest/v1/', '');
        rows[table.replace('nexcoin_', '')] = JSON.parse(b || '[]');
        res.writeHead(201, { 'content-type': 'application/json' });
        res.end('[]');
      });
      return;
    }
    if (req.method === 'GET') { // health check
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end('[]');
      return;
    }
    res.writeHead(404); res.end();
  });
  return new Promise(resolve => {
    server.listen(0, '127.0.0.1', () => resolve({ server, rows, port: server.address().port }));
  });
}

test('mirror pushes all entities to PostgREST (fake)', async () => {
  const { server, rows, port } = await startFake();
  try {
    const mirror = require('../supabase');
    process.env.NEXCOIN_SUPABASE_URL = `http://127.0.0.1:${port}/rest/v1`;
    process.env.NEXCOIN_SUPABASE_KEY = 'fake-key';
    // fresh require: env read at module load, so re-require must reset
    const freshMirror = require('module')._pathCache;
    // delete cached module to re-read env
    delete require.cache[require.resolve('../supabase')];
    const m = require('../supabase');
    const ok = await m.check();
    assert.equal(ok, true);

    const state = {
      servers: [{ id: 'srv_test', name: 'T', address: 'a:1', version: '1.21', api_key_hash: 'h', online: true, players: 3 }],
      wallets: { dev_x: { device_id: 'dev_x', address: '0xabc', nickname: 'T', balance: 5, shards: 2, energy: 100, lastIp: '1.2.3.4', created_at: Date.now(), frozen_until: 0 } },
      bounties: [{ id: 'b_1', creator_device: 'dev_x', title: 't', description: 'd', reward: 10, target_server_id: 'ANY', required: 5, progress: 2, status: 'open', created_at: Date.now() }],
      escrows: [{ id: 'e_1', from_device: 'dev_x', to_device: 'dev_y', server_id: 'ANY', items: ['gold'], status: 'held', created_at: Date.now() }],
      ledger: [{ index: 0, hash: 'abc', prev_hash: 'GENESIS', type: 'wallet_create', from: 'system', to: 'dev_x', amount: 0, meta: {}, ts: Date.now() }],
    };
    await m.push(state);
    await new Promise(r => setTimeout(r, 50));

    assert.equal(rows.servers.length, 1); assert.equal(rows.servers[0].id, 'srv_test');
    assert.equal(rows.wallets.length, 1); assert.equal(rows.wallets[0].device_id, 'dev_x');
    assert.equal(rows.bounties.length, 1); assert.equal(rows.bounties[0].id, 'b_1');
    assert.equal(rows.escrows.length, 1); assert.equal(rows.escrows[0].id, 'e_1');
    assert.equal(rows.ledger.length, 1); assert.equal(rows.ledger[0].hash, 'abc');
  } finally {
    server.close();
    delete require.cache[require.resolve('../supabase')];
    delete process.env.NEXCOIN_SUPABASE_URL; delete process.env.NEXCOIN_SUPABASE_KEY;
  }
});
