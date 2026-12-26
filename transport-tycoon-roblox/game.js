/* ============================================================
   ТРАНСПОРТНЫЙ ТАЙКУН — браузерная 3D-игра (Three.js)
   Та же карта и каталог, что в Roblox-версии (roblox/):
   6 городов, дороги, выставка 112 машин отдельно от карты,
   48 граждан в стиле R15, грузы, прицепы, колёса, аксессуары,
   апгрейды офиса. Режимы камеры: персонаж (от 3-го лица, за рулём)
   и свободная орбита. Мультиплеер: боты-водители + BroadcastChannel
   между открытыми вкладками (в Roblox это настоящие серверы).
   ============================================================ */
(() => {
'use strict';
const T = window.TYC;
const $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const fmt$ = (n) => Math.round(n).toLocaleString('ru-RU') + ' ₽';
const fmtKm = (u) => Math.round(u / 5) + ' км'; // 1 юнит карты = 200 м «настоящей» трассы
const loadingEl = $('#loading');
if (!window.THREE) { loadingEl.textContent = 'Не удалось загрузить Three.js (vendor/three.min.js).'; return; }

/* ГПСЧ ядра RatCore (AGENTS.md), фолбэк — локальный сид */ 
function engineRng(seed) {
  if (window.GamesEngine && GamesEngine.rng) { try { return GamesEngine.rng(seed); } catch (e) {} }
  let s = (seed >>> 0) || 1;
  const api = {
    next() {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    range(a, b) { return a + (b - a) * api.next(); },
    int(a, b) { return a + Math.floor(api.next() * (b - a + 1)); },
    pick(a) { return a[Math.floor(api.next() * a.length)]; },
  };
  return api;
}
const rng = engineRng(424242);
const specById = {}; T.vehicles.forEach((v) => { specById[v.id] = v; });
const cityById = {}; T.cities.forEach((c) => { cityById[c.id] = c; });
const cargoById = {}; T.cargo.forEach((c) => { cargoById[c.id] = c; });
const trailerById = {}; T.trailers.forEach((t) => { trailerById[t.id] = t; });
const wheelById = {}; T.wheels.forEach((w) => { wheelById[w.id] = w; });
const accById = {}; T.accessories.forEach((a) => { accById[a.id] = a; });
function hex(n) { return '#' + n.toString(16).padStart(6, '0'); }

/* ---------------- Состояние игрока / сейв ---------------- */
const SAVE_KEY = 'tt-roblox-tycoon-v1';
let S = null;
function defaultSave() {
  return {
    money: T.tuning.startMoney, rep: 0,
    office: 0, delivered: 0,
    owned: [{ specId: T.tuning.starterVehicleId, fuel: 60, damage: 0, paint: specById[T.tuning.starterVehicleId].paint, wheelsId: null, accessories: [], trailerId: null }],
    trailersOwned: [],
    selectedSpecId: T.tuning.starterVehicleId,
    driverName: null,
  };
}
function loadSave() {
  try { const raw = localStorage.getItem(SAVE_KEY); if (raw) { const p = JSON.parse(raw); if (p && p.owned && p.owned.length) return Object.assign(defaultSave(), p); } } catch (e) {}
  return defaultSave();
}
function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) {} }
S = loadSave();
if (!S.driverName) { S.driverName = T.citizens[Math.floor(rng.next() * 24)].name.split(' ')[0]; save(); }
const officeSpec = () => T.office[S.office] || T.office[0];
const levelOf = () => Math.floor(Math.sqrt(S.rep / 120)) + 1;
function ownedEntry(specId) { return S.owned.find((o) => o.specId === specId); }

/* ---------------- Звук (WebAudio, без файлов) ---------------- */
const SFX = {
  ctx: null, engineOsc: null, engineGain: null, engineFilter: null,
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    this.master = this.ctx.createGain(); this.master.gain.value = 0.5; this.master.connect(this.ctx.destination);
  },
  tone(freq, t0, dur, type, vol, slideTo) {
    if (!this.ctx) return; const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, c.currentTime + t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), c.currentTime + t0 + dur);
    g.gain.setValueAtTime(vol || 0.2, c.currentTime + t0); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + t0 + dur);
    o.connect(g); g.connect(this.master); o.start(c.currentTime + t0); o.stop(c.currentTime + t0 + dur + 0.02);
  },
  click() { this.ensure(); this.tone(700, 0, 0.07, 'triangle', 0.15); },
  cash() { this.ensure(); this.tone(990, 0, 0.12, 'square', 0.10); this.tone(1320, 0.09, 0.22, 'square', 0.10); },
  success() { this.ensure(); [523, 659, 784, 1046].forEach((f, i) => this.tone(f, i * 0.09, 0.25, 'triangle', 0.16)); },
  error() { this.ensure(); this.tone(180, 0, 0.25, 'sawtooth', 0.12, 120); },
  thud(v) { this.ensure(); this.tone(70, 0, 0.18, 'sine', clamp(v || 0.25, 0.05, 0.5), 40); },
  horn() { this.ensure(); this.tone(370, 0, 0.4, 'square', 0.16); this.tone(311, 0, 0.4, 'square', 0.16); },
  beep() { this.ensure(); this.tone(880, 0, 0.09, 'sine', 0.12); },
  engineStart(on) {
    this.ensure(); if (!this.ctx) return;
    if (on && !this.engineOsc) {
      const c = this.ctx; this.engineOsc = c.createOscillator(); this.engineOsc.type = 'sawtooth';
      this.engineFilter = c.createBiquadFilter(); this.engineFilter.type = 'lowpass'; this.engineFilter.frequency.value = 420;
      this.engineGain = c.createGain(); this.engineGain.gain.value = 0.0;
      this.engineOsc.connect(this.engineFilter); this.engineFilter.connect(this.engineGain); this.engineGain.connect(this.master);
      this.engineOsc.start();
    } else if (!on && this.engineOsc) {
      try { this.engineOsc.stop(); } catch (e) {} this.engineOsc = null;
    }
  },
  engineSet(rpm01, throttle) {
    if (!this.engineOsc || !this.ctx) return;
    const f = 55 + rpm01 * 160 + throttle * 25;
    this.engineOsc.frequency.setTargetAtTime(f, this.ctx.currentTime, 0.08);
    this.engineFilter.frequency.setTargetAtTime(300 + rpm01 * 900, this.ctx.currentTime, 0.1);
    this.engineGain.gain.setTargetAtTime(0.05 + rpm01 * 0.10, this.ctx.currentTime, 0.1);
  },
};

/* ---------------- Three.js базовая сцена ---------------- */
const container = $('#app');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fc7e8);
scene.fog = new THREE.Fog(0xcfe4f2, 600, 3200);
const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.1, 8000);

const hemi = new THREE.HemisphereLight(0xdfeeff, 0x6f7f5a, 0.85); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2d8, 2.1);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -160; sun.shadow.camera.right = 160; sun.shadow.camera.top = 160; sun.shadow.camera.bottom = -160;
sun.shadow.camera.near = 10; sun.shadow.camera.far = 900; sun.shadow.bias = -0.0006;
scene.add(sun); scene.add(sun.target);

/* --- Текстуры на canvas (стиль «роблокс-реалистика» без внешних картинок) --- */
function canvasTex(w, h, draw, rx, ry) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rx) t.repeat.set(rx, ry || rx);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const grassTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#6f9a52'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) { g.fillStyle = rng.pick(['#63904a', '#7cab5e', '#5d8a44', '#86b468']); g.fillRect(rng.next() * w, rng.next() * h, 3, 3); }
}, 90, 90);
const asphaltTex = canvasTex(128, 256, (g, w, h) => {
  g.fillStyle = '#3c4046'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) { g.fillStyle = rng.pick(['#454a51', '#34383e', '#4b5058']); g.fillRect(rng.next() * w, rng.next() * h, 2, 2); }
  g.fillStyle = '#e8e8df'; g.fillRect(w / 2 - 3, 8, 6, 70); // осевая разметка
  g.fillStyle = '#f2f2ea'; g.fillRect(6, 0, 4, h); g.fillRect(w - 10, 0, 4, h);
}, 1, 1);
const concreteTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#a9adb2'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 1200; i++) { g.fillStyle = rng.pick(['#9ea2a8', '#b4b8bc', '#969aa0']); g.fillRect(rng.next() * w, rng.next() * h, 3, 3); }
  g.strokeStyle = 'rgba(60,64,70,.5)'; g.lineWidth = 3; g.strokeRect(0, 0, w, h);
}, 8, 8);
function facadeTex(base, win, seed) {
  const r = (function () { let s = seed; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();
  return canvasTex(128, 256, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let y = 14; y < h - 18; y += 30) for (let x = 10; x < w - 14; x += 26) {
      g.fillStyle = r() < 0.72 ? win : '#2e3742'; g.fillRect(x, y, 16, 20);
      g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x, y, 16, 4);
    }
  });
}
const facades = [facadeTex('#cfc8ba', '#7fa8c4', 11), facadeTex('#b7c2cc', '#6f9cbd', 23), facadeTex('#d8c3a5', '#83b0cc', 37), facadeTex('#c4b8a8', '#7fa8c4', 53)];
const ribTex = canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 16) { g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(x, 0, 5, h); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x + 6, 0, 3, h); }
}, 4, 1);
function textSprite(text, scale, color, bg) {
  const c = document.createElement('canvas'); c.width = 640; c.height = 140;
  const g = c.getContext('2d');
  g.fillStyle = bg || 'rgba(10,16,22,.78)';
  const r = 26; g.beginPath(); g.roundRect(6, 22, 628, 96, r); g.fill();
  g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 4; g.stroke();
  g.font = '800 52px "Segoe UI", Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = color || '#ffffff'; g.fillText(text, 320, 72);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(scale || 22, (scale || 22) * 0.219, 1);
  return sp;
}

/* Материалы и геометрия (общие — экономия draw calls) */
const M = {
  glass: new THREE.MeshStandardMaterial({ color: 0x22303e, roughness: 0.15, metalness: 0.7 }),
  chrome: new THREE.MeshStandardMaterial({ color: 0xd8dde2, roughness: 0.25, metalness: 0.9 }),
  darkMetal: new THREE.MeshStandardMaterial({ color: 0x2b2f34, roughness: 0.6, metalness: 0.5 }),
  tire: new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.95 }),
  black: new THREE.MeshStandardMaterial({ color: 0x1d1f22, roughness: 0.8 }),
  white: new THREE.MeshStandardMaterial({ color: 0xf2f3f4, roughness: 0.5 }),
  lightF: new THREE.MeshStandardMaterial({ color: 0xfff6cf, emissive: 0xffedb0, emissiveIntensity: 1.6 }),
  lightR: new THREE.MeshStandardMaterial({ color: 0x991111, emissive: 0xcc1414, emissiveIntensity: 0.9 }),
  trunk: new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 1 }),
  pine: new THREE.MeshStandardMaterial({ color: 0x35663a, roughness: 1 }),
  rock: new THREE.MeshStandardMaterial({ color: 0x8a8f96, roughness: 1, flatShading: true }),
  snow: new THREE.MeshStandardMaterial({ color: 0xf4f7fa, roughness: 0.9 }),
};
const geoCache = new Map();
function boxG(w, h, d) { const k = w + ',' + h + ',' + d; if (!geoCache.has(k)) geoCache.set(k, new THREE.BoxGeometry(w, h, d)); return geoCache.get(k); }
function cylG(rt, rb, h, seg) { const k = 'c' + rt + ',' + rb + ',' + h + ',' + (seg || 12); if (!geoCache.has(k)) geoCache.set(k, new THREE.CylinderGeometry(rt, rb, h, seg || 12)); return geoCache.get(k); }
function part(parent, geo, mat, x, y, z, rx, ry, rz) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z);
  if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; if (rz) m.rotation.z = rz;
  m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
}
function colorMat(hexv) { return new THREE.MeshStandardMaterial({ color: hexv, roughness: 0.42, metalness: 0.35 }); }

/* ---------------- Коллайдеры (сетка 60x60) ---------------- */
const CELL = 60; const grid = new Map();
const dynamicColliders = []; // {x,z,r, obj}
function addStaticCollider(x, z, r) {
  const k = Math.floor(x / CELL) + ',' + Math.floor(z / CELL);
  if (!grid.has(k)) grid.set(k, []);
  grid.get(k).push({ x, z, r });
}
function collide(pos, radius, vel) {
  let hit = 0;
  const cells = [];
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
    const a = grid.get(Math.floor(pos.x / CELL) + dx + ',' + Math.floor(pos.z / CELL) + dz);
    if (a) cells.push(a);
  }
  const test = (c) => {
    const ddx = pos.x - c.x, ddz = pos.z - c.z, rr = radius + c.r;
    const d2 = ddx * ddx + ddz * ddz;
    if (d2 < rr * rr && d2 > 0.0001) {
      const d = Math.sqrt(d2), push = (rr - d) / d;
      pos.x += ddx * push; pos.z += ddz * push;
      if (vel) hit = Math.max(hit, Math.abs(vel.x * ddx / d + vel.z * ddz / d));
    }
  };
  cells.forEach((a) => a.forEach(test));
  dynamicColliders.forEach((c) => { if (c.obj !== pos.userObj) test(c); });
  return hit;
}

/* ---------------- Мир: земля, дороги, города ---------------- */
const MAP = 1500;
const zones = []; // {x,z,r,type,label,ring}
function addZone(x, z, r, type, label) {
  const ring = new THREE.Mesh(new THREE.RingGeometry(r - 1.6, r, 40),
    new THREE.MeshBasicMaterial({ color: type === 'dest' ? 0x57d977 : type === 'gas' ? 0x3f9ae0 : type === 'repair' ? 0xf2b544 : 0xffffff, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(x, 0.25, z); scene.add(ring);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.07, depthWrite: false }));
  disc.rotation.x = -Math.PI / 2; disc.position.set(x, 0.2, z); scene.add(disc);
  zones.push({ x, z, r, type, label, ring, disc });
  return zones[zones.length - 1];
}
function nearestZone(x, z, type) {
  let best = null, bd = 1e9;
  for (const zn of zones) { if (type && zn.type !== type) continue; const d = Math.hypot(x - zn.x, z - zn.z); if (d < zn.r && d < bd) { bd = d; best = zn; } }
  return best;
}
function distPointSeg(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
  let t = ((px - ax) * dx + (pz - az) * dz) / L2; t = clamp(t, 0, 1);
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}
function roadDist(x, z) {
  // дороги + городские площади считаются «асфальтом»
  for (const c of T.cities) if (Math.hypot(x - c.x, z - c.z) < 150) return 0;
  let m = 1e9;
  for (const [a, b] of T.roads) { const A = cityById[a], B = cityById[b]; m = Math.min(m, distPointSeg(x, z, A.x, A.z, B.x, B.z)); }
  return m;
}
function nearestCity(x, z) { let b = T.cities[0], bd = 1e18; for (const c of T.cities) { const d = (x - c.x) ** 2 + (z - c.z) ** 2; if (d < bd) { bd = d; b = c; } } return b; }

function buildWorld() {
  const gnd = new THREE.Mesh(new THREE.PlaneGeometry(MAP * 2, MAP * 2), new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1 }));
  gnd.rotation.x = -Math.PI / 2; gnd.receiveShadow = true; scene.add(gnd);

  // Поля (цветные квадраты) — «реалистика» с высоты
  const fieldCols = [0xd8b978, 0x86b468, 0xb99b5e, 0x74945c];
  for (let i = 0; i < 26; i++) {
    const x = rng.range(-1400, 1400), z = rng.range(-1400, 1400);
    if (roadDist(x, z) < 90 || T.cities.some((c) => Math.hypot(x - c.x, z - c.z) < 420)) continue;
    const f = new THREE.Mesh(new THREE.PlaneGeometry(rng.range(140, 320), rng.range(120, 260)), new THREE.MeshStandardMaterial({ color: rng.pick(fieldCols), roughness: 1 }));
    f.rotation.x = -Math.PI / 2; f.rotation.z = rng.range(0, Math.PI); f.position.set(x, 0.04, z); f.receiveShadow = true; scene.add(f);
  }
  // Река на востоке + вода у порта
  const water = new THREE.Mesh(new THREE.PlaneGeometry(340, MAP * 2), new THREE.MeshStandardMaterial({ color: 0x2b7fb3, roughness: 0.25, metalness: 0.4, transparent: true, opacity: 0.92 }));
  water.rotation.x = -Math.PI / 2; water.position.set(1330, 0.12, 0); water.receiveShadow = true; scene.add(water); window._water = water;

  // Дороги между городами
  for (const [a, b] of T.roads) {
    const A = cityById[a], B = cityById[b];
    const len = Math.hypot(B.x - A.x, B.z - A.z);
    const tex = asphaltTex.clone(); tex.needsUpdate = true; tex.repeat.set(1, Math.round(len / 26));
    const road = new THREE.Mesh(new THREE.PlaneGeometry(13, len), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }));
    road.rotation.x = -Math.PI / 2; road.rotation.z = Math.atan2(B.x - A.x, B.z - A.z) + Math.PI;
    road.position.set((A.x + B.x) / 2, 0.09, (A.z + B.z) / 2); road.receiveShadow = true; scene.add(road);
  }

  // Города
  for (const city of T.cities) buildCity(city);

  // Деревья (инстансинг)
  const treePos = [];
  let guard = 0;
  while (treePos.length < 650 && guard++ < 6000) {
    const x = rng.range(-1450, 1450), z = rng.range(-1450, 1450);
    if (x > 1140) continue; // река
    if (roadDist(x, z) < 16) continue;
    if (Math.abs(x + 1080) < 300 && z > 980 && z < 1380) continue; // выставка
    treePos.push([x, z, rng.range(0.8, 1.5), rng.range(0, Math.PI * 2)]);
  }
  const trunkIM = new THREE.InstancedMesh(cylG(0.22, 0.3, 2.2, 7), M.trunk, treePos.length);
  const coneIM = new THREE.InstancedMesh(new THREE.ConeGeometry(1.9, 4.6, 8), M.pine, treePos.length);
  const cone2IM = new THREE.InstancedMesh(new THREE.ConeGeometry(1.3, 3.2, 8), M.pine, treePos.length);
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), pv = new THREE.Vector3();
  treePos.forEach((t, i) => {
    const [x, z, s, rot] = t;
    e.set(0, rot, 0); q.setFromEuler(e);
    sc.set(s, s, s); pv.set(x, 1.1 * s, z); mtx.compose(pv, q, sc); trunkIM.setMatrixAt(i, mtx);
    pv.set(x, (2.2 + 2.3) * s, z); mtx.compose(pv, q, sc); coneIM.setMatrixAt(i, mtx);
    pv.set(x, (2.2 + 4.4) * s, z); mtx.compose(pv, q, sc); cone2IM.setMatrixAt(i, mtx);
    addStaticCollider(x, z, 0.9 * s);
  });
  trunkIM.castShadow = coneIM.castShadow = cone2IM.castShadow = true;
  scene.add(trunkIM, coneIM, cone2IM);

  // Фонари вдоль дорог (инстансинг)
  const lampPts = [];
  for (const [a, b] of T.roads) {
    const A = cityById[a], B = cityById[b], len = Math.hypot(B.x - A.x, B.z - A.z);
    const dx = (B.x - A.x) / len, dz = (B.z - A.z) / len;
    for (let d = 90; d < len - 90; d += 170) {
      lampPts.push([A.x + dx * d - dz * 8.5, A.z + dz * d + dx * 8.5]);
      lampPts.push([A.x + dx * d + dz * 8.5, A.z + dz * d - dx * 8.5]);
    }
  }
  const poleIM = new THREE.InstancedMesh(cylG(0.12, 0.16, 6.4, 6), M.darkMetal, lampPts.length);
  const lampIM = new THREE.InstancedMesh(boxG(1.5, 0.35, 0.7), new THREE.MeshStandardMaterial({ color: 0xfff2cf, emissive: 0xffdf9a, emissiveIntensity: 0.15 }), lampPts.length);
  window._lampIM = lampIM;
  lampPts.forEach((p, i) => {
    e.set(0, 0, 0); q.setFromEuler(e); sc.set(1, 1, 1);
    pv.set(p[0], 3.2, p[1]); mtx.compose(pv, q, sc); poleIM.setMatrixAt(i, mtx);
    pv.set(p[0], 6.4, p[1]); mtx.compose(pv, q, sc); lampIM.setMatrixAt(i, mtx);
  });
  scene.add(poleIM, lampIM);

  // Горы по краям
  for (let i = 0; i < 18; i++) {
    const ang = (i / 18) * Math.PI * 2 + rng.range(-0.08, 0.08);
    const d = rng.range(1520, 1750), x = Math.cos(ang) * d, z = Math.sin(ang) * d;
    const hgt = rng.range(150, 320);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(rng.range(180, 300), hgt, 7), M.rock);
    cone.position.set(x, hgt / 2 - 12, z); cone.rotation.y = rng.next() * 3; scene.add(cone);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(70, hgt * 0.32, 7), M.snow);
    cap.position.set(x, hgt - hgt * 0.16 - 12, z); cap.rotation.y = cone.rotation.y; scene.add(cap);
  }

  // Облака (мягкая анимация)
  const clouds = new THREE.Group(); window._clouds = clouds;
  for (let i = 0; i < 14; i++) {
    const cg = new THREE.Group();
    const cm = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, roughness: 1 });
    for (let j = 0; j < 4; j++) { const s = new THREE.Mesh(new THREE.SphereGeometry(rng.range(16, 34), 10, 8), cm); s.position.set(j * rng.range(18, 30) - 40, rng.range(-4, 4), rng.range(-12, 12)); s.scale.y = 0.42; cg.add(s); }
    cg.position.set(rng.range(-1600, 1600), rng.range(240, 360), rng.range(-1600, 1600));
    clouds.add(cg);
  }
  scene.add(clouds);
}

