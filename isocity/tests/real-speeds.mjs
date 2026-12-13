import assert from 'node:assert/strict';
import { ROAD_TYPES, permittedSpeed } from '../src/road-rules.js';
import { TRUCKS } from '../src/logistics.js';
import { VEHICLE_KINDS, buildVehicle } from '../src/models.js';
import { sectionSpeed } from '../src/motion.js';
import { trafficSpeedLimit } from '../src/autotravel.js';
import { createClock } from '../../ratcore/src/core/clock.js';
const kmh = n => Math.round(n*3.6);
assert.equal(kmh(ROAD_TYPES.street.limit),60);
assert.equal(kmh(ROAD_TYPES.highway.limit),90);
assert.equal(kmh(ROAD_TYPES.gravel.limit),40);
assert.equal(kmh(ROAD_TYPES.bridge.limit),60);
assert.equal(kmh(ROAD_TYPES.highwayBridge.limit),90);
assert.equal(kmh(permittedSpeed(TRUCKS.pickup.maxSpeed,100,ROAD_TYPES.highway.limit)),90);
assert.equal(kmh(permittedSpeed(TRUCKS.pickup.maxSpeed,0,ROAD_TYPES.highway.limit)),77);
assert.equal(kmh(permittedSpeed(TRUCKS.pickup.maxSpeed,100,ROAD_TYPES.street.limit)),60);
for(const truck of Object.values(TRUCKS)) {
  let speed=0,x=0,peak=0;const limit=permittedSpeed(truck.maxSpeed,100,ROAD_TYPES.highway.limit);
  for(let i=0;i<1000 && x<1200;i++){speed=sectionSpeed(speed,limit,1200-x,.02);x+=speed*.02;peak=Math.max(peak,speed);}
  assert.ok(peak>=limit-.001,`${truck.name}: на свободной трассе ${kmh(peak)} из ${kmh(limit)}`);
  assert.ok(kmh(peak)>=80);
}
for(const [kind,def] of Object.entries(VEHICLE_KINDS)) {
  const vehicle=buildVehicle(kind,{next:()=>.35});
  assert.equal(vehicle.maxSpeed,def.maxSpeed,kind+' — совпадение характеристик');
}
const position={x:0,z:0};const car=(x,z,speed,heading=0)=>({pos:{x,z},heading,speed,v:{length:4,category:'car'}});
const good=trafficSpeedLimit(position,0,5,1.9,[car(35,0,25)],25);
assert.ok(good>=25,'попутная машина на безопасной дистанции не ограничивает 90 км/ч');
assert.ok(trafficSpeedLimit(position,0,5,1.9,[car(12,0,0)],25)<10,'стоящее препятствие ограничивает скорость');
assert.ok(trafficSpeedLimit(position,0,5,1.9,[car(35,0,20,Math.PI)],25)<25,'встречная на полосе обгона учитывается');
assert.equal(trafficSpeedLimit(position,0,5,1.9,[car(5,-3.4,0)],25),Infinity,'соседняя полоса не тормозит');
const clock=createClock({tickHz:60,maxSubsteps:6});let steps=0;
for(let i=0;i<10;i++)clock.advance(.1,()=>steps++);
assert.equal(steps,60,'при 10 FPS симуляция не теряет время');
console.log('Скорости на дороге, повреждения, дистанция и работа часов при 10 FPS проверены');
