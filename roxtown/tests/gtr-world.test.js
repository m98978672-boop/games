'use strict';

const assert = require('node:assert/strict');
const S = require('../shared/game.js');
const { T, K } = S;

const seed = 20261207;
const map = S.genMap(seed, { size: 1, islands: 2 });
assert.ok(map.mainland, 'the generated map should publish its mainland/chunk metadata');
assert.equal(map.mainland.chunkSize, S.CHUNK_TILES, 'mainland and simulation use the shared chunk size');
assert.ok(map.mainland.w > 100 && map.mainland.h > 100, 'the annex is substantially larger than the original city');
assert.ok(map.cityIsland, 'the generated world should add a second, separate island city');
assert.equal(map.cityIsland.name, 'PORT MERIDIAN', 'the new city should have a stable name');
assert.ok(map.cityIsland.x - (map.mainland.x + map.mainland.w) >= 20, 'a visible sea gap should separate Port Meridian from the eastern annex');
assert.ok(map.cityIsland.buildingCount >= 20, 'Port Meridian should generate a real street grid and dense urban blocks');
assert.ok(map.bridges.some((bridge) => bridge.cityIsland), 'a marked causeway should connect the city island to the world road network');
assert.ok(map.cityIsland.bridgeTiles >= 20, 'the second island should be reached by a substantial bridge across open water');
assert.ok(map.cityIsland.city.districts.includes(S.district(map, map.cityIsland.city.center.x, map.cityIsland.city.center.y)),
  'district lookup should recognize the new island city');

const tileCount = (t) => map.tiles.reduce((n, v) => n + (v === t ? 1 : 0), 0);
for (const biome of [T.FOREST, T.MARSH, T.FIELD, T.GRASS]) assert.ok(tileCount(biome) > 0, `mainland should include biome ${biome}`);
assert.ok(map.mainland.towns.length > 0, 'sparse settlements should appear along the mainland grid');

// The two road lanes leave the original city, cross the water on a marked deck, and enter the mainland.
const gate = map.mainland.gateY, mainX = map.mainland.x, roadEnd = map.mainland.roadEndX;
for (let x = map.cityBounds.x1; x <= roadEnd; x++) {
  assert.equal(S.tile(map, x, gate), T.ROAD, `north highway lane should be continuous at x=${x}`);
  assert.equal(S.tile(map, x, gate + 1), T.ROAD, `south highway lane should be continuous at x=${x}`);
}
const mainBridges = map.bridges.filter((b) => b.mainland);
assert.ok(mainBridges.length > 0, 'the city-to-mainland connector should be represented as bridge decks');
for (const b of mainBridges) for (let y = b.y; y < b.y + 2; y++) for (let x = b.x; x < b.x + 2; x++) {
  for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
    const nx = x + dx, ny = y + dy;
    if (S.tile(map, nx, ny) !== T.WATER) continue;
    const idx = ny * map.w + nx;
    assert.equal(map.bridgeRail[idx], 1, `bridge edge at ${nx},${ny} should have a collision rail`);
    assert.equal(S.wall(map, (nx + 0.5) * S.TILE, (ny + 0.5) * S.TILE, 200), true, 'bridge rails must block airborne vehicles too');
  }
}

// Pedestrian collision must keep the body on the deck, even when its circle overlaps a railed water edge.
const deck = mainBridges.find((b) => S.tile(map, b.x, b.y - 1) === T.WATER || S.tile(map, b.x, b.y + 2) === T.WATER);
assert.ok(deck, 'the mainland connector should include a bridge segment with water beside its deck');
const pedestrian = { x: (deck.x + 0.5) * S.TILE, y: deck.y * S.TILE + 4 };
S.collideCircle(map, pedestrian, S.PED.r, 0);
assert.ok(pedestrian.y >= deck.y * S.TILE + S.PED.r - 0.1, 'pedestrians cannot step off the bridge deck');

// City buildings and mainland village buildings all preserve at least one natural tile between their footprint
// and water. The nominal request is 2.5 m = 32 game units; a 64-unit tile grid rounds this outward to 64 units.
assert.equal(S.WORLD_UNITS_PER_METER * S.SHORE_BUFFER_METERS, S.SHORE_BUFFER_UNITS);
assert.equal(S.SHORE_BUFFER_UNITS, 32, 'the nominal 2.5 m clearance should be represented in world units');
for (const b of map.buildings) {
  for (let y = b.y - 1; y <= b.y + b.h; y++) for (let x = b.x - 1; x <= b.x + b.w; x++) {
    assert.notEqual(S.tile(map, x, y), T.WATER, `building ${b.id} needs a natural shoreline buffer`);
  }
}