let warehouseByCity = {};
function buildCity(city) {
  const g = new THREE.Group(); g.position.set(city.x, 0, city.z); scene.add(g);
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(105, 36), new THREE.MeshStandardMaterial({ map: concreteTex, roughness: 1 }));
  plaza.rotation.x = -Math.PI / 2; plaza.position.y = 0.12; plaza.receiveShadow = true; g.add(plaza);

  // Здания кольцом вокруг площади
  const n = city.home ? 26 : 19;
  const r2 = engineRng(city.x * 3 + city.z * 7 + 100);
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2 + r2.range(-0.12, 0.12);
    const dist = r2.range(150, 330);
    const x = Math.cos(ang) * dist, z = Math.sin(ang) * dist;
    if (Math.hypot(x - 95, z - 62) < 60) continue; // склад
    const w = r2.range(18, 38), d = r2.range(18, 38), h = r2.range(14, city.home ? 58 : 46);
    const tex = r2.pick(facades);
    const b = new THREE.Mesh(boxG(w, h, d), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
    b.position.set(x, h / 2, z); b.rotation.y = -ang + Math.PI / 2 + r2.range(-0.08, 0.08);
    b.castShadow = b.receiveShadow = true; g.add(b);
    const roof = new THREE.Mesh(boxG(w * 1.04, 1.2, d * 1.04), M.darkMetal); roof.position.set(x, h + 0.5, z); roof.rotation.y = b.rotation.y; roof.castShadow = true; g.add(roof);
    addStaticCollider(city.x + x, city.z + z, Math.max(w, d) * 0.62);
  }

  // Склад + зона погрузки (точка заказов)
  const wh = new THREE.Group(); wh.position.set(95, 0, 62); wh.rotation.y = Math.atan2(-95, -62); g.add(wh);
  const whBody = new THREE.Mesh(boxG(52, 17, 32), new THREE.MeshStandardMaterial({ map: facades[1], roughness: 0.9 }));
  whBody.position.y = 8.5; whBody.castShadow = whBody.receiveShadow = true; wh.add(whBody);
  const door = new THREE.Mesh(boxG(20, 11, 0.6), new THREE.MeshStandardMaterial({ color: 0x707880, roughness: 0.4, metalness: 0.7 }));
  door.position.set(0, 5.5, 16.3); wh.add(door);
  const awn = new THREE.Mesh(boxG(58, 0.8, 40), colorMat(0xb33a2b)); awn.position.y = 17.6; awn.castShadow = true; wh.add(awn);
  const sign = textSprite('СКЛАД · ' + city.name.toUpperCase(), 30, '#ffd98a'); sign.position.set(0, 24, 18); wh.add(sign);
  warehouseByCity[city.id] = { x: city.x + 95, z: city.z + 62 };
  addStaticCollider(city.x + 95, city.z + 62, 34);
  const zx = city.x + 95 - Math.sin(wh.rotation.y) * 0, zz = city.z + 62;
  const zonePos = zoneInFrontOfWarehouse(city);
  addZone(zonePos.x, zonePos.z, 11, 'pickup', 'Склад — погрузка');

  // АЗС
  const gas = new THREE.Group(); gas.position.set(-98, 0, -72); gas.rotation.y = 0.6; g.add(gas);
  const can = new THREE.Mesh(boxG(30, 1, 18), colorMat(0xd8432b)); can.position.y = 7; can.castShadow = true; gas.add(can);
  [[-13, -7], [13, -7], [-13, 7], [13, 7]].forEach((p) => { const pil = new THREE.Mesh(cylG(0.35, 0.35, 7, 8), M.white); pil.position.set(p[0], 3.5, p[1]); pil.castShadow = true; gas.add(pil); });
  [-6, 6].forEach((x) => { const pump = new THREE.Mesh(boxG(1.6, 3.4, 1), colorMat(0xd8432b)); pump.position.set(x, 1.7, 0); pump.castShadow = true; gas.add(pump); });
  const gsign = textSprite('АЗС', 16, '#8ac8ff'); gsign.position.set(0, 11, 0); gas.add(gsign);
  addStaticCollider(city.x - 98, city.z - 72, 9);
  addZone(city.x - 98, city.z - 72, 12, 'gas', 'АЗС — удерживайте E, чтобы заправиться');

  // Табличка города на площади
  const cs2 = textSprite(city.name.toUpperCase(), 34, '#ffffff'); cs2.position.set(0, 26, 0); g.add(cs2);
  const pole = new THREE.Mesh(cylG(0.3, 0.3, 16, 8), M.darkMetal); pole.position.y = 8; g.add(pole);

  // Порт: краны и контейнеры у реки
  if (city.id === 'port') {
    for (let i = 0; i < 3; i++) {
      const crane = new THREE.Group(); crane.position.set(190 + i * 46, 0, 130); crane.rotation.y = Math.PI / 2; g.add(crane);
      [[-7, -7], [7, -7], [-7, 7], [7, 7]].forEach((p) => { const leg = new THREE.Mesh(boxG(2, 42, 2), colorMat(0xe0a41c)); leg.position.set(p[0], 21, p[1]); leg.castShadow = true; crane.add(leg); });
      const boom = new THREE.Mesh(boxG(3, 3, 64), colorMat(0xe0a41c)); boom.position.set(0, 43, 18); boom.castShadow = true; crane.add(boom);
      const cab = new THREE.Mesh(boxG(6, 5, 6), M.glass); cab.position.set(0, 38, 6); crane.add(cab);
      addStaticCollider(city.x + 190 + i * 46, city.z + 130, 10);
    }
    for (let i = 0; i < 16; i++) {
      const cc = new THREE.Mesh(boxG(13, 5, 5.4), new THREE.MeshStandardMaterial({ color: rng.pick([0xc7512c, 0x2b5fb3, 0x3f7a3a, 0xe0a41c, 0x707880]), map: ribTex, roughness: 0.7 }));
      cc.position.set(rng.range(150, 320), 2.6 + (i % 4 === 0 ? 5.2 : 0), rng.range(60, 200)); cc.rotation.y = rng.range(-0.2, 0.2); cc.castShadow = true; g.add(cc);
    }
  }
  // Аэропорт: полоса и грузовой терминал
  if (city.id === 'airport') {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(230, 26), new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 1 }));
    strip.rotation.x = -Math.PI / 2; strip.rotation.z = 0.5; strip.position.set(230, 0.14, -210); strip.receiveShadow = true; g.add(strip);
    const plane = new THREE.Group(); plane.position.set(250, 9, -185); plane.rotation.y = 0.5 + Math.PI; g.add(plane);
    const fus = new THREE.Mesh(cylG(3.2, 3.2, 40, 14), M.white); fus.rotation.x = Math.PI / 2; fus.castShadow = true; plane.add(fus);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(3.2, 14, 10), M.white); nose.position.z = 20; plane.add(nose);
    const wing = new THREE.Mesh(boxG(42, 1, 7), colorMat(0xb33a2b)); wing.position.set(0, -0.5, -2); plane.add(wing);
    const tail = new THREE.Mesh(boxG(1, 10, 6), colorMat(0xb33a2b)); tail.position.set(0, 6, -19); plane.add(tail);
    addStaticCollider(city.x + 250, city.z - 185, 20);
  }
  // Трасса 66: две придорожные АЗС посередине маршрутов
  return g;
}
function zoneInFrontOfWarehouse(city) {
  // склад повёрнут к центру города — зона перед воротами, ближе к площади
  const dirx = -95, dirz = -62, L = Math.hypot(dirx, dirz);
  return { x: city.x + 95 + (dirx / L) * 34, z: city.z + 62 + (dirz / L) * 34 };
}

/* ---------------- Офис компании (апгрейды меняют модель) ---------------- */
let officeGroup = null;
function buildOfficeMesh(level) {
  if (officeGroup) { scene.remove(officeGroup); }
  const home = cityById['volzhsk'];
  const g = new THREE.Group(); g.position.set(home.x - 78, 0, home.z + 86); g.rotation.y = 0.5; officeGroup = g; scene.add(g);
  const sign = textSprite('ОФИС · ' + (T.office[level] ? T.office[level].name.toUpperCase() : ''), 30, '#7CFFB0'); sign.position.set(0, 20, 0); g.add(sign);
  if (level <= 0) {
    const tent = new THREE.Mesh(new THREE.ConeGeometry(7, 6, 8), colorMat(0x3f7a3a)); tent.position.y = 3; tent.castShadow = true; g.add(tent);
    const table = new THREE.Mesh(boxG(5, 1.2, 2.4), M.trunk); table.position.set(4, 0.6, 5); table.castShadow = true; g.add(table);
    const van = new THREE.Mesh(boxG(3, 2.4, 6), colorMat(0xe8e8e6)); van.position.set(-8, 1.2, 3); van.rotation.y = 0.4; van.castShadow = true; g.add(van);
  } else if (level === 1) {
    const cont = new THREE.Mesh(boxG(18, 7, 8), new THREE.MeshStandardMaterial({ color: 0xd8432b, map: ribTex, roughness: 0.7 })); cont.position.y = 3.5; cont.castShadow = true; g.add(cont);
    const door = new THREE.Mesh(boxG(3, 5.5, 0.4), M.darkMetal); door.position.set(3, 2.7, 4.2); g.add(door);
    const win = new THREE.Mesh(boxG(5, 2.4, 0.4), M.glass); win.position.set(-4, 4, 4.2); g.add(win);
  } else {
    const h = 14 + level * 7;
    const tower = new THREE.Mesh(boxG(30, h, 22), new THREE.MeshStandardMaterial({ map: facades[0], roughness: 0.85 })); tower.position.y = h / 2; tower.castShadow = tower.receiveShadow = true; g.add(tower);
    const roof = new THREE.Mesh(boxG(32, 1.4, 24), M.darkMetal); roof.position.y = h + 0.7; g.add(roof);
    if (level >= 3) {
      const gar = new THREE.Mesh(boxG(36, 10, 18), new THREE.MeshStandardMaterial({ map: facades[1], roughness: 0.9 })); gar.position.set(34, 5, 6); gar.castShadow = true; g.add(gar);
      const sto = textSprite('СТО · РЕМОНТ', 20, '#ffd98a'); sto.position.set(34, 15, 6); g.add(sto);
    }
    if (level >= 4) {
      const wh2 = new THREE.Mesh(boxG(44, 13, 26), new THREE.MeshStandardMaterial({ map: facades[2], roughness: 0.9 })); wh2.position.set(-38, 6.5, 10); wh2.castShadow = true; g.add(wh2);
    }
    if (level >= 5) {
      const glassTop = new THREE.Mesh(boxG(24, 6, 17), M.glass); glassTop.position.y = h + 4; g.add(glassTop);
      const pad = new THREE.Mesh(cylG(11, 11, 0.8, 20), M.darkMetal); pad.position.set(0, h + 7.4, 0); g.add(pad);
      const hs = textSprite('H', 12, '#ffffff'); hs.position.set(0, h + 12, 0); g.add(hs);
    }
  }
  addStaticCollider(home.x - 78, home.z + 86, 20);
  return g;
}

/* ---------------- Модели техники ---------------- */
function wheelMesh(r, wdt, rimColor, rimStyle) {
  const grp = new THREE.Group();
  const tire = new THREE.Mesh(cylG(r, r, wdt, 18), M.tire); tire.rotation.z = Math.PI / 2; tire.castShadow = true; grp.add(tire);
  const rim = new THREE.Mesh(cylG(r * 0.55, r * 0.55, wdt + 0.06, 12), new THREE.MeshStandardMaterial({ color: rimColor, roughness: 0.3, metalness: 0.8 }));
  rim.rotation.z = Math.PI / 2; grp.add(rim);
  if (rimStyle === 'alloy' || rimStyle === 'forged' || rimStyle === 'chrome') {
    for (let i = 0; i < 5; i++) {
      const spoke = new THREE.Mesh(boxG(wdt + 0.1, r * 0.9, r * 0.22), rim.material);
      spoke.rotation.x = (i / 5) * Math.PI * 2; grp.add(spoke);
    }
  }
  return grp;
}
function buildVehicleMesh(spec, opt) {
  opt = opt || {};
  const paint = opt.paint !== undefined ? opt.paint : spec.paint;
  const wheelSpec = opt.wheelsId ? wheelById[opt.wheelsId] : null;
  const acc = new Set(opt.accessories || []);
  const L = spec.len, W = spec.wid, g = new THREE.Group();
  const bodyMat = colorMat(paint);
  const r = wheelSpec ? clamp(0.22 + wheelSpec.size * 0.016, 0.34, 0.64) : (spec.cls === 'truck' ? 0.55 : spec.cls === 'gazelle' ? 0.42 : 0.37);
  const tw = spec.cls === 'truck' ? 0.42 : 0.3;
  const wbF = L / 2 - (L * 0.2 + 0.7), wbR = -(L / 2 - (L * 0.24 + 0.7));
  const wheels = [], steerPivots = [];
  function addWheel(x, z, front) {
    const pivot = new THREE.Group(); pivot.position.set(x, r, z); g.add(pivot);
    const wm = wheelMesh(r, tw, wheelSpec ? wheelSpec.color : 0x9aa0a8, wheelSpec ? wheelSpec.rim : 'steel');
    pivot.add(wm); wheels.push(wm);
    if (front) steerPivots.push(pivot);
    return pivot;
  }
  addWheel(-W / 2 - 0.05, wbF, true); addWheel(W / 2 + 0.05, wbF, true);
  addWheel(-W / 2 - 0.05, wbR, false); addWheel(W / 2 + 0.05, wbR, false);
  if (spec.cls === 'truck') { addWheel(-W / 2 - 0.05, wbR - 1.7, false); addWheel(W / 2 + 0.05, wbR - 1.7, false); }

  const H = spec.hgt;
  part(g, boxG(W, 0.55, L), bodyMat, 0, r + 0.32, 0); // низ кузова
  part(g, boxG(W, 0.28, L * 0.98), M.darkMetal, 0, r + 0.02, 0); // днище/рама
  // Фары и бамперы
  part(g, boxG(W * 0.96, 0.42, 0.22), M.black, 0, r + 0.35, L / 2 + 0.02);
  part(g, boxG(0.5, 0.22, 0.1), M.lightF, -W * 0.32, r + 0.62, L / 2 + 0.06);
  part(g, boxG(0.5, 0.22, 0.1), M.lightF, W * 0.32, r + 0.62, L / 2 + 0.06);
  part(g, boxG(W * 0.96, 0.35, 0.2), M.black, 0, r + 0.32, -L / 2 - 0.02);
  part(g, boxG(0.45, 0.2, 0.08), M.lightR, -W * 0.35, r + 0.58, -L / 2 - 0.06);
  part(g, boxG(0.45, 0.2, 0.08), M.lightR, W * 0.35, r + 0.58, -L / 2 - 0.06);
  part(g, boxG(1.1, 0.3, 0.06), M.white, 0, r + 0.45, -L / 2 - 0.14); // номер

  let bed = { z: -L * 0.18, y: r + 0.62, len: L * 0.5 };
  if (spec.cls === 'car') {
    part(g, boxG(W * 0.92, 0.5, L * 0.42), bodyMat, 0, r + 0.85, -L * 0.04);
    part(g, boxG(W * 0.86, 0.42, L * 0.36), M.glass, 0, r + 1.28, -L * 0.05);
    part(g, boxG(W * 0.88, 0.09, L * 0.34), bodyMat, 0, r + 1.53, -L * 0.05);
    part(g, boxG(W * 0.8, 0.16, 0.5), M.chrome, 0, r + 0.72, L / 2 - 0.3); // решётка
    bed = { z: 0, y: r + 0.6, len: L * 0.4 };
  } else if (spec.cls === 'pickup') {
    part(g, boxG(W * 0.94, 0.95, L * 0.44), bodyMat, 0, r + 1.0, L * 0.24);
    part(g, boxG(W * 0.88, 0.5, L * 0.34), M.glass, 0, r + 1.45, L * 0.26);
    part(g, boxG(W * 0.9, 0.09, L * 0.32), bodyMat, 0, r + 1.74, L * 0.26);
    part(g, boxG(W * 0.8, 0.18, 0.5), M.chrome, 0, r + 0.75, L / 2 - 0.28);
    // открытый кузов
    part(g, boxG(W * 0.92, 0.14, L * 0.42), M.black, 0, r + 0.62, -L * 0.26);
    part(g, boxG(0.12, 0.55, L * 0.42), bodyMat, -W * 0.46, r + 0.9, -L * 0.26);
    part(g, boxG(0.12, 0.55, L * 0.42), bodyMat, W * 0.46, r + 0.9, -L * 0.26);
    part(g, boxG(W * 0.92, 0.55, 0.12), bodyMat, 0, r + 0.9, -L * 0.47);
    bed = { z: -L * 0.26, y: r + 0.7, len: L * 0.4 };
  } else if (spec.cls === 'gazelle') {
    part(g, boxG(W * 0.94, 1.0, L * 0.3), bodyMat, 0, r + 1.05, L * 0.33);
    part(g, boxG(W * 0.88, 0.55, L * 0.2), M.glass, 0, r + 1.62, L * 0.37);
    part(g, boxG(W * 0.92, 0.1, L * 0.26), bodyMat, 0, r + 1.92, L * 0.33);
    const variant = parseInt(spec.id.split('_')[1], 10) % 2;
    if (variant === 0) { // фургон
      part(g, boxG(W * 0.98, H - 0.4, L * 0.6), opt.paint === undefined && false ? M.white : bodyMat, 0, r + 0.6 + (H - 0.4) / 2, -L * 0.16);
      part(g, boxG(W * 1.0, 0.3, L * 0.6), M.white, 0, r + 0.85, -L * 0.16);
    } else { // бортовая платформа
      part(g, boxG(W * 0.94, 0.16, L * 0.56), M.darkMetal, 0, r + 0.66, -L * 0.18);
      [-1, 1].forEach((s) => { for (let i = 0; i < 3; i++) part(g, boxG(0.1, 0.22, L * 0.54), bodyMat, s * W * 0.47, r + 0.95 + i * 0.3, -L * 0.18); });
    }
    bed = { z: -L * 0.16, y: r + 0.78, len: L * 0.58 };
  } else { // truck
    const cabZ = L / 2 - 1.35;
    part(g, boxG(W * 0.96, 1.65, 2.1), bodyMat, 0, r + 1.25, cabZ);
    part(g, boxG(W * 0.9, 0.62, 0.9), M.glass, 0, r + 1.72, cabZ + 0.75);
    part(g, boxG(W * 0.9, 0.55, 1.4), M.chrome, 0, r + 0.72, cabZ + 1.06);
    part(g, boxG(W * 0.92, 0.12, 1.7), bodyMat, 0, r + 2.12, cabZ);
    const defl = part(g, boxG(W * 0.9, 1.5, 0.12), bodyMat, 0, r + 2.5, cabZ - 1.05, -0.35);
    defl.castShadow = true;
    // зеркала
    part(g, boxG(0.08, 0.5, 0.3), M.black, -W / 2 - 0.28, r + 1.8, cabZ + 0.9);
    part(g, boxG(0.08, 0.5, 0.3), M.black, W / 2 + 0.28, r + 1.8, cabZ + 0.9);
    // бак и выхлоп
    const tank = part(g, cylG(0.42, 0.42, 1.8, 12), M.chrome, -W / 2 + 0.35, r + 0.45, cabZ - 1.6, Math.PI / 2);
    const stack = part(g, cylG(0.11, 0.11, 2.6, 8), M.chrome, W / 2 - 0.2, r + 1.9, cabZ - 1.15);
    const variant = parseInt(spec.id.split('_')[1], 10) % 3;
    const deckZ = -L * 0.2, deckLen = L * 0.52;
    if (variant === 0) {
      part(g, boxG(W * 0.96, 0.18, deckLen), M.darkMetal, 0, r + 0.85, deckZ);
      [-1, 1].forEach((s) => { for (let i = 0; i < 3; i++) part(g, boxG(0.1, 0.22, deckLen), bodyMat, s * W * 0.48, r + 1.2 + i * 0.32, deckZ); });
      part(g, boxG(W * 0.96, 0.9, 0.12), bodyMat, 0, r + 1.3, deckZ - deckLen / 2);
    } else if (variant === 1) {
      part(g, boxG(W * 0.98, 2.1, deckLen), bodyMat, 0, r + 1.95, deckZ);
      part(g, boxG(W, 0.35, deckLen), M.white, 0, r + 1.15, deckZ);
    } else {
      part(g, boxG(W * 0.94, 1.15, deckLen), colorMat(0xe07b39), 0, r + 1.5, deckZ);
      part(g, cylG(0.22, 0.22, 1.6, 8), M.chrome, 0, r + 0.7, deckZ + 0.6, 0.5);
    }
    bed = { z: deckZ, y: variant === 1 ? r + 1.0 : r + 0.98, len: deckLen };
  }

  // Аксессуары (визуал)
  let beaconMat = null;
  if (acc.has('ac_bullbar') || acc.has('ac_lights')) {
    part(g, boxG(W * 0.7, 0.14, 0.14), M.chrome, 0, r + 0.95, L / 2 + 0.42);
    part(g, boxG(W * 0.7, 0.14, 0.14), M.chrome, 0, r + 0.45, L / 2 + 0.42);
    [-1, 1].forEach((s) => part(g, boxG(0.14, 0.8, 0.14), M.chrome, s * W * 0.34, r + 0.7, L / 2 + 0.42));
  }
  if (acc.has('ac_lights')) {
    part(g, cylG(0.17, 0.2, 0.22, 10), M.lightF, -W * 0.22, r + 1.62, L / 2 + 0.3, Math.PI / 2);
    part(g, cylG(0.17, 0.2, 0.22, 10), M.lightF, W * 0.22, r + 1.62, L / 2 + 0.3, Math.PI / 2);
  }
  if (acc.has('ac_roofbox')) part(g, boxG(W * 0.6, 0.42, L * 0.3), M.black, 0, H + 0.35, spec.cls === 'car' ? -L * 0.05 : L * 0.2);
  if (acc.has('ac_beacon')) {
    beaconMat = new THREE.MeshStandardMaterial({ color: 0xff9a1c, emissive: 0xff7b00, emissiveIntensity: 2 });
    part(g, cylG(0.16, 0.2, 0.3, 10), beaconMat, 0, H + 0.35, spec.cls === 'truck' ? L / 2 - 1.35 : L * 0.2);
  }
  if (acc.has('ac_snorkel') && (spec.cls === 'pickup' || spec.cls === 'truck' || spec.cls === 'car')) {
    part(g, cylG(0.09, 0.09, 1.3, 8), M.black, W / 2 + 0.05, r + 1.7, spec.cls === 'truck' ? L / 2 - 0.6 : L * 0.42);
  }
  if (acc.has('ac_spoiler') && (spec.cls === 'car' || spec.cls === 'pickup')) {
    part(g, boxG(W * 0.8, 0.1, 0.5), M.black, 0, r + 1.45, -L / 2 + 0.35, 0.25);
    part(g, boxG(0.1, 0.4, 0.3), M.black, -W * 0.3, r + 1.25, -L / 2 + 0.42);
    part(g, boxG(0.1, 0.4, 0.3), M.black, W * 0.3, r + 1.25, -L / 2 + 0.42);
  }
  if (acc.has('ac_mudflaps')) {
    part(g, boxG(W * 0.24, 0.5, 0.08), M.black, -W * 0.4, r * 0.7, wbR - r - 0.2);
    part(g, boxG(W * 0.24, 0.5, 0.08), M.black, W * 0.4, r * 0.7, wbR - r - 0.2);
  }
  if (acc.has('ac_tank')) part(g, cylG(0.36, 0.36, 1.4, 12), M.chrome, W / 2 - 0.1, r + 0.3, 0, Math.PI / 2);
  if (acc.has('ac_decals')) part(g, boxG(W + 0.04, 0.3, L * 0.7), colorMat(0xf2b544), 0, r + 0.95, -L * 0.08);
  if (acc.has('ac_rack') && spec.cls === 'pickup') {
    part(g, boxG(W * 0.9, 0.1, 0.18), M.chrome, 0, r + 1.55, -L * 0.12);
    part(g, boxG(W * 0.9, 0.1, 0.18), M.chrome, 0, r + 1.55, -L * 0.42);
  }

  return { group: g, wheels, steerPivots, wheelR: r, paint, bed, beaconMat, defl };
}

