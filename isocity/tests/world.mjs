import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.js';
import { CITIES, CITY_COUNT, GATE_ROW, directionTo, neighbour, savedCity, terrainBoundary, urbanCell, exitDirection } from '../src/world.js';
import { CITY_SIZE, ROAD, BLOCKS, buildCity } from '../src/city.js';
import { DEPOTS, offers, initialState, takeJob, advanceJob, jobInfo } from '../src/logistics.js';
function rng(seed) { let s = seed; return { next() { s = (Math.imul(s,1664525)+1013904223)>>>0; return s / 4294967296; } }; }
assert.equal(CITY_COUNT, 11);
assert.equal(new Set(CITIES).size, 11);
assert.equal(savedCity({}), 0);
assert.equal(savedCity({ city: 3 }), 3);
assert.equal(savedCity({ city: 99 }), 0);
assert.equal(exitDirection(116, -10.5, 2, -10.5, CITY_SIZE, ROAD), 1);
assert.equal(exitDirection(-116, -10.5, -2, -10.5, CITY_SIZE, ROAD), -1);
assert.equal(exitDirection(116, 0, 2, -10.5, CITY_SIZE, ROAD), 0);
assert.equal(exitDirection(116, -10.5, -2, -10.5, CITY_SIZE, ROAD), 0);
for (let from = 0; from < CITY_COUNT; from++) for (let dest = 0; dest < CITY_COUNT; dest++) {
  let at = from;
  for (let n = 0; at !== dest && n < CITY_COUNT; n++) at = neighbour(at, directionTo(at, dest));
  assert.equal(at, dest, `${CITIES[from]} → ${CITIES[dest]} достигается`);
}
const outlines = new Set();
for (let id = 1; id < CITY_COUNT; id++) {
  const boundary = terrainBoundary(id, CITY_SIZE);
  assert.equal(boundary.length, 20);
  outlines.add(JSON.stringify(boundary));
  const city = buildCity(new THREE.Scene(), rng(id), id);
  assert.equal(city.id, id);
  assert.equal(city.group.children[1].geometry.type, 'ShapeGeometry');
  assert.deepEqual(city.group.children[1].userData.irregularBoundary, boundary);
  assert.ok(city.blocks.length > 30 && city.blocks.length < BLOCKS * BLOCKS);
  assert.ok(!urbanCell(id, 0, 0, BLOCKS));
  assert.ok(city.roadZ[GATE_ROW] !== undefined);
  assert.ok(DEPOTS.some(d => d.city === id));
}
assert.equal(outlines.size, 10);
const s = initialState();
assert.equal(takeJob(s, 8), null);
assert.equal(advanceJob(s, 'warehouse').type, 'pickup');
assert.equal(advanceJob(s, 'city-1').type, 'delivery');
assert.equal(s.completed, 1);
assert.ok(offers(s).length >= 18 && jobInfo(s) === null);
console.log('Мир: 10 разных городов, неровные границы, кольцевые выезды, доставка и совместимость сохранений');
