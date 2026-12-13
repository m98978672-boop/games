/* Проезжая трасса между соседними городами, одна и та же с обеих сторон. */
import * as THREE from '../vendor/three.module.js';
import { buildBuilding, mat } from './models.js?v=steady-cruise-1';
import { BLOCKS, CITY_SIZE, ROAD, PITCH } from './city.js?v=steady-cruise-1';
import { ruralNetwork, ruralOnRoad, ruralSitePosition, RURAL_SPAN } from './rural.js?v=steady-cruise-1';
import { DEPOTS } from './logistics.js?v=steady-cruise-1';
import { ROUTE_SIZE } from './routes.js?v=steady-cruise-1';
import { GATE_ROW, routeBiomes, routeBiomeAt } from './world.js?v=steady-cruise-1';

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
  group.add(plane(ROUTE_SIZE + 240, 210, 0x729f5a, 0, GATE_Z, 0));
  const biomes = routeBiomes(edge);
  const network = ruralNetwork(edge, ROUTE_SIZE, ROAD, GATE_Z);
  const branch = network.branch;
  const ruralSites = DEPOTS.filter(site => site.remote && site.edge === edge && site.node !== undefined);
  const siteBuildings = ruralSites.map(site => {
    const pos = ruralSitePosition(site, network);
    return { site, x: pos.x + 10, z: pos.z + site.side * 10 };
  });
  const nearSite = (x, z, radius = 7) => siteBuildings.some(site => Math.hypot(x - site.x, z - site.z) < radius);
  // Сцена каждого участка включает полноценные берега/обочины, а не одну
  // растянутую одноцветную полоску. Геометрия повторяется через инстансы.
  const sectionWidth = zoneWidth / 9;
  const treeTrunk = new THREE.CylinderGeometry(0.22, 0.32, 2.2, 6);
  const treeCrown = new THREE.SphereGeometry(1.5, 8, 6);
  const pineCrown = new THREE.ConeGeometry(2, 5.5, 7);
  const treeWood = mat(0x76543a), leafMat = mat(0xffffff, { roughness: 1 });
  const baleGeo = new THREE.CylinderGeometry(0.9, 0.9, 1.5, 10);
  const baleMat = mat(0xc5a45d, { roughness: 1 });
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const mountainGeo = new THREE.ConeGeometry(1, 1, 6);
  const temp = new THREE.Object3D();
  function trees(parent, points, pine = false) {
    if (!points.length) return;
    const trunk = new THREE.InstancedMesh(treeTrunk, treeWood, points.length);
    const crowns = new THREE.InstancedMesh(pine ? pineCrown : treeCrown, leafMat, points.length);
    trunk.castShadow = crowns.castShadow = true;
    const colors = [0x356d3c, 0x43804a, 0x568e4c, 0x698e52];
    points.forEach((p, j) => {
      temp.position.set(p.x, 1.1 * p.scale, p.z); temp.scale.setScalar(p.scale); temp.rotation.set(0, 0, 0); temp.updateMatrix(); trunk.setMatrixAt(j, temp.matrix);
      temp.position.y = (pine ? 4.2 : 3.1) * p.scale; temp.updateMatrix(); crowns.setMatrixAt(j, temp.matrix);
      crowns.setColorAt(j, new THREE.Color(colors[j % colors.length]));
    });
    trunk.instanceMatrix.needsUpdate = true; crowns.instanceMatrix.needsUpdate = true;
    trunk.computeBoundingSphere(); crowns.computeBoundingSphere();
    parent.add(trunk, crowns);
  }
  function distantTrees(section, cx, side, count, pine = false, avoidBranch = false) {
    const points = [];
    for (let n = 0; n < count; n++) {
      // Первые деревья гарантированно видны с дороги на каждом участке.
      const tx = cx - sectionWidth / 2 + 3 + ((n * 7.13 + rng.next() * 3) % (sectionWidth - 6));
      const dist = n < 4 ? 10 + n * 4 + rng.next() * 2 : 27 + rng.next() * 65;
      const tz = GATE_Z + side * dist;
      if (ruralOnRoad(network, tx, tz, -4) || nearSite(tx, tz, 9)) continue;
      if (avoidBranch && side === branch.side && Math.abs(tx - branch.x) < ROAD / 2 + 6 && dist < 52) continue;
      if (avoidBranch && side === branch.side && Math.abs(tx - (branch.x + 8)) < 8 && Math.abs(tz - branch.stops.at(-1)) < 8) continue;
      points.push({ x: tx, z: tz, scale: 0.85 + rng.next() * 0.9 });
    }
    trees(section, points, pine);
  }
  function mountainRocks(section, cx, side) {
    const peakData = [], stoneData = [];
    const rockColors = [0x818777, 0x929383, 0x6b796c, 0xa2a08c];
    for (let n = 0; n < 5; n++) {
      const h = 9 + rng.next() * 14, radius = 5 + rng.next() * 4;
      const x = cx - sectionWidth / 2 + 3 + rng.next() * (sectionWidth - 6), z = GATE_Z + side * (22 + rng.next() * 52);
      if (!ruralOnRoad(network, x, z, -radius - 1) && !nearSite(x, z, radius + 6)) peakData.push({x, z, h, radius});
    }
    for (let n = 0; n < 7; n++) {
      const size = 1 + rng.next() * 2;
      const x = cx - sectionWidth / 2 + 4 + rng.next() * (sectionWidth - 8), z = GATE_Z + side * (10 + rng.next() * 60);
      if (!ruralOnRoad(network, x, z, -size - 1) && !nearSite(x, z, size + 6)) stoneData.push({x, z, size});
    }
    if (peakData.length) {
      const peaks = new THREE.InstancedMesh(mountainGeo, mat(0xffffff), peakData.length);
      peakData.forEach((p, n) => { temp.position.set(p.x, p.h / 2, p.z); temp.scale.set(p.radius, p.h, p.radius); temp.rotation.set(0, n, 0); temp.updateMatrix(); peaks.setMatrixAt(n, temp.matrix); peaks.setColorAt(n, new THREE.Color(rockColors[n % 4])); });
      peaks.castShadow = true; peaks.computeBoundingSphere(); section.add(peaks);
    }
    if (stoneData.length) {
      const stones = new THREE.InstancedMesh(rockGeo, mat(0xffffff), stoneData.length);
      stoneData.forEach((p, n) => { temp.position.set(p.x, p.size * .45, p.z); temp.scale.set(p.size, p.size * .6, p.size); temp.rotation.set(0, n, 0); temp.updateMatrix(); stones.setMatrixAt(n, temp.matrix); stones.setColorAt(n, new THREE.Color(rockColors[n % 4])); });
      stones.castShadow = true; stones.computeBoundingSphere(); section.add(stones);
    }
  }
  biomes.forEach((biome, i) => {
    const left = -(ROUTE_SIZE - ROAD) / 2 + zoneWidth * i;
    const x = left + zoneWidth / 2;
    const zone = new THREE.Group(); zone.name = `biome-${biome}`; zone.userData.biome = biome; zone.userData.index = i; group.add(zone);
    for (let k = 0; k < 9; k++) {
      const cx = left + sectionWidth * (k + .5);
      const section = new THREE.Group(); section.name = `landscape-${i * 9 + k}`;
      section.userData.landscapeSection = i * 9 + k; section.userData.biome = biome; zone.add(section);
      for (const side of [-1, 1]) {
        const terrain = biome === 'forest' ? [0x4d8048, 0x568a4d, 0x5a8d4e][(k + (side > 0)) % 3]
          : biome === 'mountain' ? [0x758961, 0x7a8e68, 0x829270][k % 3]
          : biome === 'river' ? [0x74a566, 0x7dac6b, 0x85ac70][k % 3]
          : [0xb7a85e, 0x94a85e, 0xc2af68, 0x8eaa61][(k * 3 + (side > 0)) % 4];
        // Свободная асфальтовая обочина шириной 2 м остаётся видимой.
        const ground = plane(sectionWidth + .05, 95, terrain, cx, GATE_Z + side * 53, 0.012);
        ground.userData.landscapeSide = side; section.add(ground);
        if (biome === 'field' || biome === 'village') {
          const field = plane(sectionWidth - 4, 29, side > 0 ? 0xc8b56b : 0xaac377, cx, GATE_Z + side * 34, 0.025);
          section.add(field);
          for (let n = 0; n < 6; n++) section.add(box(sectionWidth - 5, .05, .11, side > 0 ? 0x8b804d : 0x728e4b, cx, .06, GATE_Z + side * (24 + n * 3.5)));
          if (biome === 'field') {
            const bales = new THREE.InstancedMesh(baleGeo, baleMat, 2);
            for (let n = 0; n < 2; n++) {
              temp.position.set(cx + (n ? 9 : -9), .9, GATE_Z + side * (15 + n * 4));
              temp.scale.setScalar(1); temp.rotation.set(0, 0, Math.PI / 2); temp.updateMatrix(); bales.setMatrixAt(n, temp.matrix);
            }
            bales.castShadow = true; bales.userData.hayBales = true; bales.computeBoundingSphere(); section.add(bales);
          }
          distantTrees(section, cx, side, 6);
        } else if (biome === 'forest') distantTrees(section, cx, side, 19, (k + (side > 0)) % 3 !== 0, true);
        else if (biome === 'mountain') { mountainRocks(section, cx, side); distantTrees(section, cx, side, 7, true); }
        else { distantTrees(section, cx, side, 7); }
      }
    }
    if (biome === 'river') {
      // Река сопровождает трассу, затем проходит под мостом и уходит на другой берег.
      const length = zoneWidth / 2 - 8;
      const west = plane(length, 11, 0x4c9db6, left + length / 2, GATE_Z - 28, 0.035); west.userData.river = 'west'; zone.add(west);
      const east = plane(length, 11, 0x4c9db6, x + 8 + length / 2, GATE_Z + 28, 0.035); east.userData.river = 'east'; zone.add(east);
      const crossing = plane(16, 67, 0x4c9db6, x, GATE_Z, 0.04); crossing.userData.river = 'bridge'; zone.add(crossing);
      // Разрывы в ограждении оставляют открытым поворот на поперечную дорогу.
      for (const side of [-1, 1]) for (const end of [-1, 1]) {
        const segment = (16 - ROAD - 1) / 2;
        const rail = box(segment, .5, .28, 0xc1c8c3, x + end * (ROAD / 2 + .5 + segment / 2), .6, GATE_Z + side * (ROAD / 2 + .15));
        rail.userData.bridgeRail = true; zone.add(rail);
      }
      // Средняя дорога проходит вдоль русла; ограждение не закрывает магистраль.
      for (const side of [-1, 1]) for (const end of [-1, 1]) {
        const length = (67 - ROAD - 1) / 2;
        const rail = box(.28, .5, length, 0xc1c8c3, x + side * (ROAD / 2 + .15), .6, GATE_Z + end * (ROAD / 2 + .5 + length / 2));
        rail.userData.bridgeRail = true; zone.add(rail);
      }
      // Две местные дороги пересекают русло вдоль трассы по небольшим мостам.
      for (const j of network.junctions.filter(j => j.x > left && j.x < left + zoneWidth && Math.abs(j.x - x) > 8)) {
        const z = GATE_Z + (j.x < x ? -28 : 28);
        for (const side of [-1, 1]) {
          const rail = box(.28, .5, 11, 0xc1c8c3, j.x + side * (ROAD / 2 + .15), .6, z);
          rail.userData.bridgeRail = true; zone.add(rail);
        }
      }
    }
    if (biome === 'village') for (let n = -3; n <= 3; n++) {
      const side = n % 2 ? 1 : -1;
      const hx = x + n * 11, hz = GATE_Z + side * (17 + Math.abs(n) * 1.5);
      if (ruralOnRoad(network, hx, hz, -4)) continue;
      const house = buildBuilding(n % 3 === 0 ? 'cottage' : 'house', rng, { w: 5.2, d: 4.4 });
      house.group.position.set(hx, .1, hz); zone.add(house.group);
    }
  });
  // Дорога поверх земли и воды; видимые перила рядом с мостом.
  group.add(plane(ROUTE_SIZE + 240, ROAD, 0x343a3d, 0, GATE_Z, 0.08));
  for (let x = -ROUTE_SIZE / 2 - 120; x <= ROUTE_SIZE / 2 + 120; x += 8)
    group.add(plane(4, 0.16, 0xf1d88e, x, GATE_Z, 0.1));
  for (const side of [-1, 1]) {
    // Обочинная разметка прерывается на перекрёстках, а не отрезает съезд.
    let from = -ROUTE_SIZE / 2 - 120;
    for (const junction of network.junctions) {
      const to = junction.x - ROAD / 2;
      group.add(plane(to - from, .14, 0xe4e1d4, (from + to) / 2, GATE_Z + side * (ROAD / 2 - .35), .1));
      from = junction.x + ROAD / 2;
    }
    const to = ROUTE_SIZE / 2 + 120;
    group.add(plane(to - from, .14, 0xe4e1d4, (from + to) / 2, GATE_Z + side * (ROAD / 2 - .35), .1));
  }
  // Дорожные столбики и указатели подчёркивают протяжённость настоящей трассы.
  for (let x = -ROUTE_SIZE / 2 + 24; x < ROUTE_SIZE / 2; x += 80) for (const side of [-1, 1]) {
    if (network.xs.some(junctionX => Math.abs(x - junctionX) < ROAD / 2 + 1)) continue;
    const post = box(0.2, 1.2, 0.2, 0xe4e4db, x, 0.6, GATE_Z + side * (ROAD / 2 + 1.2));
    post.userData.highwayMarker = true; group.add(post);
    group.add(box(0.23, 0.2, 0.23, 0xdc4b35, x, 1.08, GATE_Z + side * (ROAD / 2 + 1.2)));
  }
  for (const [x, side] of [[-ROUTE_SIZE / 2 + 30, 1], [ROUTE_SIZE / 2 - 30, -1], [branch.x - 18, branch.side]]) {
    const z = GATE_Z + side * (ROAD / 2 + 3.2);
    group.add(box(0.18, 2.7, 0.18, 0x999f9a, x, 1.35, z));
    const sign = box(4.2, 1.5, 0.2, 0x3a75a3, x, 2.6, z); sign.userData.highwaySign = true; group.add(sign);
  }
  // На концах трассы видны окраины соседних городов, а не край пустой плоскости.
  for (const end of [-1, 1]) for (let n = 0; n < 3; n++) {
    const house = buildBuilding(n === 1 ? 'cottage' : 'house', rng, { w: 5.2, d: 4.4 });
    house.group.position.set(end * (ROUTE_SIZE / 2 - 12 - n * 13), .1, GATE_Z + (n % 2 ? -1 : 1) * (16 + n * 2));
    house.group.userData.cityApproach = true; group.add(house.group);
  }
  // Сетка проезжих ответвлений: по три дороги на биом и две боковые дороги.
  const startX = network.xs[0], endX = network.xs.at(-1);
  for (const side of [-1, 1]) {
    const row = GATE_Z + side * RURAL_SPAN;
    const path = plane(endX - startX + ROAD, ROAD, 0x8a8068, (startX + endX) / 2, row, .12);
    path.userData.ruralRoad = 'side'; group.add(path);
    for (const edgeSide of [-1, 1]) group.add(plane(endX - startX, .11, 0xd6c9ab, (startX + endX) / 2, row + edgeSide * (ROAD / 2 - .3), .13));
  }
  for (const junction of network.junctions) {
    const crossing = new THREE.Group(); crossing.userData.ruralRoad = 'cross'; group.add(crossing);
    for (const end of [-1, 1]) {
      // Асфальт и разметка магистрали остаются видимыми на самом перекрёстке.
      const length = RURAL_SPAN;
      const centerZ = GATE_Z + end * (RURAL_SPAN / 2 + ROAD / 2);
      crossing.add(plane(ROAD, length, 0x8a8068, junction.x, centerZ, .14));
      for (const side of [-1, 1]) crossing.add(plane(.11, length, 0xd6c9ab, junction.x + side * (ROAD / 2 - .3), centerZ, .15));
    }
  }
  const endZ = branch.stops.at(-1);
  const cabin = buildBuilding('cottage', rng, { w: 5, d: 4 });
  cabin.group.position.set(branch.x + 8, .1, endZ); group.add(cabin.group);
  for (const site of siteBuildings) {
    const building = buildBuilding(site.site.id.startsWith('farm') ? 'warehouse' : 'cottage', rng, { w: 5.2, d: 4.4 });
    building.group.position.set(site.x, .1, site.z); building.group.userData.ruralSite = site.site.id; group.add(building.group);
  }
  const roadX = Array.from({ length: BLOCKS + 1 }, (_, i) => -ROUTE_SIZE / 2 + ROAD / 2 + i * (ROUTE_SIZE - ROAD) / BLOCKS);
  const roadZ = Array(BLOCKS + 1).fill(GATE_Z);
  return {
    id: edge, edge, isRoute: true, size: ROUTE_SIZE, group, roadX, roadZ, branch, network, blocks: [], intersections: [], hazards: [],
    biomeAt(x) { return routeBiomeAt(edge, x, ROUTE_SIZE); },
    roadTypeAt(x, z) { if (Math.abs(z - GATE_Z) > ROAD / 2 && ruralOnRoad(network, x, z)) return 'gravel'; return routeBiomeAt(edge, x, ROUTE_SIZE) === 'river' && Math.abs((x + (ROUTE_SIZE - ROAD) / 2) % zoneWidth - zoneWidth / 2) < 8 ? 'highwayBridge' : 'highway'; },
    onRoad(x, z) { return ruralOnRoad(network, x, z); },
    blockAt() { return null; },
  };
}
