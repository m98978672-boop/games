// NexCoin Core — зеркало в Supabase (PostgREST). НИЧЕГО не падает при выключенном режиме.
//
// Включение (всё опционально, по умолчанию ВЫКЛЮЧЕНО, ядро работает на локальных JSON):
//   NEXCOIN_SUPABASE_URL — https://<project-ref>.supabase.co (или .../rest/v1)
//   NEXCOIN_SUPABASE_KEY — anon/secret key проекта (не коммитится — только env)
//
// Зачем: постоянное хранилище (после рестарта/перезапуска), общая база для пиров.
// Логика НЕ выиграет от зеркала автоматически — зеркала безопасны, несущие данные хранятся здесь.
// Если Supabase недоступен — зеркалирование пропускается, ядро продолжает работать.

const config = {
  url: (process.env.NEXCOIN_SUPABASE_URL || '').replace(/\/$/, ''),
  key: process.env.NEXCOIN_SUPABASE_KEY || '',
  enabled: false,
  healthy: false,
  failedTimes: 0,
};

// URL для запросов: если это base-URL проекта — достучаться до PostgREST (/rest/v1)
function baseUrl() {
  if (!config.url) return null;
  return /\/rest\/v1\/?$/.test(config.url) ? config.url.replace(/\/$/, '') : config.url.replace(/\/$/, '') + '/rest/v1';
}

async function check() {
  if (!config.url || !config.key) { config.enabled = false; return false; }
  try {
    const r = await fetch(baseUrl() + '/nexcoin_servers?select=id&limit=1', {
      headers: { 'apikey': config.key, 'Authorization': 'Bearer ' + config.key },
      signal: AbortSignal.timeout(8000),
    });
    config.healthy = r.ok;
    if (r.ok) { config.enabled = true; config.failedTimes = 0; }
    else console.error('[supabase-mirror] health check failed: HTTP', r.status);
    return r.ok;
  } catch (e) {
    config.healthy = false;
    config.enabled = false;
    config.failedTimes++;
    if (config.failedTimes <= 2) console.error('[supabase-mirror] health check error:', e.message);
    return false;
  }
}

function headers(extra = {}) {
  return {
    'apikey': config.key,
    'Authorization': 'Bearer ' + config.key,
    'Content-Type': 'application/json',
    'Prefer': 'return=minimal,resolution=merge-duplicates',
    ...extra,
  };
}

function toServerRow(s) {
  return {
    id: s.id, name: s.name, address: s.address, version: s.version,
    api_key_hash: s.api_key_hash, online: !!s.online, players: Number(s.players || 0),
    created_at: new Date().toISOString(),
  };
}

function toWalletRow(w) {
  return {
    device_id: w.device_id, address: w.address, nickname: w.nickname || '',
    balance: Number(w.balance || 0), shards: Number(w.shards || 0), energy: Number(w.energy || 0),
    last_ip: w.lastIp || '', frozen_until: w.frozen_until ? new Date(w.frozen_until).toISOString() : null,
    created_at: w.created_at ? new Date(w.created_at).toISOString() : new Date().toISOString(),
  };
}

function toBountyRow(b) {
  return {
    id: b.id, creator_device: b.creator_device || null, title: b.title, description: b.description || '',
    reward: Number(b.reward || 0), target_server_id: b.target_server_id || null,
    required: Number(b.required || 0), progress: Number(b.progress || 0),
    type: b.type || '', status: b.status || 'open', accepted_by: b.accepted_by || null,
    created_at: b.created_at ? new Date(b.created_at).toISOString() : new Date().toISOString(),
  };
}

function toEscrowRow(e) {
  return {
    id: e.id, from_device: e.from_device || null, to_device: e.to_device || null,
    server_id: e.server_id || null, items: e.items || [], status: e.status || 'held',
    created_at: e.created_at ? new Date(e.created_at).toISOString() : new Date().toISOString(),
  };
}

function toLedgerRow(l) {
  return {
    index: Number(l.index || 0), hash: l.hash, prev_hash: l.prev_hash || '',
    type: l.type, from_ref: l.from || null, to_ref: l.to || null,
    amount: Number(l.amount || 0), meta: l.meta || {},
    ts: l.ts ? new Date(l.ts).toISOString() : null,
  };
}

async function upsert(table, rows) {
  if (!config.enabled || !rows.length) return;
  const r = await fetch(baseUrl() + '/' + table, {
    method: 'POST',
    headers: headers({ 'Prefer': 'return=minimal,resolution=merge-duplicates,on_conflict=true' }),
    body: JSON.stringify(rows),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) {
    const t = await r.text().catch(() => '');
    throw new Error('POST ' + table + ' failed: HTTP ' + r.status + ' ' + t.slice(0, 200));
  }
}

// debounced push с защитой от спама эластичных запросов
let pending = false, queued = null, lastPush = 0;

async function push(state) {
  if (!config.enabled) return;
  try {
    const servers = (state.servers || []).map(toServerRow);
    const wallets = Object.values(state.wallets || {}).map(toWalletRow);
    const bounties = (state.bounties || []).map(toBountyRow);
    const escrows = (state.escrows || []).map(toEscrowRow);
    const ledger = (state.ledger || []).slice(-200).map(toLedgerRow); // последние 200, агрегируется индексом
    await Promise.all([
      upsert('nexcoin_servers', servers),
      upsert('nexcoin_wallets', wallets),
      upsert('nexcoin_bounties', bounties),
      upsert('nexcoin_escrows', escrows),
      upsert('nexcoin_ledger', ledger),
    ]);
  } catch (e) {
    config.failedTimes++;
    if (config.failedTimes <= 5) console.error('[supabase-mirror] push failed:', e.message);
    throw e;
  }
}

function schedule(state) {
  if (!config.enabled || pending) return;
  pending = true;
  const now = Date.now();
  const wait = Math.max(0, 2500 - (now - lastPush));
  setTimeout(() => {
    pending = false;
    lastPush = Date.now();
    push(state).catch(() => {});
  }, wait);
}

module.exports = { check, schedule, push, isEnabled: () => config.enabled, baseUrl };