function buildTrailerMesh(tr) {
  const g = new THREE.Group(); const L = tr.len, W = 2.5;
  const mat = colorMat(tr.color);
  const r = 0.48;
  const wm1 = wheelMesh(r, 0.4, 0x9aa0a8, 'steel'); wm1.position.set(-W / 2 - 0.1, r, -L * 0.22); g.add(wm1);
  const wm2 = wheelMesh(r, 0.4, 0x9aa0a8, 'steel'); wm2.position.set(W / 2 + 0.1, r, -L * 0.22); g.add(wm2);
  const wm3 = wheelMesh(r, 0.4, 0x9aa0a8, 'steel'); wm3.position.set(-W / 2 - 0.1, r, -L * 0.38); g.add(wm3);
  const wm4 = wheelMesh(r, 0.4, 0x9aa0a8, 'steel'); wm4.position.set(W / 2 + 0.1, r, -L * 0.38); g.add(wm4);
  part(g, boxG(W, 0.35, L), M.darkMetal, 0, r + 0.35, 0);
  // дышло к тягачу (+Z)
  part(g, boxG(0.4, 0.25, 2.2), M.darkMetal, 0, r + 0.45, L / 2 + 0.9);
  part(g, cylG(0.22, 0.22, 0.5, 10), M.chrome, 0, r + 0.55, L / 2 + 1.9);
  part(g, boxG(0.5, 0.2, 0.1), M.lightR, -W * 0.4, r + 0.6, -L / 2 - 0.05);
  part(g, boxG(0.5, 0.2, 0.1), M.lightR, W * 0.4, r + 0.6, -L / 2 - 0.05);
  let bed = { z: 0, y: r + 0.55, len: L * 0.8 };
  if (tr.id === 'tr_tent') {
    part(g, boxG(W, 2.3, L * 0.82), new THREE.MeshStandardMaterial({ color: tr.color, roughness: 0.8 }), 0, r + 1.7, -0.3);
    const top = part(g, cylG(W / 2, W / 2, L * 0.82, 12), colorMat(tr.color), 0, r + 2.85, -0.3, Math.PI / 2); top.scale.y = 1; top.scale.x = 1;
  } else if (tr.id === 'tr_fridge') {
    part(g, boxG(W, 2.5, L * 0.84), M.white, 0, r + 1.8, -0.3);
    part(g, boxG(1.6, 1.2, 0.5), colorMat(0x9fd8e8), 0, r + 1.9, L * 0.42);
  } else if (tr.id === 'tr_tank') {
    part(g, cylG(1.25, 1.25, L * 0.8, 16), mat, 0, r + 1.75, -0.3, Math.PI / 2);
    part(g, cylG(0.5, 0.5, 0.5, 10), M.chrome, 0, r + 3.1, -0.3);
  } else if (tr.id === 'tr_cont') {
    const cont = new THREE.Mesh(boxG(2.45, 2.5, L * 0.9), new THREE.MeshStandardMaterial({ color: 0xc7512c, map: ribTex, roughness: 0.7 }));
    cont.position.set(0, r + 1.8, -0.3); cont.castShadow = true; g.add(cont); bed.y = r + 0.55;
  } else if (tr.id === 'tr_logs') {
    [-1, 1].forEach((s) => part(g, boxG(0.18, 1.6, L * 0.85), M.darkMetal, s * (W / 2 - 0.15), r + 1.3, -0.3));
  } else if (tr.id === 'tr_car') {
    part(g, boxG(W, 0.25, L * 0.9), mat, 0, r + 1.9, -0.3);
    [-1, 1].forEach((s) => { part(g, boxG(0.18, 1.2, 0.18), M.darkMetal, s * (W / 2 - 0.2), r + 1.2, L * 0.3); part(g, boxG(0.18, 1.2, 0.18), M.darkMetal, s * (W / 2 - 0.2), r + 1.2, -L * 0.35); });
    bed = { z: -0.3, y: r + 2.05, len: L * 0.85 };
  } else if (tr.id === 'tr_lowbed') {
    part(g, boxG(W, 0.3, L * 0.92), M.darkMetal, 0, r + 0.25, -0.3);
    part(g, boxG(W * 0.8, 0.12, 2.2), M.chrome, 0, r + 0.45, -L / 2 - 0.7, -0.35);
    bed.y = r + 0.42;
  } else if (tr.id === 'tr_dump') {
    part(g, boxG(W, 1.5, L * 0.84), mat, 0, r + 1.3, -0.3);
  } else if (tr.id === 'tr_grain') {
    part(g, boxG(W, 1.7, L * 0.84), mat, 0, r + 1.4, -0.3);
    part(g, boxG(W * 0.8, 0.2, L * 0.7), M.black, 0, r + 2.3, -0.3);
  } else if (tr.id === 'tr_panel') {
    const a1 = part(g, boxG(0.2, 2.4, L * 0.8), M.darkMetal, -0.7, r + 1.6, -0.3, 0, 0, 0.5);
    const a2 = part(g, boxG(0.2, 2.4, L * 0.8), M.darkMetal, 0.7, r + 1.6, -0.3, 0, 0, -0.5);
  } else if (tr.id === 'tr_pipes') {
    [-1, 1].forEach((s) => part(g, boxG(0.18, 1.1, L * 0.85), M.darkMetal, s * (W / 2 - 0.15), r + 1.1, -0.3));
    bed.y = r + 0.6;
  } else {
    part(g, boxG(W, 1.1, L * 0.84), mat, 0, r + 1.1, -0.3);
    [-1, 1].forEach((s) => { for (let i = 0; i < 2; i++) part(g, boxG(0.1, 0.2, L * 0.82), mat, s * W * 0.5, r + 1.0 + i * 0.45, -0.3); });
  }
  return { group: g, wheels: [wm1, wm2, wm3, wm4], wheelR: r, bed };
}

function buildCargoMesh(cargo) {
  const g = new THREE.Group(); const col = colorMat(cargo.color);
  const kind = cargo.kind;
  if (kind === 'container') {
    const c = new THREE.Mesh(boxG(2.3, 2.3, 4.6), new THREE.MeshStandardMaterial({ color: cargo.color, map: ribTex, roughness: 0.65 }));
    c.position.y = 1.15; c.castShadow = true; g.add(c);
  } else if (kind === 'crates' || kind === 'furniture' || kind === 'food' || kind === 'electronics') {
    const base = kind === 'electronics' ? 0x2e3a46 : kind === 'food' ? 0xeef2ee : 0xc8a165;
    for (let i = 0; i < 6; i++) {
      const b = new THREE.Mesh(boxG(0.95, 0.8, 0.95), colorMat(i % 2 ? base : cargo.color));
      b.position.set(-0.55 + (i % 2) * 1.1, 0.42 + Math.floor(i / 2) * 0.82, -0.5 + (i % 3) * 0.9 - 0.9); b.castShadow = true; g.add(b);
    }
    if (kind === 'food') part(g, boxG(2.3, 0.3, 2.6), colorMat(0x57d977), 0, 1.0, 0);
  } else if (kind === 'barrels') {
    for (let i = 0; i < 6; i++) { const b = part(g, cylG(0.42, 0.42, 1.15, 12), i % 2 ? col : colorMat(0x2b5fb3), -0.7 + (i % 3) * 0.7, 0.58, -0.9 + Math.floor(i / 3) * 1.5); }
  } else if (kind === 'pipes') {
    for (let i = 0; i < 5; i++) part(g, cylG(0.3, 0.3, 4.4, 12), M.chrome, -0.7 + (i % 3) * 0.7, 0.35 + Math.floor(i / 3) * 0.55, 0, Math.PI / 2);
  } else if (kind === 'logs') {
    for (let i = 0; i < 5; i++) { const l = part(g, cylG(0.34, 0.34, 4.6, 10), colorMat(0x8a6b45), -0.75 + (i % 3) * 0.75, 0.36 + Math.floor(i / 3) * 0.6, 0, Math.PI / 2); }
  } else if (kind === 'blocks' || kind === 'concrete') {
    for (let i = 0; i < 8; i++) { const b = part(g, boxG(1.0, 0.5, 1.6), colorMat(0xb8bcc0), -0.55 + (i % 2) * 1.1, 0.28 + Math.floor(i / 2) * 0.52, -0.9 + (i % 4) * 0.55); }
    if (kind === 'concrete') part(g, boxG(2.2, 0.25, 3.4), colorMat(0xc4c8cc), 0, 2.2, 0);
  } else if (kind === 'boards') {
    for (let i = 0; i < 6; i++) part(g, boxG(2.2, 0.22, 3.8), colorMat(i % 2 ? 0xd8b078 : 0xc8a165), 0, 0.18 + i * 0.24, 0);
  } else if (kind === 'tanks' || kind === 'fuel') {
    part(g, cylG(0.95, 0.95, 3.8, 16), cargo.color === 0xd8432b ? colorMat(0xd8432b) : M.white, 0, 1.15, 0, Math.PI / 2);
    part(g, boxG(2.0, 0.5, 3.4), M.darkMetal, 0, 0.35, 0);
    part(g, cylG(0.35, 0.35, 0.4, 10), M.chrome, 0, 2.25, -0.8);
  } else if (kind === 'car') {
    const mini = buildVehicleMesh(specById['car_7'], { paint: cargo.color }); mini.group.scale.setScalar(0.92); g.add(mini.group);
    g.children.forEach((c) => { c.position.y += 0.15; });
  } else if (kind === 'grain') {
    part(g, boxG(2.3, 0.9, 4.2), col, 0, 0.45, 0);
    const mound = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.8, 12), colorMat(0xe3c878)); mound.position.y = 1.25; mound.scale.z = 1.8; mound.castShadow = true; g.add(mound);
  } else if (kind === 'metal') {
    part(g, cylG(0.85, 0.85, 1.8, 16), M.chrome, -0.6, 0.9, -0.8, 0, 0, Math.PI / 2);
    part(g, cylG(0.85, 0.85, 1.8, 16), M.chrome, -0.6, 0.9, 1.1, 0, 0, Math.PI / 2);
    part(g, boxG(2.2, 0.4, 3.6), M.darkMetal, 0, 0.25, 0);
  } else if (kind === 'tires') {
    for (let i = 0; i < 5; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.28, 10, 18), M.tire); t.rotation.x = Math.PI / 2; t.position.set(-0.55 + (i % 2) * 1.1, 0.3 + Math.floor(i / 2) * 0.55, 0); t.castShadow = true; g.add(t); }
  } else if (kind === 'glass') {
    const gl = new THREE.Mesh(boxG(2.2, 2.0, 0.18), new THREE.MeshStandardMaterial({ color: 0xa8d8e8, transparent: true, opacity: 0.55, roughness: 0.1, metalness: 0.3 }));
    gl.position.y = 1.1; g.add(gl);
    part(g, boxG(2.4, 0.25, 0.5), M.trunk, 0, 0.2, 0); part(g, boxG(2.4, 0.25, 0.5), M.trunk, 0, 2.15, 0);
  } else if (kind === 'machinery') {
    part(g, boxG(2.1, 1.7, 3.2), col, 0, 0.9, 0);
    part(g, cylG(0.4, 0.4, 2.4, 10), M.chrome, 0, 2.0, 0, Math.PI / 2);
    part(g, boxG(1.2, 0.7, 1.2), M.darkMetal, 0, 2.1, 0.8);
  } else { // small
    part(g, boxG(1.5, 0.9, 2.2), col, 0, 0.5, 0);
    part(g, boxG(1.1, 0.7, 1.4), colorMat(0xd8d3c5), 0.15, 1.25, -0.2);
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

/* ---------------- Граждане в стиле R15 (шарнирные фигурки) ---------------- */
function buildCitizenMesh(spec) {
  const s = spec.height || 1;
  const root = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: spec.skin, roughness: 0.7 });
  const shirt = new THREE.MeshStandardMaterial({ color: spec.shirt, roughness: 0.85 });
  const pants = new THREE.MeshStandardMaterial({ color: spec.pants, roughness: 0.9 });
  const shoeM = new THREE.MeshStandardMaterial({ color: spec.shoes, roughness: 0.6 });
  const hairM = new THREE.MeshStandardMaterial({ color: spec.hairColor, roughness: 0.95 });
  // Ноги: бедро+голень (как UpperLeg/LowerLeg в R15)
  function limbSeg(mat, w, len) { const m = new THREE.Mesh(boxG(w, len, w), mat); m.position.y = -len / 2; m.castShadow = true; return m; }
  function makeLeg(side) {
    const hip = new THREE.Group(); hip.position.set(side * 0.14 * s, 0.98 * s, 0); root.add(hip);
    hip.add(limbSeg(pants, 0.21 * s, 0.5 * s));
    const knee = new THREE.Group(); knee.position.y = -0.5 * s; hip.add(knee);
    knee.add(limbSeg(pants, 0.18 * s, 0.42 * s));
    const shoe = new THREE.Mesh(boxG(0.2 * s, 0.12 * s, 0.34 * s), shoeM); shoe.position.set(0, -0.45 * s, 0.05 * s); shoe.castShadow = true; knee.add(shoe);
    return { hip, knee };
  }
  const legL = makeLeg(-1), legR = makeLeg(1);
  // Таз + торс (LowerTorso/UpperTorso)
  const pelvis = new THREE.Mesh(boxG(0.44 * s, 0.3 * s, 0.26 * s), pants); pelvis.position.y = 1.08 * s; pelvis.castShadow = true; root.add(pelvis);
  const torsoG = new THREE.Group(); torsoG.position.y = 1.22 * s; root.add(torsoG);
  const torso = new THREE.Mesh(boxG(0.56 * s, 0.62 * s, 0.3 * s), shirt); torso.position.y = 0.3 * s; torso.castShadow = true; torsoG.add(torso);
  // Руки: плечо (UpperArm) + предплечье+кисть (LowerArm/Hand)
  function makeArm(side) {
    const sh = new THREE.Group(); sh.position.set(side * 0.36 * s, 0.52 * s, 0); torsoG.add(sh);
    sh.add(limbSeg(shirt, 0.19 * s, 0.34 * s));
    const el = new THREE.Group(); el.position.y = -0.34 * s; sh.add(el);
    el.add(limbSeg(skin, 0.16 * s, 0.3 * s));
    const hand = new THREE.Mesh(boxG(0.17 * s, 0.18 * s, 0.18 * s), skin); hand.position.y = -0.38 * s; hand.castShadow = true; el.add(hand);
    sh.rotation.z = side * 0.08;
    return { sh, el };
  }
  const armL = makeArm(-1), armR = makeArm(1);
  // Голова
  const neckG = new THREE.Group(); neckG.position.y = 0.66 * s; torsoG.add(neckG);
  const head = new THREE.Mesh(boxG(0.42 * s, 0.44 * s, 0.42 * s), skin); head.position.y = 0.24 * s; head.castShadow = true; neckG.add(head);
  [-1, 1].forEach((sd) => { const eye = new THREE.Mesh(boxG(0.06 * s, 0.07 * s, 0.02), M.black); eye.position.set(sd * 0.1 * s, 0.27 * s, 0.215 * s); neckG.add(eye); });
  const mouth = new THREE.Mesh(boxG(0.14 * s, 0.035 * s, 0.02), M.black); mouth.position.set(0, 0.12 * s, 0.215 * s); neckG.add(mouth);
  if (spec.hairStyle === 'hair' || spec.hairStyle === 'bun') {
    const hair = new THREE.Mesh(boxG(0.46 * s, 0.18 * s, 0.46 * s), hairM); hair.position.y = 0.42 * s; neckG.add(hair);
    const back = new THREE.Mesh(boxG(0.46 * s, 0.3 * s, 0.1 * s), hairM); back.position.set(0, 0.3 * s, -0.19 * s); neckG.add(back);
    if (spec.hairStyle === 'bun') { const bun = new THREE.Mesh(new THREE.SphereGeometry(0.11 * s, 8, 8), hairM); bun.position.set(0, 0.5 * s, -0.16 * s); neckG.add(bun); }
  }
  if (spec.hat === 'cap') {
    const capM = new THREE.MeshStandardMaterial({ color: spec.role === 'Полицейский' ? 0x27435e : spec.shirt, roughness: 0.8 });
    part(neckG, cylG(0.26 * s, 0.28 * s, 0.16 * s, 12), capM, 0, 0.48 * s, 0);
    part(neckG, boxG(0.3 * s, 0.05, 0.24 * s), capM, 0, 0.44 * s, 0.3 * s);
  }
  if (spec.hat === 'hardhat') {
    part(neckG, new THREE.SphereGeometry(0.3 * s, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xf2b544, roughness: 0.4 }), 0, 0.42 * s, 0);
    part(neckG, cylG(0.36 * s, 0.36 * s, 0.05, 14), new THREE.MeshStandardMaterial({ color: 0xf2b544, roughness: 0.4 }), 0, 0.44 * s, 0);
  }
  if (spec.role === 'Грузчик' || spec.role === 'Строитель' || spec.role === 'Портовый рабочий') {
    part(torsoG, boxG(0.5 * s, 0.09 * s, 0.34 * s), new THREE.MeshStandardMaterial({ color: 0xd8e8f0, emissive: 0x888888, emissiveIntensity: 0.4 }), 0, 0.36 * s, 0);
  }
  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { group: root, legL, legR, armL, armR, neckG, torsoG };
}
function poseCitizen(citz, phase, amount, bend) {
  const s1 = Math.sin(phase) * amount;
  citz.legL.hip.rotation.x = s1; citz.legR.hip.rotation.x = -s1;
  citz.legL.knee.rotation.x = Math.max(0, -Math.sin(phase - 0.6)) * amount * 0.9 + (bend || 0);
  citz.legR.knee.rotation.x = Math.max(0, Math.sin(phase - 0.6)) * amount * 0.9 + (bend || 0);
  citz.armL.sh.rotation.x = -s1 * 0.8; citz.armR.sh.rotation.x = s1 * 0.8;
  citz.armL.el.rotation.x = -0.25 - amount * 0.5; citz.armR.el.rotation.x = -0.25 - amount * 0.5;
}

