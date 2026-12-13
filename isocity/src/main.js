/* ============================================================
   ИЗОСИТИ — главный модуль: сцена, изометрическая камера, UI
   ------------------------------------------------------------
   Камера — ортографическая, классический изометрический угол:
   азимут 45°, высота atan(1/√2) ≈ 35.264°. Вращение — шагами
   по 45°, зум — изменением фрустума, панорама — перетаскиванием.

   Случайность и фиксированный шаг симуляции — из ядра RatCore
   через window.GamesEngine (rng/clock), как требует AGENTS.md.
   ============================================================ */

import * as THREE from '../vendor/three.module.js';
import { buildCity, updateTrafficLights, CITY_SIZE } from './city.js';
import { Traffic, setVehicleNight } from './traffic.js';
import { buildVehicle, setNightMode, BUILDING_KINDS } from './models.js';
import { createDriver } from './driver.js';
import { cameraBounds } from './responsive.js';
import { savedCity } from './world.js';

/* ---------------------------------------------------------- движок RatCore */
const rng = window.GamesEngine.rng(20261213);
const clock = window.GamesEngine.clock({ tickHz: 60 });

/* ---------------------------------------------------------- DOM */
const $ = (id) => document.getElementById(id);
const canvas = $('scene');
const viewport = $('viewport');
const toastEl = $('toast');
const infoCard = $('infoCard');
const infoTitle = $('infoTitle');
const infoBody = $('infoBody');
const hintEl = $('hint');
const statsEl = $('stats');

let toastTimer = 0;
function toast(text) {
  toastEl.textContent = text;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2400);
}

/* ---------------------------------------------------------- сцена */
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xa8d4f0);
scene.fog = new THREE.Fog(0xa8d4f0, 260, 700);

const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x6a8a4a, 0.75);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2d8, 1.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
const sc = CITY_SIZE * 0.72;
sun.shadow.camera.left = -sc; sun.shadow.camera.right = sc;
sun.shadow.camera.top = sc; sun.shadow.camera.bottom = -sc;
sun.shadow.camera.near = 10; sun.shadow.camera.far = 600;
sun.shadow.bias = -0.0006;
scene.add(sun);
scene.add(sun.target);

/* Города создаются по мере посещения и сохраняются в памяти до закрытия вкладки. */
const cityCache = new Map();
let city, traffic;
function switchCity(id) {
  if (city) city.group.visible = false;
  if (!cityCache.has(id)) {
    const cityRng = id === 0 ? rng : window.GamesEngine.rng(20261213 + id * 1009);
    const nextCity = buildCity(scene, cityRng, id);
    const trafficGroup = new THREE.Group();
    nextCity.group.add(trafficGroup);
    const nextTraffic = new Traffic(nextCity, trafficGroup, cityRng);
    nextTraffic.setTarget(Number($('density').value));
    nextTraffic.setProfile($('trafficProfile').value);
    for (let i = 0; i < nextTraffic.target; i++) nextTraffic.spawn();
    for (const block of nextCity.blocks) {
      const parking = block.buildings.find((b) => b.kind === 'parking');
      if (!parking) continue;
      for (const z of [-1.3, 1.3]) {
        const v = buildVehicle(cityRng.next() < 0.7 ? 'sedan' : 'hatch', cityRng);
        v.group.position.set(0, 3.4, z);
        parking.group.add(v.group);
      }
    }
    cityCache.set(id, { city: nextCity, traffic: nextTraffic });
  }
  ({ city, traffic } = cityCache.get(id));
  city.group.visible = true;
  traffic.setTarget(Number($('density').value));
  if (traffic.profile !== $('trafficProfile').value) traffic.setProfile($('trafficProfile').value, true);
  return city;
}
let startingCity = 0;
try { startingCity = savedCity(JSON.parse(localStorage.getItem('isocity-driver-v1'))); } catch { /* первый запуск */ }
switchCity(startingCity);

/* ---------------------------------------------------------- изометрическая камера */
const ISO_EL = Math.atan(1 / Math.SQRT2); /* 35.264° — настоящая изометрия */
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1200);
const cam = {
  target: new THREE.Vector3(0, 0, 0),
  az: Math.PI / 4, azTarget: Math.PI / 4,
  el: ISO_EL, elTarget: ISO_EL,
  view: CITY_SIZE * 0.58,
};
const CAM_DIST = 420;

