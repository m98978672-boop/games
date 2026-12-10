'use strict';

const assert = require('node:assert/strict');
const S = require('../shared/game.js');
const { T, TILE } = S;

const seed = 20261207;
const mapCases = [
  { seed, size: 0, islands: 0 }, { seed, size: 1, islands: 0 }, { seed, size: 2, islands: 0 },
  // The gates face each cardinal direction in these compact seeds; hangars must not swallow guard posts.
  { seed: 1, size: 0, islands: 0 }, { seed: 3, size: 0, islands: 0 },
  { seed: 9, size: 0, islands: 0 }, { seed: 13, size: 0, islands: 0 },
];
const gateSides = new Set();
for (const { seed: mapSeed, size, islands } of mapCases) {
  const map = S.genMap(mapSeed, { size, islands });
  const base = map.base;
  assert.ok(base, `seed ${mapSeed}, size ${size}: mainland should include a deterministic army compound`);
  gateSides.add(base.gate.side);
  assert.ok(base.x >= map.mainland.x && base.y >= map.mainland.y, 'the compound should sit inside mainland bounds');
  assert.ok(base.x + base.w <= map.mainland.x + map.mainland.w && base.y + base.h <= map.mainland.y + map.mainland.h,
    'the full perimeter should remain inside the mainland');
  assert.equal(map.tankSpot.x, base.tankSpot.x, 'the city tank spawn should use the compound vehicle bay');
  assert.equal(map.tankSpot.y, base.tankSpot.y);
  assert.equal(map.tankSpot.a, base.tankSpot.a);
  assert.equal(base.guardSpots.length, 4, 'four guard posts should be laid out inside the compound');
  assert.equal(base.hangars.length, 2, 'two deterministic hangars should fill the far side of the compound');
  assert.ok(base.hangars.every((hangar) => hangar.use === 'hangar' && ['north', 'east', 'south', 'west'].includes(hangar.doorSide)),
    'each hangar should carry its garage-facing side into the projected renderer');
  assert.ok(base.hangars.every((hangar) => map.buildings.includes(hangar)), 'hangars should use the ordinary city-building collection');
  for (const [index, guard] of base.guardSpots.entries()) {
    const gx = Math.floor(guard.x / TILE), gy = Math.floor(guard.y / TILE);
    assert.equal(S.tile(map, gx, gy), T.PAVE, `seed ${mapSeed}: guard ${index} should stand in the clear yard, not inside a hangar`);
    assert.equal(guard.patrol.length, 2, 'every guard should retain its two-point patrol route');
    for (const waypoint of guard.patrol) {
      assert.equal(S.tile(map, Math.floor(waypoint.x / TILE), Math.floor(waypoint.y / TILE)), T.PAVE,
        `seed ${mapSeed}: guard ${index} patrol points should not end inside a hangar`);
    }
  }

  let fenceCount = 0;
  for (let y = base.y; y < base.y + base.h; y++) for (let x = base.x; x < base.x + base.w; x++) {
    const edge = x === base.x || x === base.x + base.w - 1 || y === base.y || y === base.y + base.h - 1;
    const isGate = x >= base.gate.x && x < base.gate.x + base.gate.w && y >= base.gate.y && y < base.gate.y + base.gate.h;
    const tile = S.tile(map, x, y);
    if (edge && !isGate) { assert.equal(tile, T.FENCE, `the perimeter tile ${x},${y} should be fenced`); fenceCount++; }
    else {
      const hangar = base.hangars.find((building) => x >= building.x && x < building.x + building.w && y >= building.y && y < building.y + building.h);
      if (hangar) {
        assert.equal(tile, T.BUILD, `hangar ${hangar.id} should occupy BUILD tiles, not block out as yard pavement`);
        assert.equal(map.heights[y * map.w + x], 2 * S.LEVEL, 'hangar walls should use the expected building height');
      } else assert.equal(tile, T.PAVE, `the yard and open gate tile ${x},${y} should be walkable compound pavement`);
    }
  }
  assert.ok(base.hangars.every((hangar) => hangar.w >= 5 && hangar.h >= 5), 'hangar footprints should retain enough room for the sloped roof');
  assert.ok(!S.solid(map, base.vehicleSpot.x, base.vehicleSpot.y), 'the utility-truck pad should be clear of buildings and fences');
  const truckAtPad = { t: 4, x: base.vehicleSpot.x, y: base.vehicleSpot.y, a: base.vehicleSpot.a, z: 0 };
  assert.equal(S.carHits(map, truckAtPad), false, 'the utility truck should fit its pad without clipping either hangar');
  assert.equal(fenceCount, 2 * base.w + 2 * base.h - 4 - base.gate.w * base.gate.h,
    'the perimeter should have one two-tile access gate and no accidental gaps');
  assert.equal(base.gate.road.length, 2, 'the gate should meet a two-lane road');
  for (const road of base.gate.road) assert.equal(S.tile(map, road.x, road.y), T.ROAD, 'the compound entrance should connect directly to a road');
  for (const path of base.approachTiles) assert.equal(S.tile(map, path.x, path.y), T.PAVE, 'the short vehicle approach should be paved');

  const tank = { t: S.TANK, x: map.tankSpot.x, y: map.tankSpot.y, a: map.tankSpot.a, z: 0 };
  assert.equal(S.carHits(map, tank), false, 'the tank should fit in its yard spawn bay');
  const gateCenter = { x: (base.gate.x + base.gate.w / 2) * TILE, y: (base.gate.y + base.gate.h / 2) * TILE };
  assert.equal(S.solid(map, gateCenter.x, gateCenter.y), false, 'the gate should remain physically open');
  assert.equal(S.carHits(map, { ...tank, x: gateCenter.x, y: gateCenter.y }), false, 'a tank should fit through the gate');

  let crossing = null;
  for (let y = base.y; y < base.y + base.h && !crossing; y++) for (let x = base.x; x < base.x + base.w && !crossing; x++) {
    if (S.tile(map, x, y) !== T.FENCE) continue;
    if (y === base.y && !(x >= base.gate.x && x < base.gate.x + base.gate.w)) crossing = { x, y, ix: x, iy: y + 1, ox: x, oy: y - 1 };
    else if (y === base.y + base.h - 1 && !(x >= base.gate.x && x < base.gate.x + base.gate.w)) crossing = { x, y, ix: x, iy: y - 1, ox: x, oy: y + 1 };
    else if (x === base.x && !(y >= base.gate.y && y < base.gate.y + base.gate.h)) crossing = { x, y, ix: x + 1, iy: y, ox: x - 1, oy: y };
    else if (x === base.x + base.w - 1 && !(y >= base.gate.y && y < base.gate.y + base.gate.h)) crossing = { x, y, ix: x - 1, iy: y, ox: x + 1, oy: y };
  }
  assert.ok(crossing, 'the compound should have a fence segment away from its gate');
  const cx = (crossing.x + 0.5) * TILE, cy = (crossing.y + 0.5) * TILE;
  assert.equal(S.solid(map, cx, cy), true, 'fence tiles are solid for navigation and line of sight');
  assert.equal(S.wall(map, cx, cy, 200), true, 'fences stop vehicles even while airborne');
  assert.equal(S.blocksShot(map, cx, cy), true, 'fences stop street-level fire');
  assert.equal(S.los(map, (crossing.ix + 0.5) * TILE, (crossing.iy + 0.5) * TILE,
    (crossing.ox + 0.5) * TILE, (crossing.oy + 0.5) * TILE), false, 'a fence blocks sight through the perimeter');
  const walker = { x: cx, y: cy };
  S.collideCircle(map, walker, S.PED.r, 0);
  assert.ok(Math.hypot(walker.x - cx, walker.y - cy) > 1, 'pedestrian collision pushes a body out of fence tiles');
}
assert.deepEqual([...gateSides].sort((a, b) => a - b), [0, 1, 2, 3], 'the seeded layout checks should cover every gate orientation');

