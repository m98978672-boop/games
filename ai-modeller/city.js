/* ============================================================
   3DМОДЕЛЕР — «Город за одну кнопку» (ai-modeller/city.js, ES module)
   Полностью бесплатный процедурный город: кварталы, дороги, здания,
   парки, фонари, машины. Никаких ключей, сети и кредитов — всё
   собирается в браузере из геометрии. Скачивается как один .GLB.
   Экспортирует window.AI3DCity (классический app.js его не трогает).
   ============================================================ */
import * as THREE from './vendor/three.module.js';
import { OrbitControls } from './vendor/controls/OrbitControls.js';
import { GLTFExporter } from './vendor/exporters/GLTFExporter.js';

const BLOCKS = 5;               // 5×5 кварталов
const BLOCK = 34;               // сторона квартала, метры
const ROAD = 10;                // ширина дороги, метры
const PITCH = BLOCK + ROAD;     // шаг сетки
const SPAN = BLOCKS * BLOCK + (BLOCKS + 1) * ROAD;  // 230 м: 5 кварталов + 6 дорог
const roadPos = (i) => -SPAN / 2 + i * PITCH + ROAD / 2;   // центр i-й дороги (i = 0..BLOCKS)
const blockPos = (i) => -SPAN / 2 + ROAD + i * PITCH + BLOCK / 2;  // центр i-го квартала

/* ---------- seeded RNG (mulberry32) ---------- */
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const range = (rng, a, b) => a + rng() * (b - a);
const int = (rng, a, b) => Math.floor(range(rng, a, b + 1));

/* ---------- процедурные текстуры фасадов ---------- */
const PALETTES = [
  { wall: '#8d9db6', trim: '#5d6a7f' },  // сине-серый
  { wall: '#b6a58d', trim: '#7f7155' },  // песочный
  { wall: '#9db68d', trim: '#5f7f55' },  // зелёный
  { wall: '#b68d9d', trim: '#7f5566' },  // терракота
  { wall: '#8db6b0', trim: '#557f7a' },  // мятный
  { wall: '#a9a9b8', trim: '#636367' },  // бетонный
];

function makeFacade(rng, palette) {
  const W = 128, H = 256;
  const wall = document.createElement('canvas'); wall.width = W; wall.height = H;
  const lit = document.createElement('canvas'); lit.width = W; lit.height = H;
  const wctx = wall.getContext('2d'), lctx = lit.getContext('2d');

  wctx.fillStyle = palette.wall; wctx.fillRect(0, 0, W, H);
  // лёгкие вертикальные полосы-швы
  wctx.fillStyle = 'rgba(0,0,0,0.08)';
  for (let x = 0; x < W; x += 16) wctx.fillRect(x, 0, 2, H);

  lctx.fillStyle = '#000'; lctx.fillRect(0, 0, W, H);
  const cols = 4, rows = 8, cw = W / cols, rh = H / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * cw + cw * 0.22, y = r * rh + rh * 0.24, w = cw * 0.56, h = rh * 0.5;
      const isLit = rng() < 0.38;
      wctx.fillStyle = isLit ? '#ffd98a' : '#131a24';
      wctx.fillRect(x, y, w, h);
      wctx.strokeStyle = palette.trim; wctx.lineWidth = 2; wctx.strokeRect(x, y, w, h);
      if (isLit) {
        lctx.fillStyle = '#ffd98a';
        lctx.fillRect(x, y, w, h);
      }
    }
  }
  const map = new THREE.CanvasTexture(wall);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const emissiveMap = new THREE.CanvasTexture(lit);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  return { map, emissiveMap };
}

/* ---------- время суток ---------- */
const MODES = {
  day: {
    bg: 0xa8cdea, fog: 0xa8cdea, fogNear: SPAN * 0.9, fogFar: SPAN * 2.6,
    hemiSky: 0xcfe6ff, hemiGround: 0x5a6a55, hemi: 0.95, sun: 1.9, sunColor: 0xffffff,
    amb: 0.35, winGlow: 0.18, lamp: 0.0, lampGlow: 0, headlights: 0.0, exposure: 1.0,
  },
  evening: {
    bg: 0xe0a878, fog: 0xdca26f, fogNear: SPAN * 0.7, fogFar: SPAN * 2.0,
    hemiSky: 0xffd9b0, hemiGround: 0x4a4046, hemi: 0.7, sun: 1.35, sunColor: 0xffc98f,
    amb: 0.28, winGlow: 0.75, lamp: 0.85, lampGlow: 0.32, headlights: 0.5, exposure: 0.95,
  },
  night: {
    bg: 0x0a0e1a, fog: 0x0a0e1a, fogNear: SPAN * 0.55, fogFar: SPAN * 1.7,
    hemiSky: 0x25304d, hemiGround: 0x05070c, hemi: 0.5, sun: 0.55, sunColor: 0xbfd0ff,
    amb: 0.22, winGlow: 1.35, lamp: 1.5, lampGlow: 0.42, headlights: 1.1, exposure: 0.88,
  },
};