function applyCamera() {
  const { target, az, el } = cam;
  camera.position.set(
    target.x + CAM_DIST * Math.cos(el) * Math.cos(az),
    target.y + CAM_DIST * Math.sin(el),
    target.z + CAM_DIST * Math.cos(el) * Math.sin(az)
  );
  camera.lookAt(target);
}
function resize() {
  const w = viewport.clientWidth, h = viewport.clientHeight;
  if (!w || !h) return;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h, false);
  Object.assign(camera, cameraBounds(w, h, cam.view));
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
// Размер сцены может измениться и без resize окна, например при изменении HUD.
if (typeof ResizeObserver !== 'undefined') new ResizeObserver(resize).observe(viewport);
if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);
const driver = createDriver({ scene, city, rng, camera, cam, resize, notify: toast, getTraffic: () => traffic,
  onTravel(id) { hideInfo(); const destination = switchCity(id); setNightMode(night); return destination; }
});
window.addEventListener('pagehide', () => driver.save());

/* ---------------------------------------------------------- управление камерой */
const pointers = new Map();
let dragMoved = 0;
let downPos = null;
let pinchDist = 0;

canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  downPos = { x: e.clientX, y: e.clientY };
  dragMoved = 0;
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (!pointers.has(e.pointerId)) return;
  const prev = pointers.get(e.pointerId);
  const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  dragMoved += Math.abs(dx) + Math.abs(dy);

  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinchDist > 0 && d > 0) {
      cam.view = THREE.MathUtils.clamp(cam.view * (pinchDist / d), 26, CITY_SIZE * 1.4);
      resize();
    }
    pinchDist = d;
    return;
  }

  if (Math.abs(dx) + Math.abs(dy) > 0) driver.stopFollow();
  /* панорама по земле: двигаем цель вдоль осей камеры */
  const worldPerPx = (camera.top - camera.bottom) / Math.max(1, viewport.clientHeight);
  const fwd = new THREE.Vector3(-Math.cos(cam.az), 0, -Math.sin(cam.az));
  const right = new THREE.Vector3(-Math.sin(cam.az), 0, Math.cos(cam.az));
  cam.target.addScaledVector(right, -dx * worldPerPx);
  cam.target.addScaledVector(fwd, dy * worldPerPx);
  const lim = CITY_SIZE * 0.85;
  cam.target.x = THREE.MathUtils.clamp(cam.target.x, -lim, lim);
  cam.target.z = THREE.MathUtils.clamp(cam.target.z, -lim, lim);
});

function endPointer(e) {
  const wasClick = pointers.has(e.pointerId) && dragMoved < 6 && downPos;
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinchDist = 0;
  if (wasClick) handleClick(e);
  downPos = null;
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', (e) => { pointers.delete(e.pointerId); downPos = null; pinchDist = 0; });

canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  cam.view = THREE.MathUtils.clamp(cam.view * (e.deltaY > 0 ? 1.12 : 0.89), 26, CITY_SIZE * 1.4);
  resize();
}, { passive: false });

window.addEventListener('keydown', (e) => {
  if (e.key === 'q' || e.key === 'Q' || e.key === 'й' || e.key === 'Й') rotateCam(-1);
  if (e.key === 'e' || e.key === 'E' || e.key === 'у' || e.key === 'У') rotateCam(1);
  if (e.key === 'Escape') setMode('select');
});

function rotateCam(dir) {
  cam.azTarget += dir * Math.PI / 4;
}
$('rotL').addEventListener('click', () => rotateCam(-1));
$('rotR').addEventListener('click', () => rotateCam(1));
let topView = false;
$('topView').addEventListener('click', () => {
  topView = !topView;
  cam.elTarget = topView ? Math.PI / 2 - 0.02 : ISO_EL;
  $('topView').classList.toggle('active', topView);
  toast(topView ? 'Вид сверху' : 'Изометрический вид');
});

/* ---------------------------------------------------------- режимы и клики */
let mode = 'select';
let buildKind = 'house';
const MODE_HINTS = {
  select: 'Клик по машине или зданию — информация. Перетаскивание — панорама, колесо — масштаб.',
  car: 'Клик по дороге — добавить машину.',
  truck: 'Клик по дороге — добавить грузовик.',
  build: 'Клик по кварталу — построить здание.',
  demolish: 'Клик по машине или кварталу — снести.',
};
function setMode(m) {
  mode = m;
  document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('active', b.dataset.mode === m));
  hintEl.textContent = MODE_HINTS[m] || MODE_HINTS.select;
  canvas.style.cursor = m === 'select' ? 'grab' : 'crosshair';
  hideInfo();
}
document.querySelectorAll('[data-mode]').forEach((b) => {
  b.addEventListener('click', () => setMode(b.dataset.mode));
});
$('buildKind').addEventListener('change', (e) => { buildKind = e.target.value; });