/* ---------------- Выставка техники (ОТДЕЛЬНО от карты) ---------------- */
const DEPOT = { x: -1080, z: 1180 };
function buildDepot() {
  const g = new THREE.Group(); g.position.set(DEPOT.x, 0, DEPOT.z); scene.add(g);
  const pad = new THREE.Mesh(boxG(760, 0.3, 460), new THREE.MeshStandardMaterial({ map: concreteTex, roughness: 1 }));
  pad.position.y = 0.15; pad.receiveShadow = true; g.add(pad);
  const sign = textSprite('ВЫСТАВКА ТЕХНИКИ · МОДЕЛИ ОТДЕЛЬНО ОТ КАРТЫ', 64, '#ffd98a');
  sign.position.set(0, 42, -190); g.add(sign);
  const pole1 = part(g, cylG(0.4, 0.4, 36, 8), M.darkMetal, -120, 18, -190);
  const pole2 = part(g, cylG(0.4, 0.4, 36, 8), M.darkMetal, 120, 18, -190);

  const rows = [
    { cls: 'truck', z: -150, label: 'ГРУЗОВИКИ · 28' },
    { cls: 'pickup', z: -60, label: 'ПИКАПЫ · 28' },
    { cls: 'gazelle', z: 30, label: 'ГАЗЕЛИ И ФУРГОНЫ · 28' },
    { cls: 'car', z: 120, label: 'ЛЕГКОВЫЕ · 28' },
  ];
  for (const row of rows) {
    const lab = textSprite(row.label, 30, '#ffffff'); lab.position.set(-330, 16, row.z); g.add(lab);
    T.vehicles.filter((v) => v.cls === row.cls).forEach((spec, i) => {
      const built = buildVehicleMesh(spec, {});
      built.group.position.set(-330 + i * 24.5, 0.3, row.z);
      built.group.rotation.y = Math.PI / 2; // носом на север, рядами
      g.add(built.group);
      addStaticCollider(DEPOT.x - 330 + i * 24.5, DEPOT.z + row.z, Math.max(spec.len, spec.wid) * 0.42);
    });
    // разметка ряда
    const line = new THREE.Mesh(boxG(700, 0.06, 0.7), new THREE.MeshBasicMaterial({ color: 0xf2b544 }));
    line.position.set(0, 0.34, row.z - 13); g.add(line);
  }

  // Ряд граждан R15 (48) — на подиумах
  const clab = textSprite('ГРАЖДАНЕ · R15 · 48 МОДЕЛЕЙ', 30, '#7CFFB0'); clab.position.set(0, 26, 215); g.add(clab);
  T.citizens.forEach((cs, i) => {
    const citz = buildCitizenMesh(cs);
    citz.group.position.set(-345 + (i % 24) * 29, 0.55, i < 24 ? 188 : 222);
    citz.group.rotation.y = Math.PI + (i % 5) * 0.06;
    g.add(citz.group);
    const pod = new THREE.Mesh(cylG(1.1, 1.3, 0.5, 12), M.darkMetal); pod.position.set(citz.group.position.x, 0.25, citz.group.position.z); g.add(pod);
    const nm = textSprite(cs.name.split(' ')[0], 7, '#ffffff'); nm.position.set(citz.group.position.x, 4.4, citz.group.position.z); g.add(nm);
  });

  // Грузовой двор: все 20 грузов
  const glab = textSprite('ВСЕ ВИДЫ ГРУЗА · 20', 30, '#8ac8ff'); glab.position.set(430, 22, -120); g.add(glab);
  T.cargo.forEach((cargo, i) => {
    const m = buildCargoMesh(cargo);
    m.position.set(360 + (i % 5) * 34, 0.3, -150 + Math.floor(i / 5) * 34);
    m.rotation.y = (i % 4) * 0.3;
    g.add(m);
    const nm = textSprite(cargo.name, 14, '#ffffff'); nm.position.set(m.position.x, 6.5, m.position.z); g.add(nm);
    addStaticCollider(DEPOT.x + m.position.x, DEPOT.z + m.position.z, 2.6);
  });

  // Прицепы рядом
  const tlab = textSprite('ПРИЦЕПЫ · 12', 30, '#ffd98a'); tlab.position.set(430, 22, 110); g.add(tlab);
  T.trailers.forEach((tr, i) => {
    const tm = buildTrailerMesh(tr);
    tm.group.position.set(350 + (i % 6) * 40, 0.3, 80 + Math.floor(i / 6) * 44);
    tm.group.rotation.y = Math.PI / 2;
    g.add(tm.group);
    const nm = textSprite(tr.name, 15, '#ffffff'); nm.position.set(tm.group.position.x, 8, tm.group.position.z); g.add(nm);
    addStaticCollider(DEPOT.x + tm.group.position.x, DEPOT.z + tm.group.position.z, 4.5);
  });

  // Стена колёс и аксессуаров
  const wlab = textSprite('КОЛЁСА 12 · АКСЕССУАРЫ 16', 30, '#ffb8d8'); wlab.position.set(-430, 24, -160); g.add(wlab);
  const wall = new THREE.Mesh(boxG(150, 10, 1.2), M.darkMetal); wall.position.set(-430, 5, -185); g.add(wall);
  T.wheels.forEach((wh, i) => {
    const wm = wheelMesh(0.22 + wh.size * 0.016, 0.34, wh.color, wh.rim);
    wm.position.set(-495 + i * 11.5, 6.5, -183); wm.rotation.y = Math.PI / 2; g.add(wm);
  });
  for (let i = 0; i < 16; i++) {
    const bx = new THREE.Mesh(boxG(6, 3, 2), colorMat(rng.pick([0xf2b544, 0x2b5fb3, 0xd8432b, 0x57d977, 0xe8e8e6])));
    bx.position.set(-495 + (i % 8) * 18, 2 + Math.floor(i / 8) * 4, -175); bx.castShadow = true; g.add(bx);
  }
  window._depotGroup = g;
  return g;
}

/* ---------------- Игрок, его машины, мирные жители, трафик ---------------- */
const player = {
  meshCit: null, pos: new THREE.Vector3(), velY: 0, onGround: true,
  heading: Math.PI, phase: 0,
  driving: null, // owned world vehicle obj
};
const GARAGE = new THREE.Group();
function garageSlotPos(i) {
  const home = cityById['volzhsk'];
  const cols = 4, dx = 17, dz = 20;
  return { x: home.x + 130 + (i % cols) * dx, z: home.z + 120 + Math.floor(i / cols) * dz, heading: Math.PI };
}
function buildGaragePad() {
  const home = cityById['volzhsk'];
  const pad = new THREE.Mesh(boxG(95, 0.3, 90), new THREE.MeshStandardMaterial({ map: concreteTex, roughness: 1 }));
  pad.position.set(home.x + 155, 0.15, home.z + 150); pad.receiveShadow = true; scene.add(pad);
  const sign = textSprite('ГАРАЖ КОМПАНИИ', 26, '#ffd98a'); sign.position.set(home.x + 155, 20, home.z + 100); scene.add(sign);
  for (let i = 0; i < 12; i++) {
    const p = garageSlotPos(i);
    const line = new THREE.Mesh(boxG(11, 0.06, 0.6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    line.position.set(p.x, 0.34, p.z - 7); scene.add(line);
    const line2 = line.clone(); line2.position.z = p.z + 7; scene.add(line2);
  }
  addZone(home.x + 155, home.z + 150, 14, 'repair', 'СТО — удерживайте E для ремонта');
  // СТО бокс
  const sto = new THREE.Group(); sto.position.set(home.x + 225, 0, home.z + 140); sto.rotation.y = -Math.PI / 2; scene.add(sto);
  const sb = new THREE.Mesh(boxG(30, 12, 20), new THREE.MeshStandardMaterial({ map: facades[1], roughness: 0.9 })); sb.position.y = 6; sb.castShadow = true; sto.add(sb);
  const ss = textSprite('СТО РЕМОНТ', 22, '#ffd98a'); ss.position.set(0, 17, 0); sto.add(ss);
  addStaticCollider(home.x + 225, home.z + 140, 17);
}
function repairZoneAtCity(cityId) {
  const c = cityById[cityId];
  const sto = new THREE.Group(); sto.position.set(c.x - 160, 0, c.z + 120); sto.rotation.y = 0.7; scene.add(sto);
  const sb = new THREE.Mesh(boxG(28, 11, 18), new THREE.MeshStandardMaterial({ map: facades[1], roughness: 0.9 })); sb.position.y = 5.5; sb.castShadow = true; sto.add(sb);
  const ss = textSprite('СТО', 20, '#ffd98a'); ss.position.set(0, 16, 0); sto.add(ss);
  addStaticCollider(c.x - 160, c.z + 120, 16);
  addZone(c.x - 160, c.z + 120, 13, 'repair', 'СТО — удерживайте E для ремонта');
}

const ownedWorld = new Map(); // specId -> {entry, spec, built, trailerBuilt, trailerHeading, cargoMesh}
function spawnOwnedVehicle(entry, atSlot) {
  const spec = specById[entry.specId]; if (!spec) return null;
  const built = buildVehicleMesh(spec, { paint: entry.paint, wheelsId: entry.wheelsId, accessories: entry.accessories });
  scene.add(built.group);
  const idx = S.owned.indexOf(entry);
  const slot = garageSlotPos(Math.max(0, idx));
  const obj = { entry, spec, built, heading: slot.heading, speed: 0, steerVis: 0, trailer: null, trailerHeading: slot.heading, cargoMesh: null };
  built.group.position.set(slot.x, 0.3, slot.z);
  built.group.rotation.y = obj.heading;
  entry._parkX = slot.x; entry._parkZ = slot.z;
  const col = { x: slot.x, z: slot.z, r: Math.max(spec.len, spec.wid) * 0.4, obj: built.group };
  dynamicColliders.push(col); obj.collider = col;
  ownedWorld.set(spec.id, obj);
  if (entry.trailerId) attachTrailerWorld(obj, entry.trailerId, true);
  return obj;
}
function refreshOwnedMesh(obj) {
  const pos = obj.built.group.position.clone(), heading = obj.heading;
  const oldTrailer = obj.entry.trailerId;
  scene.remove(obj.built.group);
  if (obj.trailer && obj.trailer.built) scene.remove(obj.trailer.built.group);
  obj.trailer = null;
  const built = buildVehicleMesh(obj.spec, { paint: obj.entry.paint, wheelsId: obj.entry.wheelsId, accessories: obj.entry.accessories });
  built.group.position.copy(pos); built.group.rotation.y = heading;
  scene.add(built.group); obj.built = built;
  if (oldTrailer) attachTrailerWorld(obj, oldTrailer, true);
  if (activeOrder && activeOrder.state === 'deliver' && activeOrder.vehSpecId === obj.spec.id) attachCargoToVehicle(obj, activeOrder.cargo);
}
function attachTrailerWorld(vehObj, trailerId, parked) {
  if (vehObj.trailer && vehObj.trailer.built) scene.remove(vehObj.trailer.built.group);
  const tr = trailerById[trailerId]; if (!tr) { vehObj.trailer = null; return; }
  const built = buildTrailerMesh(tr); scene.add(built.group);
  vehObj.trailer = { id: trailerId, spec: tr, built, heading: vehObj.heading };
  vehObj.trailerHeading = vehObj.heading;
  updateTrailer(vehObj, 0);
}
function updateTrailer(vehObj, dt) {
  const tr = vehObj.trailer; if (!tr) return;
  const bp = vehObj.built.group.position, h = vehObj.heading;
  const hitch = new THREE.Vector3(bp.x - Math.sin(h) * (vehObj.spec.len / 2 + 0.4), 0, bp.z - Math.cos(h) * (vehObj.spec.len / 2 + 0.4));
  let th = tr.heading;
  const desired = h;
  let diff = desired - th;
  while (diff > Math.PI) diff -= Math.PI * 2; while (diff < -Math.PI) diff += Math.PI * 2;
  const reversing = vehObj.speed < -0.5;
  const rate = reversing ? 0.9 : 2.2;
  th += clamp(diff, -rate * dt, rate * dt);
  if (Math.abs(diff) > 1.1 && !reversing) th = h;
  tr.heading = th; vehObj.trailerHeading = th;
  const back = tr.spec.len / 2 + 1.8;
  tr.built.group.position.set(hitch.x - Math.sin(th) * back, 0.3, hitch.z - Math.cos(th) * back);
  tr.built.group.rotation.y = th;
  tr.built.wheels.forEach((w) => { w.rotation.x += (vehObj.speed * dt) / tr.built.wheelR; });
}
function vehicleCapacity(specId) {
  const e = ownedEntry(specId); if (!e) return 0;
  const spec = specById[specId];
  let cap = spec.capacity;
  if (e.accessories.includes('ac_rack')) cap *= 1.05;
  if (e.accessories.includes('ac_roofbox')) cap *= 1.08;
  if (e.trailerId) cap += trailerById[e.trailerId].cap;
  return cap;
}
function cargoFits(cargo, specId) {
  const e = ownedEntry(specId); if (!e) return false;
  const spec = specById[specId];
  if (cargo.mass > vehicleCapacity(specId)) return false;
  if (spec.cargoKinds.includes(cargo.kind)) return true;
  if (e.trailerId && trailerById[e.trailerId].kinds.includes(cargo.kind)) return true;
  if (spec.cls === 'truck' || spec.cls === 'gazelle') return cargo.mass <= vehicleCapacity(specId) && ['small', 'crates'].includes(cargo.kind);
  return false;
}
function attachCargoToVehicle(vehObj, cargo) {
  detachCargo(vehObj);
  const mesh = buildCargoMesh(cargo);
  const useTrailer = vehObj.entry.trailerId && !vehObj.spec.cargoKinds.includes(cargo.kind) && trailerById[vehObj.entry.trailerId].kinds.includes(cargo.kind);
  if (useTrailer && vehObj.trailer) {
    const bed = vehObj.trailer.built.bed;
    mesh.position.set(0, bed.y, bed.z);
    mesh.rotation.y = Math.PI; // груз вдоль прицепа
    vehObj.trailer.built.group.add(mesh);
    vehObj.cargoParent = vehObj.trailer.built.group;
  } else {
    const bed = vehObj.built.bed;
    mesh.position.set(0, bed.y, bed.z);
    if (vehObj.spec.cls === 'car') mesh.scale.setScalar(0.55);
    vehObj.built.group.add(mesh);
    vehObj.cargoParent = vehObj.built.group;
  }
  vehObj.cargoMesh = mesh;
}
function detachCargo(vehObj) {
  if (vehObj.cargoMesh && vehObj.cargoParent) vehObj.cargoParent.remove(vehObj.cargoMesh);
  vehObj.cargoMesh = null; vehObj.cargoParent = null;
}

/* Мирные жители */
const citizensWorld = [];
function spawnCitizens() {
  T.citizens.forEach((cs, i) => {
    const citz = buildCitizenMesh(cs);
    const home = cityById[cs.homeCity];
    const ang = rng.next() * Math.PI * 2, dist = rng.range(20, 150);
    citz.group.position.set(home.x + Math.cos(ang) * dist, 0, home.z + Math.sin(ang) * dist);
    scene.add(citz.group);
    const nameSp = textSprite(cs.name.split(' ')[0] + ' · ' + cs.role, 8, '#ffffff');
    nameSp.position.y = 3.6; citz.group.add(nameSp);
    citizensWorld.push({ cs, citz, phase: rng.next() * 6, target: null, speed: rng.range(1.6, 2.6), wait: rng.next() * 4 });
  });
}
function updateCitizens(dt, t) {
  for (const c of citizensWorld) {
    const p = c.citz.group.position;
    if (c.wait > 0) { c.wait -= dt; poseCitizen(c.citz, 0, 0, 0); c.citz.armL.el.rotation.x = -0.3 + Math.sin(t * 0.8 + c.phase) * 0.08; continue; }
    if (!c.target) {
      const home = cityById[c.cs.homeCity];
      const ang = rng.next() * Math.PI * 2, dist = rng.range(15, 200);
      c.target = { x: home.x + Math.cos(ang) * dist, z: home.z + Math.sin(ang) * dist };
    }
    const dx = c.target.x - p.x, dz = c.target.z - p.z, d = Math.hypot(dx, dz);
    if (d < 2) { c.target = null; c.wait = rng.range(1, 6); continue; }
    const hd = Math.atan2(dx, dz);
    let dh = hd - c.citz.group.rotation.y;
    while (dh > Math.PI) dh -= Math.PI * 2; while (dh < -Math.PI) dh += Math.PI * 2;
    c.citz.group.rotation.y += clamp(dh, -3 * dt, 3 * dt);
    const sp = c.speed * (Math.abs(dh) > 0.8 ? 0.4 : 1);
    p.x += Math.sin(c.citz.group.rotation.y) * sp * dt;
    p.z += Math.cos(c.citz.group.rotation.y) * sp * dt;
    c.phase += dt * sp * 2.4;
    poseCitizen(c.citz, c.phase, 0.55, 0);
    c.citz.group.position.y = Math.abs(Math.sin(c.phase)) * 0.05;
  }
}

/* Трафик по дорогам + боты-«игроки» */
const traffic = [], simDrivers = [];
function roadRouteUpdate(obj, dt) {
  const A = cityById[obj.from], B = cityById[obj.to];
  const dx = B.x - A.x, dz = B.z - A.z, len = Math.hypot(dx, dz);
  obj.t += (obj.dir * obj.speed * dt) / len;
  if (obj.t > 1) { obj.t = 1; obj.dir = -1; } if (obj.t < 0) { obj.t = 0; obj.dir = 1; }
  const lane = obj.dir > 0 ? 3.4 : -3.4;
  const px = -dz / len, pz = dx / len;
  const x = A.x + dx * obj.t + px * lane, z = A.z + dz * obj.t + pz * lane;
  const heading = Math.atan2(dx * obj.dir, dz * obj.dir);
  obj.built.group.position.set(x, 0.3, z);
  obj.built.group.rotation.y = heading;
  obj.built.wheels.forEach((w) => { w.rotation.x += (obj.speed * dt) / obj.built.wheelR; });
  obj.heading = heading;
}
function spawnTraffic() {
  for (let i = 0; i < 11; i++) {
    const spec = rng.pick(T.vehicles.filter((v) => v.cls === 'car' || v.cls === 'pickup' || v.cls === 'gazelle'));
    const built = buildVehicleMesh(spec, { paint: rng.pick(T.vehicles).paint });
    scene.add(built.group);
    const road = rng.pick(T.roads);
    const obj = { spec, built, from: road[0], to: road[1], t: rng.next(), dir: rng.next() < 0.5 ? 1 : -1, speed: spec.top * rng.range(0.32, 0.5), heading: 0 };
    traffic.push(obj);
    const col = { x: 0, z: 0, r: Math.max(spec.len, spec.wid) * 0.4, obj: built.group }; dynamicColliders.push(col); obj.collider = col;
  }
}
function spawnSimDrivers() {
  const names = ['Водитель_Дальнобой', 'КираТранс', 'Олег_Рейс', 'МашаВезёт', 'ДядяВаня_60', 'Прораб_777'];
  for (let i = 0; i < T.tuning.onlineSimDrivers; i++) {
    const spec = rng.pick(T.vehicles.filter((v) => v.cls === 'truck' || v.cls === 'gazelle'));
    const built = buildVehicleMesh(spec, { paint: rng.pick([0xb33a2b, 0x2b5fb3, 0xe0a41c, 0x3f7a3a, 0xe8e8e6, 0x707880]) });
    scene.add(built.group);
    const road = rng.pick(T.roads);
    const obj = { spec, built, from: road[0], to: road[1], t: rng.next(), dir: 1, speed: spec.top * rng.range(0.4, 0.55), heading: 0, name: names[i] };
    const nm = textSprite('👤 ' + names[i], 13, '#7cc7ff'); nm.position.y = 6.5; built.group.add(nm);
    // водитель виден за рулём
    const drv = buildCitizenMesh(T.citizens[i * 3]);
    drv.group.position.set(-spec.wid * 0.22, spec.cls === 'truck' ? 1.05 : 0.85, spec.cls === 'truck' ? spec.len / 2 - 1.6 : spec.len * 0.28);
    drv.group.rotation.y = 0; drv.armL.sh.rotation.x = -0.9; drv.armR.sh.rotation.x = -0.9;
    built.group.add(drv.group);
    simDrivers.push(obj);
    const col = { x: 0, z: 0, r: Math.max(spec.len, spec.wid) * 0.42, obj: built.group }; dynamicColliders.push(col); obj.collider = col;
  }
}

/* ---------------- Заказы ---------------- */
let activeOrder = null;
let boardOrders = [];
function genBoardOrders() {
  boardOrders = [];
  const here = nearestCity(player.driving ? player.driving.built.group.position.x : player.pos.x, player.driving ? player.driving.built.group.position.z : player.pos.z);
  const curSpec = S.selectedSpecId;
  const candidates = T.cargo.filter((c) => cargoFits(c, curSpec));
  const pool = candidates.length ? candidates : T.cargo;
  const off = officeSpec();
  for (let i = 0; i < 4; i++) {
    let dest = rng.pick(T.cities.filter((c) => c.id !== here.id));
    let distU = Math.hypot(dest.x - here.x, dest.z - here.z);
    let tries = 0;
    while (distU / 5 > off.maxKm && tries++ < 6) { dest = rng.pick(T.cities.filter((c) => c.id !== here.id)); distU = Math.hypot(dest.x - here.x, dest.z - here.z); }
    const cargo = rng.pick(pool);
    const distKm = distU / 5;
    const pay = Math.round(cargo.payKm * distKm * (1 + off.payBonus) * rng.range(0.9, 1.2));
    const deadlineSec = Math.max(150, Math.round(distU / 26));
    boardOrders.push({ id: 'ord' + Date.now() + '_' + i, cargoId: cargo.id, from: here.id, to: dest.id, distKm: Math.round(distKm), pay, deadlineSec, vehSpecId: curSpec });
  }
}
function acceptOrder(o) {
  if (activeOrder) { toast('Сначала завершите текущий заказ.', 'bad'); return; }
  const entry = ownedEntry(o.vehSpecId);
  if (!entry) { toast('Выберите машину в гараже.', 'bad'); return; }
  activeOrder = Object.assign({}, o, { state: 'pickup', timeLeft: o.deadlineSec, vehSpecId: o.vehSpecId });
  SFX.beep();
  toast('Заказ принят: <b>' + cargoById[o.cargoId].name + '</b> → ' + cityById[o.to].name + '. Езжайте на склад в ' + cityById[o.from].name + '.', 'info');
  updateTracker();
}
function completeOrder() {
  const o = activeOrder; if (!o) return;
  const veh = ownedWorld.get(o.vehSpecId);
  if (veh) detachCargo(veh);
  const cargo = cargoById[o.cargoId];
  let pay = o.pay * (1 + officeSpec().payBonus * 0); // бонус уже в цене
  const dmgPenalty = veh ? Math.round(pay * clamp(veh.entry.damage, 0, 100) / 100 * 0.5) : 0;
  pay -= dmgPenalty;
  const timeBonus = o.timeLeft > 60 ? Math.round(o.pay * 0.1) : 0;
  pay += timeBonus;
  S.money += pay;
  const repGain = 12 + Math.round(o.distKm / 40);
  S.rep += repGain; S.delivered++;
  SFX.cash(); setTimeout(() => SFX.success(), 180);
  sparkleAt(player.pos.x, player.pos.y + 2, player.pos.z);
  toast('Доставлено! Оплата <b>' + fmt$(pay) + '</b>' + (dmgPenalty ? ' (минус ' + fmt$(dmgPenalty) + ' за повреждения)' : '') + (timeBonus ? ', бонус за скорость ' + fmt$(timeBonus) : '') + '. Репутация +' + repGain, 'good');
  activeOrder = null; save(); refreshHUD(); updateTracker();
}

/* ---------------- Эффекты: пыль, искры ---------------- */
const dustPool = []; let dustGeo;
function initDust() {
  dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(600 * 3), 3));
  const mat = new THREE.PointsMaterial({ color: 0xcdbb96, size: 2.2, transparent: true, opacity: 0.55, depthWrite: false });
  const pts = new THREE.Points(dustGeo, mat); pts.frustumCulled = false; scene.add(pts);
  for (let i = 0; i < 600; i++) dustPool.push({ life: 0, x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0 });
}
let dustIdx = 0;
function spawnDust(x, y, z, n) {
  const arr = dustGeo.attributes.position.array;
  for (let k = 0; k < n; k++) {
    const p = dustPool[dustIdx++ % dustPool.length];
    p.life = rng.range(0.5, 1.3); p.x = x + rng.range(-1, 1); p.y = y; p.z = z + rng.range(-1, 1);
    p.vx = rng.range(-1.5, 1.5); p.vy = rng.range(1, 3.2); p.vz = rng.range(-1.5, 1.5);
  }
}
function updateDust(dt) {
  const arr = dustGeo.attributes.position.array;
  dustPool.forEach((p, i) => {
    if (p.life > 0) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; }
    arr[i * 3] = p.x; arr[i * 3 + 1] = p.life > 0 ? p.y : -60; arr[i * 3 + 2] = p.z;
  });
  dustGeo.attributes.position.needsUpdate = true;
}
const sparks = [];
function sparkleAt(x, y, z) {
  const geo = new THREE.BufferGeometry();
  const n = 70, arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = x; arr[i * 3 + 1] = y; arr[i * 3 + 2] = z; }
  geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffd98a, size: 1.6, transparent: true, opacity: 1 }));
  pts.frustumCulled = false; scene.add(pts);
  const vels = []; for (let i = 0; i < n; i++) vels.push([rng.range(-7, 7), rng.range(2, 11), rng.range(-7, 7)]);
  sparks.push({ pts, vels, life: 1.4 });
}
function updateSparks(dt) {
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i]; s.life -= dt;
    const arr = s.pts.geometry.attributes.position.array;
    s.vels.forEach((v, j) => { arr[j * 3] += v[0] * dt; arr[j * 3 + 1] += v[1] * dt; arr[j * 3 + 2] += v[2] * dt; v[1] -= 9 * dt; });
    s.pts.geometry.attributes.position.needsUpdate = true;
    s.pts.material.opacity = clamp(s.life / 1.4, 0, 1);
    if (s.life <= 0) { scene.remove(s.pts); sparks.splice(i, 1); }
  }
}

