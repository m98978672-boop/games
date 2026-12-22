import assert from 'node:assert/strict';
import { RADIATION_SAFE, radiationDamage } from '../src/zone/radiation.ts';

assert.equal(radiationDamage(0.12, 10), 0, 'normal background must be safe');
assert.equal(radiationDamage(RADIATION_SAFE, 10), 0);
assert.ok(radiationDamage(38, 1) > 1, 'the red forest must damage the player');
assert.ok(radiationDamage(900, 0.05) > 1, 'the reactor must be able to kill quickly');
assert.equal(radiationDamage(900, -1), 0, 'negative time cannot heal or damage');
console.log('✓ radiation: safe background, hot-spot damage and lethal reactor dose');
