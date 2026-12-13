/* ============================================================
   ИЗОСИТИ — процедурные модели: машины, грузовики, здания, реквизит
   ------------------------------------------------------------
   Все модели собираются из примитивов Three.js (коробки, цилиндры,
   призмы) — внешних ассетов нет, игра работает офлайн.
   Все транспортные средства смотрят «носом» в +X, земля — y = 0.

   Возвращаемые объекты:
   • buildVehicle(kind, rng, color?) → { group, wheels, headlights,
     taillights, lightbar, kind, name, category, maxSpeed, length }
   • buildBuilding(kind, rng, opts?) → { group, kind, name, floors, height }
   • buildTree / buildLamp / buildTrafficLight — реквизит улиц

   Фасады зданий рисуются на canvas (окна днём/ночью); в Node
   (смок-тесты) canvas недоступен — тогда берётся плоский цвет.
   ============================================================ */

import * as THREE from '../vendor/three.module.js';

/* ---------------------------------------------------------- кэши геометрии и материалов */
const geoCache = new Map();
function boxGeo(w, h, d) {
  const key = `b${w.toFixed(2)}_${h.toFixed(2)}_${d.toFixed(2)}`;
  let g = geoCache.get(key);
  if (!g) { g = new THREE.BoxGeometry(w, h, d); geoCache.set(key, g); }
  return g;
}
function cylGeo(r, h, seg = 14) {
  const key = `c${r.toFixed(2)}_${h.toFixed(2)}_${seg}`;
  let g = geoCache.get(key);
  if (!g) { g = new THREE.CylinderGeometry(r, r, h, seg); geoCache.set(key, g); }
  return g;
}

const matCache = new Map();
export function mat(color, opts = {}) {
  const key = color + '|' + (opts.roughness ?? 0.85) + '|' + (opts.metalness ?? 0.05) +
    '|' + (opts.emissive ?? '') + '|' + (opts.emissiveIntensity ?? 0) + '|' + (opts.transparent ? 1 : 0);
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color, roughness: opts.roughness ?? 0.85, metalness: opts.metalness ?? 0.05,
      emissive: opts.emissive ?? 0x000000, emissiveIntensity: opts.emissiveIntensity ?? 0,
      transparent: !!opts.transparent, opacity: opts.opacity ?? 1,
    });
    matCache.set(key, m);
  }
  return m;
}

/* Общие светящиеся материалы: переключаются разом при смене дня/ночи */
export const glowMats = {
  headlight: new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xffe9a8, emissiveIntensity: 0.25, roughness: 0.4 }),
  taillight: new THREE.MeshStandardMaterial({ color: 0x7a1410, emissive: 0xd43a2e, emissiveIntensity: 0.5, roughness: 0.4 }),
  lamp: new THREE.MeshStandardMaterial({ color: 0xfff2cf, emissive: 0xffd98a, emissiveIntensity: 0.15, roughness: 0.5 }),
  policeRed: new THREE.MeshStandardMaterial({ color: 0x8f1414, emissive: 0xff2a2a, emissiveIntensity: 0.6, roughness: 0.4 }),
  policeBlue: new THREE.MeshStandardMaterial({ color: 0x142a8f, emissive: 0x2a6bff, emissiveIntensity: 0.6, roughness: 0.4 }),
  windowGlass: new THREE.MeshStandardMaterial({ color: 0x22303c, roughness: 0.25, metalness: 0.55 }),
};

/* ---------------------------------------------------------- помощники сборки */
function mesh(geo, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
function box(parent, w, h, d, material, x, y, z) {
  const m = mesh(boxGeo(w, h, d), material, x, y, z);
  parent.add(m);
  return m;
}

/* Двускатная крыша-призма: конёк вдоль Z, скаты смотрят в ±X */
function roofPrism(w, h, d, material) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
  g.translate(0, 0, -d / 2);
  return mesh(g, material);
}

/* Пирамида (башенки, крыши церквей) */
function pyramid(w, h, d, material) {
  const g = new THREE.ConeGeometry(Math.SQRT1_2, h, 4);
  g.rotateY(Math.PI / 4);
  g.scale(w, 1, d);
  return mesh(g, material);
}

/* Колёса: геометрия повёрнута так, что ось — вдоль Z (машина смотрит в +X) */
const wheelGeoCache = new Map();
function wheelGeo(r, w) {
  const key = `w${r.toFixed(2)}_${w.toFixed(2)}`;
  let g = wheelGeoCache.get(key);
  if (!g) {
    g = new THREE.CylinderGeometry(r, r, w, 16);
    g.rotateX(Math.PI / 2);
    wheelGeoCache.set(key, g);
  }
  return g;
}
const tireMat = mat(0x1c1e20, { roughness: 0.95 });
const hubMat = mat(0xb9bec4, { roughness: 0.35, metalness: 0.6 });

/* Ставит колёса; возвращает список { mesh, r, steer } для анимации */
function addWheels(group, positions, r, w) {
  const wheels = [];
  for (const [x, z, steer] of positions) {
    const holder = new THREE.Group();
    holder.position.set(x, r, z);
    const tire = mesh(wheelGeo(r, w), tireMat);
    // Диски на внешних торцах шины: небольшая воздушная щель исключает мерцание.
    const hub = mesh(wheelGeo(r * 0.55, 0.025), hubMat, 0, 0, (z < 0 ? -1 : 1) * (w / 2 + .016));
    const cap = mesh(wheelGeo(r * .16, .028), mat(0x59636b, { metalness:.5 }), 0, 0, (z < 0 ? -1 : 1) * (w / 2 + .045));
    holder.add(tire, hub, cap);
    group.add(holder);
    wheels.push({ mesh: holder, r, steer });
  }
  return wheels;
}

/* Фары/фонари: маленькие светящиеся коробочки */
function addLights(group, x, y, z, w, h, d, material) {
  const m = box(group, w, h, d, material, x, y, z);
  m.castShadow = false;
  return m;
}

/* ============================================================
   МАШИНЫ
   ============================================================ */
const CAR_COLORS = [0xe2604f, 0x5aa9e6, 0xf2ecdf, 0x3a4048, 0x6fbf8b, 0xe8b45a, 0x9b8cf0, 0xd8d3c8, 0x2f6f8f, 0xb84a6e];
const TRUCK_COLORS = [0xe8b45a, 0x5aa9e6, 0xe2604f, 0xf2ecdf, 0x6fbf8b, 0x9b8cf0, 0x3a4048];