/* ---------------- Ввод ---------------- */
const keys = {};
let interactHeld = false, holdProgress = 0, holdAction = null;
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  keys[e.code] = true; SFX.ensure();
  if (e.code === 'KeyE') { interactHeld = true; onInteractTap(); }
  if (e.code === 'KeyC') toggleCameraMode();
  if (e.code === 'KeyH' && player.driving) SFX.horn();
  if (e.code === 'KeyL') toggleHeadlights();
  if (e.code === 'Escape') closePanel();
  if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', (e) => { keys[e.code] = false; if (e.code === 'KeyE') { interactHeld = false; holdProgress = 0; holdAction = null; } });
function onInteractTap() {
  if (player.driving) {
    // тап по E вне зон действий и на месте = выйти из машины (удержание E — погрузка/АЗС/СТО)
    const v = player.driving, p = v.built.group.position;
    const inWorkZone = nearestZone(p.x, p.z, 'gas') || nearestZone(p.x, p.z, 'repair') ||
      (activeOrder && activeOrder.vehSpecId === v.spec.id && (() => { const c = cityById[activeOrder.state === 'pickup' ? activeOrder.from : activeOrder.to]; const zp = zoneInFrontOfWarehouse(c); return Math.hypot(p.x - zp.x, p.z - zp.z) < 11; })());
    if (!inWorkZone && Math.abs(v.speed) < 1.2) exitVehicle();
    return;
  }
  // рядом своя машина?
  const near = nearestOwned(player.pos.x, player.pos.z, 7);
  if (near) { enterVehicle(near); return; }
  // офис?
  const home = cityById['volzhsk'];
  if (S.office !== undefined && Math.hypot(player.pos.x - (home.x - 78), player.pos.z - (home.z + 86)) < 26) { openPanel('office'); return; }
  // склад: открыть заказы
  const wz = nearestZone(player.pos.x, player.pos.z, 'pickup');
  if (wz) { openPanel('orders'); }
}
function nearestOwned(x, z, maxD) {
  let best = null, bd = maxD;
  ownedWorld.forEach((o) => { const p = o.built.group.position; const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = o; } });
  return best;
}
function enterVehicle(vehObj) {
  player.driving = vehObj;
  S.selectedSpecId = vehObj.spec.id; save();
  player.citz.group.visible = false;
  SFX.ensure(); SFX.engineStart(true);
  $('#btn-enter').textContent = '🚶 Выйти (E)';
  $('#dashboard').classList.remove('hidden');
  camYaw = vehObj.heading; lastDragAt = -10;
  toast('За рулём: <b>' + vehObj.spec.name + '</b>. W — газ, S — тормоз/задний, E — погрузка/АЗС.', 'info');
  refreshHUD();
}
function exitVehicle() {
  const v = player.driving; if (!v) return;
  const side = new THREE.Vector3(1, 0, 0).applyQuaternion(v.built.group.quaternion);
  player.pos.copy(v.built.group.position).addScaledVector(side, v.spec.wid / 2 + 1.6);
  player.pos.y = 0; player.heading = v.heading;
  detachDriverVisual(v);
  player.driving = null;
  player.citz.group.visible = true;
  SFX.engineStart(false);
  $('#btn-enter').textContent = '🚪 Сесть за руль E';
  $('#dashboard').classList.add('hidden');
  save();
}
function detachDriverVisual(v) { /* игрок «внутри» — отдельный меш не нужен */ }

/* Камера: персонаж / орбита */
let camMode = 'char'; // 'char' | 'orbit'
let camYaw = Math.PI, camPitch = 0.32, camDist = 9;
let orbit = { target: new THREE.Vector3(0, 0, 700), az: 0.6, pol: 0.9, dist: 700 };
let lastDragAt = -10;
function toggleCameraMode() {
  camMode = camMode === 'char' ? 'orbit' : 'char';
  $('#btn-mode').innerHTML = camMode === 'char' ? '🎥 Камера: персонаж <kbd>C</kbd>' : '🎥 Камера: орбита <kbd>C</kbd>';
  if (camMode === 'orbit') {
    orbit.target.copy(player.driving ? player.driving.built.group.position : player.pos);
    toast('Режим орбиты: ЛКМ — вращение, колесо — зум, ПКМ/WASD — перемещение. C — назад к персонажу.', 'info');
    if (player.driving && player.driving.speed > 2) exitVehicleSoft();
  }
  SFX.click();
}
function exitVehicleSoft() { exitVehicle(); }
let dragging = false, lastPX = 0, lastPY = 0, dragBtn = 0;
const el = renderer.domElement;
el.addEventListener('pointerdown', (e) => { dragging = true; lastPX = e.clientX; lastPY = e.clientY; dragBtn = e.button; el.setPointerCapture(e.pointerId); SFX.ensure(); });
el.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  const dx = e.clientX - lastPX, dy = e.clientY - lastPY; lastPX = e.clientX; lastPY = e.clientY;
  if (camMode === 'orbit') {
    if (dragBtn === 2 || e.shiftKey) {
      const s = orbit.dist * 0.0016;
      const right = new THREE.Vector3(Math.cos(orbit.az), 0, -Math.sin(orbit.az));
      const fwd = new THREE.Vector3(-Math.sin(orbit.az), 0, -Math.cos(orbit.az));
      orbit.target.addScaledVector(right, -dx * s).addScaledVector(fwd, dy * s);
      orbit.target.x = clamp(orbit.target.x, -MAP, MAP); orbit.target.z = clamp(orbit.target.z, -MAP, MAP);
    } else { orbit.az -= dx * 0.005; orbit.pol = clamp(orbit.pol - dy * 0.005, 0.12, 1.45); }
  } else {
    camYaw -= dx * 0.0042; camPitch = clamp(camPitch + dy * 0.0035, -0.15, 1.1); lastDragAt = perfNow();
  }
});
el.addEventListener('pointerup', () => { dragging = false; });
el.addEventListener('contextmenu', (e) => e.preventDefault());
el.addEventListener('wheel', (e) => {
  if (camMode === 'orbit') orbit.dist = clamp(orbit.dist * (e.deltaY > 0 ? 1.15 : 0.87), 30, 2600);
  else camDist = clamp(camDist * (e.deltaY > 0 ? 1.12 : 0.89), 5, 22);
}, { passive: true });
function perfNow() { return performance.now() / 1000; }

/* Мобильное управление */
const touch = { active: false, x: 0, y: 0, gas: false, brake: false, interact: false };
if ('ontouchstart' in window) {
  $('#touch-ui').classList.remove('hidden');
  const joy = $('#joystick'), knob = $('#joy-knob');
  let jid = null;
  joy.addEventListener('pointerdown', (e) => { jid = e.pointerId; joy.setPointerCapture(jid); touch.active = true; });
  joy.addEventListener('pointermove', (e) => {
    if (e.pointerId !== jid) return;
    const r = joy.getBoundingClientRect();
    let dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2), dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; }
    touch.x = dx; touch.y = dy;
    knob.style.transform = 'translate(calc(-50% + ' + dx * 34 + 'px), calc(-50% + ' + dy * 34 + 'px))';
  });
  const endJoy = () => { jid = null; touch.active = false; touch.x = 0; touch.y = 0; knob.style.transform = 'translate(-50%,-50%)'; };
  joy.addEventListener('pointerup', endJoy); joy.addEventListener('pointercancel', endJoy);
  const bind = (id, on, off) => { const b = $(id); b.addEventListener('pointerdown', (e) => { e.preventDefault(); on(); }); b.addEventListener('pointerup', () => off && off()); b.addEventListener('pointerleave', () => off && off()); };
  bind('#t-gas', () => touch.gas = true, () => touch.gas = false);
  bind('#t-brake', () => touch.brake = true, () => touch.brake = false);
  bind('#t-interact', () => { interactHeld = true; touch.interact = true; onInteractTap(); }, () => { interactHeld = false; touch.interact = false; holdProgress = 0; });
  bind('#t-jump', () => keys['Space'] = true, () => keys['Space'] = false);
}

/* ---------------- Мультиплеер между вкладками (BroadcastChannel) ---------------- */
let bc = null, myMpId = 'mp' + Math.random().toString(36).slice(2, 9), lastMpSend = 0;
const ghosts = new Map();
try { if ('BroadcastChannel' in window) bc = new BroadcastChannel('tt-roblox-tycoon-v1'); } catch (e) {}
if (bc) {
  bc.onmessage = (ev) => {
    const d = ev.data; if (!d || d.id === myMpId) return;
    const now = perfNow();
    let gh = ghosts.get(d.id);
    if (!gh) {
      const isVeh = !!d.veh;
      let mesh;
      if (isVeh && specById[d.veh]) { mesh = buildVehicleMesh(specById[d.veh], { paint: d.color || 0x2b5fb3 }).group; }
      else { mesh = buildCitizenMesh(T.citizens[Math.floor(Math.random() * 48)]).group; }
      const nm = textSprite('👤 ' + (d.name || 'Игрок'), 11, '#7cc7ff'); nm.position.y = 5.2; mesh.add(nm);
      scene.add(mesh);
      gh = { mesh, last: now };
      ghosts.set(d.id, gh);
    }
    gh.last = now;
    gh.mesh.position.set(d.x, d.y || 0, d.z); gh.mesh.rotation.y = d.yaw || 0;
  };
}
function mpSend(dt) {
  if (!bc) return;
  lastMpSend += dt; if (lastMpSend < 0.12) return; lastMpSend = 0;
  const p = player.driving ? player.driving.built.group.position : player.pos;
  try {
    bc.postMessage({ id: myMpId, name: S.driverName, x: p.x, y: Math.max(0, p.y), z: p.z, yaw: player.driving ? player.driving.heading : player.heading, veh: player.driving ? player.driving.spec.id : null, color: player.driving ? player.driving.entry.paint : null });
  } catch (e) {}
}
function updateGhosts() {
  const now = perfNow();
  ghosts.forEach((gh, id) => { if (now - gh.last > 7) { scene.remove(gh.mesh); ghosts.delete(id); } });
  $('#hud-online').textContent = String(1 + simDrivers.length + ghosts.size);
}

