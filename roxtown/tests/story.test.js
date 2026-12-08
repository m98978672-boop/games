'use strict';

const assert = require('node:assert/strict');
const S = require('../shared/game.js');
const T = S.T;

assert.equal(S.STORY.phases.join(','), 'intro,briefing,free-roam');
assert.equal(S.STORY.statuses.join(','), 'available,active,complete');

const initial = S.STORY.make(17);
assert.equal(initial.phase, 'intro');
assert.equal(initial.status, 'available');
assert.equal(S.STORY.transition(initial, 'tick', 12.99), initial, 'the intro stays up for its full duration');
const briefing = S.STORY.transition(initial, 'tick', 13);
assert.equal(briefing.phase, 'briefing');
const roam = S.STORY.transition(briefing, 'tick', 21);
assert.equal(roam.phase, 'free-roam');
const active = S.STORY.transition(roam, 'begin', 22);
assert.equal(active.status, 'active');
assert.equal(S.STORY.transition(active, 'complete', 23).status, 'complete');
assert.equal(S.STORY.transition(active, 'complete', 23).revision, active.revision + 1);

const freeRoam = S.createGame({ seed: 17, bots: 0, peds: 0, traffic: 0, police: false, minutes: 0.001 });
assert.equal(freeRoam.mode, 'free-roam', 'free roam is the normal game mode');
assert.equal(freeRoam.timeLeft(), 0, 'free roam has no countdown');
for (let i = 0; i < 12; i++) freeRoam.step();
assert.equal(freeRoam.state, 'play', 'a short configured match timer must not end free roam');

const deathmatch = S.createGame({ seed: 19, mode: 'deathmatch', bots: 0, peds: 0, traffic: 0, police: false, minutes: 0.001 });
assert.equal(deathmatch.mode, 'deathmatch', 'deathmatch remains available when explicitly selected');
assert.equal(deathmatch.timeLeft(), 1);
for (let i = 0; i < 12; i++) deathmatch.step();
assert.equal(deathmatch.state, 'over', 'explicit deathmatch still ends when its timer expires');

const game = S.createGame({ seed: 23, bots: 0, peds: 0, traffic: 0, police: false });
const received = [];
const connection = game.connect((message) => received.push(JSON.parse(message)));
connection.message({ t: 'j', n: 'StoryTester', c: S.PLAYER_COLORS[0] });
for (let i = 0; i < 24; i++) game.step();
let snap = received.filter((message) => message.t === 's').at(-1);
assert.ok(snap, 'the server should produce snapshots for a connected player');
assert.equal(snap.g.md, 'free-roam');
assert.equal(snap.me.story.phase, 'intro');
assert.equal(snap.me.story.status, 'available');
connection.message({ t: 'a', a: 'I' });
for (let i = 0; i < 2; i++) game.step();
snap = received.filter((message) => message.t === 's').at(-1);
assert.equal(snap.me.story.phase, 'free-roam', 'the intro skip action should advance the local story state');
connection.message({ t: 'a', a: 'S' });
for (let i = 0; i < 2; i++) game.step();
snap = received.filter((message) => message.t === 's').at(-1);
assert.equal(snap.me.story.status, 'active', 'the story-start action should activate the mission');
assert.ok(received.some((message) => message.t === 's' && message.ev.some((event) => event[0] === 'st')),
  'story transitions should be emitted to the client');
connection.player.ped.x = game.map.storySafehouse.x;
connection.player.ped.y = game.map.storySafehouse.y;
for (let i = 0; i < 2; i++) game.step();
snap = received.filter((message) => message.t === 's').at(-1);
assert.equal(snap.me.story.status, 'complete', 'reaching the safehouse should complete the active mission');

function accessibleFrom(m, start) {
  const passable = (index) => m.tiles[index] !== T.WATER && m.tiles[index] !== T.BUILD;
  const sx = Math.floor(start.x / S.TILE), sy = Math.floor(start.y / S.TILE);
  const seen = new Uint8Array(m.w * m.h), queue = [sy * m.w + sx];
  seen[queue[0]] = 1;
  for (let head = 0; head < queue.length; head++) {
    const index = queue[head], x = index % m.w, y = (index / m.w) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, next = ny * m.w + nx;
      if (nx < 0 || ny < 0 || nx >= m.w || ny >= m.h || seen[next] || !passable(next)) continue;
      seen[next] = 1; queue.push(next);
    }
  }
  return seen;
}
for (let size = 0; size < 3; size++) for (let islands = 0; islands < 3; islands++) for (let seed = 1; seed <= 20; seed++) {
  const map = S.genMap(seed * 7919 + size * 13 + islands, { size, islands });
  const reach = accessibleFrom(map, map.spawns[0]);
  const indexAt = (point) => Math.floor(point.y / S.TILE) * map.w + Math.floor(point.x / S.TILE);
  assert.ok(map.spawns.length > 0, 'map generation should provide player spawns');
  assert.ok(map.spawns.every((point) => reach[indexAt(point)]), `all spawn points should connect (size ${size}, islands ${islands}, seed ${seed})`);
  assert.ok(reach[indexAt(map.storySafehouse)], `the safehouse should be reachable (size ${size}, islands ${islands}, seed ${seed})`);
  assert.equal(S.tile(map, Math.floor(map.storySafehouse.x / S.TILE), Math.floor(map.storySafehouse.y / S.TILE)), T.PAVE);
  const pickups = S.pickupDefs(map);
  assert.ok(!pickups.some((pickup) => pickup.k === 33), 'car-jump crates should not be placed');
  assert.ok(pickups.some((pickup) => pickup.k === 20) && pickups.some((pickup) => pickup.k === 21), 'health and armour crates remain');
  assert.ok(pickups.some((pickup) => pickup.k >= 30 && pickup.k <= 32), 'ordinary car-weapon pickups remain');
}

console.log('RoxTown story and map smoke tests passed (mission flow, mode gating, pickups, and 180 connected cities).');