function carBody(group, L, W, bodyColor, opts = {}) {
  const bodyY = opts.bodyY ?? 0.62;
  const bodyH = opts.bodyH ?? 0.55;
  const body = box(group, L, bodyH, W, mat(bodyColor, { roughness: 0.35, metalness: 0.25 }), 0, bodyY, 0);
  body.castShadow = true;
  /* бамперы */
  box(group, 0.18, 0.22, W - 0.1, mat(0x2b2e33, { roughness: 0.6 }), L / 2 + 0.05, 0.42, 0);
  box(group, 0.18, 0.22, W - 0.1, mat(0x2b2e33, { roughness: 0.6 }), -L / 2 - 0.05, 0.42, 0);
  /* фары и фонари */
  const headY = bodyY + bodyH / 2 - 0.14;
  addLights(group, L / 2 + 0.02, headY, W / 2 - 0.32, 0.06, 0.14, 0.34, glowMats.headlight);
  addLights(group, L / 2 + 0.02, headY, -W / 2 + 0.32, 0.06, 0.14, 0.34, glowMats.headlight);
  addLights(group, -L / 2 - 0.02, headY, W / 2 - 0.32, 0.06, 0.12, 0.3, glowMats.taillight);
  addLights(group, -L / 2 - 0.02, headY, -W / 2 + 0.32, 0.06, 0.12, 0.3, glowMats.taillight);
  // Решётка и небольшие ручки вынесены за поверхность кузова, а не
  // лежат в той же плоскости, что и краска.
  box(group, .025, .14, W * .36, mat(0x20282d, { metalness:.3 }), L / 2 + .016, bodyY - .05, 0);
  for (const side of [-1, 1]) {
    box(group, .25, .045, .025, mat(0xc7cdd0, { metalness:.55 }), -.25, bodyY + .06, side * (W / 2 + .016));
    box(group, L * .32, .025, .025, mat(0x2b2e33), -.1, bodyY - .13, side * (W / 2 + .016));
  }
  /* зеркала */
  box(group, 0.08, 0.1, 0.22, mat(0x2b2e33), L * 0.28, bodyY + bodyH / 2 + 0.12, W / 2 + 0.06);
  box(group, 0.08, 0.1, 0.22, mat(0x2b2e33), L * 0.28, bodyY + bodyH / 2 + 0.12, -W / 2 - 0.06);
  return body;
}

const cabinGeometry = new Map();
function cabin(group, L, W, x, y, h, color) {
  // Стёкла со скошенным лобовым и задним окном, а не прямоугольный куб.
  box(group, L, h * 0.44, W - 0.16, mat(color, { roughness: 0.35, metalness: 0.25 }), x, y + h * 0.22, 0);
  const depth = W - .24, key = `${L}:${depth}:${h}`;
  let geo = cabinGeometry.get(key);
  if (!geo) {
    const shape = new THREE.Shape();
    shape.moveTo(-L*.48, 0); shape.lineTo(L*.48, 0);
    shape.lineTo(L*.29, h*.54); shape.lineTo(-L*.32, h*.54); shape.closePath();
    geo = new THREE.ExtrudeGeometry(shape, {depth, bevelEnabled:false});
    geo.translate(0, 0, -depth/2); cabinGeometry.set(key, geo);
  }
  const glass = mesh(geo, glowMats.windowGlass, x, y + h*.45, 0);
  glass.userData.vehiclePart = 'cabinGlass'; group.add(glass);
  const roof = box(group, L*.61, .045, depth + .02, mat(color, {roughness:.35,metalness:.25}), x-L*.015, y+h*.995+.025, 0);
  roof.userData.vehiclePart = 'cabinRoof';
  for (const side of [-1, 1]) {
    const pillar = box(group, .065, h*.52, .025, mat(0x333c40), x-.04, y+h*.72, side*(depth/2+.016));
    pillar.userData.vehiclePart = 'windowPillar';
  }
}

function finishVehicle(group, meta, wheels) {
  group.userData = { ...meta, wheels, isVehicle: true };
  group.traverse((o) => { o.userData.vehicleRoot = group; });
  return { group, wheels, headlights: glowMats.headlight, taillights: glowMats.taillight, ...meta };
}

export const VEHICLE_KINDS = {
  sedan:    { name: 'Седан', category: 'car', maxSpeed: 115 / 3.6, build: (rng, color) => buildSedan(rng, color) },
  hatch:    { name: 'Хэтчбек', category: 'car', maxSpeed: 105 / 3.6, build: (rng, color) => buildHatch(rng, color) },
  taxi:     { name: 'Такси', category: 'car', maxSpeed: 110 / 3.6, build: (rng, color) => buildTaxi(rng, color) },
  police:   { name: 'Полицейская машина', category: 'car', maxSpeed: 140 / 3.6, build: (rng, color) => buildPolice(rng, color) },
  sport:    { name: 'Спорткар', category: 'car', maxSpeed: 160 / 3.6, build: (rng, color) => buildSport(rng, color) },
  van:      { name: 'Фургон', category: 'car', maxSpeed: 100 / 3.6, build: (rng, color) => buildVan(rng, color) },
  bus:      { name: 'Автобус', category: 'car', maxSpeed: 85 / 3.6, build: (rng, color) => buildBus(rng, color) },
  box:      { name: 'Фургон-грузовик', category: 'truck', maxSpeed: 90 / 3.6, build: (rng, color) => buildBoxTruck(rng, color) },
  semi:     { name: 'Седельный тягач', category: 'truck', maxSpeed: 90 / 3.6, build: (rng, color) => buildSemi(rng, color) },
  pickup:   { name: 'Пикап', category: 'truck', maxSpeed: 110 / 3.6, build: (rng, color) => buildPickup(rng, color) },
  fire:     { name: 'Пожарная машина', category: 'truck', maxSpeed: 100 / 3.6, build: (rng, color) => buildFire(rng, color) },
  dump:     { name: 'Самосвал', category: 'truck', maxSpeed: 80 / 3.6, build: (rng, color) => buildDump(rng, color) },
  tanker:   { name: 'Бензовоз', category: 'truck', maxSpeed: 90 / 3.6, build: (rng, color) => buildTanker(rng, color) },
};

function pick(rng, arr) { return arr[Math.floor(rng.next() * arr.length)]; }

function buildSedan(rng, color) {
  const g = new THREE.Group();
  const c = color ?? pick(rng, CAR_COLORS);
  carBody(g, 4.2, 1.8, c);
  cabin(g, 2.1, 1.8, -0.15, 0.9, 0.55, c);
  const wheels = addWheels(g, [[1.35, 0.85, true], [1.35, -0.85, true], [-1.35, 0.85, false], [-1.35, -0.85, false]], 0.33, 0.24);
  return finishVehicle(g, { kind: 'sedan', name: 'Седан', category: 'car', maxSpeed: 115 / 3.6, length: 4.4, color: c }, wheels);
}

function buildHatch(rng, color) {
  const g = new THREE.Group();
  const c = color ?? pick(rng, CAR_COLORS);
  carBody(g, 3.9, 1.75, c);
  cabin(g, 2.3, 1.75, 0.25, 0.9, 0.5, c);
  box(g, 0.5, 0.08, 1.5, mat(0x2b2e33), -1.85, 1.05, 0); /* спойлер */
  const wheels = addWheels(g, [[1.25, 0.82, true], [1.25, -0.82, true], [-1.25, 0.82, false], [-1.25, -0.82, false]], 0.32, 0.24);
  return finishVehicle(g, { kind: 'hatch', name: 'Хэтчбек', category: 'car', maxSpeed: 105 / 3.6, length: 4.1, color: c }, wheels);
}

