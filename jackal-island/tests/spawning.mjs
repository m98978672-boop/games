import assert from 'node:assert/strict';
import { Game, SPAWN_RULES } from '../src/game/game.js';

const game = new Game({ difficulty: 'normal' });
game.start();
const status = game.spawnStatus();
assert.equal(status.animals, 38, 'initial wildlife population is fixed and visible');
assert.equal(status.animalMax, SPAWN_RULES.wildlifeGlobalMax);
assert.equal(status.wolfTarget, SPAWN_RULES.wolfNearTarget);
assert.equal(game.ambientTimer, SPAWN_RULES.wildlifeInterval);
assert.equal(game.wolfTimer, SPAWN_RULES.wolfInterval);

// One scheduled tick adds at most one animal, never a random wave.
const before = game.entities.length;
game.ambientTimer = 0;
game.ambient(0);
assert.ok(game.entities.length <= before + 1, 'wildlife tick must be capped at one');
assert.equal(game.ambientTimer, SPAWN_RULES.wildlifeInterval);

// Daytime never creates the special night wolf pack.
game.setClock(12);
const nightBefore = game.entities.filter((e) => e.night).length;
game.wolfTimer = 0;
game.ambient(0);
assert.equal(game.entities.filter((e) => e.night).length, nightBefore);

// A saved game remains compatible with the larger map and new spawn timers.
const save = game.serialize();
const loaded = new Game({ difficulty: 'normal' });
loaded.start(save);
assert.ok(loaded.spawnStatus().animalMax > 0);
assert.equal(loaded.ambientTimer, SPAWN_RULES.wildlifeInterval);
console.log('✓ spawning: fixed intervals, population caps, night rule and save compatibility');
