import { SUPABASE_PUBLIC_CONFIG } from './ratmes/src/engine/cloud-hub.mjs';

const $ = (selector) => document.querySelector(selector);
const peerKey = 'ratmes-games-peer-id-v1';
const nameKey = 'miniforge:player-name';
const friendsKey = 'miniforge:friends';
const visibleKey = 'miniforge:share-presence';
const COLORS = ['avatar-purple', 'avatar-blue', 'avatar-orange', 'avatar-green'];
let peers = [];
let requestInFlight = false;
let failed = false;

function read(key, fallback = '') { try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; } }
function write(key, value) { try { localStorage.setItem(key, value); } catch {} }
function peerId() {
  let id = read(peerKey);
  if (!id) {
    const bytes = new Uint8Array(6);
    crypto.getRandomValues(bytes);
    id = `u-${Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('')}`;
    write(peerKey, id);
  }
  return id;
}
function currentName() {
  const telegram = window.Telegram?.WebApp?.initDataUnsafe?.user;
  const stored = read(nameKey) || read('ratmes-cloud-display-name');
  return String(stored || telegram?.username || telegram?.first_name || `Игрок-${peerId().slice(-4)}`).trim().slice(0, 32);
}
function friends() { try { const value = JSON.parse(read(friendsKey, '[]')); return Array.isArray(value) ? value.filter(x => x && typeof x.id === 'string') : []; } catch { return []; } }
function safe(value) { return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function isSharing() { return read(visibleKey, 'false') === 'true'; }
const headers = { apikey: SUPABASE_PUBLIC_CONFIG.publishableKey, Authorization: `Bearer ${SUPABASE_PUBLIC_CONFIG.publishableKey}`, 'Content-Type': 'application/json' };

async function updatePresence(status = 'online') {
  if (!isSharing() && status !== 'offline') return;
  const url = `${SUPABASE_PUBLIC_CONFIG.restUrl}/${SUPABASE_PUBLIC_CONFIG.tables.presence}?on_conflict=peer_id`;
  await fetch(url, { method: 'POST', headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ peer_id: peerId(), display_name: currentName(), bio: '', room_id: 'games-lobby', country: 'ZZ', status, last_seen: new Date().toISOString() }), keepalive: status === 'offline' }).catch(() => {});
}
async function fetchPeers() {
  if (requestInFlight) return;
  requestInFlight = true;
  try {
    const url = new URL(`${SUPABASE_PUBLIC_CONFIG.restUrl}/${SUPABASE_PUBLIC_CONFIG.tables.presence}`);
    url.search = new URLSearchParams({ select: 'peer_id,display_name,room_id,status,last_seen', room_id: 'eq.games-lobby', order: 'last_seen.desc', limit: '80' }).toString();
    const response = await fetch(url, { headers: { apikey: SUPABASE_PUBLIC_CONFIG.publishableKey, Authorization: `Bearer ${SUPABASE_PUBLIC_CONFIG.publishableKey}` }, cache: 'no-store' });
    if (!response.ok) throw new Error(`presence ${response.status}`);
    const result = await response.json();
    const activeAfter = Date.now() - 120_000;
    peers = (Array.isArray(result) ? result : []).filter(p => p.peer_id && new Date(p.last_seen).getTime() > activeAfter);
    failed = false;
  } catch { failed = true; }
  finally { requestInFlight = false; render(); }
}
function render() {
  const track = $('#friendsTrack');
  if (!track) return;
  const self = peerId();
  const online = peers.filter(p => p.peer_id !== self && p.status !== 'offline');
  $('#onlineCount').textContent = String(online.length);
  const status = $('#presenceStatus');
  if (status) status.textContent = failed ? 'Не удалось подключиться к списку сообщества.' : online.length ? 'Участники сообщества RatMes' : 'Сейчас другие игроки не в сети';
  const saved = friends();
  const byId = new Map(online.map(p => [p.peer_id, p]));
  const contacts = saved.map(f => ({ ...f, online: byId.get(f.id) || null }));
  const shown = new Set(saved.map(f => f.id));
  const cards = contacts.map((f, i) => personCard(f.online || f, i, true));
  online.filter(p => !shown.has(p.peer_id)).forEach((p, i) => cards.push(personCard(p, i + saved.length, false)));
  if (cards.length === 0) {
    const text = failed ? 'Проверь подключение и обнови страницу.' : 'Как только игроки сообщества войдут в MiniForge или RatMes, они появятся здесь.';
    cards.push(`<div class="friend-empty"><span>◎</span><b>${failed ? 'Список игроков временно недоступен' : 'Пока никого нет онлайн'}</b><small>${safe(text)}</small></div>`);
  }
  cards.push('<button class="friend-tile invite-tile" type="button" data-action="share"><span class="invite-avatar">+</span><strong>Пригласить друга</strong><small>Поделиться MiniForge</small></button>');
  track.innerHTML = cards.join('');
}
function personCard(person, index, isFriend) {
  const online = !!(person.online || (person.status !== 'offline' && person.last_seen && Date.now() - new Date(person.last_seen).getTime() < 120_000));
  const name = person.display_name || person.name || 'Игрок';
  const id = person.peer_id || person.id;
  const className = COLORS[index % COLORS.length];
  const initial = [...name][0]?.toLocaleUpperCase('ru') || 'И';
  const statusText = online ? 'В сети' : 'Не в сети';
  const action = isFriend
    ? `<a class="friend-join" href="ratmes/index.html?dm=${encodeURIComponent(id)}" target="_blank" rel="noopener">Написать</a><button class="friend-remove" type="button" data-remove-friend="${safe(id)}" aria-label="Удалить из друзей">×</button>`
    : `<button class="friend-join" type="button" data-add-friend="${safe(id)}" data-name="${safe(name)}">Добавить</button>`;
  return `<article class="friend-tile"><div class="friend-avatar ${className}">${safe(initial)}<span class="presence ${online ? '' : 'offline'}"></span></div><strong>${safe(name)}</strong><small><i class="presence-dot ${online ? '' : 'offline'}"></i> ${statusText}</small><div class="friend-actions">${action}</div></article>`;
}
function updateHeader() {
  const name = currentName();
  const nameEl = $('#userName'), avatar = $('#userAvatar');
  if (nameEl) nameEl.textContent = name;
  if (avatar) avatar.textContent = [...name][0]?.toLocaleUpperCase('ru') || 'И';
  const input = $('#playerDisplayName'); if (input) input.value = name;
  const toggle = $('#sharePresenceToggle'); if (toggle) toggle.checked = isSharing();
}
$('#friendsTrack')?.addEventListener('click', event => {
  const add = event.target.closest('[data-add-friend]');
  if (add) {
    const id = add.dataset.addFriend;
    const list = friends();
    if (!list.some(f => f.id === id)) list.push({ id, name: add.dataset.name || 'Игрок' });
    write(friendsKey, JSON.stringify(list)); render(); return;
  }
  const remove = event.target.closest('[data-remove-friend]');
  if (remove) { write(friendsKey, JSON.stringify(friends().filter(f => f.id !== remove.dataset.removeFriend))); render(); }
});
$('#playerDisplayName')?.addEventListener('change', event => {
  const name = event.target.value.trim().slice(0, 32) || `Игрок-${peerId().slice(-4)}`;
  write(nameKey, name); write('ratmes-cloud-display-name', name); updateHeader(); updatePresence();
});
$('#sharePresenceToggle')?.addEventListener('change', async event => {
  write(visibleKey, String(event.target.checked));
  if (event.target.checked) await updatePresence(); else await updatePresence('offline');
});
window.addEventListener('storage', event => { if ([nameKey, visibleKey, friendsKey].includes(event.key)) { updateHeader(); if (event.key === visibleKey || event.key === nameKey) updatePresence(); fetchPeers(); } });
window.addEventListener('pagehide', () => { if (isSharing()) updatePresence('offline'); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { updatePresence(); fetchPeers(); } });
updateHeader();
fetchPeers();
setInterval(() => { updatePresence(); fetchPeers(); }, 35_000);
