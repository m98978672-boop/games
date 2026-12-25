// NexCoin Web — демо-интерфейс к Ядру
const API = ''; // тот же хост, Ядро отдаёт и сайт и API
// device_id — автоматически (браузер). Если нет — генерируем новый при первом визите.
let deviceId = localStorage.getItem('nexcoin_device');
if (!deviceId) {
  deviceId = 'dev_web_' + Math.random().toString(36).slice(2, 12);
  localStorage.setItem('nexcoin_device', deviceId);
}
let nickname = localStorage.getItem('nexcoin_nick') || 'Player';

async function api(path, opts = {}) {
  const r = await fetch(API + path, { headers: { 'Content-Type': 'application/json' }, ...opts });
  return r.json();
}
function $(s) { return document.querySelector(s); }

document.querySelectorAll('nav button').forEach(b => b.onclick = () => {
  document.querySelectorAll('nav button').forEach(x => x.classList.remove('active'));
  b.classList.add('active');
  ['mod','servers','bounty','mining','wallet','price','ledger'].forEach(t => $('#tab-' + t).hidden = t !== b.dataset.tab);
  if (b.dataset.tab === 'ledger') loadLedger();
  if (b.dataset.tab === 'bounty') loadBounties();
  if (b.dataset.tab === 'price') loadPrice();
});

async function loadStats() {
  const s = await api('/api/stats');
  $('#stats').textContent = `В обороте: ${s.stats.totalSupply - s.stats.burned} / ${s.stats.totalSupply} NXC • Сожжено: ${s.stats.burned} • Добыто: ${s.stats.mined} • Серверов: ${s.servers} • Кошельков: ${s.wallets} • Хэш: ${s.last_hash.slice(0,16)}…`;
}
async function loadServers() {
  const s = await api('/api/servers');
  serversCache = s.servers;
  $('#servers').innerHTML = s.servers.map(x => `<div class="card">
    <b>${x.name}</b> <span>${x.online ? '🟢' : '🔴'} ${x.players} игроков</span>
    <br><code>${x.address}</code> • ${x.version} • <code>${x.id}</code>
    <div class="srv-actions">
      <button class="join-btn" onclick="openServer('${x.address}')">🎮 Открыть сервер</button>
      <button class="copy-btn" onclick="copyAddress('${x.address.replace(/'/g, "\'")}')">📋 Скопировать адрес</button>
    </div>
  </div>`).join('') || 'Нет серверов';
  $('#bountyServer').innerHTML = `<option value="ANY">Любой сервер</option>` + s.servers.map(x => `<option value="${x.id}">${x.name}</option>`).join('');
}
$('#addServer').onsubmit = async e => {
  e.preventDefault();
  const f = new FormData(e.target);
  const r = await api('/api/servers/register', { method: 'POST', body: JSON.stringify({ name: f.get('name'), address: f.get('address'), version: f.get('version') }) });
  $('#serverKey').textContent = JSON.stringify(r, null, 2);
  loadServers(); loadStats();
};

async function loadBounties() {
  const s = await api('/api/bounty');
  $('#bounties').innerHTML = s.bounties.map(b => {
    const srv = b.target_server_id === 'ANY' ? 'Любой сервер' : b.target_server_id;
    return `<div class="card">
      <b>${b.title}</b> — ${b.reward} NXC • ${b.progress}/${b.required} • ${b.status}<br>
      ${b.description}<br>
      Сервер: <code>${srv}</code>
      ${b.target_server_id !== 'ANY' ? `<br><button onclick="goToServer('${b.id}')">➡️ Перейти на сервер из задания</button> <span id="tr_${b.id}"></span>` : ''}
      ${b.status === 'open' ? `<select id="srv_${b.id}">${b.target_server_id !== 'ANY' ? `<option value="${b.target_server_id}">Перейти на ${b.target_server_id} и взять</option>` : `<option value="">Любой сервер</option>`}${serversCache.filter(x => x.id !== b.target_server_id).map(x => `<option value="${x.id}">${x.name}</option>`).join('')}</select><button onclick="acceptBounty('${b.id}')">Взять</button>` : ''}
    </div>`;
  }).join('') || 'Баунти пока нет';
}
let serversCache = [];
async function acceptBounty(id) {
  const select = document.getElementById('srv_' + id);
  const current = select ? select.value : null;
  const r = await api(`/api/bounty/${id}/accept`, { method: 'POST', body: JSON.stringify({ device_id: deviceId, nickname, current_server_id: current }) });
  alert(JSON.stringify(r, null, 2)); loadBounties();
}
async function goToServer(id) {
  const r = await api(`/api/bounty/${id}/transfer?device_id=${encodeURIComponent(deviceId)}`);
  const el = document.getElementById('tr_' + id);
  if (r.ok) el.textContent = `Команда для мода: ${r.direct_command} (сервер ${r.server_name}, ${r.server_address}, токен живёт ${r.expires_in_sec}с)`;
  else el.textContent = r.error;
  console.log(r);
}
window.goToServer = goToServer; window.acceptBounty = acceptBounty;

