import assert from 'node:assert/strict';
import { parseSurvivalSave, readSurvivalSave, writeSurvivalSave, SURVIVAL_SAVE_KEY } from '../src/zone/survivalSave.ts';

const values = new Map();
const storage = {
  getItem: (key) => values.get(key) ?? null,
  setItem: (key, value) => values.set(key, value),
};
const save = { inventory: { wood: 4, food: 1 }, openedChests: ['10,20,30'], blocks: [10, 20, 30, 0, 11, 21, 31, 42] };
assert.equal(writeSurvivalSave(save, storage), true);
assert.deepEqual(readSurvivalSave(storage), save);
assert.equal(values.has(SURVIVAL_SAVE_KEY), true);
assert.equal(parseSurvivalSave('{broken'), null);
assert.deepEqual(parseSurvivalSave(JSON.stringify({ inventory: { wood: -2, unknown: 4, food: 1.8 }, openedChests: ['bad', '1,2,3'], blocks: [1, 2, 3, 4] })), {
  inventory: { food: 1 }, openedChests: ['1,2,3'], blocks: [1, 2, 3, 4],
});
console.log('✓ survival save: inventory, block edits and opened chests round-trip safely');
