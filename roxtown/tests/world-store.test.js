'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const S = require('../shared/game.js');
const WorldStore = require('../shared/world-store.js');

const seed = 468201;
const initial = S.createGame({ seed, mapSize: 0, islands: 1, bots: 0, peds: 0, traffic: 0, police: false,
  wallDamage: [{ id: 12, bId: 0, face: 2, u: 0.42, floor: 0, stage: 2, damage: 50 }] });
assert.equal(initial.wallDamage.size, 1, 'a valid persisted wall mark should restore into the simulation');
const mark = [...initial.wallDamage.values()][0];
const saved = WorldStore.snapshot(initial, S.MAP_VERSION);
assert.equal(saved.chunkTiles, S.CHUNK_TILES, 'mutable world state is organized using the shared chunk size');
assert.equal(saved.chunks.length, 1, 'wall changes are grouped into their owning chunk');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'roxtown-world-store-'));
const file = path.join(dir, 'world-save.json');
try {
  WorldStore.save(file, initial, S.MAP_VERSION);
  const loaded = WorldStore.load(file, S.MAP_VERSION);
  assert.ok(loaded, 'world metadata and changed chunks should survive an atomic file round trip');
  assert.equal(loaded.seed, seed);
  assert.deepEqual(loaded.wallDamage, [{ id: 12, bId: 0, face: 2, u: 0.42, floor: 0, stage: 2, damage: 50 }]);
  assert.equal(WorldStore.load(file, 'different-map-version'), null, 'old chunk deltas must not be applied to a changed map layout');

  const reloaded = S.createGame({ seed, mapSize: 0, islands: 1, bots: 0, peds: 0, traffic: 0, police: false, wallDamage: loaded.wallDamage });
  assert.deepEqual([...reloaded.wallDamage.values()].map(({ id, bId, face, u, floor, stage, damage }) => ({ id, bId, face, u, floor, stage, damage })),
    [{ id: mark.id, bId: mark.bId, face: mark.face, u: mark.u, floor: mark.floor, stage: mark.stage, damage: mark.damage }],
    'the seed-rebuilt world should restore its chunk-local wall state');
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}

let worldChanges = 0;
const mutable = S.createGame({ seed, mapSize: 0, islands: 1, bots: 0, peds: 0, traffic: 0, police: false, onWorldChange: () => worldChanges++ });
assert.ok(mutable._damageBuilding(mutable.map.buildings[0].id, 0, 0.5, 0, 50), 'a building hit should mutate persisted wall state');
assert.equal(worldChanges, 1, 'world mutations should notify the server so it can flush promptly');

console.log('RoxTown world persistence test passed (seeded reload, chunk-local wall state, and dirty notifications).');