function buildTaxi(rng, color) {
  const g = new THREE.Group();
  const c = color ?? 0xf5c542;
  carBody(g, 4.2, 1.8, c);
  cabin(g, 2.1, 1.8, -0.15, 0.9, 0.55, c);
  box(g, 0.7, 0.22, 0.5, mat(0xfff6d8, { emissive: 0xffe9a8, emissiveIntensity: 0.5 }), -0.15, 1.55, 0); /* шашечки */
  /* шахматная полоса */
  for (let i = 0; i < 6; i++) {
    box(g, 0.28, 0.1, 0.03, mat(i % 2 ? 0x1c1e20 : 0xf2ecdf), -1.6 + i * 0.55, 0.62, 0.92);
    box(g, 0.28, 0.1, 0.03, mat(i % 2 ? 0x1c1e20 : 0xf2ecdf), -1.6 + i * 0.55, 0.62, -0.92);
  }
  const wheels = addWheels(g, [[1.35, 0.85, true], [1.35, -0.85, true], [-1.35, 0.85, false], [-1.35, -0.85, false]], 0.33, 0.24);
  return finishVehicle(g, { kind: 'taxi', name: 'Такси', category: 'car', maxSpeed: 110 / 3.6, length: 4.4, color: c }, wheels);
}

function buildPolice(rng, color) {
  const g = new THREE.Group();
  const c = color ?? 0xf2ecdf;
  carBody(g, 4.2, 1.8, c);
  cabin(g, 2.1, 1.8, -0.15, 0.9, 0.55, c);
  for (const side of [-1,1]) box(g, 1.6, .12, .025, mat(0x1c3a6e, {roughness:.4}), -.1, .68, side*.918);
  const bar = new THREE.Group();
  bar.position.set(-0.15, 1.52, 0);
  const red = box(bar, 0.5, 0.18, 0.55, glowMats.policeRed, 0, 0, 0.3);
  const blue = box(bar, 0.5, 0.18, 0.55, glowMats.policeBlue, 0, 0, -0.3);
  red.castShadow = blue.castShadow = false;
  g.add(bar);
  const wheels = addWheels(g, [[1.35, 0.85, true], [1.35, -0.85, true], [-1.35, 0.85, false], [-1.35, -0.85, false]], 0.33, 0.24);
  const v = finishVehicle(g, { kind: 'police', name: 'Полицейская машина', category: 'car', maxSpeed: 140 / 3.6, length: 4.4, color: c }, wheels);
  v.lightbar = { red, blue };
  return v;
}

function buildSport(rng, color) {
  const g = new THREE.Group();
  const c = color ?? pick(rng, [0xe2604f, 0xf5c542, 0x9b8cf0, 0x5aa9e6]);
  carBody(g, 4.4, 1.9, c, { bodyY: 0.55, bodyH: 0.45 });
  cabin(g, 1.9, 1.7, -0.35, 0.78, 0.42, c);
  box(g, 0.6, 0.08, 1.7, mat(0x1c1e20), -2.05, 0.95, 0); /* спойлер */
  box(g, 0.5, 0.06, 1.5, mat(0x1c1e20), 0.6, 0.79, 0); /* полоса */
  const wheels = addWheels(g, [[1.45, 0.88, true], [1.45, -0.88, true], [-1.45, 0.88, false], [-1.45, -0.88, false]], 0.34, 0.28);
  return finishVehicle(g, { kind: 'sport', name: 'Спорткар', category: 'car', maxSpeed: 160 / 3.6, length: 4.6, color: c }, wheels);
}

function buildVan(rng, color) {
  const g = new THREE.Group();
  const c = color ?? pick(rng, CAR_COLORS);
  carBody(g, 4.6, 1.9, c, { bodyY: 0.75, bodyH: 1.15 });
  box(g, .025, .57, 1.55, glowMats.windowGlass, 2.316, 1.34, 0);
  for (const side of [-1,1]) {
    box(g, 1.25, .57, .025, glowMats.windowGlass, 1.15, 1.34, side*.966);
    box(g, .045, .55, .04, mat(0x343c3f), 1.1, 1.34, side*.987);
  }
  const wheels = addWheels(g, [[1.5, 0.88, true], [1.5, -0.88, true], [-1.5, 0.88, false], [-1.5, -0.88, false]], 0.35, 0.26);
  return finishVehicle(g, { kind: 'van', name: 'Фургон', category: 'car', maxSpeed: 100 / 3.6, length: 4.8, color: c }, wheels);
}

function buildBus(rng, color) {
  const g = new THREE.Group();
  const c = color ?? pick(rng, [0x5aa9e6, 0x6fbf8b, 0xe8b45a, 0xf2ecdf]);
  box(g, 9, 2.1, 2.4, mat(c, { roughness: 0.4, metalness: 0.15 }), 0, 1.55, 0);
  for (const side of [-1, 1]) {
    for (let i=0; i<6; i++) {
      const window = box(g, 1.13, .68, .025, glowMats.windowGlass, -3.65+i*1.35, 2.05, side*1.216);
      window.userData.vehiclePart = 'busWindow';
    }
    box(g, 8.5, .06, .025, mat(0x30383b), 0, 1.58, side*1.216);
  }
  box(g, .025, 1.0, 1.95, glowMats.windowGlass, 4.516, 2.05, 0); /* лобовое */
  for (const x of [3.2,.4]) {
    box(g, .75, 1.62, .04, mat(0x343d3f), x, 1.31, 1.235);
    box(g, .58, .68, .025, glowMats.windowGlass, x, 1.86, 1.27);
  }
  for (const side of [-1,1]) box(g,.18,.24,.18,mat(0x30383b),4.1,2.18,side*1.26);
  addLights(g, 4.52, 1.0, 0.85, 0.06, 0.2, 0.4, glowMats.headlight);
  addLights(g, 4.52, 1.0, -0.85, 0.06, 0.2, 0.4, glowMats.headlight);
  addLights(g, -4.52, 1.0, 0.85, 0.06, 0.2, 0.4, glowMats.taillight);
  addLights(g, -4.52, 1.0, -0.85, 0.06, 0.2, 0.4, glowMats.taillight);
  const wheels = addWheels(g, [[3.1, 1.05, true], [3.1, -1.05, true], [-3.1, 1.05, false], [-3.1, -1.05, false]], 0.45, 0.3);
  return finishVehicle(g, { kind: 'bus', name: 'Автобус', category: 'car', maxSpeed: 85 / 3.6, length: 9.2, color: c }, wheels);
}