$('#createBounty').onsubmit = async e => {
  e.preventDefault();
  const f = new FormData(e.target);
  const r = await api('/api/bounty', { method: 'POST', body: JSON.stringify({
    creator_device: deviceId, nickname, title: f.get('title'), description: f.get('description'),
    reward: Number(f.get('reward')), required: Number(f.get('required')), target_server_id: f.get('target_server_id'), type: 'kill',
  }) });
  alert(JSON.stringify(r, null, 2)); loadBounties(); loadStats();
};

$('#mineBtn').onclick = async () => {
  const r = await api('/api/mining/click', { method: 'POST', body: JSON.stringify({ device_id: deviceId, nickname }) });
  $('#mineInfo').textContent = JSON.stringify(r, null, 2);
  loadStats();
};

$('#walletForm').onsubmit = async e => {
  e.preventDefault();
  const f = new FormData(e.target);
  const typed = (f.get('device_id') || '').toString().trim();
  deviceId = typed || deviceId;
  nickname = f.get('nickname') || nickname;
  refreshDeviceIdEcho();
  localStorage.setItem('nexcoin_device', deviceId);
  localStorage.setItem('nexcoin_nick', nickname);
  const r = await api('/api/wallets', { method: 'POST', body: JSON.stringify({ device_id: deviceId, nickname }) });
  $('#walletInfo').textContent = JSON.stringify(r, null, 2);
};

async function loadLedger() {
  const s = await api('/api/ledger?limit=30');
  $('#ledger').innerHTML = s.ledger.map(e => `<div class="card"><code>#${e.index} ${e.hash.slice(0,12)}…</code> ${e.type} ${e.from} → ${e.to} ${e.amount} NXC<br><small>${JSON.stringify(e.meta)}</small></div>`).join('');
}

async function loadPrice() {
  const r = await api('/api/price');
  $('#priceCard').innerHTML = `<h3>${r.price} NXC</h3><p>best bid: ${r.best_bid ?? '—'} • best ask: ${r.best_ask ?? '—'} • <small>${r.source}, trades: ${r.trades}</small></p>`;
  loadOrders();
}
async function loadOrders() {
  const r = await api('/api/orders');
  const open = r.orders || [];
  $('#orderInfo').textContent = open.length ? open.map(o => `${o.side.toUpperCase()} ${o.amount - o.filled} left @ ${o.price} ${o.device_id === deviceId ? '(твой)' : o.device_id}`).join('\n') : 'Активных ордеров нет';
}
$('#orderForm').onsubmit = async e => {
  e.preventDefault();
  const f = new FormData(e.target);
  const r = await api('/api/order', { method: 'POST', body: JSON.stringify({ device_id: deviceId, nickname, side: f.get('side'), price: Number(f.get('price')), amount: Number(f.get('amount')) }) });
  $('#orderInfo').textContent = JSON.stringify(r, null, 2);
  loadPrice(); loadStats();
};
$('#matchBtn').onclick = async () => {
  const r = await api('/api/match', { method: 'POST' });
  $('#orderInfo').textContent = JSON.stringify(r, null, 2);
  loadPrice(); loadStats();
};

function refreshDeviceIdEcho() { const el = $('#deviceIdEcho'); if (el) el.textContent = deviceId; }
(async () => { function openServer(address) {
  // Пробуем сразу открыть сервер через URL-схему мини-игры; иначе — копируем адрес.
  const addr = String(address).trim();
  const tryUrl = `minecraft://servers/${addr}`;
  const a = document.createElement('a');
  a.href = tryUrl;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  // пока что если ничего не произошло через ~1с — показывает подсказку
  setTimeout(() => {
    const el = document.getElementById('openHint');
    if (el) el.textContent = 'Если лаунчер не открыл сервер, нажми «📋 Скопировать адрес» и вставь адрес в меню мультиплеера.';
  }, 1500);
}
function copyAddress(addr) {
  const a = String(addr).trim();
  navigator.clipboard?.writeText(a).then(() => {
    const el = document.getElementById('openHint');
    if (!el) return;
    el.textContent = 'Адрес скопирован: ' + a;
  });
}
window.openServer = openServer; window.copyAddress = copyAddress;
refreshDeviceIdEcho(); await loadServers(); loadStats(); loadBounties(); })();
