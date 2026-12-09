'use strict';

const assert = require('node:assert/strict');
const S = require('../shared/game.js');
const T = S.T;

assert.equal(S.STORY.phases.join(','), 'intro,briefing,free-roam');
assert.equal(S.STORY.statuses.join(','), 'available,active,complete');
assert.equal(S.STORY.missions[1].target, 'safehouse');
assert.equal(S.STORY.missions[2].target, 'chop-shop');
assert.equal(S.STORY.missions[3].target, 'crew');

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
const received = [], teammateReceived = [];
const connection = game.connect((message) => received.push(JSON.parse(message)));
const teammate = game.connect((message) => teammateReceived.push(JSON.parse(message)));
connection.message({ t: 'j', n: 'StoryTester', c: S.PLAYER_COLORS[0] });
teammate.message({ t: 'j', n: 'StoryFriend', c: S.PLAYER_COLORS[1] });
for (let i = 0; i < 24; i++) game.step();
const latestStory = (messages) => messages.filter((message) => message.t === 's').at(-1).me.story;
let snap = received.filter((message) => message.t === 's').at(-1);
assert.ok(snap, 'the server should produce snapshots for a connected player');
assert.equal(snap.g.md, 'free-roam');
assert.equal(snap.me.story.phase, 'intro');
assert.equal(snap.me.story.status, 'available');
assert.deepEqual(latestStory(teammateReceived), snap.me.story, 'both online players should see one shared story state');
const tester = connection.player;
tester.inv[2] = 5;
connection.message({ t: 'a', a: '2' });
for (let i = 0; i < 2; i++) game.step();
snap = received.filter((message) => message.t === 's').at(-1);
assert.equal(snap.me.w, 2, 'a digit quick-select equips an owned on-foot weapon');
assert.equal(snap.me.inv[2], 5, 'selecting a weapon must not consume its ammo');
connection.message({ t: 'a', a: '8' });
for (let i = 0; i < 2; i++) game.step();
snap = received.filter((message) => message.t === 's').at(-1);
assert.equal(snap.me.w, 2, 'quick-select must ignore weapons the player does not own');
connection.message({ t: 'a', a: '9' });
for (let i = 0; i < 2; i++) game.step();
snap = received.filter((message) => message.t === 's').at(-1);
assert.equal(snap.me.w, S.FISTS, 'slot 9 always quick-selects fists');
tester.duel = 1;
connection.message({ t: 'a', a: '2' });
assert.equal(tester.w, S.FISTS, 'the server rejects direct weapon selection during a fist fight');
tester.duel = 0;
connection.message({ t: 'a', a: 'I' });
for (let i = 0; i < 2; i++) game.step();
snap = received.filter((message) => message.t === 's').at(-1);
assert.equal(snap.me.story.phase, 'free-roam', 'the intro skip action should advance the shared story state');
assert.equal(latestStory(teammateReceived).phase, 'free-roam', 'a friend sees the host player skip the shared intro');
connection.message({ t: 'a', a: 'S' });
for (let i = 0; i < 2; i++) game.step();
snap = received.filter((message) => message.t === 's').at(-1);
assert.equal(snap.me.story.status, 'active', 'the story-start action should activate the shared mission');
assert.equal(latestStory(teammateReceived).status, 'active', 'both players share the active mission state');
assert.ok(received.some((message) => message.t === 's' && message.ev.some((event) => event[0] === 'st')),
  'story transitions should be emitted to the client');
const friend = teammate.player;
friend.ped.x = game.map.storySafehouse.x;
friend.ped.y = game.map.storySafehouse.y;
for (let i = 0; i < 2; i++) game.step();
snap = received.filter((message) => message.t === 's').at(-1);
assert.equal(snap.me.story.status, 'complete', 'either co-op player can complete the safehouse mission');
assert.equal(latestStory(teammateReceived).status, 'complete', 'the other player immediately shares mission completion');

teammate.message({ t: 'a', a: 'S' });
for (let i = 0; i < 2; i++) game.step();
assert.equal(latestStory(received).mission, 2, 'the next co-op mission advances for every player');
assert.equal(latestStory(received).status, 'active');
const player = connection.player;
const shop = game.map.shops[0];
const car = [...game.cars.values()].find((candidate) => candidate.t === 0 && !candidate.driver && !candidate.dead);
assert.ok(shop && car, 'the city should provide a shop objective and a usable car');
car.x = shop.x; car.y = shop.y; car.vx = car.vy = 0; car.z = car.vz = 0;
car.driver = player.id; player.ped.car = car.id; player.ped.x = shop.x; player.ped.y = shop.y;
for (let i = 0; i < 2; i++) game.step();
assert.equal(latestStory(teammateReceived).status, 'complete', 'driving through a chop shop completes the shared second mission');
car.cws = [7, 0, 0, 0]; car.cwk = 0;
connection.message({ t: 'a', a: 'A' });
for (let i = 0; i < 2; i++) game.step();
snap = received.filter((message) => message.t === 's').at(-1);
assert.deepEqual(snap.me.cw, [0, 7, 1], 'A selects the owned vehicle weapon slot');
assert.deepEqual(snap.me.carws, [7, 0, 0, 0, 0], 'personal snapshots pad a legacy vehicle weapon inventory for the picker');
connection.message({ t: 'a', a: 'E' });
for (let i = 0; i < 2; i++) game.step();
snap = received.filter((message) => message.t === 's').at(-1);
assert.deepEqual(snap.me.cw, [0, 7, 1], 'quick-select must ignore empty vehicle weapon slots');