/* Кабина грузовика (общая для грузовых моделей) */
function truckCab(g, color, x = 0) {
  box(g, 2.0, 1.5, 2.2, mat(color, { roughness: 0.4, metalness: 0.15 }), x, 1.55, 0);
  // Стёкла — отдельные тонкие панели снаружи кабины, без общей грани.
  box(g, .025, .48, 1.7, glowMats.windowGlass, x + 1.016, 2.03, 0);
  for (const side of [-1, 1]) {
    box(g, .95, .48, .025, glowMats.windowGlass, x + .2, 2.03, side * 1.116);
    box(g, .27, .045, .025, mat(0xc7cdd0, {metalness:.5}), x - .25, 1.5, side * 1.116);
  }
  box(g, .025, .20, 1.0, mat(0x283238, {metalness:.35}), x + 1.016, 1.25, 0);
  box(g, 2.05, 0.35, 2.25, mat(0x2b2e33, { roughness: 0.6 }), x, 0.75, 0); /* бампер/шасси */
  addLights(g, x + 1.02, 1.1, 0.8, 0.06, 0.2, 0.4, glowMats.headlight);
  addLights(g, x + 1.02, 1.1, -0.8, 0.06, 0.2, 0.4, glowMats.headlight);
  box(g, 0.08, 0.12, 0.3, mat(0x2b2e33), x + 0.8, 2.1, 1.15);
  box(g, 0.08, 0.12, 0.3, mat(0x2b2e33), x + 0.8, 2.1, -1.15);
}

// Задние фонари кузовов стоят чуть снаружи торца и не совпадают с его плоскостью.
function cargoRear(g, x, width) {
  for (const side of [-1, 1]) {
    addLights(g, x - .035, .9, side * (width / 2 - .28), .025, .18, .32, glowMats.taillight);
    box(g, .025, .10, .22, mat(0xe1d6a6), x - .035, .68, side * (width / 2 - .28));
  }
  box(g, .025, .16, .52, mat(0xddd9c4), x - .035, .86, 0);
}

function buildBoxTruck(rng, color) {
  const g = new THREE.Group();
  const c = color ?? pick(rng, TRUCK_COLORS);
  truckCab(g, c, 3.4);
  box(g, 5.6, 2.6, 2.4, mat(0xf2ecdf, { roughness: 0.55 }), -0.6, 1.9, 0); /* кузов */
  box(g, 5.62, 0.3, 2.42, mat(c, { roughness: 0.5 }), -0.6, 0.75, 0); /* юбка */
  cargoRear(g, -3.4, 2.4);
  const wheels = addWheels(g, [[3.4, 1.0, true], [3.4, -1.0, true], [-2.6, 1.0, false], [-2.6, -1.0, false]], 0.45, 0.32);
  return finishVehicle(g, { kind: 'box', name: 'Фургон-грузовик', category: 'truck', maxSpeed: 90 / 3.6, length: 7.9, color: c }, wheels);
}

function buildSemi(rng, color) {
  const g = new THREE.Group();
  const c = color ?? pick(rng, TRUCK_COLORS);
  truckCab(g, c, 4.6);
  box(g, 1.2, 0.5, 1.6, mat(0x2b2e33), 3.4, 1.0, 0); /* седельно-сцепное */
  const trailer = new THREE.Group();
  trailer.name = 'Полуприцеп'; trailer.userData.vehiclePart = 'trailer';
  trailer.position.set(-1.6, 0, 0);
  box(trailer, 8.4, 2.8, 2.5, mat(pick(rng, [0xf2ecdf, 0xd8d3c8, 0x5aa9e6, 0xe2604f]), { roughness: 0.5 }), 0, 2.0, 0);
  box(trailer, 8.42, 0.35, 2.52, mat(c, { roughness: 0.5 }), 0, 0.8, 0);
  const frame = box(trailer, 8.2, .22, 1.65, mat(0x30363a, {metalness:.45}), 0, .57, 0);
  frame.userData.vehiclePart = 'trailerChassis';
  // Две створки и запорные штанги вынесены от торца на разные глубины.
  for (const side of [-1, 1]) {
    const door = box(trailer, .035, 1.65, 1.08, mat(0xc8cbca, {metalness:.2}), -4.225, 2.05, side*.57);
    door.userData.vehiclePart = 'trailerDoor';
    const lock = box(trailer, .035, 1.35, .055, mat(0x657176, {metalness:.55}), -4.27, 2.05, side*.73);
    lock.userData.vehiclePart = 'trailerLock';
    for (const yy of [1.42, 2.68]) box(trailer, .04, .09, .18, mat(0x657176, {metalness:.55}), -4.27, yy, side*.22);
    // Боковой отбойник и светоотражающие полосы не совпадают с бортом.
    box(trailer, 7.6, .11, .035, mat(0xd9d8c5), -.1, 1.02, side*1.28);
    for (let n=0;n<5;n++) {
      const brace = box(trailer, .045, 1.85, .025, mat(0xb4b9b7, {metalness:.2}), -3.2+n*1.6, 2.05, side*1.267);
      brace.userData.vehiclePart = 'trailerRib';
    }
    for (const px of [-3.4,0,3.1]) box(trailer,.24,.1,.025,mat(0xe5ad4b),px,.88,side*1.285);
    box(trailer, 5.0, .12, .035, mat(0x454c50), .4, .58, side*.84);
  }
  g.add(trailer);
  cargoRear(g, -5.8, 2.5);
  const wheels = addWheels(g, [[4.6, 1.0, true], [4.6, -1.0, true], [-4.4, 1.0, false], [-4.4, -1.0, false], [-5.4, 1.0, false], [-5.4, -1.0, false]], 0.46, 0.34);
  return finishVehicle(g, { kind: 'semi', name: 'Седельный тягач', category: 'truck', maxSpeed: 90 / 3.6, length: 11.4, color: c }, wheels);
}

function buildPickup(rng, color) {
  const g = new THREE.Group();
  const c = color ?? pick(rng, TRUCK_COLORS);
  carBody(g, 4.8, 1.9, c, { bodyY: 0.65, bodyH: 0.45 });
  cabin(g, 1.6, 1.8, 0.7, 0.875, 0.7, c);
  /* открытый кузов */
  const bed = box(g, 2.0, .06, 1.68, mat(0x343b3b), -1.3, .91, 0);
  bed.userData.vehiclePart = 'pickupBed';
  for (const side of [-1,1]) box(g, 2.0, .33, .08, mat(c), -1.3, 1.04, side*.9);
  box(g, .08, .33, 1.8, mat(c), -2.3, 1.04, 0);
  const wheels = addWheels(g, [[1.55, 0.88, true], [1.55, -0.88, true], [-1.55, 0.88, false], [-1.55, -0.88, false]], 0.38, 0.28);
  return finishVehicle(g, { kind: 'pickup', name: 'Пикап', category: 'truck', maxSpeed: 110 / 3.6, length: 5.0, color: c }, wheels);
}

