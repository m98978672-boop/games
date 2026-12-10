'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { TextEncoder } = require('node:util');
const S = require('../shared/game.js');
const WorldTransfer = require('../shared/world-transfer.js');

const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'room.js'), 'utf8');
const clock = { now: 0, nextId: 1, timers: new Map() };
function fakeSetInterval(fn, interval) {
  const id = clock.nextId++;
  clock.timers.set(id, { fn, interval: Math.max(1, interval), at: clock.now + Math.max(1, interval) });
  return id;
}
function fakeClearInterval(id) { clock.timers.delete(id); }
function runNext(until) {
  let found = null;
  for (const [id, timer] of clock.timers) {
    if (timer.at > until) continue;
    if (!found || timer.at < found.timer.at || (timer.at === found.timer.at && id < found.id)) found = { id, timer };
  }
  if (!found) { clock.now = until; return false; }
  clock.now = found.timer.at;
  found.timer.at += found.timer.interval;
  found.timer.fn();
  return true;
}
async function pumpUntil(predicate, timeoutMs, label) {
  const end = clock.now + timeoutMs;
  while (!predicate()) {
    if (!runNext(end)) break;
    if (predicate()) return;
    await Promise.resolve();
  }
  assert.ok(predicate(), `Timed out waiting for ${label}`);
}
async function pumpFor(durationMs) {
  const end = clock.now + durationMs;
  while (runNext(end)) await Promise.resolve();
}

function makeRoomBus() {
  const records = new Map();
  const livePeers = (self) => [...records.values()].filter((r) => !r.gone).map((r) => ({
    peer: r.peer,
    sameTab: r === self,
    presence: r.presence,
    updatedAt: r.updatedAt,
    name: r.presence.n || '',
  }));
  const notify = () => {
    for (const r of records.values()) if (!r.gone && r.onPeers) r.onPeers({ peers: livePeers(r) });
  };
  return {
    connect(peer) {
      const record = { peer, presence: {}, updatedAt: Date.now(), onPeers: null, onClose: null, gone: false };
      records.set(peer, record);
      return {
        interp: 170,
        minInterp: 110,
        peers: () => livePeers(record),
        presence(patch) {
          if (record.gone) return Promise.reject(new Error('room already left'));
          const nextPresence = { ...record.presence, ...patch };
          if (new TextEncoder().encode(JSON.stringify(nextPresence)).length > 4096) return Promise.reject(new Error('presence exceeded the 4 KiB room limit'));
          record.presence = nextPresence;
          record.updatedAt = Date.now();
          notify();
          return Promise.resolve();
        },
        onPeers(onPeers, onClose) {
          record.onPeers = onPeers;
          record.onClose = onClose;
          onPeers({ peers: livePeers(record) });
        },
        leave() {
          if (record.gone) return;
          record.gone = true;
          if (record.onClose) record.onClose();
          notify();
        },
      };
    },
  };
}

function makeClient(bus, peer, name) {
  const endpoint = bus.connect(peer);
  const elements = new Map();
  const element = (id) => {
    if (!elements.has(id)) elements.set(id, { value: '', textContent: '', hidden: false, addEventListener() {}, style: {}, dataset: {} });
    return elements.get(id);
  };
  element('name').value = name;
  const document = { hidden: false, getElementById: element, addEventListener() {} };
  const sandbox = {
    console: { warn() {}, error: console.error },
    document,
    location: { search: '?debug' },
    performance: { now: () => clock.now },
    setInterval: fakeSetInterval,
    clearInterval: fakeClearInterval,
    TextEncoder,
    S,
    WorldTransfer,
  };
  sandbox.window = sandbox;
  sandbox.claude = { use: () => Promise.resolve(endpoint) };
  vm.createContext(sandbox);
  vm.runInContext(source, sandbox, { filename: 'public/room.js' });
  return Promise.resolve(sandbox.CC_TRANSPORT_READY).then(() => {
    const messages = [];
    const closed = [];
    const net = sandbox.CC_TRANSPORT({ name, color: S.PLAYER_COLORS[0], onMsg: (m) => messages.push(m), onClose: (why) => closed.push(why) });
    return { peer, name, endpoint, context: sandbox, net, messages, closed };
  });
}
function latestWorld(client) { return client.messages.filter((m) => m.t === 'w').at(-1); }
function latestRoster(client) { return client.messages.filter((m) => m.t === 'r').at(-1); }