teammate.message({ t: 'a', a: 'S' });
for (let i = 0; i < 2; i++) game.step();
assert.equal(latestStory(received).mission, 3, 'the story advances to the gang recruitment mission');
car.driver = 0; player.ped.car = 0;
car.x = game.map.spawns[0].x; car.y = game.map.spawns[0].y; car.a = 0; car.vx = car.vy = 0;
const recruit = { id: 999999, kind: 2, x: car.x + 32, y: car.y, a: 0, hp: 60, sp: 80, mv: 0, dx: 0, dy: 0, panic: 0, fx: 0, fy: 0, fire: 0, kx: 0, ky: 0, idle: 0, cd: 0, gun: 0, owner: 0, foe: 0, foeT: 0 };
game.npcs.set(recruit.id, recruit);
car.driver = friend.id; friend.ped.car = car.id; friend.ped.x = car.x; friend.ped.y = car.y;
teammate.message({ t: 'a', a: 'h' });
for (let i = 0; i < 2; i++) game.step();
assert.equal(recruit.owner, friend.id, 'a co-op player can recruit the nearby gang member');
assert.equal(latestStory(received).status, 'complete', 'recruiting a gang member completes the shared third mission');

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
function assertRoadGridGaps(map) {
  const lo = map.cityBounds.x0 + 1, hi = map.cityBounds.x1 - 1;
  const cityRows = [...map.roadRows].filter((y) => y >= lo && y <= hi + 1);
  const cityCols = [...map.roadCols].filter((x) => x >= lo && x <= hi + 1);
  const checkRuns = (lines, axis) => {
    for (const fixed of lines) {
      const getTile = (n) => axis === 'row' ? S.tile(map, n, fixed) : S.tile(map, fixed, n);
      for (let n = lo; n <= hi;) {
        if (getTile(n) !== T.WATER) { n++; continue; }
        const start = n;
        while (n <= hi && getTile(n) === T.WATER) n++;
        const length = n - start;
        if (length > 2) {
          assert.ok(axis === 'row' && map.islands > 1, 'only the deliberately cut horizontal canal may span a street row');
          continue;
        }
        const before = axis === 'row' ? { x: start - 1, y: fixed, d: 0 } : { x: fixed, y: start - 1, d: 1 };
        const after = axis === 'row' ? { x: n, y: fixed, d: 2 } : { x: fixed, y: n, d: 3 };
        for (const end of [before, after]) {
          assert.equal(S.tile(map, end.x, end.y), T.ROAD, 'a two-tile river gap has road on both banks');
          const key = end.y * map.w + end.x;
          assert.ok(map.riverEndAt.get(key) === end.d || map.rampAt.get(key) === end.d,
            'every short waterfront road break is explicitly capped or ramped');
        }
      }
    }
  };
  for (const y of cityRows) for (let x = lo; x <= hi; x++) {
    const tile = S.tile(map, x, y);
    assert.ok(tile === T.ROAD || tile === T.WATER, 'city street rows contain only road or deliberate canal water');
  }
  for (const x of cityCols) for (let y = lo; y <= hi; y++) {
    const tile = S.tile(map, x, y);
    assert.ok(tile === T.ROAD || tile === T.WATER, 'city street columns contain only road or deliberate canal water');
  }
  checkRuns(cityRows, 'row');
  checkRuns(cityCols, 'column');
}
let sawRiverEnd = false;
for (let size = 0; size < 3; size++) for (let islands = 0; islands < 3; islands++) for (let seed = 1; seed <= 20; seed++) {
  const map = S.genMap(seed * 7919 + size * 13 + islands, { size, islands });
  const reach = accessibleFrom(map, map.spawns[0]);
  const indexAt = (point) => Math.floor(point.y / S.TILE) * map.w + Math.floor(point.x / S.TILE);
  assert.equal(map.riverEndAt.size, map.riverEnds.length, 'the client lookup should include every generated waterfront road end');
  sawRiverEnd ||= map.riverEnds.length > 0;
  if (islands > 1) {
    const mainRiverX = map.bridges.find((bridge) => !bridge.v)?.x;
    assert.notEqual(mainRiverX, undefined, 'the main river should have at least one bridge');
    const cityLo = map.cityBounds.y0 + 1, cityHi = map.cityBounds.y1 - 1;
    const sideRiverRows = [];
    for (let y = cityLo; y <= cityHi; y++) {
      if (S.tile(map, mainRiverX - 1, y) === T.WATER && S.tile(map, mainRiverX - 2, y) === T.WATER) sideRiverRows.push(y);
    }
    assert.equal(sideRiverRows.length, 2, 'the secondary channel should remain two tiles wide at its mouth');
    assert.ok(sideRiverRows.every((y) => !map.roadRows.has(y)), 'the side channel must not erase a cross-street');
    const nearestRoadStart = [...map.roadRows]
      .filter((y) => y < sideRiverRows[0] && !map.roadRows.has(y - 1))
      .sort((a, b) => b - a)[0];
    assert.ok(map.bridges.some((bridge) => !bridge.v && bridge.y === nearestRoadStart),
      'the cross-street immediately before the river mouth must have a real bridge over the main river');
    assert.ok(map.bridges.some((bridge) => bridge.v && bridge.x < mainRiverX && bridge.y === sideRiverRows[0]),
      'the side channel must retain a crossing bridge of its own');
    for (const footprint of [...map.buildings, ...map.lots]) {
      for (let y = footprint.y; y < footprint.y + footprint.h; y++) for (let x = footprint.x; x < footprint.x + footprint.w; x++) {
        assert.notEqual(S.tile(map, x, y), T.WATER, 'buildings and parking lots must leave the side channel open');
      }
    }
  }
  const assertWaterfrontLane = (end, ramps) => {
    const [dx, dy] = [[1, 0], [0, 1], [-1, 0], [0, -1]][end.d];
    const key = end.y * map.w + end.x;
    assert.equal(S.tile(map, end.x, end.y), T.ROAD, 'a waterfront marker belongs on a road tile');
    assert.equal(S.tile(map, end.x + dx, end.y + dy), T.WATER, 'waterfront roads terminate toward water');
    if (ramps) {
      assert.equal(map.rampAt.get(key), end.d, 'a jump ramp keeps its direction');
      assert.equal(map.riverEndAt.has(key), false, 'a jump ramp is not also marked as a barrier');
    } else {
      assert.equal(map.riverEndAt.get(key), end.d, 'the rendered cap keeps its direction');
      assert.equal(map.rampAt.has(key), false, 'a barrier is not also marked as a ramp');
    }
    const partner = end.d === 0 || end.d === 2
      ? { x: end.x, y: map.roadRows.has(end.y - 1) ? end.y - 1 : end.y + 1 }
      : { x: map.roadCols.has(end.x - 1) ? end.x - 1 : end.x + 1, y: end.y };
    const partnerKey = partner.y * map.w + partner.x;
    assert.equal(S.tile(map, partner.x, partner.y), T.ROAD, 'both lanes reach the waterfront');
    assert.ok(map.riverEndAt.get(partnerKey) === end.d || map.rampAt.get(partnerKey) === end.d,
      'the adjacent lane is capped or has its own jump ramp');
  };
  for (const end of map.riverEnds) assertWaterfrontLane(end, false);
  for (const ramp of map.ramps) assertWaterfrontLane(ramp, true);
  assert.ok(map.spawns.length > 0, 'map generation should provide player spawns');
  assert.ok(map.spawns.every((point) => reach[indexAt(point)]), `all spawn points should connect (size ${size}, islands ${islands}, seed ${seed})`);
  assert.ok(reach[indexAt(map.storySafehouse)], `the safehouse should be reachable (size ${size}, islands ${islands}, seed ${seed})`);
  assert.equal(S.tile(map, Math.floor(map.storySafehouse.x / S.TILE), Math.floor(map.storySafehouse.y / S.TILE)), T.PAVE);
  const pickups = S.pickupDefs(map);
  assert.ok(pickups.every((pickup) => pickup.k >= 20 && pickup.k <= 23), 'city streets should only have health, armour and power-up pickups');
  assert.ok(!pickups.some((pickup) => pickup.k >= 0 && pickup.k <= 8), 'handheld weapon pickups must not spawn on city streets');
  assert.ok(!pickups.some((pickup) => pickup.k >= 30 && pickup.k <= 32), 'vehicle weapon crates must not spawn on city streets');
  assert.ok(pickups.some((pickup) => pickup.k === 20) && pickups.some((pickup) => pickup.k === 21), 'health and armour crates remain');
}
assert.ok(sawRiverEnd, 'the tested cities should include deliberate waterfront road ends');

console.log('RoxTown story and map smoke tests passed (co-op mission chain, mode gating, pickups, road ends, and 180 connected cities).');