// The vehicle route API returns only road-graph nodes, including routes that cross the new mainland bridge.
const game = S.createGame({ seed, mapSize: 1, islands: 2, bots: 0, peds: 0, traffic: 0, police: false });
const start = map.spawns[0], goal = { x: (mainX + map.mainland.w - 8) * S.TILE, y: (gate + 0.5) * S.TILE };
const path = game._roadPath(start.x, start.y, goal.x, goal.y);
assert.ok(path && path.length > 0, 'the road graph should connect the city to the mainland');
for (const [x, y] of path) assert.equal(S.tileW(map, x, y), T.ROAD, 'vehicle shortest paths must never include non-road terrain');
assert.ok(path.some(([x, y]) => x >= mainX * S.TILE), 'the route should reach the mainland road grid');
const islandGoal = map.cityIsland.city.center;
const islandPath = game._roadPath(start.x, start.y, islandGoal.x, islandGoal.y);
assert.ok(islandPath && islandPath.length > 0, 'the road graph should connect RoxTown to Port Meridian');
assert.ok(islandPath.some(([x]) => x >= map.cityIsland.x * S.TILE), 'the vehicle route should cross the causeway and reach the new island');
for (const [x, y] of islandPath) assert.equal(S.tileW(map, x, y), T.ROAD, 'the Port Meridian route must remain on drivable streets');
function assertMainlandRoadConnectivity(m, label) {
  const roadReach = new Uint8Array(m.w * m.h), roadQueue = new Int32Array(m.w * m.h), roadStart = m.mainland.gateY * m.w + m.cityBounds.x1;
  assert.equal(m.tiles[roadStart], T.ROAD, `${label}: the city-to-mainland highway should start on a road tile`);
  roadReach[roadStart] = 1; roadQueue[0] = roadStart;
  for (let head = 0, tail = 1; head < tail; head++) {
    const idx = roadQueue[head], x = idx % m.w, y = (idx / m.w) | 0;
    for (const next of [x > 0 ? idx - 1 : -1, x + 1 < m.w ? idx + 1 : -1, y > 0 ? idx - m.w : -1, y + 1 < m.h ? idx + m.w : -1]) {
      if (next >= 0 && !roadReach[next] && m.tiles[next] === T.ROAD) { roadReach[next] = 1; roadQueue[tail++] = next; }
    }
  }
  for (let y = m.mainland.y; y < m.mainland.y + m.mainland.h; y++) for (let x = m.mainland.x; x < m.mainland.x + m.mainland.w; x++) {
    const idx = y * m.w + x;
    if (m.tiles[idx] === T.ROAD) assert.equal(roadReach[idx], 1, `${label}: mainland road at ${x},${y} must connect to the highway network`);
  }
  for (let y = m.cityIsland.y; y < m.cityIsland.y + m.cityIsland.h; y++) for (let x = m.cityIsland.x; x < m.cityIsland.x + m.cityIsland.w; x++) {
    const idx = y * m.w + x;
    if (m.tiles[idx] === T.ROAD) assert.equal(roadReach[idx], 1, `${label}: Port Meridian road at ${x},${y} must connect across the causeway`);
  }
  for (let idx = 0; idx < m.bridgeWater.length; idx++) if (m.bridgeWater[idx]) {
    assert.equal(m.tiles[idx], T.ROAD, `${label}: water beneath a bridge deck must remain drivable road`);
  }

  // Every two-lane street with a road on both banks of a canal should have a deck, not a jump or a dead end.
  const cityBridges = m.bridges.filter((b) => !b.mainland), cityBounds = m.cityBounds;
  const mainCrossing = cityBridges.find((b) => !b.v);
  assert.ok(mainCrossing, `${label}: the city river should have a road bridge`);
  const riverX = mainCrossing.x;
  const rowStarts = [...m.roadRows].filter((y) => y >= cityBounds.y0 + 1 && y <= cityBounds.y1 - 1
    && !m.roadRows.has(y - 1) && m.roadRows.has(y + 1));
  for (const y of rowStarts) {
    const through = S.tile(m, riverX - 1, y) === T.ROAD && S.tile(m, riverX - 1, y + 1) === T.ROAD
      && S.tile(m, riverX + 2, y) === T.ROAD && S.tile(m, riverX + 2, y + 1) === T.ROAD;
    if (!through) continue;
    assert.ok(cityBridges.some((b) => !b.v && b.x === riverX && b.y === y), `${label}: through street row ${y} needs a bridge deck`);
    for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
      const idx = (y + dy) * m.w + riverX + dx;
      assert.equal(m.tiles[idx], T.ROAD, `${label}: bridge deck row ${y} must remain drivable`);
      assert.equal(m.bridgeWater[idx], 1, `${label}: bridge deck row ${y} must be marked over water`);
    }
  }
  if (m.islands > 1) {
    const sideCrossing = cityBridges.find((b) => b.v);
    assert.ok(sideCrossing, `${label}: the side canal should have a road bridge`);
    const riverY = sideCrossing.y;
    const colStarts = [...m.roadCols].filter((x) => x >= cityBounds.x0 + 1 && x < riverX
      && !m.roadCols.has(x - 1) && m.roadCols.has(x + 1));
    for (const x of colStarts) {
      const through = S.tile(m, x, riverY - 1) === T.ROAD && S.tile(m, x + 1, riverY - 1) === T.ROAD
        && S.tile(m, x, riverY + 2) === T.ROAD && S.tile(m, x + 1, riverY + 2) === T.ROAD;
      if (!through) continue;
      assert.ok(cityBridges.some((b) => b.v && b.x === x && b.y === riverY), `${label}: through street column ${x} needs a side-canal bridge`);
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
        const idx = (riverY + dy) * m.w + x + dx;
        assert.equal(m.tiles[idx], T.ROAD, `${label}: side bridge deck column ${x} must remain drivable`);
        assert.equal(m.bridgeWater[idx], 1, `${label}: side bridge deck column ${x} must be marked over water`);
      }
    }
  }
}