function createCity(container, onStats) {
  container.innerHTML = '';
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 900);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.9;
  controls.maxPolarAngle = Math.PI * 0.49;
  renderer.domElement.addEventListener('pointerdown', () => { controls.autoRotate = false; }, { once: true });

  const hemi = new THREE.HemisphereLight(0xffffff, 0x404040, 1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(90, 130, 60);
  scene.add(sun);
  const amb = new THREE.AmbientLight(0xffffff, 0.3);
  scene.add(amb);

  let cityGroup = null;
  let mats = [];   // материалы текущего города — для полной очистки памяти
  let texs = [];
  let geos = [];
  const collect = (o) => { o.traverse((c) => { if (c.geometry) geos.push(c.geometry); const m = c.material; if (m) (Array.isArray(m) ? m : [m]).forEach((x) => mats.push(x)); }); };
  const disposeAll = () => {
    for (const g of geos) g.dispose();
    for (const m of mats) { for (const k of ['map', 'emissiveMap']) if (m[k]) m[k].dispose(); m.dispose(); }
    for (const t of texs) t.dispose();
    geos = []; mats = []; texs = [];
  };

  const stats = { buildings: 0, trees: 0, cars: 0, seed: 42, mode: 'day' };

  function build(seed) {
    if (cityGroup) { scene.remove(cityGroup); collect(cityGroup); disposeAll(); }
    stats.seed = seed; stats.buildings = 0; stats.trees = 0; stats.cars = 0;
    const rng = mulberry32(seed);
    const city = new THREE.Group();
    city.name = `town-${seed}`;

    // земля — трава
    const ground = new THREE.Mesh(
      new THREE.BoxGeometry(SPAN * 2.7, 1, SPAN * 2.7),
      new THREE.MeshStandardMaterial({ color: 0x22331f, roughness: 1 })
    );
    ground.position.y = -0.55;
    city.add(ground);

    // дороги (сетка) + штрихи
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x2c3038, roughness: 0.95 });
    const dashMat = new THREE.MeshBasicMaterial({ color: 0xd9d9cf });
    for (let i = 0; i <= BLOCKS; i++) {
      const p = roadPos(i);
      const vRoad = new THREE.Mesh(new THREE.BoxGeometry(ROAD, 0.1, SPAN), roadMat);
      vRoad.position.set(p, 0.05, 0); city.add(vRoad);
      const hRoad = new THREE.Mesh(new THREE.BoxGeometry(SPAN, 0.1, ROAD), roadMat);
      hRoad.position.set(0, 0.05, p); city.add(hRoad);
      for (let d = -SPAN / 2 + 4; d < SPAN / 2 - 2; d += 7) {
        const dv = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.02, 3.2), dashMat);
        dv.position.set(p, 0.12, d); city.add(dv);
        const dh = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.02, 0.5), dashMat);
        dh.position.set(d, 0.12, p); city.add(dh);
      }
    }

    // фасады (3 варианта)
    const facades = PALETTES.map((p) => makeFacade(rng, p));
    facades.forEach((f) => { texs.push(f.map, f.emissiveMap); });

    const roofMat = new THREE.MeshStandardMaterial({ color: 0x3b3f46, roughness: 0.9 });
    const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0x494e58, roughness: 0.95 });
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x2c4426, roughness: 1 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3320, roughness: 1 });
    const crownMats = [0x3f6b34, 0x4d7d3d, 0x59894a].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, flatShading: true }));
    const carBodyMats = [0xd8d8d2, 0x2b2b30, 0xb6412f, 0xd9b23a, 0x3f6fb5, 0x8f8f98].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.35, metalness: 0.55 }));

    const addBuilding = (x, z, w, d, h) => {
      const f = facades[int(rng, 0, facades.length - 1)];
      const side = new THREE.MeshStandardMaterial({ map: f.map, emissiveMap: f.emissiveMap, emissive: 0xffffff, emissiveIntensity: 0.2, roughness: 0.85 });
      const matsArr = [side, side, roofMat, roofMat, side, side];
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), matsArr);
      b.position.set(x, h / 2 + 0.22, z);
      city.add(b);
      stats.buildings++;
      // элементы на крыше
      const deco = rng();
      if (deco < 0.34 && h > 16) {
        const ac = new THREE.Mesh(new THREE.BoxGeometry(w * 0.3, 1.3, d * 0.3), roofMat);
        ac.position.set(x + range(rng, -w * 0.2, w * 0.2), h + 0.85, z + range(rng, -d * 0.2, d * 0.2));
        city.add(ac);
      } else if (deco < 0.5 && h > 22) {
        const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 7, 6), roofMat);
        ant.position.set(x, h + 3.5, z); city.add(ant);
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.34, 6, 6), new THREE.MeshBasicMaterial({ color: 0xff4d4d }));
        tip.position.set(x, h + 7.1, z); city.add(tip);
      } else if (deco < 0.62) {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 2.4, 10), sidewalkMat);
        tank.position.set(x + range(rng, -w * 0.2, w * 0.2), h + 1.2, z + range(rng, -d * 0.2, d * 0.2));
        city.add(tank);
      }
    };

    const addTree = (x, z) => {
      const g = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 1.5, 6), trunkMat);
      trunk.position.y = 0.75; g.add(trunk);
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(range(rng, 1.15, 1.7), 0), crownMats[int(rng, 0, 2)]);
      crown.position.y = 2.15; crown.scale.y = 1.12; g.add(crown);
      g.position.set(x, 0.22, z);
      city.add(g);
      stats.trees++;
    };

    const addCar = (x, z, rotY, color) => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.78, 4.35), carBodyMats[color ?? int(rng, 0, carBodyMats.length - 1)]);
      body.position.y = 0.72; g.add(body);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.62, 2.25), new THREE.MeshStandardMaterial({ color: 0x141a22, roughness: 0.15, metalness: 0.4 }));
      cabin.position.set(0, 1.32, -0.18); g.add(cabin);
      const headMat = new THREE.MeshStandardMaterial({ color: 0xfff6cf, emissive: 0xffedb8, emissiveIntensity: 0.12 });
      const tailMat = new THREE.MeshStandardMaterial({ color: 0x571212, emissive: 0xff2b1e, emissiveIntensity: 0.12 });
      for (const s of [-0.62, 0.62]) {
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.08), headMat);
        head.position.set(s, 0.72, 2.2); g.add(head);
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.08), tailMat);
        tail.position.set(s, 0.72, -2.2); g.add(tail);
      }
      g.position.set(x, 0.12, z);
      g.rotation.y = rotY;
      g.userData.headMat = headMat; g.userData.tailMat = tailMat;
      city.add(g);
      stats.cars++;
      return g;
    };

    const addStreetlight = (x, z) => {
      const g = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 5.6, 6), new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.6, metalness: 0.6 }));
      pole.position.y = 2.8; g.add(pole);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.22, 1.55), new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xffe2a1, emissiveIntensity: 0.15 }));
      head.position.set(0, 5.6, 0.55); g.add(head);
      g.userData.beamMat = head.material;
      const glow = new THREE.Mesh(new THREE.CircleGeometry(3.1, 20), new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false }));
      glow.rotation.x = -Math.PI / 2; glow.position.y = 0.13; g.add(glow);
      g.userData.glowMat = glow.material;
      g.position.set(x, 0.1, z);
      city.add(g);
      return g;
    };

    // кварталы
    for (let bi = 0; bi < BLOCKS; bi++) {
      for (let bj = 0; bj < BLOCKS; bj++) {
        const cx = blockPos(bi);
        const cz = blockPos(bj);
        const kind = rng();
        // бордюр/подложка квартала
        const isPark = kind > 0.88;
        const pad = new THREE.Mesh(new THREE.BoxGeometry(BLOCK - 2.4, 0.24, BLOCK - 2.4), isPark ? grassMat : sidewalkMat);
        pad.position.set(cx, 0.12, cz);
        city.add(pad);

        if (isPark) {
          for (let t = 0; t < 12; t++) addTree(cx + range(rng, -BLOCK / 2 + 4, BLOCK / 2 - 4), cz + range(rng, -BLOCK / 2 + 4, BLOCK / 2 - 4));
          continue;
        }
        if (kind > 0.8) {
          // парковка: ряды машин
          for (let s = -1; s <= 1; s++) {
            for (let c = 0; c < 4; c++) {
              addCar(cx + s * 9 + range(rng, -1, 1), cz - 10 + c * 7, s === 0 ? 0 : (rng() < 0.5 ? Math.PI / 2 : -Math.PI / 2));
            }
          }
          continue;
        }
        // обычная застройка: 1 большая / 2 средние / 4 маленькие
        const layout = rng();
        if (layout < 0.38) {
          addBuilding(cx, cz, range(rng, 15, 21), range(rng, 15, 21), range(rng, 20, 46));
        } else if (layout < 0.72) {
          for (const sgn of [-1, 1]) {
            addBuilding(cx + sgn * BLOCK * 0.245, cz + range(rng, -3, 3), range(rng, 11, 14), range(rng, 13, 17), range(rng, 11, 30));
          }
        } else {
          for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
            addBuilding(cx + sx * BLOCK * 0.245, cz + sz * BLOCK * 0.245, range(rng, 8.5, 11.5), range(rng, 8.5, 11.5), range(rng, 8, 24));
          }
        }
        // деревья по углам квартала
        for (let t = 0; t < 3; t++) {
          if (rng() < 0.7) addTree(cx + (rng() < 0.5 ? -1 : 1) * (BLOCK / 2 - 2.6), cz + (rng() < 0.5 ? -1 : 1) * (BLOCK / 2 - 2.6));
        }
      }
    }

    // машины на дорогах (центр дорог — полосы движения)
    for (let c = 0; c < 26; c++) {
      const vertical = rng() < 0.5;
      const roadIndex = int(rng, 0, BLOCKS);
      const p = roadPos(roadIndex);
      const lane = (rng() < 0.5 ? -1 : 1) * 2.35;
      const t = range(rng, -SPAN / 2 + 6, SPAN / 2 - 6);
      if (vertical) addCar(p + lane, t, lane < 0 ? Math.PI : 0);
      else addCar(t, p - lane, lane < 0 ? Math.PI / 2 : -Math.PI / 2);
    }

    // фонари на перекрёстках (через один, чтобы не перегружать)
    for (let i = 0; i <= BLOCKS; i += 2) {
      for (let j = 0; j <= BLOCKS; j += 2) {
        const p = roadPos(i);
        const q = roadPos(j);
        addStreetlight(p + ROAD / 2 + 1.1, q + ROAD / 2 + 1.1);
      }
    }

    // дальний силуэт города (в тумане)
    for (let i = 0; i < 46; i++) {
      const ang = (i / 46) * Math.PI * 2 + range(rng, -0.05, 0.05);
      const dist = SPAN * range(rng, 0.78, 1.12);
      const w = range(rng, 8, 18), h = range(rng, 16, 64);
      const sil = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), new THREE.MeshStandardMaterial({ color: 0x11151d, roughness: 1 }));
      sil.position.set(Math.cos(ang) * dist, h / 2 - 1, Math.sin(ang) * dist);
      city.add(sil);
    }

    // облака
    for (let i = 0; i < 9; i++) {
      const cl = new THREE.Group();
      const cm = new THREE.MeshStandardMaterial({ color: 0xf2f5f8, roughness: 1, transparent: true, opacity: 0.9, flatShading: true });
      for (let s = 0; s < 4; s++) {
        const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(range(rng, 2.4, 4.6), 0), cm);
        puff.position.set(s * range(rng, 2.2, 3.4) - 5, range(rng, -0.5, 0.8), range(rng, -1.4, 1.4));
        puff.scale.y = 0.62;
        cl.add(puff);
      }
      cl.position.set(range(rng, -SPAN, SPAN), range(rng, 46, 66), range(rng, -SPAN, SPAN));
      city.add(cl);
    }

    scene.fog = new THREE.Fog(0xa8cdea, SPAN * 0.9, SPAN * 2.6);
    scene.background = new THREE.Color(0xa8cdea);

    cityGroup = city;
    scene.add(city);
    applyMode(stats.mode);
    if (typeof onStats === 'function') onStats({ ...stats });
  }

  function applyMode(mode) {
    stats.mode = mode;
    const m = MODES[mode];
    scene.background = new THREE.Color(m.bg);
    scene.fog = new THREE.Fog(m.fog, m.fogNear, m.fogFar);
    hemi.color.setHex(m.hemiSky); hemi.groundColor.setHex(m.hemiGround); hemi.intensity = m.hemi;
    sun.color.setHex(m.sunColor); sun.intensity = m.sun;
    amb.intensity = m.amb;
    renderer.toneMappingExposure = m.exposure;
    if (cityGroup) {
      cityGroup.traverse((c) => {
        const mm = c.material;
        if (mm) {
          const arr = Array.isArray(mm) ? mm : [mm];
          for (const one of arr) {
            if (one.emissiveMap) one.emissiveIntensity = m.winGlow;
          }
        }
        if (c.userData.beamMat) c.userData.beamMat.emissiveIntensity = m.lamp * 0.9;
        if (c.userData.glowMat) c.userData.glowMat.opacity = m.lampGlow;
        if (c.userData.headMat) {
          c.userData.headMat.emissiveIntensity = 0.12 + m.headlights;
          c.userData.tailMat.emissiveIntensity = 0.12 + m.headlights * 0.8;
        }
      });
    }
  }

  function resize() {
    const w = container.clientWidth || 320;
    const h = Math.max(320, Math.min(560, Math.round(window.innerHeight * 0.62)));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  const setCam = () => {
    camera.position.set(SPAN * 0.62, SPAN * 0.72, SPAN * 0.62);
    controls.target.set(0, 4, 0);
    controls.update();
  };

  build(stats.seed);
  setCam();
  resize();
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(resize).observe(container);
  window.addEventListener('resize', resize);

  renderer.setAnimationLoop(() => {
    controls.update();
    renderer.render(scene, camera);
  });

  function downloadGLB() {
    return new Promise((resolve, reject) => {
      if (!cityGroup) return reject(new Error('Город ещё не построен'));
      const exporter = new GLTFExporter();
      exporter.parse(cityGroup, (result) => {
        try {
          const blob = new Blob([result], { type: 'model/gltf-binary' });
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = `gorod-${stats.seed}.glb`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(a.href), 4000);
          resolve(true);
        } catch (e) { reject(e); }
      }, (err) => reject(err instanceof Error ? err : new Error(String(err))), { binary: true });
    });
  }

  return {
    rebuild: (seed) => build(seed ?? ((Math.random() * 0xffffffff) >>> 0)),
    setMode: applyMode,
    downloadGLB,
    getStats: () => ({ ...stats }),
  };
}

