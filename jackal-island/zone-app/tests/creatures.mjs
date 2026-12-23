// Стража: не стреляет без провокации, открывает ответный огонь после попадания
// и соблюдает лимит одновременных стрелков (MAX_SHOOTERS). Модуль грузится
// через Vite SSR из-за алиасов @/. Запуск: node tests/creatures.mjs
import assert from "node:assert/strict";
import * as THREE from "three";
import { createServer } from "vite";

const server = await createServer({ server: { middlewareMode: true }, logLevel: "error", appType: "custom" });
const { Creature, MAX_SHOOTERS } = await server.ssrLoadModule("/src/zone/creatures.ts");

// Пустой мир без стен: любая прямая видимость чистая, земля на y=0.
const world = { get: () => 0, floor: () => 0, inside: () => true, raycast: () => null };
const models = { hitsCylinder: () => false };
const rnd = () => 0.5;

// 1. Пока не стреляли — стража гуляет и не атакует.
const g = new Creature("guard", [10, 10, 5], world, models, rnd);
g.pos.set(10, 0, 10);
const player = new THREE.Vector3(14, 0, 10);
const from = new THREE.Vector3(12, 0, 10);
let shots = [];
assert.equal(g.update(0.05, player, rnd, shots, { left: 3 }), 0, "пока не обстреляли — укусов нет");
assert.equal(shots.length, 0, "без провокации стража не стреляет");
assert.equal(g.isAngered, false);

// 2. Попадание по стражнику — он злится (ответный огонь).
g.hit(4, from);
assert.equal(g.isAngered, true, "после попадания стражник переходит в ответный огонь");

// 3. Через reaction (0.85 с) — первая очередь; выстрелы идут, попадание прямое.
let fired = null;
for (let i = 0; i < 80 && !fired; i++) {
  shots = [];
  g.update(0.05, player, rnd, shots, { left: 3 });
  if (shots.length) fired = shots[0];
}
assert.ok(fired, "после задержки стражник открывает огонь");
assert.equal(fired.damage, 4, "прямое попадание наносит урон из gun.damage");
assert.ok(fired.to.distanceTo(new THREE.Vector3(14, 0.9, 10)) < 0.01, "трассер уходит в цель");

// 4. Дальний выстрел с максимальным разбросом — промах мимо тела.
const g2 = new Creature("guard", [10, 10, 5], world, models, rnd);
g2.pos.set(10, 0, 10);
const far = new THREE.Vector3(30, 0, 10); // d = 20: разброс 0.07 рад даёт промах > 0.5 м
g2.hit(4, from);
let miss = null;
for (let i = 0; i < 80 && !miss; i++) {
  shots = [];
  g2.update(0.05, far, () => 1, shots, { left: 3 });
  if (shots.length) miss = shots[0];
}
assert.ok(miss, "на дальней дистанции стражник стреляет");
assert.equal(miss.damage, 0, "максимальный разброс даёт промах мимо тела");

// 5. Лимит: пятеро обнаглевших одновременно — стреляют не больше MAX_SHOOTERS.
const squad = Array.from({ length: 5 }, (_, i) => {
  const c = new Creature("guard", [10 + i * 3, 10, 2], world, models, rnd);
  c.pos.set(10 + i * 3, 0, 10);
  c.hit(1, from);
  return c;
});
let maxConcurrent = 0;
let totalShots = 0;
for (let f = 0; f < 200; f++) {
  const budget = { left: Math.max(0, MAX_SHOOTERS - squad.filter((c) => c.isFiring).length) };
  shots = [];
  for (const c of squad) c.update(0.05, player, rnd, shots, budget);
  totalShots += shots.length;
  maxConcurrent = Math.max(maxConcurrent, squad.filter((c) => c.isFiring).length);
}
assert.ok(totalShots > 0, "отряд стреляет");
assert.ok(maxConcurrent <= MAX_SHOOTERS, `одновременно стреляют не больше ${MAX_SHOOTERS} (было ${maxConcurrent})`);

// 6. Окрик и казнь: игрок «прекратил огонь» (не стреляет) — выстрел в голову.
const g3 = new Creature("guard", [10, 10, 5], world, models, rnd);
g3.pos.set(10, 0, 10);
g3.hit(4, from);
assert.equal(g3.takeWarn(), true, "при переходе в злобу стражник кричит «Прекрати огонь!»");
assert.equal(g3.takeWarn(), false, "окрик отдаётся ровно один раз");
let exec = null;
for (let i = 0; i < 80 && !exec; i++) {
  shots = [];
  g3.update(0.05, player, rnd, shots, { left: 3 }, 10); // игрок молчит 10 с
  if (shots.length) exec = shots[0];
}
assert.ok(exec, "после окрика молчащего игрока стражник применяет казнь");
assert.equal(exec.exec, true, "выстрел помечен как казнь");
assert.equal(exec.damage, 20, "казнь смертельна (MAX_HP = 20)");
assert.ok(exec.to.y > 1.4, "казнь целится в голову, а не в корпус");

console.log(
  `✓ guard return fire: ${MAX_SHOOTERS} cap respected (max ${maxConcurrent}), ${totalShots} shots in 10 s, warn + headshot execution verified`,
);
await server.close();