/* ---------------- Главный цикл ---------------- */
let headlightOn = false, headSpot = null, headSpotTarget = null;
function toggleHeadlights() {
  headlightOn = !headlightOn;
  if (player.driving && headlightOn && !headSpot) {
    headSpot = new THREE.SpotLight(0xffe9b0, 900, 160, 0.55, 0.45, 1.4);
    headSpot.position.set(0, 2.2, 2);
    headSpotTarget = new THREE.Object3D(); headSpotTarget.position.set(0, 0.5, 30);
    headSpot.target = headSpotTarget;
  }
  moveHeadSpot(true);
  if (headSpot) headSpot.intensity = headlightOn ? 900 : 0;
  toast(headlightOn ? 'Фары включены.' : 'Фары выключены.', 'info');
}
function moveHeadSpot(force) {
  if (!headSpot || !player.driving) return;
  const grp = player.driving.built.group;
  if (force || headSpot.parent !== grp) {
    grp.add(headSpot); headSpot.position.set(0, 2.2, 2);
    if (headSpotTarget) { grp.add(headSpotTarget); headSpotTarget.position.set(0, 0.5, 30); }
  }
}

let dayTime = 0.32; // 0..1 → 24ч; старт ~07:40
const clockT = { last: performance.now() };
let mmTimer = 0, saveTimer = 0, shake = 0;

function animate() {
  requestAnimationFrame(animate);
  const nowMs = performance.now();
  let dt = (nowMs - clockT.last) / 1000; clockT.last = nowMs;
  dt = clamp(dt, 0, 0.05);
  const t = perfNow();

  dayTime = (dayTime + dt / 300) % 1; // день = 5 минут
  updateDayNight();

  // трафик и боты
  for (const o of traffic) { roadRouteUpdate(o, dt); if (o.collider) { const p = o.built.group.position; o.collider.x = p.x; o.collider.z = p.z; } }
  for (const o of simDrivers) {
    roadRouteUpdate(o, dt);
    if (o.collider) { const p = o.built.group.position; o.collider.x = p.x; o.collider.z = p.z; }
    if (o.t > 0.99 || o.t < 0.01) { /* на месте развернётся сам */ }
  }
  updateCitizens(dt, t);
  updateDust(dt); updateSparks(dt); updateGhosts();
  if (window._clouds) { window._clouds.children.forEach((c) => { c.position.x += dt * 3; if (c.position.x > 1800) c.position.x = -1800; }); }
  if (window._water) window._water.material.opacity = 0.88 + Math.sin(t * 0.7) * 0.05;

  // пульс зон
  for (const z of zones) {
    const isTarget = activeOrder && ((activeOrder.state === 'pickup' && z.type === 'pickup' && Math.hypot(z.x - warehouseByCity[activeOrder.from].x, z.z - warehouseByCity[activeOrder.from].z) < 90) ||
      (activeOrder.state === 'deliver' && z.type === 'pickup' && Math.hypot(z.x - warehouseByCity[activeOrder.to].x, z.z - warehouseByCity[activeOrder.to].z) < 90));
    z.ring.material.opacity = isTarget ? 0.55 + Math.sin(t * 5) * 0.35 : 0.35;
    const sc = isTarget ? 1 + Math.sin(t * 5) * 0.05 : 1;
    z.ring.scale.set(sc, sc, sc);
  }

  // мигалки
  ownedWorld.forEach((o) => {
    if (o.built.beaconMat) o.built.beaconMat.emissiveIntensity = (Math.sin(t * 7) > 0 ? 2.6 : 0.2);
    if ((o.collider)) { const p = o.built.group.position; o.collider.x = p.x; o.collider.z = p.z; }
  });

  if (activeOrder) {
    activeOrder.timeLeft -= dt;
    if (activeOrder.timeLeft <= 0 && activeOrder.state === 'deliver') {
      toast('Время заказа вышло — оплата снижена, но можно довезти груз.', 'bad');
      activeOrder.timeLeft = 0; activeOrder.late = true;
    }
    updateTracker();
  }

  if (camMode === 'orbit') updateOrbitCamera(dt);
  else if (player.driving) updateDriving(dt, t);
  else updateOnFoot(dt, t);

  mpSend(dt);
  mmTimer += dt; if (mmTimer > 0.15) { mmTimer = 0; drawMinimap(); }
  saveTimer += dt; if (saveTimer > 8) { saveTimer = 0; save(); }

  // тень следует за игроком
  const focus = player.driving ? player.driving.built.group.position : player.pos;
  const sunDist = 420;
  const sx = Math.sin(dayTime * Math.PI * 2) * sunDist, sy = Math.max(60, Math.sin((dayTime - 0.02) * Math.PI * 2) * sunDist + 120);
  sun.position.set(focus.x + sx * 0.4, sy, focus.z + 180);
  sun.target.position.set(focus.x, 0, focus.z);
  sun.target.updateMatrixWorld();

  renderer.render(scene, camera);
}

function updateDayNight() {
  const ang = dayTime * Math.PI * 2; // 0 = полночь, .25 = полдень... сдвиг: dayTime .3 ≈ утро
  const sunEl = Math.sin((dayTime - 0.25) * Math.PI * 2); // >0 днём
  const dayF = clamp(sunEl * 2.2 + 0.35, 0.06, 1);
  const duskF = clamp(1 - Math.abs(sunEl) * 3.2, 0, 1);
  sun.intensity = 2.1 * dayF;
  sun.color.setHSL(0.11, 0.55, lerp(0.62, 0.82, dayF));
  hemi.intensity = lerp(0.18, 0.9, dayF);
  const skyDay = new THREE.Color(0x9fc7e8), skyNight = new THREE.Color(0x0d1626), skyDusk = new THREE.Color(0xf2a65a);
  const sky = skyNight.clone().lerp(skyDay, dayF).lerp(skyDusk, duskF * (sunEl > -0.25 ? 0.55 : 0));
  scene.background.copy(sky);
  scene.fog.color.copy(sky).lerp(new THREE.Color(0xffffff), 0.25);
  scene.fog.far = lerp(1800, 3200, dayF);
  if (window._lampIM) window._lampIM.material.emissiveIntensity = lerp(2.2, 0.12, dayF);
  if (headSpot) headSpot.intensity = (headlightOn || dayF < 0.35) && player.driving ? 900 : 0;
}

function updateOrbitCamera(dt) {
  const k = keys;
  const sp = orbit.dist * 0.9 * dt;
  const right = new THREE.Vector3(Math.cos(orbit.az), 0, -Math.sin(orbit.az));
  const fwd = new THREE.Vector3(-Math.sin(orbit.az), 0, -Math.cos(orbit.az));
  if (k['KeyW'] || k['ArrowUp']) orbit.target.addScaledVector(fwd, sp);
  if (k['KeyS'] || k['ArrowDown']) orbit.target.addScaledVector(fwd, -sp);
  if (k['KeyA'] || k['ArrowLeft']) orbit.target.addScaledVector(right, -sp);
  if (k['KeyD'] || k['ArrowRight']) orbit.target.addScaledVector(right, sp);
  orbit.target.x = clamp(orbit.target.x, -MAP - 200, MAP + 400);
  orbit.target.z = clamp(orbit.target.z, -MAP - 200, MAP + 400);
  const x = orbit.target.x + orbit.dist * Math.sin(orbit.pol) * Math.sin(orbit.az);
  const y = orbit.target.y + orbit.dist * Math.cos(orbit.pol);
  const z = orbit.target.z + orbit.dist * Math.sin(orbit.pol) * Math.cos(orbit.az);
  camera.position.set(x, Math.max(8, y), z);
  camera.lookAt(orbit.target);
}

function updateOnFoot(dt, t) {
  const k = keys;
  let ix = 0, iz = 0;
  if (k['KeyW'] || k['ArrowUp']) iz += 1;
  if (k['KeyS'] || k['ArrowDown']) iz -= 1;
  if (k['KeyA'] || k['ArrowLeft']) ix -= 1;
  if (k['KeyD'] || k['ArrowRight']) ix += 1;
  if (touch.active) { ix = touch.x; iz = -touch.y; }
  const sprint = k['ShiftLeft'] || k['ShiftRight'];
  const speed = sprint ? 11 : 6.2;
  const fwd = new THREE.Vector3(Math.sin(camYaw), 0, Math.cos(camYaw));
  const right = new THREE.Vector3(-Math.cos(camYaw), 0, Math.sin(camYaw));
  const move = new THREE.Vector3().addScaledVector(fwd, iz).addScaledVector(right, ix);
  const moving = move.lengthSq() > 0.001;
  if (moving) {
    move.normalize().multiplyScalar(speed * Math.min(1, Math.hypot(ix, iz) || 1));
    player.pos.addScaledVector(move, dt);
    const targetH = Math.atan2(move.x, move.z);
    let dh = targetH - player.heading;
    while (dh > Math.PI) dh -= Math.PI * 2; while (dh < -Math.PI) dh += Math.PI * 2;
    player.heading += clamp(dh, -10 * dt, 10 * dt);
    player.phase += dt * speed * 1.55;
  }
  // прыжок и гравитация
  if ((k['Space']) && player.onGround) { player.velY = 5.2; player.onGround = false; }
  player.velY -= 14 * dt;
  player.pos.y += player.velY * dt;
  if (player.pos.y <= 0) { player.pos.y = 0; player.velY = 0; player.onGround = true; }
  player.pos.x = clamp(player.pos.x, -MAP + 20, MAP + 220);
  player.pos.z = clamp(player.pos.z, -MAP + 20, MAP + 220);
  player.pos.userObj = player.citz.group;
  collide(player.pos, 0.55, null);

  player.citz.group.position.copy(player.pos);
  player.citz.group.rotation.y = player.heading;
  poseCitizen(player.citz, player.phase, moving ? 0.6 : 0, player.onGround ? 0 : 0.5);
  if (!moving) { player.citz.armL.el.rotation.x = -0.25 + Math.sin(t * 1.4) * 0.06; player.citz.armR.el.rotation.x = -0.25 + Math.cos(t * 1.3) * 0.06; }

  // камера от 3-го лица
  updateChaseCamera(player.pos, camDist, 1.7, dt);
  updateFootHints(dt);
}

function updateChaseCamera(focusPos, dist, height, dt) {
  const targetYaw = player.driving ? player.driving.heading : camYaw;
  if (player.driving && perfNow() - lastDragAt > 2.5 && Math.abs(player.driving.speed) > 1) {
    let dh = targetYaw - camYaw;
    while (dh > Math.PI) dh -= Math.PI * 2; while (dh < -Math.PI) dh += Math.PI * 2;
    camYaw += dh * clamp(dt * 3.2, 0, 1);
  }
  const back = new THREE.Vector3(Math.sin(camYaw), 0, Math.cos(camYaw));
  const desired = new THREE.Vector3(
    focusPos.x - back.x * Math.cos(camPitch) * dist,
    focusPos.y + height + Math.sin(camPitch) * dist * 0.9,
    focusPos.z - back.z * Math.cos(camPitch) * dist
  );
  desired.y = Math.max(1.2, desired.y);
  camera.position.lerp(desired, clamp(dt * 9, 0, 1));
  if (shake > 0) { camera.position.x += rng.range(-1, 1) * shake; camera.position.y += rng.range(-1, 1) * shake * 0.6; shake = Math.max(0, shake - dt * 2.2); }
  const look = new THREE.Vector3(focusPos.x, focusPos.y + height * 0.75, focusPos.z);
  const lf = new THREE.Vector3(Math.sin(camYaw), 0, Math.cos(camYaw));
  look.addScaledVector(lf, 4);
  camera.lookAt(look);
}

let towOfferedFor = null;
function updateDriving(dt, t) {
  const v = player.driving, spec = v.spec, entry = v.entry;
  const k = keys;
  moveHeadSpot();
  // упргавление
  const throttle = (k['KeyW'] || k['ArrowUp'] || touch.gas) ? 1 : 0;
  const brakeKey = (k['KeyS'] || k['ArrowDown'] || touch.brake);
  let steer = 0;
  if (k['KeyA'] || k['ArrowLeft']) steer += 1;
  if (k['KeyD'] || k['ArrowRight']) steer -= 1;
  if (touch.active && !touch.gas && !touch.brake) steer = -touch.x;
  const handbrake = k['Space'];
  const wheelSpec = entry.wheelsId ? wheelById[entry.wheelsId] : null;
  const gripMul = (wheelSpec ? wheelSpec.grip : 1) * spec.grip;
  const topSpeedU = spec.top * 0.92 * (wheelSpec ? wheelSpec.speed : 1) * (entry.damage > 60 ? 0.55 : entry.damage > 30 ? 0.78 : 1);
  const pos = v.built.group.position;
  const offroad = roadDist(pos.x, pos.z) > 10;
  const maxF = topSpeedU * (offroad ? 0.42 : 1) * (accHas(entry, 'ac_winch') && offroad ? 1.35 : 1);
  const hasFuel = entry.fuel > 0.2;
  // продольная динамика
  if (hasFuel && throttle) v.speed += spec.accel * 10 * gripMul * dt * clamp(1 - v.speed / (maxF * 1.15), 0.15, 1);
  if (brakeKey) {
    if (v.speed > 0.5) v.speed -= 34 * dt;
    else if (hasFuel) v.speed -= spec.accel * 6 * dt; // задний ход
  }
  if (handbrake) v.speed -= Math.sign(v.speed) * 26 * dt;
  if (!throttle && !brakeKey) v.speed -= Math.sign(v.speed) * (offroad ? 6 : 2.2) * dt; // накат/сопротивление
  if (offroad && Math.abs(v.speed) > 2) { v.speed -= Math.sign(v.speed) * 4 * dt; if (rng.next() < 0.35) spawnDust(pos.x - Math.sin(v.heading) * spec.len / 2, 0.6, pos.z - Math.cos(v.heading) * spec.len / 2, 2); }
  v.speed = clamp(v.speed, -topSpeedU * 0.32, maxF);
  if (hasFuel && throttle) v.speed = Math.min(v.speed, maxF);
  // руление
  const steerRate = clamp(Math.abs(v.speed) / 14, 0, 1) * (offroad ? 0.75 : 1);
  v.heading += steer * 1.45 * steerRate * dt * Math.sign(v.speed || 1) * (Math.abs(v.speed) > 0.4 ? 1 : 0);
  v.steerVis = lerp(v.steerVis, steer, clamp(dt * 8, 0, 1));
  // движение
  const prevX = pos.x, prevZ = pos.z;
  pos.x += Math.sin(v.heading) * v.speed * dt;
  pos.z += Math.cos(v.heading) * v.speed * dt;
  pos.x = clamp(pos.x, -MAP + 10, MAP + 240); pos.z = clamp(pos.z, -MAP + 10, MAP + 240);
  pos.y = 0.3;
  const velVec = new THREE.Vector3((pos.x - prevX) / Math.max(dt, 0.001), 0, (pos.z - prevZ) / Math.max(dt, 0.001));
  v.built.group.rotation.y = v.heading;
  // лёгкая качка подвески на бездорожье
  if (offroad && Math.abs(v.speed) > 3) { v.built.group.rotation.z = Math.sin(t * 13) * 0.012; v.built.group.position.y = 0.3 + Math.abs(Math.sin(t * 9)) * 0.05; }
  else { v.built.group.rotation.z = 0; v.built.group.position.y = 0.3; }
  // колёса
  v.built.wheels.forEach((w) => { w.rotation.x += (v.speed * dt) / v.built.wheelR; });
  v.built.steerPivots.forEach((p) => { p.rotation.y = v.steerVis * 0.42; });
  // столкновения
  pos.userObj = v.built.group;
  const impact = collide(pos, Math.max(spec.len, spec.wid) * 0.36, velVec);
  if (impact > 4 && Math.abs(v.speed) > 3) {
    const armor = accHas(entry, 'ac_bullbar') ? 0.7 : 1;
    const dmg = clamp((impact - 3) * 0.22, 0, 16) * armor;
    if (dmg > 0.4) {
      entry.damage = clamp(entry.damage + dmg, 0, 100);
      v.speed *= 0.35; shake = clamp(dmg * 0.05, 0.1, 0.8);
      SFX.thud(clamp(dmg / 30, 0.1, 0.5));
      if (dmg > 3) toast('Удар! Повреждения: ' + Math.round(entry.damage) + '%. Заедьте на СТО.', 'bad');
      refreshHUDdash();
    }
  }
  // прицеп
  updateTrailer(v, dt);
  // топливо
  if (hasFuel && Math.abs(v.speed) > 0.3) {
    const movedKm = Math.abs(v.speed) * dt / 5;
    entry.fuel = Math.max(0, entry.fuel - (spec.cons / 100) * movedKm * (throttle ? 1.25 : 0.85));
    if (entry.fuel <= 0.01 && towOfferedFor !== spec.id) {
      towOfferedFor = spec.id;
      toast('Бак пуст! Вызовите эвакуатор кнопкой ниже или откатитесь к АЗС.', 'bad');
      showTowButton(true);
    }
  }
  // звук двигателя и спидометр
  const rpm = clamp(Math.abs(v.speed) / Math.max(20, topSpeedU) * 0.75 + throttle * 0.25, 0.08, 1);
  SFX.engineSet(rpm, throttle);
  $('#dash-kmh').textContent = Math.round(Math.abs(v.speed) / 0.92);
  $('#dash-gear').textContent = v.speed < -0.5 ? 'R' : v.speed > 0.5 ? 'D' : 'P';
  refreshHUDdash();

  // камера
  player.pos.copy(pos);
  updateChaseCamera(pos, clamp(camDist + Math.abs(v.speed) * 0.02, 8, 15), 2.6, dt);
  updateDrivingHints(dt);
}
function accHas(entry, id) { return entry.accessories && entry.accessories.includes(id); }
function refreshHUDdash() {
  const v = player.driving; if (!v) return;
  const e = v.entry;
  $('#dash-fuel-num').textContent = Math.round(e.fuel) + ' л';
  $('#dash-fuel-fill').style.width = clamp(e.fuel / v.spec.tank * 100, 0, 100) + '%';
  $('#dash-fuel-fill').style.background = e.fuel < v.spec.tank * 0.18 ? '#d8432b' : '#f2b544';
  $('#dash-dmg-num').textContent = Math.round(100 - e.damage) + '%';
  $('#dash-dmg-fill').style.width = clamp(100 - e.damage, 0, 100) + '%';
}
function showTowButton(on) {
  let b = $('#btn-tow');
  if (!b) {
    b = document.createElement('button'); b.id = 'btn-tow'; b.className = 'abtn accent'; b.style.cssText = 'position:fixed;left:14px;bottom:76px;z-index:30';
    b.textContent = '🚨 Эвакуатор −3 000 ₽';
    b.addEventListener('click', () => {
      const v = player.driving; if (!v) return;
      if (S.money < 3000) { toast('Не хватает денег на эвакуатор.', 'bad'); return; }
      S.money -= 3000;
      const gs = nearestZone(v.built.group.position.x, v.built.group.position.z, 'gas') || zones.find((z) => z.type === 'gas');
      const target = gs || zones[0];
      v.built.group.position.set(target.x + 14, 0.3, target.z + 6);
      v.speed = 0; towOfferedFor = null; showTowButton(false);
      toast('Эвакуатор привёз машину на АЗС.', 'info'); SFX.cash(); refreshHUD();
    });
    document.body.appendChild(b);
  }
  b.classList.toggle('hidden', !on);
}

