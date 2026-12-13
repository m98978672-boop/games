/* ============================================================
   ИЗОСИТИ — генератор города: сетка дорог, кварталы, здания
   ------------------------------------------------------------
   Город — решётка BLOCKS×BLOCKS кварталов. Между кварталами —
   дороги шириной ROAD с разметкой (canvas-текстуры), тротуары,
   перекрёстки с зебрами, фонари и светофоры.

   buildCity(scene, rng) возвращает:
   {
     group, size, roadX[], roadZ[],          // координаты линий дорог
     intersections: [{x, z, lights:[...]}],  // перекрёстки со светофорами
     blocks: [{cx, cz, type, group, buildings:[...]}],  // кварталы
     addBuilding(block, kind, rng),           // поставить здание в квартал
     clearBlock(block),                       // снести здания квартала
   }
   ============================================================ */

import * as THREE from '../vendor/three.module.js';
import { buildBuilding, buildTree, buildLamp, buildTrafficLight, setTrafficLight, mat } from './models.js';

export const BLOCKS = 7;        // кварталов по каждой оси
export const BLOCK = 14;        // размер квартала
export const ROAD = 7;          // ширина дороги
export const PITCH = BLOCK + ROAD; // шаг решётки
export const CITY_SIZE = BLOCKS * BLOCK + (BLOCKS + 1) * ROAD;

function roadLine(i) {
  return -CITY_SIZE / 2 + ROAD / 2 + i * PITCH;
}

/* ---------------------------------------------------------- текстуры дорог */
function canvasTex(w, h, draw) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function asphaltTex(rng) {
  return canvasTex(128, 256, (g, w, h) => {
    g.fillStyle = '#33373c';
    g.fillRect(0, 0, w, h);
    /* шум асфальта */
    g.fillStyle = 'rgba(255,255,255,0.05)';
    for (let i = 0; i < 260; i++) g.fillRect(rng.next() * w, rng.next() * h, 2, 2);
    /* краевая разметка */
    g.fillStyle = '#d8d3c8';
    g.fillRect(4, 0, 3, h);
    g.fillRect(w - 7, 0, 3, h);
    /* прерывистая центральная */
    g.fillStyle = '#e8b45a';
    for (let y = 8; y < h; y += 42) g.fillRect(w / 2 - 2, y, 4, 24);
  });
}

function intersectionTex(rng) {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#33373c';
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.05)';
    for (let i = 0; i < 500; i++) g.fillRect(rng.next() * w, rng.next() * h, 2, 2);
    /* зебры по четырём сторонам */
    g.fillStyle = '#e8e4dc';
    const stripe = 10, gap = 8, len = 34;
    for (let i = 0; i < 5; i++) {
      const p = 18 + i * (stripe + gap);
      g.fillRect(p, 6, stripe, len);                    // север
      g.fillRect(p, h - 6 - len, stripe, len);          // юг
      g.fillRect(6, p, len, stripe);                    // запад
      g.fillRect(w - 6 - len, p, len, stripe);          // восток
    }
  });
}

function plane(w, d, material, x, y, z, rotY = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
  m.rotation.x = -Math.PI / 2;
  m.rotation.z = rotY;
  m.position.set(x, y, z);
  m.receiveShadow = true;
  return m;
}