function buildFire(rng, color) {
  const g = new THREE.Group();
  const c = 0xd43a2e;
  truckCab(g, c, 3.6);
  box(g, 5.4, 1.9, 2.3, mat(c, { roughness: 0.4 }), -0.7, 1.65, 0);
  box(g, 5.0, 0.12, 1.6, mat(0xb9bec4, { metalness: 0.6, roughness: 0.3 }), -0.7, 2.7, 0); /* лестница */
  for (let i = 0; i < 7; i++) box(g, 0.08, 0.08, 1.5, mat(0xb9bec4, { metalness: 0.6, roughness: 0.3 }), -3.1 + i * 0.8, 2.78, 0);
  cargoRear(g, -3.4, 2.3);
  const bar = new THREE.Group();
  bar.position.set(3.6, 2.45, 0);
  const red = box(bar, 0.5, 0.18, 0.55, glowMats.policeRed, 0, 0, 0.3);
  const blue = box(bar, 0.5, 0.18, 0.55, glowMats.policeBlue, 0, 0, -0.3);
  red.castShadow = blue.castShadow = false;
  g.add(bar);
  const wheels = addWheels(g, [[3.6, 1.0, true], [3.6, -1.0, true], [-2.8, 1.0, false], [-2.8, -1.0, false]], 0.45, 0.32);
  const v = finishVehicle(g, { kind: 'fire', name: 'Пожарная машина', category: 'truck', maxSpeed: 100 / 3.6, length: 8.1, color: c }, wheels);
  v.lightbar = { red, blue };
  return v;
}

function buildDump(rng, color) {
  const g = new THREE.Group();
  const c = color ?? pick(rng, [0xe8b45a, 0x6fbf8b, 0x5aa9e6]);
  truckCab(g, c, 3.2);
  const bed = new THREE.Group();
  bed.position.set(-0.9, 1.15, 0);
  bed.rotation.z = 0.06;
  box(bed, 5.2, 0.15, 2.3, mat(0x3a4048, { roughness: 0.6, metalness: 0.3 }), 0, 0, 0);
  box(bed, 5.2, 0.9, 0.1, mat(c, { roughness: 0.5 }), 0, 0.5, 1.12);
  box(bed, 5.2, 0.9, 0.1, mat(c, { roughness: 0.5 }), 0, 0.5, -1.12);
  box(bed, 0.1, 0.9, 2.3, mat(c, { roughness: 0.5 }), -2.6, 0.5, 0);
  box(bed, 4.6, 0.5, 1.9, mat(0x8a6f4d, { roughness: 1 }), 0, 0.75, 0); /* груз */
  g.add(bed);
  cargoRear(g, -3.5, 2.3);
  const wheels = addWheels(g, [[3.2, 1.0, true], [3.2, -1.0, true], [-2.4, 1.0, false], [-2.4, -1.0, false]], 0.45, 0.32);
  return finishVehicle(g, { kind: 'dump', name: 'Самосвал', category: 'truck', maxSpeed: 80 / 3.6, length: 7.8, color: c }, wheels);
}

function buildTanker(rng, color) {
  const g = new THREE.Group();
  const c = color ?? pick(rng, [0xf2ecdf, 0xe2604f, 0x5aa9e6]);
  truckCab(g, c, 3.6);
  const tankGeo = new THREE.CylinderGeometry(1.15, 1.15, 5.6, 18);
  tankGeo.rotateZ(Math.PI / 2);
  const tank = mesh(tankGeo, mat(0xd8d3c8, { roughness: 0.3, metalness: 0.5 }), -0.8, 1.7, 0);
  g.add(tank);
  box(g, 5.6, 0.25, 1.2, mat(0x2b2e33), -0.8, 0.62, 0);
  cargoRear(g, -3.6, 2.3);
  const wheels = addWheels(g, [[3.6, 1.0, true], [3.6, -1.0, true], [-2.8, 1.0, false], [-2.8, -1.0, false]], 0.45, 0.32);
  return finishVehicle(g, { kind: 'tanker', name: 'Бензовоз', category: 'truck', maxSpeed: 90 / 3.6, length: 8.3, color: c }, wheels);
}

export function buildVehicle(kind, rng, color) {
  const def = VEHICLE_KINDS[kind] || VEHICLE_KINDS.sedan;
  return def.build(rng, color);
}

/* ============================================================
   ЗДАНИЯ
   ============================================================ */

/* Реестр фасадных материалов для переключения день/ночь */
export const facadeRegistry = [];
const facadeCache = new Map();

