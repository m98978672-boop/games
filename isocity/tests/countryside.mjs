import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.js';
import { CITIES, CITY_COUNT, neighbour, nextLocation, routeDirection, routeBiomes, routeBiomeAt, savedLocation, SECTIONS_PER_BIOME, routeSectionAt, routeSectionTarget, citySectionTarget } from '../src/world.js';
import { CITY_SIZE, ROAD } from '../src/city.js';
import { buildCountryside } from '../src/countryside.js';
import { HighwayTraffic } from '../src/traffic.js';
import { ROAD_TYPES } from '../src/road-rules.js';
import { sectionSpeed } from '../src/motion.js';
import { highwayCruiseTarget } from '../src/autotravel.js';
function rng(seed) { let s = seed; return { next() { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; } }; }
assert.deepEqual(savedLocation({ city: 3 }), { type: 'city', id: 3 });
assert.deepEqual(savedLocation({ city: 3, location: { type: 'route', edge: 4 } }), { type: 'route', edge: 4 });
assert.deepEqual(savedLocation({ city: 3, location: { type: 'route', edge: 44 } }), { type: 'city', id: 3 });
assert.equal(nextLocation({ type: 'city', id: 0 }, 0), null);
assert.equal(SECTIONS_PER_BIOME, 9);
assert.equal(citySectionTarget(0, [-21, 0, 21], 1), 21);
assert.equal(citySectionTarget(0, [-21, 0, 21], -1), -21);
assert.equal(citySectionTarget(21, [-21, 0, 21], 1), null);
assert.equal(citySectionTarget(0, [-21, 0, 21], 0), null);
let villages = 0;
for (let edge = 0; edge < CITY_COUNT; edge++) {
  const east = neighbour(edge, 1);
  assert.deepEqual(nextLocation({ type: 'city', id: edge }, 1), { type: 'route', edge });
  assert.deepEqual(nextLocation({ type: 'city', id: east }, -1), { type: 'route', edge });
  assert.deepEqual(nextLocation({ type: 'route', edge }, -1), { type: 'city', id: edge });
  assert.deepEqual(nextLocation({ type: 'route', edge }, 1), { type: 'city', id: east });
  assert.equal(routeDirection(edge, edge, 0, CITY_SIZE), -1);
  assert.equal(routeDirection(edge, east, 0, CITY_SIZE), 1);
  const zones = routeBiomes(edge);
  assert.ok(new Set(zones).size >= 3);
  const half = (CITY_SIZE - ROAD) / 2;
  for (let index = 0; index < zones.length * SECTIONS_PER_BIOME; index++) {
    const x = -half + (index + 0.5) * 2 * half / (zones.length * SECTIONS_PER_BIOME);
    const section = routeSectionAt(edge, x, CITY_SIZE, ROAD);
    assert.equal(section.index, index);
    assert.equal(section.total, 45);
    assert.equal(section.inBiome, index % 9 + 1);
    assert.equal(section.biome, zones[Math.floor(index / 9)]);
    if (index < section.total - 1) assert.equal(routeSectionAt(edge, routeSectionTarget(edge, x, 1, CITY_SIZE, ROAD), CITY_SIZE, ROAD).index, index + 1);
    if (index > 0) assert.equal(routeSectionAt(edge, routeSectionTarget(edge, x, -1, CITY_SIZE, ROAD), CITY_SIZE, ROAD).index, index - 1);
  }
  assert.equal(routeSectionTarget(edge, -half, -1, CITY_SIZE, ROAD), -(CITY_SIZE / 2 - 3));
  assert.equal(routeSectionTarget(edge, half, 1, CITY_SIZE, ROAD), CITY_SIZE / 2 - 3);
  for (const kind of ['field', 'forest', 'river', 'mountain']) assert.ok(zones.includes(kind), `${CITIES[edge]}: ${kind}`);
  if (zones.includes('village')) villages++;
  const road = buildCountryside(new THREE.Scene(), rng(edge + 11), edge);
  const zoneGroups = road.group.children.filter(o => o.userData.biome);
  assert.deepEqual(zoneGroups.map(o => o.userData.biome), zones);
  road.group.updateMatrixWorld(true);
  for (const zone of zoneGroups) {
    const sections = zone.children.filter(o => Number.isInteger(o.userData.landscapeSection));
    assert.equal(sections.length, 9, `${zone.userData.biome}: 9 благоустроенных участков`);
    for (const section of sections) {
      assert.ok(section.children.length >= 4, `${zone.userData.biome}: ландшафт с обеих сторон дороги`);
      assert.deepEqual(section.children.filter(o => o.userData.landscapeSide).map(o => o.userData.landscapeSide).sort(), [-1, 1]);
      if (zone.userData.biome === 'forest' || zone.userData.biome === 'mountain' || zone.userData.biome === 'village') {
        section.traverse(prop => {
          if (!prop.isMesh) return;
          const bounds = new THREE.Box3().setFromObject(prop);
          assert.ok(bounds.max.z < road.roadZ[5] - ROAD / 2 || bounds.min.z > road.roadZ[5] + ROAD / 2, `${zone.userData.biome}: дорога свободна`);
        });
      }
    }
    if (zone.userData.biome === 'river') assert.deepEqual(zone.children.filter(o=>o.userData.river).map(o=>o.userData.river), ['west', 'east', 'bridge']);
    if (zone.userData.biome === 'village') {
      const houses = zone.children.filter(o => o.userData.isBuilding);
      assert.ok(houses.length >= 5, 'в редкой деревне несколько домов');
      for (const house of houses) {
        const bounds = new THREE.Box3().setFromObject(house);
        assert.ok(bounds.max.z < road.roadZ[5] - ROAD / 2 || bounds.min.z > road.roadZ[5] + ROAD / 2, 'дома в стороне от дороги');
      }
    }
  }
  assert.equal(road.group.children.filter(o=>o.userData.cityApproach).length, 6, 'окраины у обоих городов');
  assert.ok(road.onRoad(0, road.roadZ[5]));
  assert.ok(!road.onRoad(road.branch.x + ROAD * 2, road.roadZ[5] + ROAD));
  assert.ok(road.onRoad(road.branch.x, road.branch.stops.at(-1)));
  for (let i = 0; i < zones.length; i++) {
    const x = -road.size / 2 + road.size / 5 * (i + 0.5);
    assert.equal(routeBiomeAt(edge, x, road.size), zones[i]);
    assert.equal(road.biomeAt(x), zones[i]);
    assert.equal(road.roadTypeAt(x, road.roadZ[5]), zones[i] === 'river' ? 'highwayBridge' : 'highway');
  }
  // Фактические типы покрытия не должны менять скорость на свободной
  // магистрали, в том числе при переходе с шоссе на мост и обратно.
  for (const direction of [-1, 1]) {
    const z = road.network.gateZ + direction * 1.7;
    let x = -direction * (road.size / 2 - 5.5), speed = 0, crossedBridge = false;
    const goal = highwayCruiseTarget(road, { x, z }, { gate: true, direction }, direction);
    const sections = new Set();
    for (let n = 0; n < 10000 && Math.abs(goal - x) > .001; n++) {
      const type = road.roadTypeAt(x, z), limit = ROAD_TYPES[type].limit;
      if (type === 'highwayBridge') crossedBridge = true;
      const remaining = Math.abs(goal - x);
      speed = sectionSpeed(speed, limit, remaining, .04);
      if (Math.abs(x) < road.size / 2 - 130) assert.ok(Math.abs(speed - 25) < 1e-8, `трасса ${edge}, направление ${direction}, ${type}: ${speed}`);
      x += direction * speed * .04;
      sections.add(routeSectionAt(edge, x, road.size, ROAD).index);
    }
    assert.equal(sections.size, 45);
    assert.ok(crossedBridge);
  }
  const traffic = new HighwayTraffic(road, new THREE.Group(), rng(edge));
  traffic.getPlayer = () => ({ x: 0, z: road.roadZ[5] });
  assert.equal(traffic.spawn(undefined, 0), null, 'трафик не возникает вплотную к игроку');
  traffic.setTarget(20); assert.equal(traffic.target, 5);
  for (let i = 0; i < 150; i++) traffic.update(0.1);
  assert.ok(traffic.count() > 0 && traffic.count() <= 5);
  assert.ok(traffic.vehicles.every(a => Math.abs(a.pos.z - road.roadZ[5]) < ROAD / 2));
  traffic.setProfile('freight', true); assert.equal(traffic.count(), 0);
}
assert.equal(villages, 2, 'деревни должны быть редкими');
console.log('Межгород: обе стороны, биомы, редкие деревни, мосты, трафик и сохранения проверены');