/* ---------- автозапуск секции «Город» ---------- */
function bootCity() {
  const container = document.getElementById('city-view');
  if (!container) return;
  const statsEls = {
    buildings: document.getElementById('city-stat-buildings'),
    trees: document.getElementById('city-stat-trees'),
    cars: document.getElementById('city-stat-cars'),
    seed: document.getElementById('city-seed'),
  };
  const city = createCity(container, (s) => {
    if (statsEls.buildings) statsEls.buildings.textContent = s.buildings;
    if (statsEls.trees) statsEls.trees.textContent = s.trees;
    if (statsEls.cars) statsEls.cars.textContent = s.cars;
    if (statsEls.seed) statsEls.seed.textContent = s.seed;
  });
  window.AI3DCity = city;

  const make = document.getElementById('city-make');
  if (make) make.addEventListener('click', () => city.rebuild());

  const dl = document.getElementById('city-download');
  if (dl) dl.addEventListener('click', async () => {
    const old = dl.textContent;
    dl.disabled = true;
    dl.textContent = 'Собираю .GLB…';
    try {
      await city.downloadGLB();
      dl.textContent = 'Скачано ✓';
    } catch (e) {
      dl.textContent = 'Не вышло — открой консоль';
      console.error('[city] GLB export failed:', e);
    } finally {
      setTimeout(() => { dl.disabled = false; dl.textContent = old; }, 1600);
    }
  });

  const modeButtons = document.querySelectorAll('.city-mode');
  modeButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.getAttribute('data-mode');
      city.setMode(mode);
      modeButtons.forEach((b) => b.classList.toggle('is-active', b === btn));
    });
  });
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootCity);
  else bootCity();
}
