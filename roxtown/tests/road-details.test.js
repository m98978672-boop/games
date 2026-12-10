const assert = require('node:assert/strict');
const S = require('../shared/shared.js');

const scenarios = [
  { seed: 20261207, size: 0, islands: 0 },
  { seed: 430123, size: 1, islands: 1 },
  { seed: 987654, size: 2, islands: 2 },
];
const totals = { manhole: 0, drain: 0, patch: 0, paper: 0, can: 0, flyer: 0 };
const surfaceTotals = { asphalt: 0, worn: 0, concrete: 0, bridge: 0 };
for (const options of scenarios) {
  const map = S.genMap(options.seed, options);
  const beforeTiles = Buffer.from(map.tiles);
  for (let ty = 0; ty < map.h; ty++) for (let tx = 0; tx < map.w; tx++) {
    const surface = S.roadSurfaceAt(map, tx, ty);
    if (S.tile(map, tx, ty) === S.T.ROAD) {
      assert.ok(Object.hasOwn(surfaceTotals, surface), `road tiles should use a supported surface variant, got ${surface}`);
      assert.equal(S.roadSurfaceAt(map, tx, ty), surface, 'road surfaces should be stable for a given seed and tile');
      surfaceTotals[surface]++;
      const vertical = map.roadCols.has(tx) && !map.roadRows.has(ty), horizontal = map.roadRows.has(ty) && !map.roadCols.has(tx);
      if (vertical && map.roadCols.has(tx + 1) && S.tile(map, tx + 1, ty) === S.T.ROAD && !map.roadRows.has(ty)) {
        const paired = S.roadSurfaceAt(map, tx + 1, ty);
        if (surface !== 'bridge' && paired !== 'bridge') assert.equal(paired, surface, 'both lanes of a street should share one surface material');
      }
      if (horizontal && map.roadRows.has(ty + 1) && S.tile(map, tx, ty + 1) === S.T.ROAD && !map.roadCols.has(tx)) {
        const paired = S.roadSurfaceAt(map, tx, ty + 1);
        if (surface !== 'bridge' && paired !== 'bridge') assert.equal(paired, surface, 'both lanes of a street should share one surface material');
      }
    } else assert.equal(surface, null, 'non-road tiles should not receive road surfaces');
    const detail = S.roadDetailAt(map, tx, ty);
    if (detail) {
      const idx = ty * map.w + tx;
      assert.equal(S.tile(map, tx, ty), S.T.ROAD, 'road details only decorate road tiles');
      assert.deepEqual(S.roadDetailAt(map, tx, ty), detail, 'road details are stable for the same seed and tile');
      assert.notEqual(map.roadCols.has(tx), map.roadRows.has(ty), 'road detail should not land on an intersection');
      assert.ok(!map.bridgeWater[idx] && !map.bridgeRail[idx], 'road detail should stay off bridge decks and rails');
      assert.ok(!map.rampAt.has(idx) && !map.riverEndAt.has(idx), 'road detail should stay clear of ramps and waterfront termini');
      assert.ok(['manhole', 'drain', 'patch'].includes(detail.kind), 'road detail kind should be supported by the renderer');
      assert.ok(detail.x >= 0 && detail.x < S.TILE && detail.y >= 0 && detail.y < S.TILE, 'detail should fit inside its tile');
      if (detail.kind === 'patch') assert.ok(detail.rx > 0 && detail.ry > 0 && Number.isFinite(detail.angle));
      totals[detail.kind]++;
    }
    const pavement = S.pavementDetailAt(map, tx, ty);
    if (pavement) {
      assert.equal(S.tile(map, tx, ty), S.T.PAVE, 'sidewalk litter only decorates pavement tiles');
      assert.deepEqual(S.pavementDetailAt(map, tx, ty), pavement, 'sidewalk details are stable for the same seed and tile');
      assert.ok(['paper', 'can', 'flyer'].includes(pavement.kind), 'pavement detail kind should be supported by the renderer');
      assert.ok(pavement.x >= 0 && pavement.x < S.TILE && pavement.y >= 0 && pavement.y < S.TILE, 'litter should fit inside its tile');
      assert.ok(Number.isFinite(pavement.angle) && pavement.scale > 0);
      if (pavement.kind !== 'paper') assert.match(pavement.color, /^#[0-9a-f]{6}$/i);
      totals[pavement.kind]++;
    }
  }
  assert.deepEqual(Buffer.from(map.tiles), beforeTiles, 'render-only detail lookup must not mutate the generated map');
}
for (const kind of Object.keys(totals)) assert.ok(totals[kind] > 0, `seeded maps should include ${kind} detail`);
for (const surface of Object.keys(surfaceTotals)) assert.ok(surfaceTotals[surface] > 0, `seeded maps should include ${surface} road surface`);
console.log('RoxTown road-detail tests passed (deterministic road surfaces, wear, and sidewalk litter).');
