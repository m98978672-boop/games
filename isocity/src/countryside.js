/* Проезжая трасса между соседними городами, одна и та же с обеих сторон. */
import * as THREE from '../vendor/three.module.js';
import { buildBuilding, buildTree, mat } from './models.js?v=highways-park-1';
import { BLOCKS, CITY_SIZE, ROAD, PITCH } from './city.js?v=highways-park-1';
import { ROUTE_SIZE } from './routes.js?v=highways-park-1';
import { GATE_ROW, routeBiomes, routeBiomeAt, forestBranch } from './world.js?v=highways-park-1';

const GATE_Z = -CITY_SIZE / 2 + ROAD / 2 + GATE_ROW * PITCH;
function plane(w, d, color, x, z, y = 0.02) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat(color));
  mesh.rotation.x = -Math.PI / 2; mesh.position.set(x, y, z); mesh.receiveShadow = true;
  return mesh;
}
function box(w, h, d, color, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}
export function buildCountryside(scene, rng, edge) {
  const group = new THREE.Group(); group.name = `route-${edge}`; scene.add(group);
  const zoneWidth = (ROUTE_SIZE - ROAD) / 5;
  group.add(plane(ROUTE_SIZE + 8, 118, 0x729f5a, 0, GATE_Z, 0));
  const biomes = routeBiomes(edge);
  const branch = forestBranch(edge, ROUTE_SIZE, ROAD, GATE_Z);
  biomes.forEach((biome, i) => {
    const x = -(ROUTE_SIZE - ROAD) / 2 + zoneWidth * (i + 0.5);
    const zone = new THREE.Group(); zone.name = `biome-${biome}`; zone.userData.biome = biome; zone.userData.index = i; group.add(zone);
    if (biome === 'field' || biome === 'village') {
      for (const side of [-1, 1]) {
        zone.add(plane(zoneWidth - 3, 37, side > 0 ? 0xc5ac58 : 0x96aa59, x, GATE_Z + side * 25, 0.01));
        if (biome === 'field') for (let n = -7; n <= 7; n++) {
          zone.add(box(zoneWidth - 5, 0.08, 0.14, 0x8a7e40, x, 0.08, GATE_Z + side * 25 + n * 2.1));
        }
      }
      if (biome === 'village') for (let n = -1; n <= 1; n++) {
        const house = buildBuilding(n === 0 ? 'cottage' : 'house', rng, { w: 5.2, d: 4.4 });
        house.group.position.set(x + n * 11, 0.1, GATE_Z + (n === 0 ? -14 : 14)); zone.add(house.group);
      }
    } else if (biome === 'forest') {
      for (const side of [-1, 1]) for (let n = 0; n < 120; n++) {
        const tx = x - zoneWidth / 2 + 4 + rng.next() * (zoneWidth - 8);
        const tz = GATE_Z + side * (9 + rng.next() * 40);
        if (Math.abs(tx - branch.x) < ROAD / 2 + 2 && side === branch.side) continue;
        const tree = buildTree(rng, 0.8 + rng.next() * 0.8);
        tree.position.set(tx, 0, tz); zone.add(tree);
      }
    } else if (biome === 'river') {
      zone.add(plane(16, 118, 0x4c9db6, x, GATE_Z, 0.03));
      for (const side of [-1, 1]) {
        zone.add(box(16, 0.5, 0.28, 0xc1c8c3, x, 0.6, GATE_Z + side * (ROAD / 2 + 0.15)));
      }
    } else if (biome === 'mountain') {
      for (const side of [-1, 1]) for (let n = 0; n < 18; n++) {
        const h = 7 + rng.next() * 9;
        const mountain = new THREE.Mesh(new THREE.ConeGeometry(5 + rng.next() * 3, h, 5), mat(n % 2 ? 0x7c8276 : 0x898a79));
        mountain.position.set(x - zoneWidth / 2 + 10 + n * (zoneWidth - 20) / 17, h / 2, GATE_Z + side * (17 + rng.next() * 20)); mountain.castShadow = true; zone.add(mountain);
      }
    }
  });
  // Дорога поверх земли и воды; видимые перила рядом с мостом.
  group.add(plane(ROUTE_SIZE + 8, ROAD, 0x343a3d, 0, GATE_Z, 0.08));
  for (let x = -ROUTE_SIZE / 2; x <= ROUTE_SIZE / 2; x += 8)
    group.add(plane(4, 0.16, 0xf1d88e, x, GATE_Z, 0.1));
  for (const side of [-1, 1]) group.add(plane(ROUTE_SIZE + 8, 0.14, 0xe4e1d4, 0, GATE_Z + side * (ROAD / 2 - 0.35), 0.1));
  // Дорожные столбики и указатели подчёркивают протяжённость настоящей трассы.
  for (let x = -ROUTE_SIZE / 2 + 24; x < ROUTE_SIZE / 2; x += 80) for (const side of [-1, 1]) {
    const post = box(0.2, 1.2, 0.2, 0xe4e4db, x, 0.6, GATE_Z + side * (ROAD / 2 + 1.2));
    post.userData.highwayMarker = true; group.add(post);
    group.add(box(0.23, 0.2, 0.23, 0xdc4b35, x, 1.08, GATE_Z + side * (ROAD / 2 + 1.2)));
  }
  for (const [x, side] of [[-ROUTE_SIZE / 2 + 30, 1], [ROUTE_SIZE / 2 - 30, -1], [branch.x - 18, branch.side]]) {
    const z = GATE_Z + side * (ROAD / 2 + 3.2);
    group.add(box(0.18, 2.7, 0.18, 0x999f9a, x, 1.35, z));
    const sign = box(4.2, 1.5, 0.2, 0x3a75a3, x, 2.6, z); sign.userData.highwaySign = true; group.add(sign);
  }
  // Грунтовая лесная дорога ведёт к удалённой базе, а не к декоративной точке у шоссе.
  const endZ = branch.stops.at(-1);
  group.add(plane(ROAD, Math.abs(endZ - GATE_Z) + ROAD, 0x806f50, branch.x, (endZ + GATE_Z) / 2, 0.11));
  for (const side of [-1, 1]) group.add(plane(0.12, Math.abs(endZ - GATE_Z), 0xd7cba5, branch.x + side * (ROAD / 2 - 0.35), (endZ + GATE_Z) / 2, 0.12));
  const cabin = buildBuilding('cottage', rng, { w: 5, d: 4 });
  cabin.group.position.set(branch.x + 8, 0.1, endZ); group.add(cabin.group);
  const roadX = Array.from({ length: BLOCKS + 1 }, (_, i) => -ROUTE_SIZE / 2 + ROAD / 2 + i * (ROUTE_SIZE - ROAD) / BLOCKS);
  const roadZ = Array(BLOCKS + 1).fill(GATE_Z);
  return {
    id: edge, edge, isRoute: true, size: ROUTE_SIZE, group, roadX, roadZ, branch, blocks: [], intersections: [], hazards: [],
    biomeAt(x) { return routeBiomeAt(edge, x, ROUTE_SIZE); },
    roadTypeAt(x, z) { if (Math.abs(x - branch.x) < ROAD / 2 && Math.abs(z - GATE_Z) > ROAD / 2) return 'gravel'; return routeBiomeAt(edge, x, ROUTE_SIZE) === 'river' && Math.abs((x + (ROUTE_SIZE - ROAD) / 2) % zoneWidth - zoneWidth / 2) < 8 ? 'bridge' : 'highway'; },
    onRoad(x, z) { return Math.abs(z - GATE_Z) < ROAD / 2 - 0.25 || (Math.abs(x - branch.x) < ROAD / 2 - 0.25 && branch.side * (z - GATE_Z) >= -ROAD / 2 && branch.side * (z - endZ) <= ROAD / 2); },
    blockAt() { return null; },
  };
}