const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hitPoint = new THREE.Vector3();
let selected = null;
let selBox = null;

function pickAt(e) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects([city.group, driver.player], true);
  for (const h of hits.slice(0, 1)) {
    let o = h.object;
    while (o) {
      if (o.userData.isVehicle || o.userData.isBuilding) return { root: o, point: h.point };
      o = o.parent;
    }
  }
  raycaster.ray.intersectPlane(groundPlane, hitPoint);
  return { root: null, point: hitPoint.clone() };
}

function handleClick(e) {
  const { root, point } = pickAt(e);

  if (mode === 'car' || mode === 'truck') {
    const a = traffic.spawnNear(point.x, point.z, mode);
    if (a) { traffic.setTarget(traffic.count()); $('density').value = traffic.target; }
    toast(a ? `${a.v.name} добавлен на дорогу` : 'Выберите свободный участок дороги');
    return;
  }
  if (mode === 'build') {
    const location = root && root.userData.isBuilding ? root.getWorldPosition(new THREE.Vector3()) : point;
    const block = city.blockAt(location.x, location.z);
    if (!block) { toast('Кликните по кварталу внутри города'); return; }
    const b = city.addBuilding(block, buildKind, rng);
    setNightMode(night);
    toast(`${b.name} построен`);
    return;
  }
  if (mode === 'demolish') {
    if (root && root.userData.isVehicle) {
      if (driver.isPlayer(root)) { toast('Это ваш грузовик'); return; }
      const agent = traffic.vehicles.find((v) => v.v.group === root);
      if (agent) traffic.remove(agent);
      else if (root.parent) root.parent.remove(root);
      toast(`${root.userData.name} убран`);
      return;
    }
    const location = root && root.userData.isBuilding ? root.getWorldPosition(new THREE.Vector3()) : point;
    const block = city.blockAt(location.x, location.z);
    if (block && block.buildings.length) {
      city.clearBlock(block);
      toast('Квартал очищен');
    } else {
      toast('Здесь нечего сносить');
    }
    return;
  }
  /* режим выбора */
  if (root) showInfo(root);
  else hideInfo();
}

function showInfo(root) {
  selected = root;
  const u = root.userData;
  if (u.isVehicle) {
    infoTitle.textContent = u.name;
    infoBody.innerHTML =
      `<div><span>Тип</span><b>${u.category === 'truck' ? 'Грузовик' : 'Машина'}</b></div>` +
      `<div><span>Макс. скорость</span><b>${Math.round(u.maxSpeed * 3.6)} км/ч</b></div>` +
      `<div><span>Длина</span><b>${u.length.toFixed(1)} м</b></div>`;
  } else {
    infoTitle.textContent = u.name;
    infoBody.innerHTML =
      `<div><span>Тип</span><b>Здание</b></div>` +
      `<div><span>Этажей</span><b>${u.floors}</b></div>` +
      `<div><span>Высота</span><b>${Math.round(u.height)} м</b></div>`;
  }
  infoCard.classList.add('show');
  if (selBox) scene.remove(selBox);
  selBox = new THREE.BoxHelper(root, 0xe8b45a);
  scene.add(selBox);
}
function hideInfo() {
  selected = null;
  infoCard.classList.remove('show');
  if (selBox) { scene.remove(selBox); selBox = null; }
}
$('infoClose').addEventListener('click', hideInfo);