function makeFacadeTexture(base, floors, cols, lit, rng) {
  if (typeof document === 'undefined') return null; /* Node: без canvas */
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = base;
  g.fillRect(0, 0, 128, 256);
  /* лёгкая вертикальная тень для объёма */
  const grad = g.createLinearGradient(0, 0, 128, 0);
  grad.addColorStop(0, 'rgba(0,0,0,0.10)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.05)');
  grad.addColorStop(1, 'rgba(0,0,0,0.14)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 256);
  const ww = 128 / cols, wh = 256 / floors;
  for (let f = 0; f < floors; f++) {
    for (let i = 0; i < cols; i++) {
      const x = i * ww + ww * 0.22, y = f * wh + wh * 0.24;
      const w = ww * 0.56, h = wh * 0.5;
      if (lit) {
        g.fillStyle = rng.next() < 0.55 ? '#ffd98a' : '#2a3542';
      } else {
        const v = 0.75 + rng.next() * 0.25;
        g.fillStyle = `rgb(${Math.round(52 * v)},${Math.round(72 * v)},${Math.round(92 * v)})`;
      }
      g.fillRect(x, y, w, h);
      g.strokeStyle = 'rgba(230,225,211,0.7)'; g.lineWidth = 2;
      g.strokeRect(x, y, w, h); g.fillStyle = 'rgba(232,226,210,0.8)';
      g.fillRect(x-1, y+h, w+2, 2);
      g.fillStyle = 'rgba(255,255,255,0.18)';
      g.fillRect(x, y, w, h * 0.35);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/* Коробка здания: фасад по бокам, глухая крыша сверху/снизу */
function facadeBox(w, h, d, base, floors, cols, rng, roofColor = 0x3a4048) {
  const key = `${base}|${floors}|${cols}|${roofColor}`;
  let entry = facadeCache.get(key);
  if (!entry) {
    const day = makeFacadeTexture(base, floors, cols, false, rng);
    const night = makeFacadeTexture(base, floors, cols, true, rng);
    const side = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, map: day || null });
    const roof = mat(roofColor, { roughness: 0.9 });
    entry = { side, roof, day, night };
    facadeCache.set(key, entry);
    if (day && night) facadeRegistry.push(entry);
  }
  const m = new THREE.Mesh(boxGeo(w, h, d), [entry.side, entry.side, entry.roof, entry.roof, entry.side, entry.side]);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/* Переключение всех фасадов день/ночь */
export function setNightMode(night) {
  for (const e of facadeRegistry) {
    e.side.map = night ? e.night : e.day;
    e.side.needsUpdate = true;
  }
}

const HOUSE_COLORS = ['#e8d9b8', '#d9a05b', '#c96f4a', '#b8c4ce', '#e3e0d8', '#a8b89a'];
const OFFICE_COLORS = ['#7d94a8', '#5f7d95', '#8fa3b5', '#6b8cae', '#4f6f8f'];
const SHOP_COLORS = ['#e2604f', '#5aa9e6', '#e8b45a', '#6fbf8b', '#9b8cf0'];

function finishBuilding(group, meta) {
  group.userData = { ...meta, isBuilding: true };
  group.traverse((o) => { o.userData.buildingRoot = group; });
  return { group, ...meta };
}

const signMaterials = new Map();
function buildingSign(parent, text, w, h, x, y, z) {
  let material = signMaterials.get(text);
  if (!material) {
    let map = null;
    if (typeof document !== 'undefined') {
      const c = document.createElement('canvas'); c.width = 512; c.height = 128;
      const ctx = c.getContext('2d'); ctx.fillStyle = '#263c45'; ctx.fillRect(0,0,512,128);
      ctx.fillStyle = '#f2ead8'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = 'bold 70px sans-serif'; ctx.fillText(text, 256, 66, 485);
      map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
    }
    material = new THREE.MeshBasicMaterial({color:map ? 0xffffff : 0x263c45, map});
    signMaterials.set(text, material);
  }
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(w,h), material);
  sign.position.set(x,y,z); sign.userData.buildingPart = 'sign'; parent.add(sign);
}

export const BUILDING_KINDS = {
  house:     { name: 'Дом', build: (rng, o) => buildHouse(rng, o) },
  cottage:   { name: 'Коттедж', build: (rng, o) => buildCottage(rng, o) },
  shop:      { name: 'Магазин', build: (rng, o) => buildShop(rng, o) },
  office:    { name: 'Офис', build: (rng, o) => buildOffice(rng, o) },
  tower:     { name: 'Небоскрёб', build: (rng, o) => buildTower(rng, o) },
  warehouse: { name: 'Склад', build: (rng, o) => buildWarehouse(rng, o) },
  garage:    { name: 'Гараж', build: (rng, o) => buildGarage(rng, o) },
  church:    { name: 'Церковь', build: (rng, o) => buildChurch(rng, o) },
  parking:   { name: 'Паркинг', build: (rng, o) => buildParking(rng, o) },
  gas:       { name: 'АЗС', build: (rng, o) => buildGas(rng, o) },
  hotel:     { name: 'Гостиница', build: (rng, o) => buildHotel(rng, o) },
  hospital:  { name: 'Больница', build: (rng, o) => buildHospital(rng, o) },
  school:    { name: 'Школа', build: (rng, o) => buildSchool(rng, o) },
};

function buildHouse(rng, o = {}) {
  const g = new THREE.Group();
  const w = o.w ?? 6, d = o.d ?? 5, h = o.h ?? 3.2;
  const base = pick(rng, HOUSE_COLORS);
  const body = facadeBox(w, h, d, base, 2, 3, rng, 0x6e4a3a);
  body.position.y = h / 2;
  g.add(body);
  const roof = roofPrism(w + 0.7, 1.8, d + 0.7, mat(0x8a4a3a, { roughness: 0.9 }));
  roof.position.y = h;
  g.add(roof);
  box(g, 0.7, 1.4, 0.7, mat(0x9a8a7a), w * 0.28, h + 1.2, 0); /* труба */
  box(g, 1.0, 1.8, 0.08, mat(0x5a3a28), 0, 0.9, d / 2 + 0.05); /* дверь */
  box(g, .08, .08, .035, mat(0xdac08a, {metalness:.5}), .33, .9, d/2+.105);
  box(g, 1.35, .12, .42, mat(0xddd2bd), 0, .06, d/2+.25);
  return finishBuilding(g, { kind: 'house', name: 'Дом', floors: 2, height: h + 1.8 });
}

function buildCottage(rng, o = {}) {
  const v = buildHouse(rng, o);
  const g = v.group;
  box(g, 2.4, 0.25, 1.6, mat(0x9a8a7a), 0, 0.12, (o.d ?? 5) / 2 + 0.8); /* крыльцо */
  box(g, 2.4, 0.15, 0.15, mat(0x5a3a28), -1.2, 0.8, (o.d ?? 5) / 2 + 1.5);
  box(g, 2.4, 0.15, 0.15, mat(0x5a3a28), 1.2, 0.8, (o.d ?? 5) / 2 + 1.5);
  box(g, 2.4, 0.12, 0.15, mat(0x5a3a28), 0, 1.6, (o.d ?? 5) / 2 + 1.5);
  v.kind = 'cottage'; v.name = 'Коттедж';
  Object.assign(g.userData, { kind: v.kind, name: v.name });
  return v;
}

function buildShop(rng, o = {}) {
  const g = new THREE.Group();
  const w = o.w ?? 7, d = o.d ?? 5, h = o.h ?? 3.6;
  const base = pick(rng, SHOP_COLORS);
  const body = facadeBox(w, h, d, base, 2, 4, rng, 0x3a4048);
  body.position.y = h / 2;
  g.add(body);
  const awn = box(g, w * 0.8, 0.12, 1.4, mat(0xf2ecdf, { roughness: 0.7 }), 0, 2.4, d / 2 + 0.6);
  awn.rotation.x = 0.35;
  box(g, w * 0.7, 0.7, 0.2, mat(0x1c1e20, { emissive: 0xffd98a, emissiveIntensity: 0.35 }), 0, h - 0.5, d / 2 + 0.05); /* вывеска */
  box(g, w * 0.6, 1.6, 0.15, glowMats.windowGlass, 0, 0.8, d / 2 + 0.02); /* витрина */
  buildingSign(g,'МАГАЗИН',w*.62,.44,0,h-.5,d/2+.17);
  return finishBuilding(g, { kind: 'shop', name: 'Магазин', floors: 2, height: h });
}

function buildOffice(rng, o = {}) {
  const g = new THREE.Group();
  const w = o.w ?? 8, d = o.d ?? 8, h = o.h ?? 10 + rng.next() * 6;
  const floors = Math.max(3, Math.round(h / 2.6));
  const body = facadeBox(w, h, d, pick(rng, OFFICE_COLORS), floors, 4, rng, 0x2b2e33);
  body.position.y = h / 2;
  g.add(body);
  box(g, w * 0.5, 1.2, d * 0.5, mat(0x3a4048), 0, h + 0.6, 0); /* надстройка */
  box(g, w + 0.3, 0.3, d + 0.3, mat(0x2b2e33), 0, h + 0.15, 0); /* карниз */
  return finishBuilding(g, { kind: 'office', name: 'Офис', floors, height: h + 1.2 });
}

function buildTower(rng, o = {}) {
  const g = new THREE.Group();
  const w = o.w ?? 9, d = o.d ?? 9;
  const total = o.h ?? 20 + rng.next() * 12;
  const base = pick(rng, OFFICE_COLORS);
  let y = 0, cw = w, cd = d;
  const tiers = 3;
  for (let i = 0; i < tiers; i++) {
    const th = total * (i === tiers - 1 ? 0.45 : 0.3);
    const floors = Math.max(2, Math.round(th / 2.6));
    const tier = facadeBox(cw, th, cd, base, floors, 4, rng, 0x2b2e33);
    tier.position.y = y + th / 2;
    g.add(tier);
    y += th;
    cw *= 0.78; cd *= 0.78;
  }
  box(g, 0.25, 4, 0.25, mat(0xb9bec4, { metalness: 0.6, roughness: 0.3 }), 0, y + 2, 0); /* антенна */
  addLights(g, 0, y + 4.1, 0, 0.3, 0.3, 0.3, glowMats.policeRed);
  return finishBuilding(g, { kind: 'tower', name: 'Небоскрёб', floors: Math.round(total / 2.6), height: y + 4 });
}

function buildWarehouse(rng, o = {}) {
  const g = new THREE.Group();
  const w = o.w ?? 10, d = o.d ?? 7, h = o.h ?? 4;
  const body = facadeBox(w, h, d, '#9aa5ad', 1, 5, rng, 0x4a5058);
  body.position.y = h / 2;
  g.add(body);
  /* «пила» крыши: два наклонных ската */
  const s1 = box(g, w + 0.4, 0.15, d * 0.55, mat(0x5a626c), 0, h + 0.7, -d * 0.22);
  s1.rotation.x = 0.3;
  const s2 = box(g, w + 0.4, 0.15, d * 0.55, mat(0x5a626c), 0, h + 0.7, d * 0.22);
  s2.rotation.x = -0.3;
  for (let i = -1; i <= 1; i++) {
    const x = i * Math.min(3, w/3);
    box(g, 1.6, 2.2, .06, mat(0x657477), x, 1.1, d/2+.045).userData.buildingPart = 'loadingDoor';
    for (let j=0;j<5;j++) box(g,1.52,.025,.025,mat(0x424e50),x,.3+j*.4,d/2+.086);
    for (const side of [-1,1]) box(g,.12,2.3,.08,mat(0xd1c9b6),x+side*.86,1.15,d/2+.05);
  }
  buildingSign(g,'СКЛАД', Math.min(w*.4,3.5),.5,0,h-.35,d/2+.065);
  return finishBuilding(g, { kind: 'warehouse', name: 'Склад', floors: 1, height: h + 1.4 });
}

// Гараж с настоящими отдельными воротами, направляющими и площадкой.
// Пока это здание-объект города: внутрь управляемый транспорт не заезжает.
function buildGarage(rng, o = {}) {
  const g = new THREE.Group();
  const w = o.w ?? 9, d = o.d ?? 6, h = o.h ?? 3.5;
  const wall = box(g, w, h, d, mat(0xc1b9a7), 0, h/2, 0);
  wall.userData.buildingPart = 'garageWalls';
  box(g, w+.25, .22, d+.25, mat(0x4d5556), 0, h+.11, 0);
  box(g, w-.2, .12, d-.2, mat(0x737c7c), 0, h+.28, 0);
  const count = 3, bay = Math.min(2.2, (w-.9)/count-.2);
  for (let n=0; n<count; n++) {
    const x = (n-1)*w/3;
    const door = box(g, bay, 2.15, .06, mat(0x6a7b80, {metalness:.25}), x, 1.1, d/2+.045);
    door.userData.buildingPart = 'garageDoor';
    for (let j=0;j<5;j++) box(g, bay-.08, .025, .025, mat(0x405155), x, .35+j*.38, d/2+.086);
    for (const side of [-1,1]) box(g, .09, 2.25, .08, mat(0xddd3be), x+side*(bay/2+.06), 1.13, d/2+.05);
    box(g, bay-.15, .04, .6, mat(0x8a908b), x, .04, d/2+.32);
  }
  buildingSign(g, 'ГАРАЖ', Math.min(w*.48,4), .55, 0, h-.38, d/2+.065);
  return finishBuilding(g, {kind:'garage', name:'Гараж', floors:1, height:h+.34});
}

function buildChurch(rng, o = {}) {
  const g = new THREE.Group();
  const nave = facadeBox(6, 5, 9, '#e3d9c8', 2, 2, rng, 0x6e4a3a);
  nave.position.y = 2.5;
  g.add(nave);
  const roof = roofPrism(6.6, 2.4, 9.6, mat(0x5a3a4a, { roughness: 0.9 }));
  roof.position.y = 5;
  g.add(roof);
  const tower = facadeBox(3, 11, 3, '#e3d9c8', 4, 1, rng, 0x5a3a4a);
  tower.position.set(0, 5.5, 5.2);
  g.add(tower);
  const pr = pyramid(3.6, 3.2, 3.6, mat(0x5a3a4a, { roughness: 0.9 }));
  pr.position.set(0, 11, 5.2);
  g.add(pr);
  box(g, 0.18, 1.4, 0.18, mat(0xe8b45a, { metalness: 0.7, roughness: 0.3 }), 0, 15.4, 5.2); /* крест */
  box(g, 0.9, 0.18, 0.18, mat(0xe8b45a, { metalness: 0.7, roughness: 0.3 }), 0, 15.7, 5.2);
  box(g, 1.4, 2.2, 0.15, mat(0x5a3a28), 0, 1.1, 4.52);
  return finishBuilding(g, { kind: 'church', name: 'Церковь', floors: 2, height: 16 });
}

function buildParking(rng, o = {}) {
  const g = new THREE.Group();
  const w = o.w ?? 10, d = o.d ?? 8;
  box(g, w, 0.4, d, mat(0x6a7076), 0, 3.2, 0); /* верхняя плита */
  box(g, w, 0.3, d, mat(0x565c62), 0, 0.15, 0); /* нижняя плита */
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    box(g, 0.5, 3.2, 0.5, mat(0x8a9096), sx * (w / 2 - 0.6), 1.6, sz * (d / 2 - 0.6));
  }
  box(g, w * 0.7, 0.8, 0.2, mat(0x3a4048), 0, 3.8, d / 2 - 0.1);
  buildingSign(g,'P',1.05,.65,0,3.8,d/2+.015);
  for (const side of [-1,1]) {
    box(g, w-.8, .12, .12, mat(0xbcc3bf), 0, 3.85, side*(d/2-.2));
    for (let n=-1;n<=1;n++) box(g,.055,.025,d*.34,mat(0xe7e4d2),n*w/4,3.417,side*d*.23);
  }
  return finishBuilding(g, { kind: 'parking', name: 'Паркинг', floors: 2, height: 4.2 });
}

function buildGas(rng, o = {}) {
  const g = new THREE.Group();
  box(g, 8, 0.4, 6, mat(0xf2ecdf, { roughness: 0.6 }), 0, 4.6, 0); /* навес */
  box(g, 8.2, 0.5, 0.3, mat(0xe2604f), 0, 4.3, 2.9);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    box(g, 0.4, 4.6, 0.4, mat(0xb9bec4, { metalness: 0.5, roughness: 0.4 }), sx * 3.4, 2.3, sz * 2.4);
  }
  box(g, 0.8, 1.4, 0.6, mat(0xe2604f), -1.5, 0.7, 0); /* колонки */
  box(g, 0.8, 1.4, 0.6, mat(0xe2604f), 1.5, 0.7, 0);
  const shop = facadeBox(4, 3, 3.5, '#e3e0d8', 1, 3, rng, 0x3a4048);
  shop.position.set(0, 1.5, -3.4);
  g.add(shop);
  return finishBuilding(g, { kind: 'gas', name: 'АЗС', floors: 1, height: 5 });
}

