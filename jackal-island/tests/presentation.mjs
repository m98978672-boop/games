import assert from 'node:assert/strict';
import { BLOCK_MODELS } from '../src/render/blockmodels.js';

for (const name of ['campfire', 'cactus', 'drum']) {
  const faces = BLOCK_MODELS[name];
  assert.ok(faces.length > 0, `${name} must have a model`);
  for (const face of faces) {
    assert.equal(face.pts.length, 4);
    for (const point of face.pts) {
      assert.equal(point.length, 3);
      for (const coordinate of point) {
        assert.ok(Number.isFinite(coordinate), `${name} contains a non-finite coordinate`);
        assert.ok(coordinate >= 0 && coordinate <= 1, `${name} has a vertex outside its block: ${coordinate}`);
      }
    }
  }
}
assert.ok(BLOCK_MODELS.cactus.length >= 18, 'cactus should have a shaped trunk and arms, not six overlapping planes');
for (const face of BLOCK_MODELS.cactus) {
  const xs = face.pts.map((point) => point[0]);
  const zs = face.pts.map((point) => point[2]);
  assert.ok(Math.max(...xs) - Math.min(...xs) <= 0.5, 'cactus contains a full-width side plane');
  assert.ok(Math.max(...zs) - Math.min(...zs) <= 0.5, 'cactus contains a full-depth side plane');
}
console.log('✓ presentation: campfire, cactus and drum models stay inside their blocks');
