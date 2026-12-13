// ============================================================
// ИЗОСИТИ — смок-тест процедурных моделей, города и трафика
// Запуск: node isocity/tests/models.mjs
// Браузера нет — проверяем числа: габариты, колёса, сетку дорог,
// движение машин. Canvas-текстуры в Node недоступны, модели
// обязаны собираться и без них (плоский цвет).
// ============================================================
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.js';
import {
  buildVehicle, buildBuilding, buildTree, buildLamp, buildTrafficLight,
  setTrafficLight, VEHICLE_KINDS, BUILDING_KINDS,
} from '../src/models.js';
import { buildCity, updateTrafficLights, BLOCKS, CITY_SIZE } from '../src/city.js';
import { Traffic } from '../src/traffic.js';

function mulberry32(seed) {
  let s = seed >>> 0;
  return { next: () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; } };
}
const rng = mulberry32(20261213);

function bbox(group) {
  const box = new THREE.Box3().setFromObject(group);
  const size = new THREE.Vector3();
  box.getSize(size);
  return { size, min: box.min, max: box.max };
}

let passed = 0;
function ok(cond, msg) {
  assert.ok(cond, msg);
  passed++;
  console.log('  ✓ ' + msg);
}

console.log('ИЗОСИТИ — модели транспорта');
for (const [kind, def] of Object.entries(VEHICLE_KINDS)) {
  const v = buildVehicle(kind, rng);
  const { size } = bbox(v.group);
  ok(v.wheels.length >= 4, `${def.name}: колёс ${v.wheels.length}`);
  ok(Math.abs(size.x - v.length) < 0.6, `${def.name}: длина ${size.x.toFixed(1)} ≈ ${v.length}`);
  ok(size.y > 1.0 && size.y < 4.2, `${def.name}: высота ${size.y.toFixed(1)}`);
  ok(size.z > 1.5 && size.z < 2.8, `${def.name}: ширина ${size.z.toFixed(1)}`);
  ok(v.maxSpeed > 0 && v.name === def.name, `${def.name}: метаданные`);
  ok(v.group.userData.isVehicle === true, `${def.name}: флаг isVehicle`);
}

console.log('ИЗОСИТИ — модели зданий');
for (const [kind, def] of Object.entries(BUILDING_KINDS)) {
  const b = buildBuilding(kind, rng);
  const { size } = bbox(b.group);
  ok(size.y > 1.5, `${def.name}: высота ${size.y.toFixed(1)}`);
  ok(size.x <= 13 && size.z <= 13, `${def.name}: пятно ${size.x.toFixed(1)}×${size.z.toFixed(1)} влезет в квартал`);
  ok(b.floors >= 1 && b.height > 0, `${def.name}: этажи/высота в метаданных`);
  ok(b.group.userData.isBuilding === true, `${def.name}: флаг isBuilding`);
}

console.log('ИЗОСИТИ — реквизит');
const tree = buildTree(rng);
ok(tree.children.length >= 3, 'дерево: ствол + крона');
const lamp = buildLamp();
ok(lamp.userData.isLamp === true, 'фонарь собирается');
const tl = buildTrafficLight();
setTrafficLight(tl, 'green');
ok(tl.userData.mats.green.emissiveIntensity > 1, 'светофор: зелёный горит');
setTrafficLight(tl, 'red');
ok(tl.userData.mats.red.emissiveIntensity > 1 && tl.userData.mats.green.emissiveIntensity < 1, 'светофор: переключение фаз');

console.log('ИЗОСИТИ — город');
const scene = new THREE.Scene();
const city = buildCity(scene, rng);
ok(city.blocks.length === BLOCKS * BLOCKS, `кварталов: ${city.blocks.length}`);
ok(city.intersections.length === (BLOCKS + 1) * (BLOCKS + 1), `перекрёстков: ${city.intersections.length}`);
ok(city.roadX.length === BLOCKS + 1 && city.roadZ.length === BLOCKS + 1, 'линий дорог по обеим осям');
ok(city.intersections.some((x) => x.lights.length === 2), 'внутренние перекрёстки со светофорами');
const totalBuildings = city.blocks.reduce((s, b) => s + b.buildings.length, 0);
ok(totalBuildings >= 40, `зданий в городе: ${totalBuildings}`);
const block = city.blocks[0];
const added = city.addBuilding(block, 'tower', rng);
ok(added.kind === 'tower' && block.buildings.length === 1, 'стройка: здание поставлено в квартал');
const placed = added.group.getWorldPosition(new THREE.Vector3());
ok(Math.abs(placed.x - block.cx) < 1e-6 && Math.abs(placed.z - block.cz) < 1e-6, 'стройка: координаты центра квартала');
city.clearBlock(block);
ok(block.buildings.length === 0 && block.group.children.length === 2, 'снос: квартал очищен, тротуар и пол на месте');
ok(city.blockAt(block.cx, block.cz) === block, 'поиск квартала по координатам');

console.log('ИЗОСИТИ — трафик');
const traffic = new Traffic(city, scene, rng);
traffic.setTarget(20);
for (let i = 0; i < 20; i++) traffic.spawn();
ok(traffic.count() === 20, `машин на дорогах: ${traffic.count()}`);
const before = traffic.vehicles.map((v) => v.pos.clone());
for (let s = 0; s < 900; s++) {
  traffic.update(1 / 60);
  updateTrafficLights(city, 1 / 60);
}
ok(traffic.count() >= 10, `трафик жив: осталось ${traffic.count()} машин после 15 с симуляции`);
let moved = 0, inBounds = true;
traffic.vehicles.forEach((v, i) => {
  if (before[i] && before[i].distanceTo(v.pos) > 1) moved++;
  if (Math.abs(v.pos.x) > CITY_SIZE / 2 + 12 || Math.abs(v.pos.z) > CITY_SIZE / 2 + 12) inBounds = false;
  ok(Number.isFinite(v.pos.x) && Number.isFinite(v.pos.z), `машина ${i}: позиция конечна`);
});
ok(moved >= 5, `машины ездят: сдвинулись ${moved} из ${traffic.vehicles.length}`);
ok(inBounds, 'все машины внутри границ города');

// Свободный участок: если рядом есть машина, spawnNear обязан отказать, а не создавать столкновение.
while (traffic.vehicles.length) traffic.remove(traffic.vehicles[0]);
const near = traffic.spawnNear(0, 0, 'truck');
ok(near && near.v.category === 'truck', 'спавн грузовика у точки');
traffic.remove(near);
ok(!traffic.vehicles.includes(near), 'удаление машины из трафика');
ok(traffic.spawnNear(CITY_SIZE * 4, CITY_SIZE * 4, 'car') === null, 'нельзя добавить транспорт вдали от города');
traffic.setTarget(0);
for (let i = 0; i < 70; i++) traffic.update(1 / 60);
ok(traffic.count() === 0, 'нулевая плотность убирает весь трафик');

console.log(`\nИЗОСИТИ: все проверки пройдены (${passed})`);
