import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.js';
import { ROAD } from '../src/city.js';
import { ROUTE_SIZE } from '../src/routes.js';
import { CITIES, routeBiomes } from '../src/world.js';
import { ruralNetwork, ruralOnRoad, ruralStep, ruralGuide, ruralSitePosition } from '../src/rural.js';
import { laneCenter, nearestRoadLine, lanePoint, alignSavedPosition } from '../src/lanes.js';
import { buildCountryside } from '../src/countryside.js';
import { DEPOTS, offers, initialState, takeJob, startCargoOperation, advanceCargoOperation, restoreState } from '../src/logistics.js';
function rng(seed){let s=seed;return {next(){s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;}}}
const gate=-10.5;
// Проверяем весь путь между остановками, а не только его конечные точки.
function followStep(n, position, target) {
  const guide = ruralGuide(n, position, target);
  assert.ok(guide, `no guidance: ${JSON.stringify({position, target})}`);
  const end = ruralStep(n, position, guide.axis, guide.direction);
  assert.notEqual(end, null, `no road: ${JSON.stringify({position, target, guide})}`);
  const crossAxis = guide.axis === 'x' ? 'z' : 'x', lines = guide.axis === 'x' ? n.rows : n.xs;
  const move = {axis: guide.axis, start: position[guide.axis], distance: Math.abs(end - position[guide.axis]), crossStart: position[crossAxis], lane: laneCenter(guide.axis, guide.direction, nearestRoadLine(lines, position[crossAxis]))};
  assert.ok(move.distance > 0, `no progress: ${JSON.stringify({position, target, guide})}`);
  for (let k = 1; k <= 20; k++) {
    const p = lanePoint(move, position[guide.axis] + (end - position[guide.axis]) * k / 20);
    assert.ok(ruralOnRoad(n, p.x, p.z), `left road: ${JSON.stringify({position, guide, p})}`);
  }
  Object.assign(position, lanePoint(move, end));
}
function travel(n, start, target) {
  const position = {...start};
  for (let i = 0; i < 120; i++) {
    if (Math.hypot(position.x - target.x, position.z - target.z) < 5.5) return position;
    followStep(n, position, target);
  }
  assert.fail(`route did not converge ${JSON.stringify({start, target, position})}`);
}
function travelToExit(n, start, direction) {
  const position = {...start};
  for (let i = 0; i < 120; i++) {
    if (direction * position.x >= n.size / 2 - 3.5 && Math.abs(position.z - n.gateZ) < n.roadWidth / 2 - .25) return;
    followStep(n, position, {direction});
  }
  assert.fail(`exit did not converge ${JSON.stringify({start, direction, position})}`);
}
for(let edge=0;edge<CITIES.length;edge++){
  const network=ruralNetwork(edge,ROUTE_SIZE,ROAD,gate);
  assert.equal(network.junctions.length,15);assert.equal(network.rows.length,3);
  for(let zone=0;zone<5;zone++) assert.equal(network.junctions.filter(j=>Math.floor(j.section/9)===zone).length,3);
  for(const j of network.junctions) for(const row of network.rows) assert.ok(ruralOnRoad(network,j.x,row));
  assert.ok(!ruralOnRoad(network,(network.xs[0]+network.xs[1])/2,gate+25));
  for(const node of [0,4,10,14]) for(const side of [-1,1]) {
    const dest={remote:true,edge,...ruralSitePosition({node,side},network)};
    for(const origin of [{x:-ROUTE_SIZE/2+6,z:gate+1.7},{x:network.xs[6],z:gate+60},{x:network.xs[9],z:gate-60}]) travel(network,origin,dest);
  }
  // Восстановление после сохранения или аварии может оставить грузовик
  // посреди того же участка, где находится нужный съезд.
  for (const junction of network.junctions) for (const offset of [-15, -8, 8, 15]) {
    const origin = { x: junction.x + offset, z: gate + 1.7 };
    const destination = { remote: true, edge, x: junction.x, z: gate + 60 };
    const guide = ruralGuide(network, origin, destination);
    assert.equal(guide.axis, 'x', 'направление ведёт к съезду, а не сквозь поле');
    assert.equal(guide.direction, -Math.sign(offset));
    assert.equal(ruralStep(network, origin, guide.axis, guide.direction), junction.x);
    travel(network, origin, destination);
  }
  const old={remote:true,edge,...ruralSitePosition({},network)};
  travel(network,{x:network.branch.x,z:gate+1.7},old);
  // Покрываем середины дорог, обе полосы, развязки и обе стороны каждой трассы.
  // Проверяем не только подсказку, но и каждый промежуточный шаг до цели.
  const targets = [old, ...[0, 4, 10, 14].map((node, i) => ({
    remote: true, edge, ...ruralSitePosition({node, side: i % 2 ? 1 : -1}, network),
  }))];
  for (const junction of network.junctions) {
    const origins = [
      ...[-19, -8, 0, 8, 19].map(offset => ({x: junction.x + offset, z: gate + 1.7})),
      ...[-55, -30, -10, 10, 30, 55].map(offset => ({x: junction.x + 1.7, z: gate + offset})),
      ...[-1, 1].flatMap(side => [-20, 20].map(offset => ({x: junction.x + offset, z: gate + side * 60 - 1.7}))),
    ].filter(p => ruralOnRoad(network, p.x, p.z));
    for (const origin of origins) {
      for (const target of targets) travel(network, origin, target);
      for (const direction of [-1, 1]) travelToExit(network, origin, direction);
    }
  }
  const restored=alignSavedPosition({x:network.xs[0]-1.7,z:gate-40},-Math.PI/2,{isRoute:true,network});
  assert.equal(restored.x,network.xs[0]+1.7);assert.equal(restored.z,gate-40);
  const road=buildCountryside(new THREE.Scene(),rng(edge+71),edge);
  assert.equal(road.group.children.filter(o=>o.userData.ruralRoad==='cross').length,15);
  assert.equal(road.group.children.filter(o=>o.userData.ruralRoad==='side').length,2);
  assert.equal(road.group.children.filter(o=>o.userData.ruralSite).length,DEPOTS.filter(d=>d.remote&&d.edge===edge&&d.node!==undefined).length);
  assert.deepEqual(road.group.children.filter(o=>o.userData.biome).map(o=>o.userData.biome),routeBiomes(edge));
  road.group.updateMatrixWorld(true);
  road.group.children.filter(o=>o.userData.biome).forEach(zone=>zone.children.filter(o=>o.userData.landscapeSection!==undefined).forEach(section=>section.traverse(mesh=>{
    if(!mesh.isInstancedMesh)return;
    mesh.geometry.computeBoundingBox();const b=mesh.geometry.boundingBox;
    const m=new THREE.Matrix4(), p=new THREE.Vector3(), q=new THREE.Quaternion(), scale=new THREE.Vector3();
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,m);m.decompose(p,q,scale);
      const radius=Math.max((b.max.x-b.min.x)*scale.x,(b.max.z-b.min.z)*scale.z)/2;
      assert.ok(!ruralOnRoad(network,p.x,p.z,-Math.max(.1,radius-.1)), `decoration obstructs country road: ${edge} ${section.name} ${p.x},${p.z}`);
    }
  })));
}
for(const id of ['farm-0','mountain-0','river-2']) {
  const job=offers(initialState()).find(j=>j.to===id);assert.ok(job);
  const s=initialState();assert.equal(takeJob(s,job.id),null);assert(startCargoOperation(s,job.from));advanceCargoOperation(s,999);
  const restored=restoreState(JSON.parse(JSON.stringify(s)));assert(startCargoOperation(restored,id));assert.equal(advanceCargoOperation(restored,999).type,'delivery');assert.equal(restored.completed,1);
}
console.log('Проезжая сеть окружающего мира, навигация, точки доставки и свободные дороги проверены');
