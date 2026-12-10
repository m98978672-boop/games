'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const S = require('../shared/game.js');
const WorldStore = require('../shared/world-store.js');

const seed = 468201;
const identity = '2a8f1d4c7b6e5093a1c2d3e4f5061728';
const savedPosition = { ...S.genMap(seed, { size: 0, islands: 1 }).spawns[0] };
const initial = S.createGame({ seed, mapSize: 0, islands: 1, bots: 0, peds: 0, traffic: 0, police: false,
  wallDamage: [{ id: 12, bId: 0, face: 2, u: 0.42, floor: 0, stage: 2, damage: 50 }],
  profiles: [{ id: identity, cash: 4321, frags: 12, deaths: 3, score: 9876, home: -1, w: S.FISTS, inv: [41, 7, 0, 0, 0, 0, 0, 0, 0], position: savedPosition }],
  story: { run: 7, mission: 2, phase: 'free-roam', status: 'active', revision: 4 },
});
assert.equal(initial.wallDamage.size, 1, 'a valid persisted wall mark should restore into the simulation');
const mark = [...initial.wallDamage.values()][0];
const purchased = [...initial.cars.values()].find((car) => !car.home && car.t < S.CARS.length);
assert.ok(purchased, 'the fixture should contain a persistent parked vehicle to mark as purchased');
purchased.owner = `id:${identity}`; purchased.stolen = true; purchased.theftCount = 2;
const purchasedPose = { id: purchased.id, x: purchased.x, y: purchased.y, owner: purchased.owner };
const saved = WorldStore.snapshot(initial, S.MAP_VERSION);
assert.equal(saved.chunkTiles, S.CHUNK_TILES, 'mutable world state is organized using the shared chunk size');
assert.equal(saved.chunks.length, 1, 'wall changes are grouped into their owning chunk');
assert.ok(saved.vehicles.some((car) => car.id === purchasedPose.id && car.owner === `id:${identity}` && car.stolen), 'purchased vehicle ownership and theft state should be saved');
assert.deepEqual(saved.story, { run: 7, mission: 2, phase: 'free-roam', status: 'active', revision: 4, phaseAt: 0 }, 'shared story state should be normalized for restart');
assert.equal(saved.profiles.find((profile) => profile.id === identity).w, S.FISTS, 'the profile keeps the fists weapon slot');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'roxtown-world-store-'));
const file = path.join(dir, 'world-save.json');
try {
  WorldStore.save(file, initial, S.MAP_VERSION);
  const loaded = WorldStore.load(file, S.MAP_VERSION);
  assert.ok(loaded, 'world metadata and changed chunks should survive an atomic file round trip');
  assert.equal(loaded.seed, seed);
  assert.deepEqual(loaded.wallDamage, [{ id: 12, bId: 0, face: 2, u: 0.42, floor: 0, stage: 2, damage: 50 }]);
  assert.equal(loaded.vehicles.find((car) => car.id === purchasedPose.id).x, purchasedPose.x, 'a parked/purchased vehicle position survives file storage');
  assert.equal(loaded.vehicles.find((car) => car.id === purchasedPose.id).owner, purchasedPose.owner, 'the purchase owner is retained in the save');
  assert.equal(loaded.profiles.find((profile) => profile.id === identity).cash, 4321, 'profile wallets survive a save/load round trip');
  assert.deepEqual(loaded.story, saved.story, 'the saved city story survives file storage');
  assert.equal(WorldStore.load(file, 'different-map-version'), null, 'old chunk deltas must not be applied to a changed map layout');

  const reloaded = S.createGame({ seed, mapSize: 0, islands: 1, bots: 0, peds: 0, traffic: 0, police: false,
    wallDamage: loaded.wallDamage, vehicles: loaded.vehicles, profiles: loaded.profiles, story: loaded.story });
  assert.deepEqual([...reloaded.wallDamage.values()].map(({ id, bId, face, u, floor, stage, damage }) => ({ id, bId, face, u, floor, stage, damage })),
    [{ id: mark.id, bId: mark.bId, face: mark.face, u: mark.u, floor: mark.floor, stage: mark.stage, damage: mark.damage }],
    'the seed-rebuilt world should restore its chunk-local wall state');
  const restoredCar = reloaded.cars.get(purchasedPose.id);
  assert.ok(restoredCar, 'a purchased car should be reinstated in the simulation');
  assert.equal(restoredCar.x, purchasedPose.x); assert.equal(restoredCar.y, purchasedPose.y);
  assert.equal(restoredCar.owner, purchasedPose.owner); assert.equal(restoredCar.stolen, true);
  assert.equal(reloaded.story.phase, 'free-roam'); assert.equal(reloaded.story.mission, 2);
  const messages = [], connection = reloaded.connect((message) => messages.push(JSON.parse(message)));
  connection.message({ t: 'j', n: 'A different display name', peer: 'temporary-peer-B', identity });
  for (let i = 0; i < 24; i++) reloaded.step();
  const returning = connection.player;
  assert.equal(returning.cash, 4321); assert.equal(returning.frags, 12); assert.equal(returning.deaths, 3); assert.equal(returning.score, 9876);
  assert.equal(returning.w, S.FISTS, 'a reconnect restores the saved weapon selection');
  assert.equal(returning.inv[0], 41, 'a reconnect restores the saved inventory');
  assert.ok(Math.hypot(returning.ped.x - savedPosition.x, returning.ped.y - savedPosition.y) < 20, 'the validated saved player position is restored with minor spawn/collision adjustment');
  assert.ok(messages.some((message) => message.t === 's' && message.me && message.me.lost), 'personal snapshots carry owner-only stolen-car pointer data');
  connection.close();
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}

let worldChanges = 0;
const mutable = S.createGame({ seed, mapSize: 0, islands: 1, bots: 0, peds: 0, traffic: 0, police: false, onWorldChange: () => worldChanges++ });
assert.ok(mutable._damageBuilding(mutable.map.buildings[0].id, 0, 0.5, 0, 50), 'a building hit should mutate persisted wall state');
assert.equal(worldChanges, 1, 'world mutations should notify the server so it can flush promptly');

console.log('RoxTown world persistence test passed (profiles, player position/loadout, story, purchased-car ownership/position, wall chunks, and dirty notifications).');
