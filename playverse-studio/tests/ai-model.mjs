import assert from 'node:assert/strict';
import { chooseBotAction, createDefaultBotConfig, validateBotConfig } from '../bot-ai.js';
import { createWedgeGeometry } from '../mesh-primitives.js';

const defaults = createDefaultBotConfig();
assert.equal(validateBotConfig(defaults).ok, true);
assert.equal(chooseBotAction(defaults, 4), 'follow');
assert.equal(chooseBotAction(defaults, 40), 'patrol');
assert.equal(chooseBotAction({ ...defaults, enabled: false }, 0), 'hold');
assert.equal(chooseBotAction({ ...defaults, rules: [{ condition: 'playerNear', action: 'flee' }] }, 3), 'flee');
assert.equal(chooseBotAction({ ...defaults, rules: [{ condition: 'playerNear', action: 'flee' }] }, 9), 'hold');
assert.equal(validateBotConfig({ ...defaults, speed: 1000 }).config.speed, 20, 'bot sliders are bounded');
assert.equal(validateBotConfig({ ...defaults, rules: [{ condition: 'always', action: 'fetch' }] }).ok, false, 'arbitrary bot actions are rejected');

const wedge = createWedgeGeometry();
assert.equal(wedge.positions.length / 3, 24, 'wedge is triangulated with flat-shaded vertices');
assert.equal(wedge.normals.length, wedge.positions.length);
assert.equal(wedge.indices.length, wedge.positions.length / 3);
for (const value of wedge.positions) assert.ok(value >= -0.5 && value <= 0.5);
for (let index = 0; index < wedge.normals.length; index += 3) {
  const length = Math.hypot(wedge.normals[index], wedge.normals[index + 1], wedge.normals[index + 2]);
  assert.ok(Math.abs(length - 1) < 1e-5, 'wedge normals must be normalized');
}

console.log('AI/modeling: bounded priority behavior rules and wedge mesh geometry passed');