assertMainlandRoadConnectivity(map, 'main GTR fixture');
for (const size of [0, 1, 2]) for (const islands of [0, 1, 2]) for (const probeSeed of [1, 42, 20261207, 949]) {
  assertMainlandRoadConnectivity(S.genMap(probeSeed, { size, islands }), `size ${size}, islands ${islands}, seed ${probeSeed}`);
}

// Tank throttle regression: the server/shared physics must make forward progress from a cold stop on asphalt.
const road = map.tiles.findIndex((t) => t === T.ROAD), tx = road % map.w, ty = (road / map.w) | 0;
const tank = { t: S.TANK, x: (tx + 0.5) * S.TILE, y: (ty + 0.5) * S.TILE, a: 0, vx: 0, vy: 0, z: 0, vz: 0, drv: true, dead: false, hp: S.CARS[S.TANK].hp };
for (let i = 0; i < 60; i++) S.stepCar(map, tank, K.UP, S.DT);
assert.ok(Math.hypot(tank.vx, tank.vy) > 130, 'the tank should accelerate reliably during the first second');

// A civilian outside player interest stays in its chunk, takes a low-cost step, and wakes when someone returns.
const npcGame = S.createGame({ seed, mapSize: 1, islands: 2, bots: 0, peds: 0, traffic: 0, police: false });
const npcConn = npcGame.connect(() => {});
npcConn.message({ t: 'j', n: 'ChunkTester', c: S.PLAYER_COLORS[0] });
for (let i = 0; i < 24; i++) npcGame.step();
const npcPlayer = npcConn.player;
let fieldTile = null;
for (let y = 4; y < 4 + npcGame.map.mainland.h && !fieldTile; y++) for (let x = npcGame.map.mainland.x; x < npcGame.map.mainland.x + npcGame.map.mainland.w; x++) {
  if (S.tile(npcGame.map, x, y) !== T.FIELD) continue;
  if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => [T.GRASS, T.ROAD, T.FIELD, T.PAVE].includes(S.tile(npcGame.map, x + dx, y + dy)))) { fieldTile = { x, y }; break; }
}
assert.ok(fieldTile, 'the mainland should have walkable field edges for the low-cost NPC simulation');
const sleeping = { id: 900001, kind: 0, x: (fieldTile.x + 0.5) * S.TILE, y: (fieldTile.y + 0.5) * S.TILE, a: 0, hp: 30, sp: 40, mv: 0, dx: 0, dy: 0, panic: 0, fx: 0, fy: 0, fire: 0, kx: 0, ky: 0, idle: 0 };
npcGame.npcs.set(sleeping.id, sleeping);
const sleepingStart = [sleeping.x, sleeping.y];
npcGame.step();
assert.equal(npcGame.npcs.has(sleeping.id), false, 'the far NPC should leave the full-cost active set, not be deleted');
assert.ok(npcGame._sleepingNpcs().some((n) => n.id === sleeping.id), 'the NPC should persist in its sleeping chunk');
for (let i = 0; i < 120; i++) npcGame.step();
assert.ok(sleeping.x !== sleepingStart[0] || sleeping.y !== sleepingStart[1], 'sleeping NPCs should continue a lightweight wander');
npcPlayer.ped.x = sleeping.x; npcPlayer.ped.y = sleeping.y;
npcGame.step();
assert.equal(npcGame.npcs.has(sleeping.id), true, 'the NPC should wake before a player reaches its chunk');
assert.equal(npcGame._sleepingNpcs().some((n) => n.id === sleeping.id), false, 'a woken NPC should be removed from the sleeping store');

// Deterministic generation is also the persistence key: a reload with the same seed reproduces the tile stream.
const reload = S.genMap(seed, { size: 1, islands: 2 });
assert.deepEqual(reload.tiles, map.tiles, 'the same version/seed/options should reload identical terrain');
assert.deepEqual(reload.mainland.towns, map.mainland.towns, 'mainland settlements should be stable across reloads');
assert.deepEqual(reload.cityIsland, map.cityIsland, 'the new island, city grid, and buildings should be stable across reloads');

console.log('RoxTown GTR world tests passed (mainland, bridge rails, shoreline, road-only routes, tank throttle, deterministic reload).');
