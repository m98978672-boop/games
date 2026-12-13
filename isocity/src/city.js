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
import { buildBuilding, buildTree, buildLamp, buildTrafficLight, setTrafficLight, mat } from './models.js?v=realism-speed-1';
import { terrainBoundary, urbanCell, GATE_ROW, CITY_EXIT_LENGTH } from './world.js?v=realism-speed-1';
import { STOP_LINE_OFFSET } from './signals.js?v=realism-speed-1';
import { segmentType, roadTypeAt } from './road-rules.js?v=realism-speed-1';

export const BLOCKS = 11;        // кварталов по каждой оси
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
export function buildCity(scene, rng, cityId = 0) {
  const group = new THREE.Group();
  group.name = 'city';
  scene.add(group);

  const roadX = [], roadZ = [];
  for (let i = 0; i <= BLOCKS; i++) { roadX.push(roadLine(i)); roadZ.push(roadLine(i)); }

  /* Неровный контур новых городов — настоящая геометрия земли и её боков. */
  let base, ground;
  if (cityId === 0) {
    base = new THREE.Mesh(new THREE.BoxGeometry(CITY_SIZE + 10, 3, CITY_SIZE + 10), mat(0x4a4238, { roughness: 0.9 }));
    base.position.y = -1.52;
    ground = plane(CITY_SIZE + 10, CITY_SIZE + 10, mat(0x6aa84f, { roughness: 1 }), 0, 0, 0);
  } else {
    const points = terrainBoundary(cityId, CITY_SIZE);
    const shape = new THREE.Shape();
    points.forEach(([x, z], i) => i ? shape.lineTo(x, -z) : shape.moveTo(x, -z));
    shape.closePath();
    const volume = new THREE.ExtrudeGeometry(shape, { depth: 3, bevelEnabled: false });
    volume.translate(0, 0, -3.02); volume.rotateX(-Math.PI / 2);
    base = new THREE.Mesh(volume, mat(0x4a4238, { roughness: 0.9 }));
    const surface = new THREE.ShapeGeometry(shape); surface.rotateX(-Math.PI / 2);
    const greens = [0x78a85b, 0x72a957, 0x86af65, 0x85a872, 0x99ac65];
    ground = new THREE.Mesh(surface, mat(greens[(cityId - 1) % greens.length], { roughness: 1 }));
    ground.receiveShadow = true;
    ground.userData.irregularBoundary = points;
  }
  base.receiveShadow = true;
  group.add(base, ground);

  /* --- дороги --- */
  const aTex = asphaltTex(rng);
  if (aTex) { aTex.wrapT = THREE.RepeatWrapping; aTex.repeat.set(1, BLOCK / PITCH); aTex.needsUpdate = true; }
  const roadMat = new THREE.MeshStandardMaterial({ color: aTex ? 0xffffff : 0x33373c, roughness: 0.95, map: aTex || null });
  const materials = { street: roadMat, highway: new THREE.MeshStandardMaterial({ color: 0x8899ae, roughness: 0.8, map: aTex }), bridge: new THREE.MeshStandardMaterial({ color: 0xc0d2dc, roughness: 0.7, map: aTex }) };
  const iTex = intersectionTex(rng);
  const interMat = new THREE.MeshStandardMaterial({ color: iTex ? 0xffffff : 0x33373c, roughness: 0.95, map: iTex || null });

  // Дороги состоят из непересекающихся отрезков. Перекрёсток — отдельный
  // квадрат, а не две лежащие друг на друге полосы (z-fighting).
  for (let i = 0; i <= BLOCKS; i++) {
    for (let j = 0; j < BLOCKS; j++) {
      const middle = (roadX[j] + roadX[j + 1]) / 2;
      const vertical = plane(ROAD, BLOCK, roadMat, roadX[i], 0.05, middle);
      vertical.userData.roadSurface = 'vertical';
      group.add(vertical);
      const type = segmentType('horizontal', i, j);
      const horizontal = plane(ROAD, BLOCK, materials[type], middle, 0.05, roadZ[i], Math.PI / 2);
      horizontal.userData.roadSurface = 'horizontal';
      horizontal.userData.roadType = type;
      group.add(horizontal);
    }
  }

  // Настоящие подъезды за городской сеткой: асфальт продолжается к трассе,
  // а не заканчивается на границе последнего перекрёстка.
  for (const end of [-1, 1]) {
    const gateZ = roadZ[GATE_ROW], center = end * (CITY_SIZE / 2 + CITY_EXIT_LENGTH / 2);
    const field = plane(CITY_EXIT_LENGTH + 24, 170, mat(0x7aa75d), center, -0.01, gateZ);
    field.userData.cityExitLandscape = true; group.add(field);
    const road = plane(CITY_EXIT_LENGTH, ROAD, mat(0x343a3d), center, 0.05, gateZ);
    road.userData.cityExitRoad = end; group.add(road);
    const marking = new THREE.MeshBasicMaterial({color:0xe8d29b});
    const edgeMark = new THREE.MeshBasicMaterial({color:0xe8e7dd});
    for (let n = 3; n < CITY_EXIT_LENGTH; n += 8)
      group.add(plane(4, .13, marking, end * (CITY_SIZE/2 + n), .066, gateZ));
    for (const side of [-1, 1])
      group.add(plane(CITY_EXIT_LENGTH, .12, edgeMark, center, .066, gateZ + side * (ROAD/2 - .3)));

    for (const side of [-1, 1]) for (let n = 0; n < 4; n++) {
      const tree = buildTree(rng); tree.position.set(end * (CITY_SIZE / 2 + 9 + n * 14), 0, gateZ + side * (10 + (n % 2) * 7)); group.add(tree);
    }
    const pole = new THREE.Mesh(new THREE.BoxGeometry(.2, 3, .2), mat(0x8e9896));
    pole.position.set(end * (CITY_SIZE / 2 + 10), 1.5, gateZ + end * 5); group.add(pole);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.1, .18), mat(0x3876a0));
    sign.position.set(end * (CITY_SIZE / 2 + 10), 3, gateZ + end * 5); sign.userData.exitSign = true; group.add(sign);
  }

  // Вода под настилом и барьеры вдоль моста, без совпадающих плоскостей.
  const bridgeX = (roadX[6] + roadX[7]) / 2, bridgeZ = roadZ[5];
  const water = plane(7, BLOCK * 2 + ROAD, mat(0x5798ae, { roughness: 0.55 }), bridgeX, 0.025, bridgeZ);
  water.userData.water = true; group.add(water);
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(BLOCK, 0.35, 0.24), mat(0xc5c9c7));
    rail.position.set(bridgeX, 0.8, bridgeZ + side * (ROAD / 2 + 0.12));
    rail.castShadow = true; group.add(rail);
    for (const offset of [-BLOCK / 2 + 0.5, 0, BLOCK / 2 - 0.5]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.8, 0.2), mat(0x6d777c));
      post.position.set(bridgeX + offset, 0.4, bridgeZ + side * (ROAD / 2 + 0.12)); group.add(post);
    }
  }
  // Конус на осевой линии не перекрывает ни одну из двух полос.
  const hazards = [{ x: (roadX[4] + roadX[5]) / 2, z: roadZ[2], radius: 0.35, kind: 'Дорожные работы' }];
  for (const h of hazards) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.3, 8), mat(0xf07a36));
    cone.position.set(h.x, 0.7, h.z); cone.castShadow = true; group.add(cone);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.12, 1.2), mat(0xe4d7b4));
    foot.position.set(h.x, 0.11, h.z); group.add(foot);
  }

  /* --- перекрёстки и светофоры --- */
  const intersections = [];
  const stopMat = new THREE.MeshBasicMaterial({ color: 0xf4f1dd });
  const inner = (i) => i > 0 && i < BLOCKS; /* светофоры не на границе города */
  for (let i = 0; i <= BLOCKS; i++) {
    for (let j = 0; j <= BLOCKS; j++) {
      const x = roadX[i], z = roadZ[j];
      const surface = plane(ROAD, ROAD, interMat, x, 0.05, z);
      surface.userData.roadSurface = 'intersection';
      group.add(surface);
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
        for (const side of [-1, 1]) {
          const horizontalStop = plane(0.18, ROAD - 0.5, stopMat, x + side * STOP_LINE_OFFSET, 0.07, z);
          const verticalStop = plane(ROAD - 0.5, 0.18, stopMat, x, 0.07, z + side * STOP_LINE_OFFSET);
          horizontalStop.userData.stopLine = true; verticalStop.userData.stopLine = true;
          group.add(horizontalStop, verticalStop);
        }
        setTrafficLight(l1, 'green');
        setTrafficLight(l2, 'red');
      }
      intersections.push(inter);
    }
  }

  /* --- кварталы --- */
  const blocks = [];
  const sidewalkMat = mat(0xb9b2a4, { roughness: 1 });
  const grassMat = mat(0x74b45a, { roughness: 1 });

  // Один озеленённый парк примерно на каждые 18 городских кварталов.
  const eligible = [];
  for (let bi = 0; bi < BLOCKS; bi++) for (let bj = 0; bj < BLOCKS; bj++) {
    if (urbanCell(cityId, bi, bj, BLOCKS) && !(bi === 6 && (bj === 4 || bj === 5))) eligible.push(`${bi},${bj}`);
  }
  const parkCount = Math.max(1, Math.round(eligible.length / 18));
  const parkSlots = new Set(Array.from({ length: parkCount }, (_, n) => eligible[Math.floor((n + 0.5) * eligible.length / parkCount)]));
  function blockType(bi, bj) {
    if (parkSlots.has(`${bi},${bj}`)) return 'park';
    const c = (BLOCKS - 1) / 2;
    const ring = Math.max(Math.abs(bi - c), Math.abs(bj - c));
    if (ring <= 1) return 'center';
    if (ring <= 2) return 'residential';
    return rng.next() < 0.5 ? 'industrial' : 'residential';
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
      if (!urbanCell(cityId, bi, bj, BLOCKS)) continue;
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

      // По обе стороны моста оставляем русло свободным от застройки.
      const type = bi === 6 && (bj === 4 || bj === 5) ? 'river' : blockType(bi, bj);
      const block = { bi, bj, cx, cz, type, group: bg, buildings: [], w: BLOCK - 2.5, d: BLOCK - 2.5 };

      // Запрещаем пересечение зданий и деревьев по их реальным габаритам.
      // Это также оставляет пустое место между фасадами и краем дороги.
      const occupied = [];
      function place(object) {
        object.updateMatrixWorld(true);
        const bounds = new THREE.Box3().setFromObject(object);
        const margin = 0.18;
        if (bounds.min.x < -BLOCK / 2 + margin || bounds.max.x > BLOCK / 2 - margin ||
            bounds.min.z < -BLOCK / 2 + margin || bounds.max.z > BLOCK / 2 - margin) return false;
        if (occupied.some(other => bounds.min.x < other.max.x + margin && bounds.max.x + margin > other.min.x &&
          bounds.min.z < other.max.z + margin && bounds.max.z + margin > other.min.z)) return false;
        occupied.push(bounds);
        bg.add(object);
        return true;
      }
      function plantTrees(count) {
        let placed = 0;
        for (let attempt = 0; attempt < count * 12 && placed < count; attempt++) {
          const tree = buildTree(rng, 0.75 + rng.next() * 0.45);
          tree.position.set((rng.next() - 0.5) * (BLOCK - 3), 0.18, (rng.next() - 0.5) * (BLOCK - 3));
          if (place(tree)) placed++;
        }
      }
      if (type === 'river') {
        walk.visible = false; floor.visible = false;
      } else if (type === 'park') {
        // Газон, дорожки, пруд и цветники образуют единый благоустроенный парк.
        floor.material = mat(0x6cb453, { roughness: 1 });
        floor.userData.parkLandscape = true;
        const pathMat = mat(0xd5c8a7, { roughness: 1 });
        const walkway = (w, d) => {
          const p = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, d), pathMat);
          p.position.set(0, 0.115, 0); floor.add(p);
        };
        walkway(1.25, 12.5); walkway(12.5, 1.25);
        const pond = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.55, 0.06, 24), mat(0x67bdd0, { roughness: 0.45 }));
        pond.position.set(0, 0.16, 0); floor.add(pond);
        const fountain = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.4, 0.8, 10), mat(0xe4e0cb));
        fountain.position.set(0, 0.55, 0); floor.add(fountain);
        occupied.push(new THREE.Box3(new THREE.Vector3(-2.6, 0, -2.6), new THREE.Vector3(2.6, 8, 2.6)));
        for (let n = 0; n < 12; n++) {
          const flower = new THREE.Mesh(new THREE.SphereGeometry(0.2, 6, 4), mat([0xe88586, 0xf6d55c, 0xc698db][n % 3]));
          const a = n * Math.PI / 6; flower.position.set(Math.cos(a) * 2.1, 0.18, Math.sin(a) * 2.1); floor.add(flower);
        }
        const bench = box2(new THREE.Group(), 2, 0.5, 0.7, mat(0x8a6f4d), 4.2, 0.45, 3.2);
        place(bench);
        plantTrees(5 + Math.floor(rng.next() * 3));
      } else if (type === 'industrial') {
        // Крупные объекты (в особенности АЗС) занимают квартал целиком.
        const kinds = ['warehouse', 'gas', 'parking', 'garage', 'warehouse'];
        const b = buildBuilding(kinds[Math.floor(rng.next() * kinds.length)], rng, { w: 9, d: 6 });
        b.group.position.set(0, 0.18, 0);
        b.group.rotation.y = Math.floor(rng.next() * 4) * Math.PI / 2;
        if (place(b.group)) block.buildings.push(b);
      } else {
        const spots = [[-3.4, -3.4], [3.4, -3.4], [-3.4, 3.4], [3.4, 3.4]];
        const kinds = type === 'center'
          ? ['office', 'tower', 'hotel', 'shop', 'office', 'tower']
          : ['house', 'house', 'cottage', 'shop', 'school', 'hospital'];
        const n = 2 + Math.floor(rng.next() * 3);
        for (let k = 0; k < n; k++) {
          const b = buildBuilding(kinds[Math.floor(rng.next() * kinds.length)], rng,
            type === 'center' ? { w: 5.4, d: 5.4 } : { w: 5.2, d: 4.4 });
          b.group.position.set(spots[k][0], 0.18, spots[k][1]);
          b.group.rotation.y = Math.floor(rng.next() * 4) * Math.PI / 2;
          if (place(b.group)) block.buildings.push(b);
        }
        if (!block.buildings.length) {
          const fallback = buildBuilding('house', rng);
          fallback.group.position.set(0, 0.18, 0);
          if (place(fallback.group)) block.buildings.push(fallback);
        }
        if (type !== 'center') plantTrees(2);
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
    id: cityId, group, size: CITY_SIZE, roadX, roadZ, intersections, blocks, hazards,
    roadTypeAt(x, z) { return roadTypeAt(x, z, roadX, roadZ, ROAD); },
    addBuilding: addBuildingToBlock, clearBlock,
    blockAt(x, z) {
      return blocks.find((b) => b.type !== 'river' && Math.abs(b.cx - x) <= BLOCK / 2 + 1 && Math.abs(b.cz - z) <= BLOCK / 2 + 1) || null;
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