function buildHotel(rng, o = {}) {
  const g = new THREE.Group();
  const w = o.w ?? 8, d = o.d ?? 8, h = o.h ?? 13;
  const floors = Math.round(h / 2.6);
  const body = facadeBox(w, h, d, '#d9b48a', floors, 4, rng, 0x4a3a2e);
  body.position.y = h / 2;
  g.add(body);
  box(g, 4, 0.3, 2.4, mat(0x3a4048), 0, 3.4, d / 2 + 1.0); /* козырёк */
  box(g, 2.4, 0.8, 0.2, mat(0x1c1e20, { emissive: 0xffd98a, emissiveIntensity: 0.4 }), 0, h - 0.6, d / 2 + 0.05);
  buildingSign(g,'ОТЕЛЬ',2.0,.46,0,h-.6,d/2+.17);
  return finishBuilding(g, { kind: 'hotel', name: 'Гостиница', floors, height: h });
}

function buildHospital(rng, o = {}) {
  const g = new THREE.Group();
  const w = o.w ?? 10, d = o.d ?? 8, h = o.h ?? 8;
  const body = facadeBox(w, h, d, '#e8e4dc', Math.round(h / 2.6), 5, rng, 0x8a9096);
  body.position.y = h / 2;
  g.add(body);
  box(g, 1.6, 0.5, 1.6, mat(0xe2604f, { emissive: 0xd43a2e, emissiveIntensity: 0.3 }), 0, h + 0.25, 0);
  box(g, 0.5, 1.3, 0.5, mat(0xf2ecdf), 0, h + 0.25, 0);
  box(g, 1.3, 0.5, 0.5, mat(0xf2ecdf), 0, h + 0.25, 0);
  box(g, 1.3, 1.3, .06, mat(0xf2ecdf), 0, h-.95, d/2+.045);
  box(g, .32, 1.0, .025, mat(0xd43a2e), 0, h-.95, d/2+.09);
  box(g, 1.0, .32, .025, mat(0xd43a2e), 0, h-.95, d/2+.12);
  return finishBuilding(g, { kind: 'hospital', name: 'Больница', floors: Math.round(h / 2.6), height: h + 1 });
}