/* Подсказки и удержание E */
function setHint(html, progress01) {
  const h = $('#hint');
  if (!html) { h.classList.add('hidden'); return; }
  h.classList.remove('hidden');
  h.innerHTML = html + (progress01 !== undefined ? '<span class="prog"><i style="width:' + Math.round(progress01 * 100) + '%"></i></span>' : '');
}
function updateFootHints(dt) {
  const near = nearestOwned(player.pos.x, player.pos.z, 7);
  const home = cityById['volzhsk'];
  if (near) { setHint('<b>E</b> — сесть за руль: ' + near.spec.name + (near.entry.fuel < 5 ? ' · ⚠️ мало топлива' : '')); return; }
  if (Math.hypot(player.pos.x - (home.x - 78), player.pos.z - (home.z + 86)) < 26) { setHint('<b>E</b> — открыть панель офиса компании'); return; }
  const wz = nearestZone(player.pos.x, player.pos.z, 'pickup');
  if (wz && activeOrder && activeOrder.state === 'pickup') { setHint('Сядьте за руль нужной машины и заезжайте на склад: <b>E</b> — погрузка.'); return; }
  if (wz) { setHint('<b>E</b> — доска заказов на складе'); return; }
  setHint(null);
}
function updateDrivingHints(dt) {
  const v = player.driving; if (!v) return;
  const pos = v.built.group.position;
  const speedAbs = Math.abs(v.speed);
  // приоритет: заказ → АЗС → СТО
  if (activeOrder && activeOrder.vehSpecId === v.spec.id) {
    const targetCity = cityById[activeOrder.state === 'pickup' ? activeOrder.from : activeOrder.to];
    const wp = warehouseByCity[targetCity.id];
    const zonePos = zoneInFrontOfWarehouse(targetCity);
    const dZone = Math.hypot(pos.x - zonePos.x, pos.z - zonePos.z);
    if (dZone < 11) {
      if (speedAbs > 1.5) { setHint('Остановитесь на складе (' + targetCity.name + ')'); holdProgress = 0; return; }
      if (activeOrder.state === 'pickup') {
        if (interactHeld) {
          holdProgress += dt / T.tuning.loadTimeSec;
          setHint('Погрузка: ' + cargoById[activeOrder.cargoId].name + '…', clamp(holdProgress, 0, 1));
          if (holdProgress >= 1) {
            holdProgress = 0;
            attachCargoToVehicle(v, cargoById[activeOrder.cargoId]);
            activeOrder.state = 'deliver';
            SFX.beep(); updateTracker();
            toast('Груз закреплён. Курс — ' + cityById[activeOrder.to].name + ' (' + fmtKm(Math.hypot(pos.x - warehouseByCity[activeOrder.to].x, pos.z - warehouseByCity[activeOrder.to].z)) + ').', 'info');
          }
        } else { setHint('Удерживайте <b>E</b> — погрузка'); holdProgress = 0; }
        return;
      } else {
        if (interactHeld) {
          holdProgress += dt / T.tuning.loadTimeSec;
          setHint('Разгрузка…', clamp(holdProgress, 0, 1));
          if (holdProgress >= 1) { holdProgress = 0; completeOrder(); }
        } else setHint('Удерживайте <b>E</b> — разгрузка и получение оплаты');
        return;
      }
    }
  }
  const gz = nearestZone(pos.x, pos.z, 'gas');
  if (gz && speedAbs < 1.5) {
    if (v.entry.fuel >= v.spec.tank - 0.5) { setHint('Бак полон.'); return; }
    if (interactHeld) {
      const add = Math.min(45 * dt, v.spec.tank - v.entry.fuel);
      const cost = add * T.tuning.fuelPricePerLitre;
      if (S.money >= cost && add > 0) { S.money -= cost; v.entry.fuel += add; refreshHUD(); refreshHUDdash(); setHint('Заправка… ' + Math.round(v.entry.fuel) + ' л'); }
      else setHint('Не хватает денег на топливо!', 0);
    } else setHint('Удерживайте <b>E</b> — заправка (' + T.tuning.fuelPricePerLitre + ' ₽/л)');
    return;
  }
  const rz = nearestZone(pos.x, pos.z, 'repair');
  if (rz && speedAbs < 1.5) {
    if (v.entry.damage < 0.5) { setHint('Машина в порядке.'); return; }
    if (interactHeld) {
      const fix = Math.min(26 * dt, v.entry.damage);
      const cost = fix * T.tuning.repairPerDamage * (S.office >= 3 ? 0.7 : 1);
      if (S.money >= cost) { S.money -= cost; v.entry.damage -= fix; refreshHUD(); refreshHUDdash(); setHint('Ремонт… осталось ' + Math.round(v.entry.damage) + '%', 1 - v.entry.damage / 100); }
      else setHint('Не хватает денег на ремонт!', 0);
    } else setHint('Удерживайте <b>E</b> — ремонт (' + T.tuning.repairPerDamage + ' ₽/%' + (S.office >= 3 ? ', −30% своим СТО' : '') + ')');
    return;
  }
  if (speedAbs < 1) setHint('Пробел — ручник · H — сигнал · L — фары · C — орбита · <b>E</b> — выйти из машины');
  else setHint(null);
}

/* ---------------- Трекер заказа и HUD ---------------- */
function updateTracker() {
  const box = $('#order-tracker');
  if (!activeOrder) { box.classList.add('hidden'); return; }
  box.classList.remove('hidden');
  const o = activeOrder, cargo = cargoById[o.cargoId];
  const targetCity = cityById[o.state === 'pickup' ? o.from : o.to];
  const fromPos = player.driving ? player.driving.built.group.position : player.pos;
  const wp = warehouseByCity[targetCity.id];
  const zonePos = zoneInFrontOfWarehouse(targetCity);
  const d = Math.hypot(fromPos.x - zonePos.x, fromPos.z - zonePos.z);
  $('#ot-title').textContent = (o.state === 'pickup' ? '📦 Погрузка' : '🚚 Доставка') + ' · ' + cargo.name;
  const mm = Math.floor(Math.max(0, o.timeLeft) / 60), ss = Math.floor(Math.max(0, o.timeLeft) % 60);
  $('#ot-line').textContent = (o.state === 'pickup' ? 'Склад: ' : 'Куда: ') + targetCity.name + ' · ' + fmtKm(d) + ' · осталось ' + mm + ':' + String(ss).padStart(2, '0') + ' · ' + fmt$(o.pay);
  $('#ot-bar-fill').style.width = clamp(100 * o.timeLeft / Math.max(1, o.deadlineSec), 0, 100) + '%';
  $('#ot-bar-fill').style.background = o.timeLeft < 45 ? '#d8432b' : '';
}
function refreshHUD() {
  $('#hud-money').textContent = fmt$(S.money);
  $('#hud-rep').textContent = S.rep;
  $('#hud-level').textContent = levelOf();
}
function toast(html, kind) {
  const d = document.createElement('div');
  d.className = 'toast ' + (kind || '');
  d.innerHTML = html;
  $('#toasts').appendChild(d);
  setTimeout(() => { d.style.opacity = '0'; d.style.transition = 'opacity .4s'; setTimeout(() => d.remove(), 420); }, 5200);
  while ($('#toasts').children.length > 5) $('#toasts').firstChild.remove();
}

