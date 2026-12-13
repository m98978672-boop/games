import assert from 'node:assert/strict';
import { highwayCruiseTarget, trafficSpeedLimit } from '../src/autotravel.js';
import { ruralNetwork, ruralSitePosition, ruralOnRoad } from '../src/rural.js';
import { sectionSpeed } from '../src/motion.js';
import { routeSectionAt } from '../src/world.js';
import { ROAD } from '../src/city.js';
import { ROUTE_SIZE } from '../src/routes.js';
const network = ruralNetwork(0, ROUTE_SIZE, ROAD, -10.5);
const city = {isRoute:true, edge:0, size:ROUTE_SIZE, network};
const start = {x:-ROUTE_SIZE / 2 + 5.5, z:network.gateZ + 1.7};
const east = {gate:true, direction:1};
const west = {gate:true, direction:-1};
assert.equal(highwayCruiseTarget(city, start, east, 1), ROUTE_SIZE/2-3);
assert.equal(highwayCruiseTarget(city, start, west, -1), -ROUTE_SIZE/2+3);
assert.equal(highwayCruiseTarget(city, start, east, -1), null);
assert.equal(highwayCruiseTarget(city, { ...start, x: ROUTE_SIZE / 2 - 2 }, east, 1), null, 'не выбираем цель позади автомобиля');
assert.equal(highwayCruiseTarget({isRoute:false}, start, east, 1), null);
assert.equal(highwayCruiseTarget(city, {...start,z:network.rows[0]}, east, 1), null);
const site = {remote:true,edge:0,...ruralSitePosition({node:10,side:1},network)};
assert.equal(highwayCruiseTarget(city, start, site, 1), site.x);
assert.equal(highwayCruiseTarget(city, {...start,x:site.x-1}, site, 1), null);
assert.equal(highwayCruiseTarget(city, start, {...site,edge:1}, 1), null);
const vehicle = {pos:{x:15,z:-8.8}, heading:0, speed:7, v:{length:4,category:'car'}};
assert.ok(trafficSpeedLimit({x:0,z:-8.8}, 0, 4, 1.9, []) === Infinity);
assert.ok(trafficSpeedLimit({x:0,z:-8.8}, 0, 4, 1.9, [vehicle], 13) < 13, 'дистанция до транспорта впереди');
assert.equal(trafficSpeedLimit({x:0,z:-12.2}, 0, 4, 1.9, [vehicle]), Infinity, 'встречная полоса не тормозит грузовик');
assert.equal(trafficSpeedLimit({x:20,z:-8.8}, 0, 4, 1.9, [vehicle]), Infinity, 'транспорт позади не тормозит');
assert.equal(trafficSpeedLimit({x:9,z:-8.8}, 0, 4, 1.9, [{...vehicle,speed:0}]), 0, 'остановка перед препятствием');
for (const direction of [-1, 1]) {
  let x = -direction * (ROUTE_SIZE/2 - 5.5), speed = 0;
  const target = highwayCruiseTarget(city, {x,z:network.gateZ}, direction > 0 ? east : west, direction);
  const sections = new Set(), biomes = new Set(); let peak = 0;
  for (let i = 0; i < 10000 && Math.abs(target-x) > .001; i++) {
    const previous = x, dt = .04;
    speed = sectionSpeed(speed, 13, Math.abs(target-x), dt);
    x += direction * speed * dt; peak = Math.max(peak,speed);
    assert.ok(Math.abs(x-previous) <= 13*dt + 1e-8, 'никаких прыжков между участками');
    assert.ok(ruralOnRoad(network,x,network.gateZ));
    const section = routeSectionAt(0,x,ROUTE_SIZE,ROAD); sections.add(section.index); biomes.add(section.biome);
  }
  assert.equal(sections.size,45); assert.equal(biomes.size,4); assert.equal(peak,13);
}
console.log('Непрерывная поездка в обе стороны: все 45 участков и биомы без пропусков');