function buildSchool(rng, o = {}) {
  const g = new THREE.Group();
  const w = o.w ?? 9, d = o.d ?? 7, h = o.h ?? 6;
  const body = facadeBox(w, h, d, '#d98a5a', 2, 5, rng, 0x5a3a28);
  body.position.y = h / 2;
  g.add(body);
  box(g, w * 0.4, 1.0, d * 0.4, mat(0x8a4a3a), 0, h + 0.5, 0);
  box(g, 0.12, 3.4, 0.12, mat(0xb9bec4, { metalness: 0.6, roughness: 0.3 }), w / 2 + 0.8, 1.7, 0); /* флагшток */
  box(g, 1.1, 0.7, 0.06, mat(0xe2604f), w / 2 + 1.35, 3.0, 0); /* флаг */
  buildingSign(g,'ШКОЛА',2.5,.45,0,2.7,d/2+.045);
  return finishBuilding(g, { kind: 'school', name: 'Школа', floors: 2, height: h + 1 });
}

export function buildBuilding(kind, rng, opts) {
  const def = BUILDING_KINDS[kind] || BUILDING_KINDS.house;
  return def.build(rng, opts || {});
}

/* ============================================================
   РЕКВИЗИТ
   ============================================================ */
// Кроны разделяют геометрию: при расширении карты не создаём сотни её копий.
const treeCrown = [new THREE.SphereGeometry(1.15, 10, 8), new THREE.SphereGeometry(0.8, 10, 8), new THREE.SphereGeometry(0.7, 10, 8)];
export function buildTree(rng, scale = 1) {
  const g = new THREE.Group();
  const trunk = mesh(cylGeo(0.16, 1.4, 8), mat(0x6e4a3a, { roughness: 1 }), 0, 0.7, 0);
  g.add(trunk);
  const greens = [0x4a8a4a, 0x5a9a4a, 0x3f7a44, 0x6aa84f];
  const c = pick(rng, greens);
  const s1 = mesh(treeCrown[0], mat(c, { roughness: 1 }), 0, 2.1, 0);
  const s2 = mesh(treeCrown[1], mat(c, { roughness: 1 }), 0.55, 1.6, 0.3);
  const s3 = mesh(treeCrown[2], mat(c, { roughness: 1 }), -0.5, 1.7, -0.3);
  g.add(s1, s2, s3);
  g.scale.setScalar(scale);
  g.userData = { isTree: true };
  return g;
}

export function buildLamp() {
  const g = new THREE.Group();
  box(g, 0.14, 4.2, 0.14, mat(0x3a4048, { metalness: 0.4, roughness: 0.5 }), 0, 2.1, 0);
  box(g, 1.1, 0.12, 0.12, mat(0x3a4048, { metalness: 0.4, roughness: 0.5 }), 0.5, 4.2, 0);
  const head = box(g, 0.5, 0.16, 0.3, glowMats.lamp, 1.0, 4.15, 0);
  head.castShadow = false;
  g.userData = { isLamp: true };
  return g;
}

export function buildTrafficLight() {
  const g = new THREE.Group();
  box(g, 0.16, 3.6, 0.16, mat(0x3a4048, { metalness: 0.4, roughness: 0.5 }), 0, 1.8, 0);
  box(g, 0.5, 1.3, 0.4, mat(0x1c1e20, { roughness: 0.6 }), 0, 3.4, 0);
  const mk = (color, y) => {
    const m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.15, roughness: 0.4 });
    const lamp = box(g, 0.3, 0.3, 0.1, m, 0, y, 0.22);
    lamp.castShadow = false;
    return m;
  };
  const mats = { red: mk(0xd43a2e, 3.85), yellow: mk(0xe8b45a, 3.4), green: mk(0x4ac26a, 2.95) };
  g.userData = { isTrafficLight: true, mats };
  return g;
}

/* Устанавливает фазу светофора: 'red' | 'yellow' | 'green' */
export function setTrafficLight(light, phase) {
  const { mats } = light.userData;
  mats.red.emissiveIntensity = phase === 'red' ? 2.2 : 0.12;
  mats.yellow.emissiveIntensity = phase === 'yellow' ? 2.2 : 0.12;
  mats.green.emissiveIntensity = phase === 'green' ? 2.2 : 0.12;
}
