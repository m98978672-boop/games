'use strict';

const assert = require('node:assert/strict');
const S = require('../shared/game.js');

const TYPES = ['market', 'clinic', 'armory', 'dealer', 'home'];
const SEEDS = [...Array.from({ length: 25 }, (_, seed) => seed), 20261207, 0x7fffffff, 0xffffffff];

for (const size of [0, 1, 2]) {
  for (const seed of SEEDS) {
    const map = S.genMap(seed, { size, islands: 1 });
    const city = map.cityIsland;
    assert.ok(city && city.city && city.name === 'PORT MERIDIAN', `size ${size}, seed ${seed}: Port Meridian should be generated`);
    const { x0, y0, x1, y1 } = city.city.bounds;
    const cityBuildings = map.buildings.filter((building) => building.x >= x0 && building.y >= y0
      && building.x + building.w <= x1 + 1 && building.y + building.h <= y1 + 1);
    const storeTiles = new Set();
    const stores = map.stores.filter((store) => store.district === 'PORT MERIDIAN');
    const message = `Port Meridian size ${size}, seed ${seed}`;

    assert.deepEqual([...stores.map((store) => store.type)].sort(), TYPES.slice().sort(),
      `${message}: all five services should be present exactly once`);
    assert.equal(new Set(stores.map((store) => store.id)).size, TYPES.length, `${message}: service IDs should be unique`);
    assert.equal(new Set(stores.map((store) => store.b)).size, TYPES.length, `${message}: stores should not share a building`);

    for (const store of stores) {
      const building = map.buildings[store.b];
      assert.ok(building && cityBuildings.includes(building), `${message}: ${store.type} should reference a Port Meridian building`);
      assert.ok(building.x >= x0 && building.y >= y0 && building.x + building.w <= x1 + 1 && building.y + building.h <= y1 + 1,
        `${message}: ${store.type} should remain inside the city bounds`);
      assert.equal(S.tile(map, building.x, building.y), S.T.BUILD, `${message}: ${store.type}'s footprint should be solid building tiles`);
      const entryX = Math.floor((store.x - store.wx * 14) / S.TILE);
      const entryY = Math.floor((store.y - store.wy * 14) / S.TILE);
      assert.equal(Math.floor(store.x / S.TILE), entryX, `${message}: ${store.type}'s prompt should sit on its entrance pavement`);
      assert.equal(Math.floor(store.y / S.TILE), entryY, `${message}: ${store.type}'s prompt should sit on its entrance pavement`);
      assert.equal(S.tile(map, entryX, entryY), S.T.PAVE, `${message}: ${store.type}'s entrance should be paved`);
      assert.equal(S.tile(map, entryX - store.wx, entryY - store.wy), S.T.ROAD,
        `${message}: ${store.type}'s entrance should face a road`);
      assert.equal(S.tile(map, entryX + store.wx, entryY + store.wy), S.T.BUILD,
        `${message}: ${store.type}'s entrance should face its linked building`);
      const tileKey = `${entryX}:${entryY}`;
      assert.ok(!storeTiles.has(tileKey), `${message}: no two services should occupy the same entrance tile`);
      storeTiles.add(tileKey);
    }

    for (let i = 0; i < cityBuildings.length; i++) {
      const a = cityBuildings[i];
      for (let y = a.y; y < a.y + a.h; y++) for (let x = a.x; x < a.x + a.w; x++) {
        assert.equal(S.tile(map, x, y), S.T.BUILD, `${message}: building ${a.id} should own its complete solid footprint`);
        assert.equal(map.treeGrid.has(y * map.w + x), false, `${message}: building ${a.id} must not overlap a tree`);
      }
      for (let y = a.y - 1; y <= a.y + a.h; y++) for (let x = a.x - 1; x <= a.x + a.w; x++) {
        if (x === a.x - 1 || x === a.x + a.w || y === a.y - 1 || y === a.y + a.h) {
          assert.equal(S.tile(map, x, y), S.T.PAVE, `${message}: building ${a.id} should have a clear paved access buffer`);
        }
      }
      for (let j = i + 1; j < cityBuildings.length; j++) {
        const b = cityBuildings[j];
        const overlap = a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
        assert.equal(overlap, false, `${message}: buildings ${a.id} and ${b.id} must not overlap`);
      }
    }
    for (let i = 0; i < stores.length; i++) for (let j = i + 1; j < stores.length; j++) {
      const distance = Math.hypot(stores[i].x - stores[j].x, stores[i].y - stores[j].y);
      assert.ok(distance >= 2 * S.TILE, `${message}: ${stores[i].type} and ${stores[j].type} prompts must not overlap`);
    }
  }
}

console.log(`RoxTown Port Meridian regression passed (${SEEDS.length} seeds across all city sizes; five unique, road-facing stores, clear building footprints).`);
