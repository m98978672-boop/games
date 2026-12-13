import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.js';
import { buildCity, BLOCKS, BLOCK, ROAD, CITY_SIZE } from '../src/city.js';
import { DEALER, DEPOTS, offers, initialState } from '../src/logistics.js';

function rng(seed) {
  let s = seed;
  return { next() { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; } };
}
function footprint(o) { return new THREE.Box3().setFromObject(o); }
function overlap(a, b, tolerance = 1e-4) {
  return Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x) > tolerance &&
    Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z) > tolerance;
}
assert.equal(BLOCKS, 11);
assert.equal(CITY_SIZE, 238);
for (const seed of [1, 42, 20261213]) {
  const city = buildCity(new THREE.Scene(), rng(seed));
  city.group.updateMatrixWorld(true);
  assert.equal(city.blocks.length, 121);
  const surfaces = city.group.children.filter(o => o.userData.roadSurface);
  assert.equal(surfaces.length, 2 * (BLOCKS + 1) * BLOCKS + (BLOCKS + 1) ** 2);
  const bounds = surfaces.map(footprint);
  for (let i = 0; i < bounds.length; i++) for (let j = i + 1; j < bounds.length; j++) {
    assert.ok(!overlap(bounds[i], bounds[j]), `seed ${seed}: дороги ${i} и ${j} не должны перекрываться`);
  }
  const base = city.group.children[0], ground = city.group.children[1];
  assert.ok(footprint(base).max.y < ground.position.y, 'земля не совпадает с подставкой');
  for (const block of city.blocks) {
    if (block.type !== 'park' && block.type !== 'river') assert.ok(block.buildings.length, `квартал ${block.bi},${block.bj} не пустой`);
    const contents = block.group.children.slice(2).map(footprint);
    for (const box of contents) {
      assert.ok(box.min.x >= block.cx - BLOCK / 2 - 1e-4 && box.max.x <= block.cx + BLOCK / 2 + 1e-4);
      assert.ok(box.min.z >= block.cz - BLOCK / 2 - 1e-4 && box.max.z <= block.cz + BLOCK / 2 + 1e-4);
    }
    for (let i = 0; i < contents.length; i++) for (let j = i + 1; j < contents.length; j++) {
      assert.ok(!overlap(contents[i], contents[j]), `seed ${seed}: объекты квартала ${block.bi},${block.bj} пересекаются`);
    }
  }
  // Координаты старых точек и игроков остаются на прежних дорогах.
  assert.equal(city.roadX[DEALER.i], -52.5);
  assert.equal(city.roadZ[DEALER.j], -10.5);
  assert.equal(city.roadX[DEPOTS.find(d => d.id === 'warehouse').i], -52.5);
  for (const site of [DEALER, ...DEPOTS.filter(site => !site.remote)]) assert.ok(city.roadX[site.i] !== undefined && city.roadZ[site.j] !== undefined);
}
assert.ok(offers(initialState()).some(job => job.from === 'west' || job.to === 'east'));
console.log('Город: 121 квартал, непересекающиеся дороги и объекты, сохранённые старые маршруты');