/* ---------------- Мини-карта ---------------- */
function drawMinimap() {
  const c = $('#minimap'), g = c.getContext('2d');
  const W = c.width, H = c.height;
  const SX = (u) => (u + 1600) / 3200 * W, SZ = (u) => (u + 1600) / 3200 * H;
  g.fillStyle = '#2c4226'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#33506b'; g.fillRect(SX(1160), 0, W - SX(1160), H); // река
  g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 2;
  for (const [a, b] of T.roads) { const A = cityById[a], B = cityById[b]; g.beginPath(); g.moveTo(SX(A.x), SZ(A.z)); g.lineTo(SX(B.x), SZ(B.z)); g.stroke(); }
  g.fillStyle = '#a9adb2'; g.fillRect(SX(DEPOT.x - 380), SZ(DEPOT.z - 230), SX(DEPOT.x + 380) - SX(DEPOT.x - 380), SZ(DEPOT.z + 230) - SZ(DEPOT.z - 230));
  for (const city of T.cities) {
    g.fillStyle = '#' + city.color.toString(16).padStart(6, '0');
    g.beginPath(); g.arc(SX(city.x), SZ(city.z), city.home ? 6 : 4.5, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.font = 'bold 9px Arial'; g.textAlign = 'center';
    g.fillText(city.name.split(' ')[0].slice(0, 4), SX(city.x), SZ(city.z) - 8);
  }
  const focus = player.driving ? player.driving.built.group.position : player.pos;
  const near = nearestCity(focus.x, focus.z);
  $('#mm-coords').textContent = near.name + (Math.hypot(focus.x - near.x, focus.z - near.z) > 160 ? ' · в пути' : '');
  if (activeOrder) {
    const tc = cityById[activeOrder.state === 'pickup' ? activeOrder.from : activeOrder.to];
    const pul = 3 + Math.sin(perfNow() * 5) * 1.5;
    g.strokeStyle = '#57d977'; g.lineWidth = 2; g.beginPath(); g.arc(SX(tc.x), SZ(tc.z), pul + 4, 0, 7); g.stroke();
  }
  const hd = player.driving ? player.driving.heading : player.heading;
  g.save(); g.translate(SX(focus.x), SZ(focus.z)); g.rotate(Math.PI - hd);
  g.fillStyle = '#ffd98a'; g.beginPath(); g.moveTo(0, -6); g.lineTo(4, 5); g.lineTo(-4, 5); g.closePath(); g.fill(); g.restore();
}

/* ---------------- Панели интерфейса ---------------- */
let currentPanel = null, salonTab = 'truck', salonSearch = '';
let tuningSel = null; // specId для тюнинга
function closePanel() { currentPanel = null; $('#panel').classList.add('hidden'); }
function openPanel(name) {
  SFX.click();
  currentPanel = name;
  $('#panel').classList.remove('hidden');
  const title = $('#panel-title'), body = $('#panel-body'), tools = $('#panel-tools');
  tools.innerHTML = '';
  $$('.abtn[data-panel]').forEach((b) => b.classList.toggle('on', b.dataset.panel === name));
  if (name === 'orders') { title.textContent = '📋 Заказы между городами'; renderOrders(body, tools); }
  else if (name === 'salon') { title.textContent = '🚗 Салон техники — 112 машин'; renderSalon(body, tools); }
  else if (name === 'garage') { title.textContent = '🔧 Гараж и прицепы'; renderGarage(body, tools); }
  else if (name === 'tuning') { title.textContent = '🛞 Тюнинг и СТО'; renderTuning(body, tools); }
  else if (name === 'office') { title.textContent = '🏢 Офис компании'; renderOffice(body, tools); }
  else if (name === 'help') { title.textContent = '❔ Как играть и как собрать в Roblox Studio'; renderHelp(body, tools); }
}
function $$(s) { return Array.from(document.querySelectorAll(s)); }
$('#panel-close').addEventListener('click', () => { closePanel(); $$('.abtn').forEach((b) => b.classList.remove('on')); });
$$('.abtn[data-panel]').forEach((b) => b.addEventListener('click', () => { if (currentPanel === b.dataset.panel) { closePanel(); b.classList.remove('on'); } else openPanel(b.dataset.panel); }));
$('#btn-enter').addEventListener('click', () => {
  if (player.driving) exitVehicle();
  else { const n = nearestOwned(player.pos.x, player.pos.z, 9); if (n) enterVehicle(n); else toast('Подойдите ближе к своей машине в гараже (у офиса в Волжске).', 'bad'); }
});
$('#btn-mode').addEventListener('click', toggleCameraMode);

function vehCard(v, actionsHtml) {
  const owned = ownedEntry(v.id);
  const clsLabel = T.classes[v.cls].label;
  return '<div class="card"><h3><span class="swatch" style="background:' + hex(owned ? owned.paint : v.paint) + '"></span>' + v.name +
    (owned ? ' <span class="tag">ваша</span>' : '') + '</h3>' +
    '<div class="sub">' + clsLabel + ' · ' + v.id + '</div>' +
    '<div class="specs"><span>Цена <b>' + fmt$(v.price) + '</b></span><span>Груз <b>' + v.capacity + ' т</b></span><span>Бак <b>' + v.tank + ' л</b></span><span>Расход <b>' + v.cons + ' л/100 км</b></span><span>Макс. <b>' + v.top + ' км/ч</b></span><span>Мест <b>' + v.seats + '</b></span>' + (v.trailer ? '<span>Прицеп <b>да</b></span>' : '') + '</div>' +
    '<div class="rowbtns">' + actionsHtml + '</div></div>';
}
function renderOrders(body, tools) {
  if (!boardOrders.length) genBoardOrders();
  const here = nearestCity(player.driving ? player.driving.built.group.position.x : player.pos.x, player.driving ? player.driving.built.group.position.z : player.pos.z);
  let html = '<p class="mini" style="margin-bottom:10px">Текущий город: <b style="color:#ffd98a">' + here.name + '</b>. Выбранная машина: <b style="color:#ffd98a">' + (specById[S.selectedSpecId] || {}).name + '</b>. Заказы обновляются под её грузоподъёмность и прицеп.</p>';
  if (activeOrder) {
    const o = activeOrder;
    html += '<div class="card" style="border-color:#57d977"><h3>Активный заказ</h3><div class="sub">' + cargoById[o.cargoId].name + ' → ' + cityById[o.to].name + ' · ' + fmt$(o.pay) + '</div><div class="mini">Этап: ' + (o.state === 'pickup' ? 'забрать на складе в ' + cityById[o.from].name : 'отвезти в ' + cityById[o.to].name) + '. Зелёное кольцо на мини-карте.</div></div>';
  }
  for (const o of boardOrders) {
    const cargo = cargoById[o.cargoId];
    const fits = cargoFits(cargo, o.vehSpecId);
    html += '<div class="card"><h3><span class="swatch" style="background:' + hex(cargo.color) + '"></span>' + cargo.name + ' <span class="tag">' + cargo.mass + ' т</span></h3>' +
      '<div class="sub">' + cityById[o.from].name + ' → ' + cityById[o.to].name + ' · ' + o.distKm + ' км</div>' +
      '<div class="specs"><span>Оплата <span class="pay">' + fmt$(o.pay) + '</span></span><span>Время <b>' + Math.floor(o.deadlineSec / 60) + ' мин</b></span></div>' +
      '<div class="' + (fits ? 'fit-ok' : 'fit-bad') + '">' + (fits ? '✓ Подходит выбранной машине' : '✗ Нужна машина/прицеп грузоподъёмнее') + '</div>' +
      '<div class="rowbtns"><button class="btn small" data-act="accept" data-id="' + o.id + '" ' + ((!fits || activeOrder) ? 'disabled' : '') + '>Взять заказ</button></div></div>';
  }
  body.innerHTML = html;
  const rb = document.createElement('button'); rb.className = 'toolbtn'; rb.textContent = '↻ Новые заказы';
  rb.addEventListener('click', () => { genBoardOrders(); renderOrders(body, tools); });
  tools.appendChild(rb);
}
function renderSalon(body, tools) {
  tools.innerHTML = '';
  const tabs = document.createElement('div'); tabs.className = 'tabs';
  Object.values(T.classes).forEach((c) => {
    const b = document.createElement('button'); b.className = 'tab' + (salonTab === c.id ? ' on' : '');
    b.textContent = c.label + ' (' + T.vehicles.filter((v) => v.cls === c.id).length + ')';
    b.addEventListener('click', () => { salonTab = c.id; renderSalon(body, tools); });
    tabs.appendChild(b);
  });
  tools.appendChild(tabs);
  let list = T.vehicles.filter((v) => v.cls === salonTab);
  if (salonSearch) list = list.filter((v) => v.name.toLowerCase().includes(salonSearch.toLowerCase()));
  let html = '<input class="searchbox" id="salon-search" placeholder="Поиск: КАМАЗ, Hilux, ГАЗель…" value="' + salonSearch + '">';
  html += '<p class="mini" style="margin-bottom:10px">Показано: ' + list.length + ' из 28. Все 112 моделей также стоят рядами на выставке (кнопка ниже) и в Roblox-паке моделей.</p>';
  const slotsLeft = officeSpec().slots - S.owned.length;
  for (const v of list) {
    const owned = ownedEntry(v.id);
    const acts = owned
      ? '<button class="btn small ghost" data-act="select-veh" data-id="' + v.id + '">Выбрать</button><button class="btn small" data-act="drive-to" data-id="' + v.id + '">Подогнать ко мне</button>'
      : '<button class="btn small" data-act="buy-veh" data-id="' + v.id + '" ' + ((S.money < v.price || slotsLeft <= 0) ? 'disabled' : '') + '>Купить · ' + fmt$(v.price) + '</button>' + (slotsLeft <= 0 ? '<span class="fit-bad">Гараж полон — улучшайте офис</span>' : S.money < v.price ? '<span class="fit-bad">Не хватает денег</span>' : '');
    html += vehCard(v, acts);
  }
  body.innerHTML = html;
  const inp = $('#salon-search');
  inp.addEventListener('input', () => { salonSearch = inp.value; renderSalon(body, tools); const n = $('#salon-search'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); });
  const gb = document.createElement('button'); gb.className = 'toolbtn'; gb.textContent = '🏟 Выставка техники';
  gb.addEventListener('click', () => { closePanel(); flyToDepot(); });
  tools.appendChild(gb);
}
function renderGarage(body, tools) {
  let html = '<p class="mini" style="margin-bottom:10px">Машин: <b style="color:#ffd98a">' + S.owned.length + '</b> из ' + officeSpec().slots + ' мест. Выбранная машина используется для заказов.</p>';
  for (const e of S.owned) {
    const v = specById[e.specId];
    const sel = S.selectedSpecId === e.specId;
    html += '<div class="card" style="' + (sel ? 'border-color:#f2b544' : '') + '"><h3><span class="swatch" style="background:' + hex(e.paint) + '"></span>' + v.name + (sel ? ' <span class="tag">выбрана</span>' : '') + '</h3>' +
      '<div class="specs"><span>Топливо <b>' + Math.round(e.fuel) + '/' + v.tank + ' л</b></span><span>Состояние <b>' + Math.round(100 - e.damage) + '%</b></span><span>Груз <b>' + vehicleCapacity(v.id).toFixed(1) + ' т</b></span>' + (e.trailerId ? '<span>Прицеп <b>' + trailerById[e.trailerId].name + '</b></span>' : '') + '</div>' +
      '<div class="rowbtns">' +
      (sel ? '' : '<button class="btn small" data-act="select-veh" data-id="' + v.id + '">Выбрать</button>') +
      '<button class="btn small ghost" data-act="drive-to" data-id="' + v.id + '">Подогнать ко мне</button>' +
      '<button class="btn small ghost" data-act="sell-veh" data-id="' + v.id + '" ' + (S.owned.length <= 1 ? 'disabled' : '') + '>Продать за ' + fmt$(Math.round(v.price * 0.6)) + '</button></div></div>';
  }
  html += '<h3 style="margin:16px 0 8px">Прицепы (' + S.trailersOwned.length + ')</h3>';
  if (!S.trailersOwned.length) html += '<p class="mini">Пока нет прицепов — купите в разделе «Тюнинг» или на выставке.</p>';
  else for (const tid of S.trailersOwned) {
    const tr = trailerById[tid];
    html += '<div class="card"><h3>' + tr.name + '</h3><div class="sub">Грузоподъёмность ' + tr.cap + ' т · ' + fmt$(tr.price) + '</div><div class="mini">Грузы: ' + tr.kinds.map((k) => (T.cargo.find((c) => c.kind === k) || {}).name || k).filter((v, i, a) => a.indexOf(v) === i).join(', ') + '</div></div>';
  }
  body.innerHTML = html;
}
function renderTuning(body, tools) {
  if (!tuningSel || !ownedEntry(tuningSel)) tuningSel = S.selectedSpecId;
  const e = ownedEntry(tuningSel); const spec = specById[tuningSel];
  let html = '<p class="mini" style="margin-bottom:8px">Машина: <b style="color:#ffd98a">' + spec.name + '</b></p>';
  html += '<div class="card"><h3>🎨 Цвет кузова</h3><div class="paints">';
  [0xb33a2b, 0x2b5fb3, 0xe8e8e6, 0x22252a, 0x3f7a3a, 0xe0a41c, 0x707880, 0x7a3a6b, 0x1f7a7a, 0xc0c4c8, 0xd8432b, 0x27435e].forEach((p) => {
    html += '<div class="paint' + (e.paint === p ? ' on' : '') + '" data-act="paint" data-id="' + p + '" style="background:' + hex(p) + '" title="Перекрасить"></div>';
  });
  html += '</div><div class="mini">Перекраска 5 000 ₽. Наклейки-аксессуар добавят фирменную полосу.</div></div>';

  html += '<h3 style="margin:14px 0 8px">🛞 Колёса — 12 моделей</h3>';
  for (const w of T.wheels) {
    const eq = e.wheelsId === w.id;
    const ownedW = S.owned.some((o) => o.wheelsId === w.id) || (S._wheelsOwned || []).includes(w.id);
    html += '<div class="card"><h3><span class="swatch" style="background:' + hex(w.color) + '"></span>' + w.name + (eq ? ' <span class="tag">установлены</span>' : '') + '</h3>' +
      '<div class="specs"><span>Размер <b>R' + w.size + '</b></span><span>Сцепление <b>×' + w.grip + '</b></span><span>Скорость <b>×' + w.speed + '</b></span></div>' +
      '<div class="rowbtns">' + (eq ? '<button class="btn small ghost" disabled>Стоит</button>' : ownedW ? '<button class="btn small" data-act="equip-wheel" data-id="' + w.id + '">Установить</button>' : '<button class="btn small" data-act="buy-wheel" data-id="' + w.id + '" ' + (S.money < w.price ? 'disabled' : '') + '>Купить · ' + fmt$(w.price) + '</button>') + '</div></div>';
  }

  html += '<h3 style="margin:14px 0 8px">🧰 Аксессуары — 16 шт.</h3>';
  for (const a of T.accessories) {
    const has = e.accessories.includes(a.id);
    const applicable = spec.trailer || a.stat !== 'trailer';
    html += '<div class="card"><h3>' + a.name + (has ? ' <span class="tag">есть</span>' : '') + '</h3><div class="sub">' + a.effect + '</div>' +
      '<div class="rowbtns">' + (has ? '<button class="btn small ghost" data-act="toggle-acc" data-id="' + a.id + '">Снять</button>' :
        '<button class="btn small" data-act="buy-acc" data-id="' + a.id + '" ' + ((S.money < a.price || !applicable) ? 'disabled' : '') + '>Купить · ' + fmt$(a.price) + '</button>') + '</div></div>';
  }

  html += '<h3 style="margin:14px 0 8px">🚛 Прицепы — 12 моделей</h3>';
  for (const tr of T.trailers) {
    const ownedT = S.trailersOwned.includes(tr.id);
    const eq = e.trailerId === tr.id;
    const canTow = spec.trailer;
    html += '<div class="card"><h3>' + tr.name + (ownedT ? ' <span class="tag">куплен</span>' : '') + (eq ? ' <span class="tag">прицеплен</span>' : '') + '</h3>' +
      '<div class="specs"><span>Груз <b>' + tr.cap + ' т</b></span><span>Длина <b>' + tr.len + ' м</b></span></div>' +
      '<div class="rowbtns">' +
      (!canTow ? '<span class="fit-bad">Этой машине нужен фаркоп у тягача</span>' :
        eq ? '<button class="btn small ghost" data-act="unequip-trailer">Отцепить</button>' :
        ownedT ? '<button class="btn small" data-act="equip-trailer" data-id="' + tr.id + '">Прицепить</button>' :
        '<button class="btn small" data-act="buy-trailer" data-id="' + tr.id + '" ' + (S.money < tr.price ? 'disabled' : '') + '>Купить · ' + fmt$(tr.price) + '</button>') +
      '</div></div>';
  }
  body.innerHTML = html;
}
function renderOffice(body, tools) {
  const cur = officeSpec(), next = T.office[S.office + 1];
  let html = '<div class="card"><div class="lvlup"><div><h3>' + cur.name + '</h3><div class="sub">Уровень ' + cur.level + ' из 5 · гараж на ' + cur.slots + ' машин</div></div><span class="pay">+' + Math.round(cur.payBonus * 100) + '% к заказам</span></div>' +
    '<div class="mini" style="margin-top:6px">' + cur.desc + '</div>' +
    '<div class="bar"><i style="width:' + ((S.office) / 5 * 100) + '%"></i></div></div>';
  if (next) {
    html += '<div class="card"><h3>Следующий уровень: ' + next.name + '</h3><div class="sub">' + next.desc + '</div>' +
      '<div class="specs"><span>Цена <b>' + fmt$(next.cost) + '</b></span><span>Гараж <b>' + next.slots + ' машин</b></span><span>Бонус <b>+' + Math.round(next.payBonus * 100) + '%</b></span><span>Дальность заказов <b>' + (next.maxKm > 9000 ? 'вся карта' : next.maxKm + ' км') + '</b></span></div>' +
      '<div class="rowbtns"><button class="btn" data-act="office-up" ' + (S.money < next.cost ? 'disabled' : '') + '>Улучшить офис · ' + fmt$(next.cost) + '</button></div></div>';
  } else html += '<div class="card"><h3>🏆 Штаб-квартира построена!</h3><div class="sub">Вся карта и самые дорогие контракты — ваши.</div></div>';
  html += '<div class="card"><h3>Статистика компании</h3><div class="specs"><span>Доставлено грузов <b>' + S.delivered + '</b></span><span>Репутация <b>' + S.rep + '</b></span><span>Уровень <b>' + levelOf() + '</b></span><span>Машин <b>' + S.owned.length + '</b></span><span>Прицепов <b>' + S.trailersOwned.length + '</b></span></div><div class="mini">Модель офиса в городе уже перестроена под текущий уровень — посмотрите у офиса в Волжске.</div></div>';
  html += '<div class="card"><h3>Все уровни офиса</h3>' + T.office.map((o) => '<div class="mini" style="margin:3px 0">' + (o.level === S.office ? '▶ ' : '· ') + '<b style="color:#ffd98a">' + o.name + '</b> — гараж ' + o.slots + ', бонус +' + Math.round(o.payBonus * 100) + '%' + (o.cost ? ' · ' + fmt$(o.cost) : ' · ваш старт') + '</div>').join('') + '</div>';
  body.innerHTML = html;
}
function renderHelp(body, tools) {
  body.innerHTML =
    '<div class="card"><h3>🎮 Как играть</h3><div class="helpgrid">' +
    '<b>W A S D</b><span>идти / ехать (в машине — газ, руль, тормоз)</span>' +
    '<b>Мышь</b><span>камера за персонажем; колесо — зум камеры</span>' +
    '<b>E</b><span>сесть/выйти · удерживать: погрузка, разгрузка, заправка, ремонт</span>' +
    '<b>Shift</b><span>бег · <b>Пробел</b> прыжок / ручник</span>' +
    '<b>C</b><span>камера: персонаж ↔ свободная орбита по всей карте</span>' +
    '<b>H / L</b><span>сигнал / фары</span></div>' +
    '<p class="mini">Цель тайкуна: берите заказы на складах городов, возите грузы между Волжском, Каменском, Заводском, Лесогорском, Речным Портом и Аэропортом, заправляйтесь на АЗС, чинитесь на СТО, покупайте технику и прокачивайте офис до штаб-квартиры.</p></div>' +
    '<div class="card"><h3>🗺 Что на карте</h3><p class="mini">6 городов и дороги между ними · выставка всей техники (112 машин, 48 граждан R15, грузы, прицепы, колёса) — отдельным комплексом на юго-западе карты, кнопка «🏟 Выставка техники» в салоне · граждане ходят по городам · трафик ездит по трассам · боты-водители с никами — это «другие игроки».</p>' +
    '<div class="rowbtns"><button class="btn small" data-act="goto-showroom">Лететь на выставку</button><button class="btn small ghost" data-act="goto-office">К офису</button><button class="btn small ghost" data-act="goto-home">Волжск</button></div></div>' +
    '<div class="card"><h3>👥 Мультиплеер</h3><p class="mini">Откройте эту игру в двух вкладках/окнах браузера — персонажи и машины появятся друг у друга (BroadcastChannel). В Roblox версии — настоящие серверы до 12 игроков: <code>roblox/BUILD_IN_STUDIO.lua</code> или проект Rojo.</p></div>' +
    '<div class="card"><h3>🏗 Собрать в Roblox Studio</h3><p class="mini">1) Откройте Roblox Studio → вкладка View → Command Bar.<br>2) Вставьте содержимое <code>roblox/BUILD_IN_STUDIO.lua</code> и нажмите Enter — скрипт сам построит карту, города, дороги, выставку из 112 машин, 48 граждан R15, грузы и прицепы.<br>3) Или перетащите <code>roblox/models/TransportTycoonPack.rbxmx</code> в Explorer — пак моделей.<br>4) Или откройте проект Rojo: <code>roblox/default.project.json</code>. Подробности — <code>roblox/README_ROBLOX.md</code>.</p></div>' +
    '<div class="card"><h3>💾 Прогресс</h3><p class="mini">Деньги, машины, тюнинг и офис сохраняются в этом браузере автоматически. Кнопка ниже сбрасывает сейв.</p><div class="rowbtns"><button class="btn small ghost" data-act="reset-save">Сбросить прогресс</button></div></div>';
}

/* Действия панелей (делегирование) */
$('#panel-body').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-act]'); if (!btn || btn.disabled) return;
  const act = btn.dataset.act, id = btn.dataset.id;
  SFX.click();
  if (act === 'accept') { const o = boardOrders.find((x) => x.id === id); if (o) { acceptOrder(o); closePanel(); } }
  else if (act === 'buy-veh') {
    const spec = specById[id]; if (!spec) return;
    if (S.money < spec.price) { toast('Не хватает денег.', 'bad'); SFX.error(); return; }
    if (S.owned.length >= officeSpec().slots) { toast('Гараж полон. Улучшите офис.', 'bad'); SFX.error(); return; }
    S.money -= spec.price;
    const entry = { specId: id, fuel: spec.tank * 0.6, damage: 0, paint: spec.paint, wheelsId: null, accessories: [], trailerId: null };
    S.owned.push(entry);
    spawnOwnedVehicle(entry);
    S.selectedSpecId = id;
    SFX.cash(); toast('Куплена: <b>' + spec.name + '</b>. Стоит в гараже у офиса.', 'good');
    save(); refreshHUD(); openPanel('salon'); openPanelKeepTab();
  }
  else if (act === 'select-veh') {
    S.selectedSpecId = id; tuningSel = id; save();
    toast('Выбрана машина: <b>' + specById[id].name + '</b> для заказов.', 'info');
    if (currentPanel === 'salon') renderSalon($('#panel-body'), $('#panel-tools'));
    if (currentPanel === 'garage') renderGarage($('#panel-body'), $('#panel-tools'));
    if (currentPanel === 'tuning') renderTuning($('#panel-body'), $('#panel-tools'));
  }
  else if (act === 'drive-to') {
    const o = ownedWorld.get(id); if (!o) return;
    if (player.driving === o) { toast('Вы уже за рулём этой машины.', 'info'); return; }
    const fwd = new THREE.Vector3(Math.sin(player.heading), 0, Math.cos(player.heading));
    o.built.group.position.copy(player.pos).addScaledVector(fwd, 9);
    o.built.group.position.y = 0.3; o.heading = player.heading; o.built.group.rotation.y = o.heading;
    if (o.trailer) updateTrailer(o, 0.001);
    if (o.collider) { o.collider.x = o.built.group.position.x; o.collider.z = o.built.group.position.z; }
    toast('Машина подогнана. Подойдите и нажмите E.', 'info');
    closePanel();
  }
  else if (act === 'sell-veh') {
    const idx = S.owned.findIndex((o) => o.specId === id); if (idx < 0) return;
    const spec = specById[id];
    const w = ownedWorld.get(id);
    if (w) { if (player.driving === w) { toast('Сначала выйдите из машины.', 'bad'); return; } scene.remove(w.built.group); if (w.trailer) scene.remove(w.trailer.built.group); ownedWorld.delete(id); dynRemoveFor(w.built.group); }
    S.owned.splice(idx, 1);
    if (S.selectedSpecId === id) S.selectedSpecId = S.owned[0].specId;
    S.money += Math.round(spec.price * 0.6); SFX.cash();
    toast('Продана за ' + fmt$(Math.round(spec.price * 0.6)) + '.', 'info');
    save(); refreshHUD(); openPanel('garage');
  }
  else if (act === 'paint') {
    const e = ownedEntry(tuningSel); if (!e) return;
    const p = parseInt(id, 10);
    if (S.money < 5000) { toast('Перекраска стоит 5 000 ₽.', 'bad'); SFX.error(); return; }
    S.money -= 5000; e.paint = p; save(); refreshHUD();
    const o = ownedWorld.get(tuningSel); if (o) refreshOwnedMesh(o);
    SFX.cash(); renderTuning($('#panel-body'), $('#panel-tools'));
  }
  else if (act === 'buy-wheel') {
    const w = wheelById[id]; const e = ownedEntry(tuningSel); if (!w || !e) return;
    if (S.money < w.price) { toast('Не хватает денег.', 'bad'); return; }
    S.money -= w.price; if (!S._wheelsOwned) S._wheelsOwned = []; S._wheelsOwned.push(id);
    e.wheelsId = id; save(); refreshHUD();
    const o = ownedWorld.get(tuningSel); if (o) refreshOwnedMesh(o);
    toast('Установлены колёса: <b>' + w.name + '</b>.', 'good'); SFX.cash();
    renderTuning($('#panel-body'), $('#panel-tools'));
  }
  else if (act === 'equip-wheel') {
    const e = ownedEntry(tuningSel); if (!e) return;
    e.wheelsId = id; save();
    const o = ownedWorld.get(tuningSel); if (o) refreshOwnedMesh(o);
    renderTuning($('#panel-body'), $('#panel-tools'));
  }
  else if (act === 'buy-acc') {
    const a = accById[id]; const e = ownedEntry(tuningSel); if (!a || !e) return;
    if (S.money < a.price) { toast('Не хватает денег.', 'bad'); return; }
    S.money -= a.price; e.accessories.push(id); save(); refreshHUD();
    const o = ownedWorld.get(tuningSel); if (o) refreshOwnedMesh(o);
    toast('Установлено: <b>' + a.name + '</b>.', 'good'); SFX.cash();
    renderTuning($('#panel-body'), $('#panel-tools'));
  }
  else if (act === 'toggle-acc') {
    const e = ownedEntry(tuningSel); if (!e) return;
    e.accessories = e.accessories.filter((x) => x !== id); save();
    const o = ownedWorld.get(tuningSel); if (o) refreshOwnedMesh(o);
    renderTuning($('#panel-body'), $('#panel-tools'));
  }
  else if (act === 'buy-trailer') {
    const tr = trailerById[id]; if (!tr) return;
    if (S.money < tr.price) { toast('Не хватает денег.', 'bad'); return; }
    S.money -= tr.price; S.trailersOwned.push(id);
    const e = ownedEntry(tuningSel);
    if (e) e.trailerId = id;
    save(); refreshHUD();
    const o = ownedWorld.get(tuningSel); if (o) attachTrailerWorld(o, id);
    toast('Прицеп куплен и прицеплен: <b>' + tr.name + '</b>.', 'good'); SFX.cash();
    renderTuning($('#panel-body'), $('#panel-tools'));
  }
  else if (act === 'equip-trailer') {
    const e = ownedEntry(tuningSel); if (!e) return;
    e.trailerId = id; save();
    const o = ownedWorld.get(tuningSel); if (o) attachTrailerWorld(o, id);
    renderTuning($('#panel-body'), $('#panel-tools'));
  }
  else if (act === 'unequip-trailer') {
    const e = ownedEntry(tuningSel); const o = ownedWorld.get(tuningSel);
    if (e) e.trailerId = null; save();
    if (o && o.trailer) { scene.remove(o.trailer.built.group); o.trailer = null; }
    renderTuning($('#panel-body'), $('#panel-tools'));
  }
  else if (act === 'office-up') {
    const next = T.office[S.office + 1]; if (!next) return;
    if (S.money < next.cost) { toast('Не хватает денег.', 'bad'); return; }
    S.money -= next.cost; S.office++;
    buildOfficeMesh(S.office);
    SFX.cash(); setTimeout(() => SFX.success(), 200);
    toast('Офис улучшен до «' + next.name + '»! Гараж: ' + next.slots + ' машин.', 'good');
    save(); refreshHUD(); renderOffice($('#panel-body'), $('#panel-tools'));
  }
  else if (act === 'goto-showroom') { closePanel(); flyToDepot(); }
  else if (act === 'goto-office') { closePanel(); flyToCity('volzhsk', 120); }
  else if (act === 'goto-home') { closePanel(); flyToCity('volzhsk', 320); }
  else if (act === 'reset-save') {
    if (confirm('Сбросить весь прогресс компании?')) { localStorage.removeItem(SAVE_KEY); location.reload(); }
  }
});
function dynRemoveFor(objGroup) {
  for (let i = dynamicColliders.length - 1; i >= 0; i--) if (dynamicColliders[i].obj === objGroup) dynamicColliders.splice(i, 1);
}
function openPanelKeepTab() { /* салон уже открыт повторным openPanel выше */ }
function flyToDepot() {
  if (player.driving) exitVehicle();
  camMode = 'orbit';
  $('#btn-mode').innerHTML = '🎥 Камера: орбита <kbd>C</kbd>';
  orbit.target.set(DEPOT.x, 0, DEPOT.z); orbit.dist = 520; orbit.az = 0.2; orbit.pol = 0.85;
  toast('Выставка техники: все 112 машин, 48 граждан R15, грузы и прицепы — отдельно от игровой карты. Орбита: колесо — зум, ПКМ — сдвиг вида.', 'info');
}
function flyToCity(cityId, dist) {
  const c = cityById[cityId];
  if (player.driving) exitVehicle();
  const wasOrbit = camMode === 'orbit';
  if (!wasOrbit) { camMode = 'orbit'; $('#btn-mode').innerHTML = '🎥 Камера: орбита <kbd>C</kbd>'; }
  orbit.target.set(c.x, 0, c.z); orbit.dist = dist || 500;
}

/* ---------------- Инициализация ---------------- */
function init() {
  buildWorld();
  // придорожные СТО и АЗС
  repairZoneAtCity('zavodsk');
  buildOfficeMesh(S.office);
  buildGaragePad();
  buildDepot();
  // две запасные АЗС на трассах
  [[-520, 350], [520, 120]].forEach((p) => {
    const g = new THREE.Group(); g.position.set(p[0], 0, p[1]); scene.add(g);
    const can = new THREE.Mesh(boxG(26, 1, 15), colorMat(0xd8432b)); can.position.y = 6.5; can.castShadow = true; g.add(can);
    [[-10, -5], [10, -5], [-10, 5], [10, 5]].forEach((q) => { const pil = new THREE.Mesh(cylG(0.3, 0.3, 6.5, 8), M.white); pil.position.set(q[0], 3.2, q[1]); g.add(pil); });
    const s2 = textSprite('АЗС ТРАССА', 15, '#8ac8ff'); s2.position.y = 10; g.add(s2);
    addZone(p[0], p[1], 12, 'gas', 'АЗС — удерживайте E');
    addStaticCollider(p[0], p[1], 8);
  });
  // маркер выезда на выставку у офиса (указатель)
  const home = cityById['volzhsk'];
  const dep = textSprite('⬇ ВЫСТАВКА ТЕХНИКИ', 18, '#ffd98a'); dep.position.set(home.x + 60, 14, home.z + 240); scene.add(dep);

  // игрок-персонаж
  player.citz = buildCitizenMesh(T.citizens[0]);
  scene.add(player.citz.group);
  player.pos.set(home.x - 40, 0, home.z + 130);
  player.heading = Math.PI;

  // свои машины
  S.owned.forEach((e) => spawnOwnedVehicle(e));
  // дублирующиеся прицепы/колёса в сейве не ломаем (S._wheelsOwned может отсутствовать)

  spawnCitizens();
  spawnTraffic();
  spawnSimDrivers();
  initDust();
  genBoardOrders();

  refreshHUD();
  drawMinimap();
  animate();
  setTimeout(() => { loadingEl.style.display = 'none'; }, 60);
  setTimeout(() => toast('Добро пожаловать в <b>Волжск</b>! Подойдите к ГАЗели в гараже и нажмите <b>E</b>, затем откройте «📋 Заказы».', 'info'), 500);
  setTimeout(() => toast('Камера: <b>C</b> — свободная орбита по всей карте. WASD — движение персонажа.', 'info'), 2600);
}
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
try { init(); } catch (err) {
  console.error(err);
  loadingEl.textContent = 'Ошибка запуска: ' + err.message;
}
window._tt = { S, player, ownedWorld, enterVehicle, exitVehicle, openPanel, zones, scene, camera };
})();
