import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.js';
import { PLAYER_LANE, nearestRoadLine, laneCenter, alignSavedPosition, lanePoint, intersectionAnchor } from '../src/lanes.js';
import { worldMapData, BIOME_COLORS } from '../src/world-map.js';
import { CITY_SIZE, ROAD, BLOCKS, buildCity } from '../src/city.js';
import { CITIES, CITY_COUNT, neighbour, citySectionTarget, BIOME_NAMES } from '../src/world.js';
import { rectanglesOverlap } from '../src/incidents.js';
function rng(seed) { let s = seed; return { next() { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; } }; }
const city = buildCity(new THREE.Scene(), rng(21), 0);
assert.equal(PLAYER_LANE, 1.7);
assert.equal(nearestRoadLine([-21, 0, 21], 3), 0);
assert.equal(laneCenter('x', 1, 0), 1.7);
assert.equal(laneCenter('x', -1, 0), -1.7);
assert.equal(laneCenter('z', 1, 0), -1.7);
assert.equal(laneCenter('z', -1, 0), 1.7);
const at = { x: city.roadX[3], z: city.roadZ[5] };
assert.deepEqual(alignSavedPosition(at, 0, city), { x: at.x, z: at.z + PLAYER_LANE });
assert.deepEqual(alignSavedPosition(at, Math.PI, city), { x: at.x, z: at.z - PLAYER_LANE });
assert.deepEqual(alignSavedPosition(at, Math.PI / 2, city), { x: at.x - PLAYER_LANE, z: at.z });
assert.deepEqual(alignSavedPosition(at, -Math.PI / 2, city), { x: at.x + PLAYER_LANE, z: at.z });
assert.deepEqual(alignSavedPosition({ x: 20, z: 7 }, Math.PI, { isRoute: true, roadZ: [-10.5] }), { x: 20, z: -12.2 });
// На прямом участке поперечная координата неизменна на всём протяжении.
const straight = { axis: 'x', start: -52.5, distance: 21, crossStart: at.z + PLAYER_LANE, lane: at.z + PLAYER_LANE };
for (let i = 0; i <= 21; i++) assert.equal(lanePoint(straight, straight.start + i).z, straight.lane);
// На повороте плавно смещаемся в правую полосу новой дороги, без выхода за края.
const turn = { axis: 'z', start: at.z + PLAYER_LANE, distance: 19.3, crossStart: at.x, lane: at.x + PLAYER_LANE };
assert.equal(lanePoint(turn, turn.start).x, turn.crossStart);
assert.equal(lanePoint(turn, turn.start - 6).x, turn.lane);
for (let i = 0; i <= 6; i++) { const p = lanePoint(turn, turn.start - i); assert.ok(p.x >= at.x && p.x <= turn.lane); }
const intersection = { x: at.x, z: at.z + PLAYER_LANE };
assert.equal(intersectionAnchor(intersection, 'z', city.roadX, city.roadZ, ROAD), at.z);
assert.equal(citySectionTarget(intersectionAnchor(intersection, 'z', city.roadX, city.roadZ, ROAD), city.roadZ, -1), city.roadZ[4]);
for (const hazard of city.hazards) for (const dir of [-1, 1]) for (const width of [1.9, 2.2]) {
  const vehicle = { x: hazard.x, z: laneCenter('x', dir, city.roadZ[2]), heading: 0, length: 4, width };
  assert.equal(rectanglesOverlap(vehicle, { x: hazard.x, z: hazard.z, heading: 0, length: hazard.radius * 2, width: hazard.radius * 2 }), false, 'дорожные работы не блокируют полосу');
}
for (let i = 0; i < CITY_COUNT; i++) {
  const map = worldMapData({ type: 'city', id: i }, { x: 0, z: 0 }, CITY_SIZE, ROAD, neighbour(i, 1));
  assert.equal(map.nodes.length, CITY_COUNT); assert.equal(map.edges.length, CITY_COUNT);
  assert.equal(map.nodes[i].name, CITIES[i]); assert.equal(map.nodes[neighbour(i, 1)].selected, true);
  assert.deepEqual(map.marker, { x: map.nodes[i].x, y: map.nodes[i].y });
  assert.equal(map.edges[i].to.id, neighbour(i, 1));
  assert.equal(map.edges[i].biomes.length, 5);
  for (const e of map.edges) for (const biome of e.biomes) assert.ok(BIOME_COLORS[biome] && BIOME_NAMES[biome]);
  const half = (CITY_SIZE - ROAD) / 2;
  const left = worldMapData({ type: 'route', edge: i }, { x: -half }, CITY_SIZE, ROAD);
  const right = worldMapData({ type: 'route', edge: i }, { x: half }, CITY_SIZE, ROAD);
  assert.equal(left.marker.x, left.nodes[i].x); assert.equal(left.marker.y, left.nodes[i].y);
  assert.equal(right.marker.x, right.nodes[neighbour(i, 1)].x); assert.equal(right.marker.y, right.nodes[neighbour(i, 1)].y);
  const middle = worldMapData({ type: 'route', edge: i }, { x: 0 }, CITY_SIZE, ROAD);
  assert.equal(middle.marker.t, 0.5);
}
assert.equal(city.roadX.length, BLOCKS + 1);
console.log('Полосы, повороты, старые сохранения и общая карта всех городов проверены');