/* ---------------------------------------------------------- день и ночь */
const SKY_KEYS = [
  { t: 0, sky: 0x0b1026, sun: 0x8fa8d8, sunI: 0.22, hemi: 0.22 },
  { t: 5, sky: 0x141c38, sun: 0x8fa8d8, sunI: 0.25, hemi: 0.28 },
  { t: 7, sky: 0xf2b48a, sun: 0xffb37a, sunI: 0.85, hemi: 0.5 },
  { t: 9, sky: 0xa8d4f0, sun: 0xfff2d8, sunI: 1.6, hemi: 0.75 },
  { t: 16, sky: 0xa8c8e8, sun: 0xfff2d8, sunI: 1.55, hemi: 0.72 },
  { t: 18.5, sky: 0xe88a6a, sun: 0xff9a5a, sunI: 0.7, hemi: 0.45 },
  { t: 20, sky: 0x141c38, sun: 0x8fa8d8, sunI: 0.25, hemi: 0.28 },
  { t: 24, sky: 0x0b1026, sun: 0x8fa8d8, sunI: 0.22, hemi: 0.22 },
];
const cA = new THREE.Color(), cB = new THREE.Color();
function skyAt(t) {
  let a = SKY_KEYS[0], b = SKY_KEYS[SKY_KEYS.length - 1];
  for (let i = 0; i < SKY_KEYS.length - 1; i++) {
    if (t >= SKY_KEYS[i].t && t <= SKY_KEYS[i + 1].t) { a = SKY_KEYS[i]; b = SKY_KEYS[i + 1]; break; }
  }
  const f = (t - a.t) / Math.max(1e-5, b.t - a.t);
  scene.background.copy(cA.setHex(a.sky).lerp(cB.setHex(b.sky), f));
  scene.fog.color.copy(scene.background);
  sun.color.copy(cA.setHex(a.sun).lerp(cB.setHex(b.sun), f));
  sun.intensity = a.sunI + (b.sunI - a.sunI) * f;
  hemi.intensity = a.hemi + (b.hemi - a.hemi) * f;
  return scene.background;
}

let timeOfDay = 10.5;
let night = false;
let autoTime = false;
function applyTime() {
  skyAt(timeOfDay);
  const dayT = THREE.MathUtils.clamp((timeOfDay - 6) / 12, 0, 1);
  const ang = dayT * Math.PI;
  sun.position.set(Math.cos(ang) * 220, Math.max(24, Math.sin(ang) * 190), 70);
  const isNight = timeOfDay < 5.5 || timeOfDay > 19.5;
  if (isNight !== night) {
    night = isNight;
    setNightMode(night);
    setVehicleNight(night);

  }
  if (night) sun.position.set(-140, 170, -60); /* луна */
  $('clock').textContent = `${String(Math.floor(timeOfDay)).padStart(2, '0')}:${String(Math.floor((timeOfDay % 1) * 60)).padStart(2, '0')}`;
}
$('timeSlider').addEventListener('input', (e) => { timeOfDay = parseFloat(e.target.value); applyTime(); });
$('autoTime').addEventListener('change', (e) => { autoTime = e.target.checked; });
$('dayNight').addEventListener('click', () => {
  timeOfDay = night ? 10.5 : 23;
  $('timeSlider').value = timeOfDay;
  applyTime();
});

/* ---------------------------------------------------------- панель */
$('density').addEventListener('input', (e) => traffic.setTarget(parseInt(e.target.value, 10)));
$('trafficProfile').addEventListener('change', e => { for (const entry of cityCache.values()) entry.traffic.setProfile(e.target.value, true); });
$('pause').addEventListener('click', () => {
  paused = !paused;
  $('pause').classList.toggle('active', paused);
  $('pause').textContent = paused ? '▶' : '⏸';
});
$('help').addEventListener('click', () => $('helpDialog').showModal());
$('helpClose').addEventListener('click', () => $('helpDialog').close());
let paused = false;

/* заполняем список зданий для стройки */
const buildSel = $('buildKind');
for (const [kind, def] of Object.entries(BUILDING_KINDS)) {
  const opt = document.createElement('option');
  opt.value = kind;
  opt.textContent = def.name;
  buildSel.appendChild(opt);
}

/* ---------------------------------------------------------- главный цикл */
let last = performance.now();
let fps = 60;
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  fps = fps * 0.95 + (1 / Math.max(dt, 1e-4)) * 0.05;

  /* плавный поворот камеры */
  cam.az += (cam.azTarget - cam.az) * Math.min(1, dt * 5);
  cam.el += (cam.elTarget - cam.el) * Math.min(1, dt * 5);
  applyCamera();

  if (!paused) {
    const step = (s) => {
      traffic.update(s);
      updateTrafficLights(city, s);
      driver.update(s);
    };
    clock.advance(dt, step);
    if (autoTime) {
      timeOfDay = (timeOfDay + dt * 0.12) % 24;
      $('timeSlider').value = timeOfDay;
      applyTime();
    }
  }

  if (selBox && selected) selBox.update();

  /* статистика */
  const buildings = city.blocks.reduce((s, b) => s + b.buildings.length, 0);
  statsEl.textContent = `${Math.round(fps)} FPS · машин: ${traffic.count()} · зданий: ${buildings}`;

  renderer.render(scene, camera);
}

resize();
applyTime();
setMode('select');
requestAnimationFrame(animate);
