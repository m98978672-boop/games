import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.js';
import { CITY_SIZE, ROAD, buildCity } from '../src/city.js';
import { buildCountryside } from '../src/countryside.js';
import { ROUTE_SIZE, migrateRoutePosition } from '../src/routes.js';
import { routeSectionAt, forestBranch } from '../src/world.js';
import { sectionSpeed } from '../src/motion.js';
import { segmentType, ROAD_TYPES } from '../src/road-rules.js';
import { TRUCKS } from '../src/logistics.js';
function rng(seed) { let s=seed; return {next(){s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296}}; }
for(let id=0; id<11; id++) {
  const city=buildCity(new THREE.Scene(),rng(id+1),id);
  const parks=city.blocks.filter(b=>b.type==='park');
  const eligible=city.blocks.filter(b=>b.type!=='river');
  assert.equal(parks.length,Math.max(1,Math.round(eligible.length/18)));
  assert.ok(parks.every(p=>p.group.children[1].userData.parkLandscape));
  assert.ok(city.group.children.filter(o=>o.userData.roadSurface==='horizontal').every(o=>o.userData.roadType!=='gravel'));
  assert.equal(segmentType('horizontal',2,3),'street');
  const road=buildCountryside(new THREE.Scene(),rng(id+10),id);
  assert.equal(road.size, ROUTE_SIZE);
  const old=forestBranch(id,CITY_SIZE,ROAD,road.roadZ[0]), fresh=road.branch;
  const saved={x:old.x+1.7,z:old.stops[2]}, restored=migrateRoutePosition(saved,undefined,id,road.roadZ[0]);
  assert.ok(Math.abs(restored.x-(fresh.x+1.7))<1e-8);assert.equal(restored.z,saved.z);
  assert.equal(routeSectionAt(id,migrateRoutePosition({x:-80,z:road.roadZ[0]},undefined,id,road.roadZ[0]).x,ROUTE_SIZE,ROAD).index,routeSectionAt(id,-80,CITY_SIZE,ROAD).index);
  assert.deepEqual(migrateRoutePosition({x:123,z:-10.5},ROUTE_SIZE,id,road.roadZ[0]),{x:123,z:-10.5});
}
const length=(ROUTE_SIZE-ROAD)/45;
assert.ok(length>40);
for(const truck of Object.values(TRUCKS)) {
  let speed=0, remaining=length, peak=0;
  for(let i=0;i<10000 && remaining>1e-6;i++) {
    speed=sectionSpeed(speed,Math.min(truck.maxSpeed,ROAD_TYPES.highway.limit),remaining,.02);
    peak=Math.max(peak,speed); remaining=Math.max(0,remaining-speed*.02);
  }
  assert.ok(remaining<1e-6);assert.ok(Math.abs(peak-Math.min(truck.maxSpeed,ROAD_TYPES.highway.limit))<1e-6,`${truck.name}: ${peak}`);
}
assert.ok(sectionSpeed(15,ROAD_TYPES.bridge.limit,20,.02)<=ROAD_TYPES.bridge.limit);
console.log('Длинные трассы, разгон, старые сохранения, парки и асфальт проверены');