/* ---------------------------------------------------------- сборка города */
export function buildCity(scene, rng) {
  const group = new THREE.Group();
  group.name = 'city';
  scene.add(group);

  const roadX = [], roadZ = [];
  for (let i = 0; i <= BLOCKS; i++) { roadX.push(roadLine(i)); roadZ.push(roadLine(i)); }

  /* --- подставка-диорама и земля --- */
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(CITY_SIZE + 10, 3, CITY_SIZE + 10),
    mat(0x4a4238, { roughness: 0.9 })
  );
  base.position.y = -1.5;
  base.receiveShadow = true;
  group.add(base);

  const ground = plane(CITY_SIZE + 10, CITY_SIZE + 10, mat(0x6aa84f, { roughness: 1 }), 0, 0, 0);
  group.add(ground);

  /* --- дороги --- */
  const aTex = asphaltTex(rng);
  const roadMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, map: aTex || null });
  const iTex = intersectionTex(rng);
  const interMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, map: iTex || null });
  const plainRoad = mat(0x33373c, { roughness: 0.95 });

  for (let i = 0; i <= BLOCKS; i++) {
    /* вертикальная дорога (вдоль Z) */
    const seg = CITY_SIZE / PITCH;
    const texV = aTex ? aTex.clone() : null;
    if (texV) { texV.wrapT = THREE.RepeatWrapping; texV.repeat.set(1, seg); texV.needsUpdate = true; }
    const mV = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, map: texV || null });
    group.add(plane(ROAD, CITY_SIZE, mV, roadX[i], 0.02, 0));
    /* горизонтальная дорога (вдоль X) */
    const texH = aTex ? aTex.clone() : null;
    if (texH) { texH.wrapT = THREE.RepeatWrapping; texH.repeat.set(1, seg); texH.needsUpdate = true; }
    const mH = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, map: texH || null });
    const pH = plane(ROAD, CITY_SIZE, mH, 0, 0.02, roadZ[i]);
    pH.rotation.z = Math.PI / 2;
    group.add(pH);
  }

  /* --- перекрёстки и светофоры --- */
  const intersections = [];
  const inner = (i) => i > 0 && i < BLOCKS; /* светофоры не на границе города */
  for (let i = 0; i <= BLOCKS; i++) {
    for (let j = 0; j <= BLOCKS; j++) {
      const x = roadX[i], z = roadZ[j];
      group.add(plane(ROAD, ROAD, iTex ? interMat : plainRoad, x, 0.03, z));
      const inter = { x, z, i, j, lights: [], phase: 'NS', timer: rng.next() * 6 };
      if (inner(i) && inner(j)) {
        /* два светофора: по одному на каждую ось */
        const l1 = buildTrafficLight();
        l1.position.set(x + ROAD / 2 - 0.4, 0, z + ROAD / 2 - 0.4);
        l1.rotation.y = Math.PI * 0.75;
        const l2 = buildTrafficLight();
        l2.position.set(x - ROAD / 2 + 0.4, 0, z - ROAD / 2 + 0.4);
        l2.rotation.y = -Math.PI * 0.25;
        group.add(l1, l2);
        inter.lights = [l1, l2];
        setTrafficLight(l1, 'green');
        setTrafficLight(l2, 'red');
      }
      intersections.push(inter);
    }
  }

  /* --- кварталы --- */
  const blocks = [];
  const sidewalkMat = mat(0xb9b2a4, { roughness: 1 });
  const plazaMat = mat(0x9aa5ad, { roughness: 1 });
  const grassMat = mat(0x74b45a, { roughness: 1 });

  function blockType(bi, bj) {
    const c = (BLOCKS - 1) / 2;
    const ring = Math.max(Math.abs(bi - c), Math.abs(bj - c));
    if (ring <= 1) return 'center';
    if (ring <= 2) return rng.next() < 0.25 ? 'park' : 'residential';
    return rng.next() < 0.3 ? 'park' : (rng.next() < 0.5 ? 'industrial' : 'residential');
  }

  function addBuildingToBlock(block, kind, rng) {
    clearBlock(block);
    const b = buildBuilding(kind, rng);
    /* здание занимает центр квартала, развёрнуто к дороге */
    b.group.position.set(0, 0.18, 0);
    b.group.rotation.y = (Math.round(rng.next() * 3)) * Math.PI / 2;
    block.group.add(b.group);
    block.buildings.push(b);
    return b;
  }

  function clearBlock(block) {
    for (const b of block.buildings) block.group.remove(b.group);
    block.buildings.length = 0;
    /* убрать и статику (деревья/машины парковки); дети [0]=тротуар, [1]=пол */
    while (block.group.children.length > 2) block.group.remove(block.group.children[2]);
  }

  for (let bi = 0; bi < BLOCKS; bi++) {
    for (let bj = 0; bj < BLOCKS; bj++) {
      const cx = -CITY_SIZE / 2 + ROAD + BLOCK / 2 + bi * PITCH;
      const cz = -CITY_SIZE / 2 + ROAD + BLOCK / 2 + bj * PITCH;
      const bg = new THREE.Group();
      bg.position.set(cx, 0, cz);
      group.add(bg);
      /* тротуар по периметру квартала */
      const walk = new THREE.Mesh(new THREE.BoxGeometry(BLOCK + 1.6, 0.14, BLOCK + 1.6), sidewalkMat);
      walk.position.y = 0.07;
      walk.receiveShadow = true;
      bg.add(walk);
      const floor = new THREE.Mesh(new THREE.BoxGeometry(BLOCK, 0.18, BLOCK), grassMat);
      floor.position.y = 0.09;
      floor.receiveShadow = true;
      bg.add(floor);

      const type = blockType(bi, bj);
      const block = { bi, bj, cx, cz, type, group: bg, buildings: [], w: BLOCK - 2.5, d: BLOCK - 2.5 };

      if (type === 'park') {
        const p = new THREE.Mesh(new THREE.BoxGeometry(BLOCK - 1, 0.2, BLOCK - 1), plazaMat);
        p.position.y = 0.1;
        p.receiveShadow = true;
        bg.add(p);
        const n = 5 + Math.floor(rng.next() * 4);
        for (let k = 0; k < n; k++) {
          const t = buildTree(rng, 0.9 + rng.next() * 0.7);
          t.position.set((rng.next() - 0.5) * (BLOCK - 4), 0.18, (rng.next() - 0.5) * (BLOCK - 4));
          bg.add(t);
        }
        box2(bg, 3, 0.5, 0.8, mat(0x8a6f4d), 0, 0.45, 0); /* скамейка */
      } else if (type === 'center') {
        /* 2–4 здания в квартале */
        const spots = [[-3.4, -3.4], [3.4, -3.4], [-3.4, 3.4], [3.4, 3.4]];
        const kinds = ['office', 'tower', 'hotel', 'shop', 'office', 'tower'];
        const n = 2 + Math.floor(rng.next() * 3);
        for (let k = 0; k < n; k++) {
          const b = buildBuilding(kinds[Math.floor(rng.next() * kinds.length)], rng, { w: 5.4, d: 5.4 });
          b.group.position.set(spots[k][0], 0.18, spots[k][1]);
          bg.add(b.group);
          block.buildings.push(b);
        }
      } else if (type === 'industrial') {
        const kinds = ['warehouse', 'gas', 'parking', 'warehouse'];
        const n = 1 + Math.floor(rng.next() * 2);
        for (let k = 0; k < n; k++) {
          const b = buildBuilding(kinds[Math.floor(rng.next() * kinds.length)], rng, { w: 9, d: 6 });
          b.group.position.set(k === 0 ? -2.5 : 3.2, 0.18, k === 0 ? 0 : -3.4);
          b.group.rotation.y = k === 0 ? 0 : Math.PI / 2;
          bg.add(b.group);
          block.buildings.push(b);
        }
      } else {
        /* жилой: дома и магазины */
        const spots = [[-3.6, -3.6], [3.6, -3.6], [-3.6, 3.6], [3.6, 3.6]];
        const kinds = ['house', 'house', 'cottage', 'shop', 'school', 'hospital'];
        const n = 2 + Math.floor(rng.next() * 3);
        for (let k = 0; k < n; k++) {
          const b = buildBuilding(kinds[Math.floor(rng.next() * kinds.length)], rng, { w: 5.6, d: 4.6 });
          b.group.position.set(spots[k][0], 0.18, spots[k][1]);
          b.group.rotation.y = Math.round(rng.next() * 3) * Math.PI / 2;
          bg.add(b.group);
          block.buildings.push(b);
        }
        /* пара деревьев у домов */
        for (let k = 0; k < 2; k++) {
          const t = buildTree(rng, 0.8 + rng.next() * 0.5);
          t.position.set((rng.next() - 0.5) * (BLOCK - 3), 0.18, (rng.next() - 0.5) * (BLOCK - 3));
          bg.add(t);
        }
      }
      blocks.push(block);
    }
  }

  /* --- фонари вдоль дорог --- */
  for (let i = 0; i <= BLOCKS; i++) {
    for (let k = 0; k < BLOCKS; k++) {
      const lamp = buildLamp();
      lamp.position.set(roadX[i] + ROAD / 2 + 0.5, 0, -CITY_SIZE / 2 + ROAD + BLOCK / 2 + k * PITCH);
      lamp.rotation.y = Math.PI;
      group.add(lamp);
    }
  }

  return {
    group, size: CITY_SIZE, roadX, roadZ, intersections, blocks,
    addBuilding: addBuildingToBlock, clearBlock,
    blockAt(x, z) {
      return blocks.find((b) => Math.abs(b.cx - x) <= BLOCK / 2 + 1 && Math.abs(b.cz - z) <= BLOCK / 2 + 1) || null;
    },
  };
}

function box2(parent, w, h, d, material, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/* Обновление фаз светофоров: цикл 12 с, зелёный 5 с / жёлтый 1 с / красный 6 с */
export function updateTrafficLights(city, dt) {
  for (const inter of city.intersections) {
    if (!inter.lights.length) continue;
    inter.timer += dt;
    const t = inter.timer % 12;
    let phaseNS, phaseEW;
    if (t < 5) { phaseNS = 'green'; phaseEW = 'red'; }
    else if (t < 6) { phaseNS = 'yellow'; phaseEW = 'red'; }
    else if (t < 11) { phaseNS = 'red'; phaseEW = 'green'; }
    else { phaseNS = 'red'; phaseEW = 'yellow'; }
    inter.phase = phaseNS === 'green' || phaseNS === 'yellow' ? 'NS' : 'EW';
    setTrafficLight(inter.lights[0], phaseNS);
    setTrafficLight(inter.lights[1], phaseEW);
  }
}