(async () => {
  const bus = makeRoomBus();
  let clients = [];
  try {
    clients = await Promise.all([
      makeClient(bus, 'peer-a', 'Host A'),
      makeClient(bus, 'peer-b', 'Player B'),
      makeClient(bus, 'peer-c', 'Player C'),
    ]);
    const [a, b, c] = clients;

    await pumpUntil(() => latestWorld(a) && latestWorld(b) && latestWorld(c), 6500, 'initial room host and snapshots');
    assert.deepEqual([a, b, c].map((client) => latestRoster(client).l.length), [3, 3, 3], 'all room clients should receive the same three-player roster');

    // An extended game command must survive the presence relay, not just one-character key actions.
    c.net.send({ t: 'a', a: 'I' });
    await pumpUntil(() => c.messages.some((m) => m.t === 's' && m.me && m.me.al && m.me.story && m.me.story.phase === 'free-roam'), 1500, 'relayed story action and player spawn');
    c.net.send({ t: 'a', a: 'job:1' });
    await pumpUntil(() => c.messages.some((m) => m.t === 's' && m.me && m.me.job && m.me.job.type === 1), 2000, 'relayed city-job action and snapshot');
    c.net.send({ t: 'a', a: 'job:1' });
    await pumpUntil(() => c.messages.some((m) => m.t === 's' && m.me && !m.me.job && m.ev && m.ev.some((event) => event[0] === 'jw' && event[1] === latestWorld(c).id && event[2] === 1 && event[3] === 2)), 1500, 'relayed city-job cancellation');

    const oldGame = a.context.__game;
    const oldHostPlayer = [...oldGame.players.values()].find((p) => p.peer === a.peer);
    const oldDriverPlayer = [...oldGame.players.values()].find((p) => p.peer === b.peer);
    const oldRemotePlayer = [...oldGame.players.values()].find((p) => p.peer === c.peer);
    assert.ok(oldHostPlayer && oldDriverPlayer && oldRemotePlayer, 'host simulation should map its local and relayed players to room peer IDs');
    const safeSpot = oldGame.map.spawns[0];
    Object.assign(oldHostPlayer.ped, { x: safeSpot.x, y: safeSpot.y, car: 0 });
    Object.assign(oldRemotePlayer.ped, { x: safeSpot.x, y: safeSpot.y, car: 0 });
    const initialCash = oldRemotePlayer.cash;
    c.net.send({ t: 'a', a: `wave:${oldHostPlayer.id}` });
    await pumpUntil(() => c.messages.some((m) => m.t === 's' && m.ev && m.ev.some((event) => event[0] === 'hi' && event[1] === oldRemotePlayer.id && event[3] === 0 && event[4] === 1)), 1500, 'relayed wave social action');
    await pumpFor(3100); // the shared social cooldown is three seconds before the next interaction
    c.net.send({ t: 'a', a: `highfive:${oldHostPlayer.id}` });
    await pumpUntil(() => c.messages.some((m) => m.t === 's' && m.me && m.me.cash >= initialCash + 25), 1500, 'relayed high-five and cash snapshot');

    // Relay both halves of the shared-ride handshake, then verify the authoritative passenger/job snapshots.
    const taxi = [...oldGame.cars.values()].find((car) => car.t === 2 && !car.dead && !car.driver && !car.ai);
    assert.ok(taxi, 'the room host should have a parked sedan suitable for a shared ride');
    Object.assign(taxi, { x: safeSpot.x, y: safeSpot.y, a: 0, vx: 0, vy: 0, driver: oldDriverPlayer.id, dead: false, burn: 0, ai: null, fadeAt: 0 });
    taxi.hp = S.carStats(taxi).hp * 0.73; taxi.dmgParts[6] = 2;
    oldDriverPlayer.passengerCar = 0; oldDriverPlayer.rideRequest = null; oldDriverPlayer.job = null;
    Object.assign(oldDriverPlayer.ped, { x: safeSpot.x, y: safeSpot.y, z: 0, car: taxi.id, kx: 0, ky: 0 });
    oldRemotePlayer.passengerCar = 0; oldRemotePlayer.job = null;
    Object.assign(oldRemotePlayer.ped, { x: safeSpot.x + 30, y: safeSpot.y, z: 0, car: 0, kx: 0, ky: 0 });
    await pumpUntil(() => b.messages.some((m) => m.t === 's' && m.me && m.me.car && Array.isArray(m.me.car[16]) && m.me.car[16][6] === 2),
      1500, 'room personal car health and wheel-damage snapshot');
    const driverCarState = b.messages.filter((m) => m.t === 's' && m.me && m.me.car && Array.isArray(m.me.car[16]) && m.me.car[16][6] === 2).at(-1).me.car;
    assert.ok(driverCarState[15] < S.carStats(taxi).hp, 'room prediction snapshots should retain the damaged vehicle health');
    b.net.send({ t: 'a', a: 'job:2' });
    await pumpUntil(() => oldDriverPlayer.job && oldDriverPlayer.job.type === 2 && oldDriverPlayer.job.waiting, 1200, 'relayed taxi-shift start');
    c.net.send({ t: 'a', a: `ride:${oldDriverPlayer.id}` });
    await pumpUntil(() => oldDriverPlayer.rideRequest && oldDriverPlayer.rideRequest.from === oldRemotePlayer.id, 1200, 'relayed ride request');
    b.net.send({ t: 'a', a: `ride-answer:${oldRemotePlayer.id}:1` });
    await pumpUntil(() => oldRemotePlayer.passengerCar === taxi.id && oldRemotePlayer.job && oldRemotePlayer.job.partner === oldDriverPlayer.id, 1200, 'relayed ride acceptance and paired taxi jobs');
    await pumpUntil(() => b.messages.some((m) => m.t === 's' && m.me && m.me.job && m.me.job.partner === oldRemotePlayer.id && !m.me.job.waiting)
      && c.messages.some((m) => m.t === 's' && m.me && m.me.job && m.me.job.partner === oldDriverPlayer.id && m.me.job.reward === 150), 1500, 'shared-ride snapshots');
    const passengerRow = c.messages.filter((m) => m.t === 's').at(-1).P.find((row) => row[0] === oldRemotePlayer.id);
    assert.ok(passengerRow && (passengerRow[5] & 64) && passengerRow[6] === taxi.id, 'the room snapshot should mark the rider as a passenger in the shared car');
    // Keep the shared ride active across handoff. Cars are rebuilt in the new world, so neither player may keep a
    // dangling passenger/car link or a taxi job that refers to the old car and player IDs.

    // Leave a key frame in the room presence, then remove the host. A new host must not replay that old-world input.
    c.net.send({ t: 'i', l: [[100, S.K.UP]], v: 0 });
    await pumpUntil(() => oldRemotePlayer.lastSeq === 100, 500, 'old-world input acknowledgement');
    const citySeed = latestWorld(c).seed;
    const bWorldsBeforeHandoff = b.messages.filter((m) => m.t === 'w').length;
    a.net.leave();
    await pumpUntil(() => b.messages.filter((m) => m.t === 'w').length > bWorldsBeforeHandoff, 5500, 'replacement room host');

    const newGame = b.context.__game;
    const newRemotePlayer = [...newGame.players.values()].find((p) => p.peer === c.peer);
    const newHostPlayer = [...newGame.players.values()].find((p) => p.peer === b.peer);
    assert.ok(newRemotePlayer && newHostPlayer, 'the replacement host should restore the connected peers to its roster');
    assert.equal(latestWorld(b).seed, citySeed, 'a host handover should keep the same city seed');
    assert.equal(newRemotePlayer.cash, initialCash + 25, 'the handover snapshot should retain a peer’s earned social reward');
    await pumpUntil(() => newRemotePlayer.alive && newHostPlayer.alive, 1200, 'players spawning in the replacement world');
    assert.equal(newRemotePlayer.passengerCar, 0, 'a passenger must not retain a reference to a car that was rebuilt');
    assert.equal(newRemotePlayer.job, null, 'the passenger taxi job must be cleared when its old car and driver IDs disappear');
    assert.equal(newHostPlayer.job, null, 'the driver taxi job must be cleared with the old shared ride');
    assert.equal(newRemotePlayer.lastSeq, 0, 'the replacement simulation must not acknowledge an old-world key frame');
    assert.equal(newRemotePlayer.q.length, 0, 'the relay must not replay buffered controls from the previous host epoch');

    await pumpUntil(() => latestWorld(c) && c.messages.filter((m) => m.t === 'w').length >= 2, 2000, 'client following the replacement host');
    assert.equal(latestWorld(c).seed, citySeed);

    // A courier destination is independent of a car, so it should survive another host handoff.
    c.net.send({ t: 'a', a: 'job:1' });
    await pumpUntil(() => newRemotePlayer.job && newRemotePlayer.job.type === 1, 1200, 'courier job after taxi handoff');
    const courierTarget = { x: newRemotePlayer.job.x, y: newRemotePlayer.job.y, reward: newRemotePlayer.job.reward };
    await pumpUntil(() => {
      const host = c.endpoint.peers().find((peer) => peer.peer === b.peer).presence.h;
      const entry = (host.m || []).find((value) => value.startsWith(`${c.peer}|`));
      const personal = entry ? entry.split('|')[2].split('.').map((value) => parseInt(value, 36) || 0) : [];
      return personal[33] === 1 && personal[39] > 0;
    }, 1200, 'host presence to publish the courier job');
    const cWorldsBeforeHandoff = c.messages.filter((m) => m.t === 'w').length;
    b.net.leave();
    await pumpUntil(() => c.messages.filter((m) => m.t === 'w').length > cWorldsBeforeHandoff, 5500, 'courier host handover');
    const courierGame = c.context.__game;
    const courierPlayer = [...courierGame.players.values()].find((p) => p.peer === c.peer);
    assert.ok(courierPlayer, 'the next host should restore its local player');
    await pumpUntil(() => courierPlayer.alive && courierPlayer.job && courierPlayer.job.type === 1, 1200, 'courier job restoration');
    assert.equal(courierPlayer.job.x, courierTarget.x, 'courier handover should keep the destination');
    assert.equal(courierPlayer.job.y, courierTarget.y, 'courier handover should keep the destination');
    assert.equal(courierPlayer.job.reward, courierTarget.reward, 'courier handover should keep the reward');
    assert.ok(courierPlayer.job.until > courierGame.time, 'courier job timer should remain active after takeover');
    console.log('RoxTown browser room transport test passed (roster, jobs, shared rides, social actions, handover, courier carry and stale-state cleanup).');
  } finally {
    for (const client of clients) {
      try { client.net.leave(); } catch {}
    }
    clock.timers.clear();
  }
})().catch((error) => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
