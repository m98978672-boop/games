'use strict';

const assert = require('node:assert/strict');
const WorldTransfer = require('../shared/world-transfer.js');

const original = [
  { id: 7, bId: 5, face: 2, u: 0.3754, floor: 3, stage: 2, damage: 68.4 },
  { id: 8, bId: 6, face: 0, u: 0.03, floor: 0, stage: 1, damage: 0 },
];
const encoded = WorldTransfer.encodeWallDamage(original);
assert.deepEqual(WorldTransfer.decodeWallDamage(encoded), [
  { id: 7, bId: 5, face: 2, u: 0.375, floor: 3, stage: 2, damage: 68 },
  { id: 8, bId: 6, face: 0, u: 0.03, floor: 0, stage: 1, damage: 0 },
], 'wall state should round-trip through the compact host-migration representation');

const legacy = [12, 4, 1, 625, 2, 3].map((value) => value.toString(36)).join('.');
assert.deepEqual(WorldTransfer.decodeWallDamage([legacy]), [
  { id: 12, bId: 4, face: 1, u: 0.625, floor: 2, stage: 3, damage: 0 },
], 'six-field host snapshots from older versions remain readable');

const many = Array.from({ length: WorldTransfer.MAX_WALL_DAMAGE + 4 }, (_, i) => ({
  id: i + 1, bId: 0, face: i % 4, u: 0.5, floor: 0, stage: 1, damage: 0,
}));
assert.equal(WorldTransfer.decodeWallDamage(WorldTransfer.encodeWallDamage(many)).length, WorldTransfer.MAX_WALL_DAMAGE,
  'handoffs should stay within the simulation wall-damage cap');
assert.deepEqual(WorldTransfer.decodeWallDamage(['not-a-record', '1.2.9.0.0.1', '1.2.0.0.0.1.0', '1.2.0.0.0.1.0']), [
  { id: 1, bId: 2, face: 0, u: 0, floor: 0, stage: 1, damage: 0 },
], 'malformed, out-of-range, and duplicate transfer rows should be dropped');
assert.deepEqual(WorldTransfer.encodeWallDamage([{ id: -1 }]), [], 'invalid marks should never be published');

console.log('RoxTown room state-transfer test passed (wall damage survives host handoff).');