const game = S.createGame({ seed, mapSize: 0, islands: 0, bots: 0, peds: 0, traffic: 0, police: false });
const base = game.map.base;
const homeTank = [...game.cars.values()].find((car) => car.home === 'tank');
assert.ok(homeTank, 'the base tank should spawn at match start');
assert.equal(homeTank.x, base.tankSpot.x);
assert.equal(homeTank.y, base.tankSpot.y);
const homeTruck = [...game.cars.values()].find((car) => car.home === 'baseTruck');
assert.ok(homeTruck, 'the armored utility truck should spawn at the compound hangars');
assert.equal(homeTruck.x, base.vehicleSpot.x);
assert.equal(homeTruck.y, base.vehicleSpot.y);
assert.equal(homeTruck.t, 4, 'the compound vehicle should use the utility van chassis');
assert.equal(S.carHits(game.map, homeTruck), false, 'the spawned utility truck should start free of hangar collisions');
const guards = [...game.npcs.values()].filter((npc) => npc.kind === 3);
assert.equal(guards.length, base.guardSpots.length, 'the map posts should instantiate as active armed guard NPCs');

const snapshots = [];
const connection = game.connect((raw) => { const message = JSON.parse(raw); if (message.t === 's') snapshots.push(message); });
connection.message({ t: 'j', n: 'BaseTester' });
for (let i = 0; i < 24; i++) game.step();
const player = connection.player, guard = guards[0];
player.ped.car = 0; player.ped.z = 0; player.interior = null;
player.ped.x = guard.x + 70; player.ped.y = guard.y;
game.step();
assert.equal(guard.target, player.id, 'a guard should challenge a player who enters the compound');
game.step();
const guardRow = snapshots.at(-1)?.N?.find((row) => row[0] === guard.id);
assert.ok(guardRow && (guardRow[4] & 128), 'guard identity should be carried in the multiplayer snapshot flag');
assert.ok(guardRow[4] & 32, 'the guard snapshot should advertise its rifle for the distinct armed rendering');
player.ped.x = homeTank.x + 75; player.ped.y = homeTank.y;
connection.message({ t: 'a', a: 'e' });
assert.equal(player.ped.car, homeTank.id, 'a player can reach and enter the tank inside the compound');

console.log('RoxTown army base tests passed (four gate directions, hangars, clear guard patrols, truck/tank spawns, and entry).');
