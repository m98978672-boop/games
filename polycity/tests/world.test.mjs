import { PEOPLE_CLEARANCE, pickResident, createResident, hitResident, stepResident, residentAnimation, movingCarImpact } from '../street-life.js';
import { VAN_START, DELIVERY, GARAGE, createDelivery, deliveryAction, deliveryTarget, drive, service, vehicleBlocks } from '../delivery.js';
import { RING, createSparring, startSparring, playerPunch, stepSparring, trainingPulse } from '../sparring.js';
import { floorCount, floorElevation, floorBlocked, dayLighting, buildingInterior, furnitureBlocked } from '../floors.js';
import { pixelStrokes } from '../lettering.js';
import { clipBoxJoints } from '../joints.js';
import { FERRY_STOPS, ferryState, canBoard, arrivalEstimate } from '../ferry.js';
import { makeCar, carPose, stepTraffic, signal } from '../traffic.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createEngine, createRng, createHeadlessWebGL2Context } from '../../ratcore/ratcore.js';
import { createCity, SPAWN, HALF, checked, blocked, inside } from '../world.js';

const engine = createEngine({ modules: ['anim'], heightField: { width: 43, height: 35, cellSize: 10, originX: -230, originY: -170 } });
const T = engine.tools;
const rng = createRng(7742);
const surfaceRecipes = new Map();
const inspected = new Map(), entityMeshes=new Map(), crowdMeshIds=new Set(), pedestrianBodies=[], importedBuildings=new Map(), warningsPlaced=[];
let crowdEntities=0;
const city = createCity({ build: { ...T.build, placeEntity: args=>{if(args.id.startsWith('cc0-building:'))importedBuildings.set(args.id,args.mesh.id);if(args.id.startsWith('cc0-warning:'))warningsPlaced.push(args);if(args.id.startsWith('walk-')){crowdMeshIds.add(args.mesh.id);crowdEntities++;}if(args.id==='walk-0:leg:1'||args.id==='walk-0:shin:1'||args.id==='signals:0:0')entityMeshes.set(args.id,args.mesh);return T.build.placeEntity(args);}, fromRecipe: args => {
  if (args.modelId?.startsWith('base:')) surfaceRecipes.set(args.modelId,args.ops);
  if (['near:-1,0', 'far:-1,0', 'base:1,1', 'base:-1,-1', 'ground', 'walk-1:body', 'cross:0:0:body'].includes(args.modelId)) inspected.set(args.modelId, args.ops);
  if (/^(walk-|cross:|npc:|customer:|police|sparring-partner|dockworker|floor-npc:|taxi-passenger).*:body$/.test(args.modelId)) pedestrianBodies.push(args);
  return T.build.fromRecipe(args);
}}, anim: T.anim }, () => rng.next());

test('одежда прохожих без торчащего воротника и пересекающего тело ремня', () => {
  assert.ok(inspected.get('cross:0:0:body'));
  assert.ok(pedestrianBodies.length>10);
  for (const {modelId:id,ops} of pedestrianBodies) {
    assert.ok(ops?.length,id);
    assert.equal(ops.some(op=>op.args.color==='#d1c5ae' && op.args.w===.25 && op.args.h===.11),false,id);
    assert.equal(ops.some(op=>op.args.color==='#443c35' || op.args.color==='#645449'),false,id);
    assert.equal(ops.some(op=>op.args.color==='#716b5d'),false,id);
  }
});

test('город насчитывает 100 кварталов, безопасный старт и границы', () => {
  assert.equal(city.chunks.length, 100);
  assert.equal(city.map.length, 100);
  assert.equal(blocked(city, SPAWN.x, SPAWN.y), false);
  assert.equal(blocked(city, HALF, 0), true);
  for (const block of city.map.filter(b => b.footprints.length === 2)) {
    const building = block.footprints[0];
    assert.equal(blocked(city, block.x + building.x, block.y + building.y), true);
  }
});

test('пять зданий имеют проход с улицы, но стены непроходимы', () => {
  assert.equal(city.interiors.length, 5);
  for (const place of city.interiors) {
    assert.equal(blocked(city, place.x, place.y - 7.5), false);
    for (let y = place.y - 15; y <= place.y; y += .25) assert.equal(blocked(city, place.x, y), false);
    assert.equal(inside(place, place.x, place.y), true);
    assert.equal(inside(place, place.x, place.y - 9), false);
    assert.equal(blocked(city, place.x + 5, place.y - 7.5), true);
    assert.equal(blocked(city, place.x, place.y + 7.5), true);
  }
});

test('анимации меняются со временем и не выходят за допустимые координаты', () => {
  for (const actor of city.actors) {
    const before = actor.pose(0, 0), after = actor.pose(1.412, 1);
    if (!/^(door-|car-|signal:|cross|ferry|sparring|van-|avatar:|police:|police-car:|effect:)/.test(actor.id)) assert.notDeepEqual(before, after, actor.id);
    for (const state of [before, after]) {
      if (!state) continue;
      assert.ok(Object.values(state).every(Number.isFinite), actor.id);
      assert.ok(Math.abs(state.x) <= 195 && Math.abs(state.y) <= HALF, actor.id);
    }
  }
});

test('WebGL2 рисует только выбранные сущности, сохраняет цвет и кэширует меши', () => {
  const gl = createHeadlessWebGL2Context();
  const matrices = [], vertices = [];
  gl.uniformMatrix4fv = (_, __, matrix) => matrices.push(matrix);
  const upload = gl.bufferData;
  gl.bufferData = (...args) => { vertices.push(args[1]); upload(...args); };
  checked(T.look.setBackend({ backend: 'webgl2', gl }));
  checked(T.look.at({ x: 0, y: -12, h: 3, targetX: 0, targetY: 0, targetH: 3 }));
  const id = city.chunks[0].base;
  const args = { ids: [id, 'absent'], width: 640, height: 360, twoSided: true, fog: [40, 100] };
  const frame = checked(T.look.renderWebGL2(args));
  assert.equal(frame.drawCalls, 1);
  assert.ok(frame.drawnTris > 12);
  assert.ok(matrices[0].every(Number.isFinite));
  const stride = 10;
  const colors = new Set();
  for (let i = 6; i < vertices[0].length; i += stride) colors.add(vertices[0][i]);
  assert.ok(colors.size >= 3);
  checked(T.look.renderWebGL2({ ...args, poses: { [id]: { x: 1, y: 3 } } }));
  assert.notDeepEqual(matrices[0], matrices[1]);
  assert.equal(vertices.length, 1);
});


test('120 секунд движения без пересечений кузовов и с остановками у красного', () => {
  const cars = Array.from({ length: 56 }, (_, i) => makeCar(i));
  let stopped = false, moved = false;
  for (let n = 1; n <= 7200; n++) {
    const t = n / 60;
    const before = cars[0].progress;
    stepTraffic(cars, t, 1 / 60);
    stopped ||= signal(t) !== 'north' && cars[0].progress === before;
    moved ||= signal(t) === 'north' && cars[0].progress !== before;
    const poses = cars.map(carPose);
    for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i], b = cars[j], p = poses[i], q = poses[j];
      const w = (a.alongY ? .9 : 1.75) + (b.alongY ? .9 : 1.75);
      const d = (a.alongY ? 1.75 : .9) + (b.alongY ? 1.75 : .9);
      assert.ok(Math.abs(p.x - q.x) >= w || Math.abs(p.y - q.y) >= d, `cars ${i}/${j} at ${t}`);
    }
  }
  assert.ok(stopped && moved);
});

test('причалы достижимы пешком, паром ждёт пассажира и идёт до следующего причала', () => {
  for (const stop of FERRY_STOPS) {
    for (let x = stop.x; x < -154; x += .2) assert.equal(blocked(city, x, stop.y), false);
  }
  for (const [time, index] of [[2,0], [27,1], [52,2], [77,1], [102,0]]) {
    const stop = FERRY_STOPS[index], departed = ferryState(time + 11), arrived = ferryState(time + 25);
    assert.ok(canBoard(ferryState(time), stop.x, stop.y));
    assert.equal(canBoard(ferryState(time), stop.x + 3, stop.y), false);
    assert.equal(canBoard(departed, stop.x, stop.y), false);
    assert.equal(arrivalEstimate(time, arrived.index), 23);
    assert.equal(arrived.index, ferryState(time).nextIndex);
    assert.ok(canBoard(arrived, FERRY_STOPS[arrived.index].x, FERRY_STOPS[arrived.index].y));
  }
});

test('стык коробок обрезается в точности, без пересечения, зазора и потери материала', () => {
  const block = (x, y, z, w, h, d, color) => ({ tool: 'build.primitive', args: { shape: 'box', w, h, d, color }, offset: [x,y,z] });
  const first = block(0,0,0,4,4,4,'#eeeeee');
  const trim = block(2,1,0,2,2,2,'#123456');
  const edge = block(-3,0,0,2,4,4,'#939393');
  const pieces = clipBoxJoints([first, trim, edge]);
  const coords = ({args:{w,h,d},offset:[x,y,z]}) => [[x-w/2,y,z-d/2],[x+w/2,y+h,z+d/2]];
  for (let i = 0; i < pieces.length; i++) for (let j = i + 1; j < pieces.length; j++) {
    const [a,b] = coords(pieces[i]), [c,d] = coords(pieces[j]);
    assert.ok(a.some((low, axis) => Math.min(b[axis], d[axis]) - Math.max(low, c[axis]) <= 1e-7));
  }
  const total = pieces.reduce((sum,{args:{w,h,d}}) => sum + w*h*d, 0);
  assert.equal(total, 64 + 8 + 32 - 4);
  assert.deepEqual(pieces.find(p => p.args.color === '#123456'), trim);
});

test('у пешеходов две руки, две ноги и согласованный шаг', () => {
  const actors = new Map(city.actors.map(a => [a.id, a]));
  const people = city.actors.filter(a => /^(walk-|cross:).*:body$/.test(a.id));
  assert.ok(people.length >= 150, `only ${people.length} pedestrians`);
  for (const person of people) {
    const id = person.id.replace(/:body$/, '');
    // Pick a walking frame: an occasional stopped shoe-adjustment is not gait.
    const t=[25,26,27,28,29,30].find(t=>{
      const body=person.pose(t),arm=actors.get(`${id}:arm:-1`).pose(t),leg=actors.get(`${id}:leg:-1`).pose(t);
      const other=actors.get(`${id}:arm:1`).pose(t);
      return (arm.pitchDeg-body.pitchDeg)*(leg.pitchDeg-body.pitchDeg)<-1e-8 && Math.abs(arm.pitchDeg+other.pitchDeg-2*body.pitchDeg)<1e-8;
    });
    assert.notEqual(t,undefined,id);
    const body=person.pose(t),left=actors.get(`${id}:arm:-1`).pose(t),right=actors.get(`${id}:arm:1`).pose(t);
    assert.ok(Math.abs(left.pitchDeg + right.pitchDeg - 2*body.pitchDeg) < 1e-8);
    assert.ok(actors.has(`${id}:leg:1`));
    assert.ok(Math.abs(Math.hypot(left.x - right.x, left.y - right.y)-.410)<1e-8);
  }
});

test('маршруты пешеходов обходят фасады, фонари и других прохожих', () => {
  const people = city.actors.filter(a => /^(walk-|cross:).*:body$/.test(a.id));
  for (let t = 0; t < 180; t += .125) {
    const poses = people.map(person => person.pose(t));
    for (let i = 0; i < poses.length; i++) {
      const p = poses[i];
      assert.equal(blocked(city, p.x, p.y, .37), false, `${people[i].id} at ${t} (${p.x}, ${p.y})`);
      for (let j = i + 1; j < poses.length; j++) {
        const q = poses[j];
        assert.ok(Math.hypot(p.x - q.x, p.y - q.y) >= .74, `${people[i].id} / ${people[j].id} at ${t}`);
      }
    }
  }
});


test('стыки стен и крыши галереи закрыты в обеих детализациях, проход сохранён', () => {
  for (const [id, ops] of [...inspected].filter(([id]) => id.startsWith('near:') || id.startsWith('far:'))) {
    const solid = (x, h, y) => ops.some(({args,offset:[a,b,c]}) => args.shape === 'box' &&
      Math.abs(x - a) < args.w / 2 + 1e-8 && h >= b - 1e-8 && h <= b + args.h + 1e-8 && Math.abs(-y - c) < args.d / 2 + 1e-8);
    for (let h = .3; h <= 6; h += .025) {
      for (const [x,y] of [[-8,7.5], [8,7.5], [-7.98,-7.5], [7.98,-7.5]]) assert.ok(solid(x,h,y), `${id}: hole at ${x},${h},${y}`);
    }
    for (let x = -7.9; x < 8; x += .05) assert.ok(solid(x, 5.95, -7.5));
    assert.equal(solid(0, 1.5, -7.5), false);
    assert.ok(solid(0, 3.55, -7.5));
  }
  assert.ok(inspected.has('near:-1,0') && inspected.has('far:-1,0'));
});

test('пиксельные буквы вывески укладываются в пятистрочную сетку', () => {
  const strokes = pixelStrokes('ПОЛИС 32', .1);
  assert.ok(strokes.length > 30);
  assert.deepEqual([...new Set(strokes.map(s => Math.round(s.h * 10)))].sort(), [0,1,2,3,4]);
  for (const s of strokes) assert.ok(s.w >= .1 && Math.abs(s.x) < 2.4);
});


test('краска букв и тени лежат заподлицо, без второго слоя', () => {
  const gallery = inspected.get('near:-1,0');
  const glyphs = gallery.filter(op => op.args.color === '#f6ebd0');
  assert.ok(glyphs.length > 30);
  for (const op of glyphs) assert.ok(Math.abs(op.offset[2] + op.args.d / 2 - 9.98) < 1e-7);
  const pavement = inspected.get('base:1,1');
  const shade = pavement.filter(op => ['#959990', '#9da096', '#a6a99e'].includes(op.args.color));
  assert.ok(shade.length > 0);
  for (const op of shade) {
    assert.ok(Math.abs(op.offset[1] + op.args.h - .25) < 1e-7);
    const [x,y,z] = op.offset;
    const layers = pavement.filter(({args,offset:[a,b,c]}) => Math.abs(x-a)<args.w/2-1e-8 &&
      Math.abs(z-c)<args.d/2-1e-8 && y+.005>b && y+.005<b+args.h);
    assert.equal(layers.length, 1);
  }
});


test('разметка рисуется только на меше дороги, без геометрии поверх асфальта', () => {
  assert.equal(inspected.get('ground').length, 1);
  assert.ok(inspected.get('base:1,1').every(op => !['#d9c28b', '#bbc0b8'].includes(op.args.color)));
  const gl = createHeadlessWebGL2Context(), state = [];
  gl.uniform3f = (uniform, ...v) => { if (uniform?.name === 'u_gridRoad' || uniform === 'u_gridRoad') state.push(v); };
  gl.getUniformLocation = (_, name) => name;
  checked(T.look.setBackend({ backend: 'webgl2', gl }));
  checked(T.look.renderWebGL2({ ids: ['ground', 'base:1,1'], gridRoad: [32, 4.5, .12] }));
  assert.deepEqual(state, [[32, 4.5, .12], [0, 0, 0]]);
});

test('освещение дороги ограничивает число движущихся теней, а рисунок включается только для тротуаров', () => {
  const gl = createHeadlessWebGL2Context(), uniforms = new Map(), paving = [];
  gl.getUniformLocation = (_, name) => name;
  gl.uniform1i = (name, value) => {
    uniforms.set(name, value);
    if (name === 'u_paving') paving.push(value);
  };
  gl.uniform3fv = (name, value) => uniforms.set(name, [...value]);
  checked(T.look.setBackend({ backend: 'webgl2', gl }));
  const args = { ids: ['ground', 'base:1,1', 'near:1,1'], gridRoad: [32, 4.5, .12] };
  const shadows = Array.from({ length: 30 }, (_, i) => i / 2);
  assert.equal(checked(T.look.renderWebGL2({ ...args, roadShadows: shadows })).drawCalls, 3);
  assert.equal(uniforms.get('u_shadowCount'), 8);
  assert.deepEqual(uniforms.get('u_roadShadows[0]'), shadows.slice(0, 24));
  assert.deepEqual(paving, [0, 1, 0]);
  checked(T.look.renderWebGL2(args));
  assert.equal(uniforms.get('u_shadowCount'), 0);
});

test('у каждого здания достижимый вход, комнаты всех этажей используют общий план', () => {
  const towers = city.map.filter(block => block.footprints.length === 2).length * 2;
  assert.equal(city.entries.length, towers + city.interiors.length);
  for (const entry of city.entries) {
    assert.ok(entry.floors >= 1 && Number.isInteger(entry.floors), entry.name);
    assert.equal(blocked(city, entry.x, entry.y), false, entry.name);
  }
  assert.equal(city.floorCache.size, 0);
  const [a,b] = city.entries.filter(e => !e.walkIn);
  const floorA = city.getFloor(a), floorB = city.getFloor(b);
  assert.equal(city.getFloor(a), floorA);
  assert.notEqual(floorA.id, floorB.id);
  assert.notDeepEqual(floorA.style, floorB.style);
  for (const entry of city.entries.filter(e => !e.walkIn)) {
    const layout = buildingInterior(entry.id);
    assert.ok(layout.furniture.length === 4);
    assert.ok(furnitureBlocked(layout, layout.furniture[0].x, layout.furniture[0].y));
    assert.equal(furnitureBlocked(layout, 0, -5.85), false);
  }
  assert.ok(city.entries.some(entry => entry.floors > 5));
  assert.equal(floorCount(12.8), 4);
  assert.equal(floorElevation(5), 12.6);
  for (const s of [-1, 1]) for (const y of [-3.5, 3.5]) {
    for (let x = 0; x <= 4.7; x += .1) assert.equal(floorBlocked(s*x,y), false);
    assert.ok(floorBlocked(s*2, 0));
    assert.ok(floorBlocked(s*7.05, y));
  }
});

test('городской цикл проходит ночь, рассвет и день и возвращается без скачка', () => {
  assert.ok(dayLighting(40).sun > .95); // полдень
  assert.ok(dayLighting(160).sun < .05); // полночь
  assert.deepEqual(dayLighting(14), dayLighting(254));
  assert.equal(dayLighting(20,1).minutes, 720);
  assert.equal(dayLighting(20,2).minutes, 0);
});


test('спарринг: замах, блок, HP, победа и выход за пределы площадки', () => {
  assert.equal(blocked(city,RING.x,RING.y),false);
  const state = createSparring(), p = {x:RING.x,y:RING.y,yaw:0};
  assert.equal(playerPunch(state,p,0),null);
  startSparring(state,0);
  assert.equal(stepSparring(state,p,.6,false),'warn');
  assert.equal(stepSparring(state,p,1.14,true),'guard');
  assert.equal(state.hp,96);
  assert.equal(playerPunch(state,{...p,yaw:Math.PI},1.2),'miss');
  assert.equal(playerPunch(state,p,1.3),null);
  for (let i=0;i<6;i++) playerPunch(state,p,2+i*.55);
  assert.equal(state.result,'win');
  assert.equal(state.opponent,0);
  startSparring(state,7);
  assert.equal(stepSparring(state,{...p,x:p.x+4},8,false),'left');
  startSparring(state,10);
  for (let i=0;i<6;i++) { stepSparring(state,p,11+i*2,false); stepSparring(state,p,12+i*2,false); }
  assert.equal(state.result,'loss');
  assert.equal(state.hp,0);
});


test('новый RatCore загружает раскраску плиты и рисует её без отдельной накладки', () => {
  const { surface } = city.getFloor(city.entries.find(e => !e.walkIn));
  const gl = createHeadlessWebGL2Context();
  const uploads = [];
  const upload = gl.bufferData;
  gl.bufferData = (...args) => { uploads.push(args[1]); upload(...args); };
  checked(T.look.setBackend({ backend: 'webgl2', gl }));
  checked(T.look.at({ x: 0, y: -5, h: 2, targetX: 0, targetY: 0, targetH: 1 }));
  const frame = checked(T.look.renderWebGL2({ ids: [surface], width: 320, height: 180, twoSided: true }));
  assert.equal(frame.drawCalls, 1);
  const data = uploads.find(a => a instanceof Float32Array);
  const colors = new Set();
  for (let i = 6; i < data.length; i += 10) colors.add([...data.slice(i,i+3)].join(','));
  assert.ok(colors.size >= 4);
});


test('курьерский маршрут проходим, останавливает фургон у препятствия и требует двух передач', () => {
  const van=createDelivery(), p={...SPAWN};
  const collides=(x,y,r)=>blocked(city,x,y,r);
  assert.equal(deliveryTarget(van).name,'Фургон редакции');
  assert.equal(deliveryAction(van,p,collides),'start');
  assert.equal(deliveryTarget(van),DELIVERY[0]);
  for(let i=0;i<60;i++) drive(van,1/60,1,0,collides);
  assert.ok(van.y>VAN_START.y+2);
  assert.equal(deliveryAction(van,p,collides),'moving');
  for(const [index,target] of DELIVERY.entries()) {
    for(let i=0;i<500 && van.y<target.y-3;i++) drive(van,1/60,1,0,collides);
    for(let i=0;i<120;i++) drive(van,1/60,0,0,collides);
    assert.equal(deliveryAction(van,p,collides),index?'finish':'pickup');
    assert.ok(blocked(city,6.17,target.y+1.5), 'стойка имеет коллизию');
  }
  assert.equal(deliveryAction(van,p,collides),'exit');
  assert.equal(van.driving,false);
  Object.assign(van,{x:0,y:0,yaw:0,speed:12});
  drive(van,1/60,1,0,()=>true);
  assert.equal(van.speed,0);
  assert.equal(van.y,0);
  const trafficCar={alongY:true,direction:1,lane:van.x,progress:156.3};
  stepTraffic([trafficCar],0,1/60,van);
  assert.equal(trafficCar.progress,156.3);
});


test('ручник, ущерб, ремонт и эвакуация сохраняют груз', () => {
  const free=()=>false, wall=()=>true, van=createDelivery();
  Object.assign(van,{speed:14,driving:true,phase:2});
  drive(van,1/60,1,0,free,true);
  assert.ok(van.speed<13);
  assert.equal(van.braking,true);
  const damage=drive(van,1/60,1,0,wall);
  assert.ok(damage>20);
  assert.equal(van.condition,100-damage);
  assert.equal(van.speed,0);
  drive(van,1/60,1,0,wall);
  assert.equal(van.condition,100-damage,'касание на малой скорости не повреждает кузов');
  assert.equal(service(van),'');
  van.condition=0;
  drive(van,1/60,1,0,free);
  assert.equal(van.speed,0);
  assert.equal(service(van,wall),'busy');
  assert.equal(service(van,free),'tow');
  assert.equal(van.condition,100);
  assert.equal(van.phase,2);
  assert.equal(van.y,GARAGE.y);
  van.condition=65;
  assert.equal(service(van),'repair');
  van.yaw=Math.PI/2;
  assert.ok(vehicleBlocks(van,van.x+1.72,van.y));
  assert.equal(vehicleBlocks(van,van.x,van.y+1.6),false);
});

test('парки сохраняют скамьи и открытый проход без случайных сооружений', () => {
  const parks=city.map.filter(b=>b.isPark);
  assert.ok(parks.length>=12);
  for(const {x,y} of parks){
    assert.ok(blocked(city,x-5,y+2));
    assert.ok(blocked(city,x+5,y+2));
    assert.equal(blocked(city,x,y-5),false);
    assert.equal(blocked(city,x-5,y-5),false);
  }
  const trees=inspected.get('base:-1,-1').filter(op=>op.tool==='build.indexed');
  assert.ok(trees.length>=8, 'каждое дерево состоит из частей Kenney');
  for(const t of trees) assert.ok(t.args.positions.length>0 && t.args.indices.length>0);
});

test('прохожий останавливается у игрока, а удар меняет анимацию и ненадолго останавливает маршрут',()=>{
  const state=createResident(), motion=t=>({x:0,y:t}), player={x:0,y:1,yaw:0};
  stepResident(state,motion,.4,.1,(x,y)=>Math.hypot(x-player.x,y-player.y)<PEOPLE_CLEARANCE);
  assert.equal(state.delay,.1);
  assert.equal(residentAnimation(state,.4,1).gait,0);
  state.hitAt=.4;
  const hurt=residentAnimation(state,.7,1);
  assert.ok(hurt.lean<0 && hurt.left<-35);
  stepResident(state,motion,.7,.1,()=>false);
  assert.equal(state.delay,.2);
  assert.equal(residentAnimation(state,1.5,1).gait,1);
  const nearby={pose:()=>({x:0,y:2})}, behind={pose:()=>({x:0,y:.2})};
  assert.equal(pickResident([behind,nearby],player,0),nearby);
  const repeated=createResident();
  assert.equal(hitResident(repeated,1),'flinch');
  assert.equal(hitResident(repeated,1.5),'flinch');
  assert.equal(hitResident(repeated,2),'stunned');
  assert.ok(residentAnimation(repeated,3,1).drop>.3);
  assert.equal(residentAnimation(repeated,5,1).gait,1);
  const person=city.people[0], before=person.pose(1.4).y;
  person.hit(1);
  assert.ok(person.pose(1.4).pitchDeg<0);
  person.step(1.4,.016,()=>false);
  assert.notEqual(person.pose(1.4).y,before);
});

test('движущийся автомобиль наносит урон, стоящий и перенос по кольцу — нет',()=>{
  const p={x:2.15,y:0}, dt=1/60;
  const from={x:2.15,y:-2.1,yawDeg:0}, to={...from,y:-1.96};
  assert.ok(movingCarImpact(from,to,p,dt).damage>=30);
  assert.equal(movingCarImpact(from,to,{...p,x:4},dt),null);
  assert.equal(movingCarImpact(to,to,p,dt),null);
  assert.equal(movingCarImpact({...from,y:159.9},{...to,y:-159.9},p,dt),null);
  const car={alongY:true,direction:1,lane:2.15,progress:157.55};
  stepTraffic([car],1,dt,null,[p]);
  assert.equal(car.progress,157.55);
});

test('вместо случайных предметов — выборочные уличные урны, ящики и столбики',()=>{
  assert.equal(city.chunks.some(c=>c.nearProps.some(id=>id.startsWith('park-photo'))),false);
  assert.ok(city.chunks.filter(c=>c.nearProps.length>0).length<40);
  assert.ok(city.streetLabels.length>=10);
  assert.ok(city.streetLabels.every(p=>['Скамейка','Почтовый ящик','Урна с крышкой','Ограничительный столбик'].includes(p.name)));
});

test('тренировочный импульс ограничен площадкой, направлением и паузой; партнёр падает и встаёт',()=>{
  const state=createSparring(), p={x:RING.x,y:RING.y,yaw:0};
  assert.equal(trainingPulse(state,p,0,false),null);
  startSparring(state,0);
  assert.equal(trainingPulse(state,p,.1,true),'miss');
  assert.equal(trainingPulse(state,p,.2,false),null);
  assert.equal(trainingPulse(state,{...p,yaw:Math.PI},1,false),'miss');
  for (let i=2;i<5;i++) assert.equal(trainingPulse(state,p,i,false),'hit');
  assert.equal(trainingPulse(state,p,5,false),'win');
  const body=city.actors.find(a=>a.id==='sparring-partner:body');
  city.sparPose.fallAt=5;
  assert.ok(body.pose(5.8).pitchDeg<-60);
  assert.equal(body.pose(8).pitchDeg,0);
  city.sparPose.fallAt=-Infinity;
});

test('старт вне машин и твёрдых объектов, дорожные предметы подписаны',()=>{
  assert.equal(blocked(city,SPAWN.x,SPAWN.y,.62),false);
  assert.equal(vehicleBlocks(city.van,SPAWN.x,SPAWN.y,.62),false);
  assert.ok(Math.hypot(SPAWN.x-city.van.x,SPAWN.y-city.van.y)<3.1);
  assert.ok(city.streetLabels.length>=10 && city.streetLabels.length<50);
  assert.ok(city.streetLabels.every(p=>p.name && blocked(city,p.x,p.y)));
});

test('магазины направляют к тротуару и имеют свободный проход с улицы',async()=>{
  const {SHOPS,shopEntrance}=await import('../economy.js');
  for(const s of SHOPS){
    const door=shopEntrance(s);
    for(let y=s.y-15;y<=s.y-4;y+=.25)assert.equal(blocked(city,door.x,y,.40),false,s.name);
    assert.equal(city.retailDisplays.filter(p=>Math.abs(p.x-s.x)<7 && Math.abs(p.y-s.y)<7).length,3);
  }
  assert.ok(blocked(city,6.74,-20));
  assert.equal(blocked(city,5.14,-20,.38),false);
});

test('тайники достижимы, награда сохраняется и не выдаётся повторно',async()=>{
  const {STASHES,restoreStashes,collectStash}=await import('../side-activities.js');
  const found=restoreStashes([99,null]);
  for(const [i,p] of STASHES.entries()){
    assert.equal(blocked(city,p.x,p.y,.33),false,`stash ${i}`);
    assert.equal(collectStash(found,p.x,p.y),i===STASHES.length-1?100:20);
  }
  assert.equal(collectStash(restoreStashes([...found]),STASHES[0].x,STASHES[0].y),0);
});

test('пеший маршрут от старта до Южного причала обходит геометрию города',async()=>{
  const {findRoute,clearSegment}=await import('../navigation.js');
  const target=FERRY_STOPS[0], collision=(x,y,r)=>blocked(city,x,y,r);
  const path=findRoute(SPAWN,target,collision);
  assert.ok(path,'маршрут до причала должен существовать');
  for(let i=1;i<path.length;i++)assert.ok(clearSegment(path[i-1],path[i],collision),`сегмент ${i}`);
});

test('докер стоит на доступном Южном причале и имеет видимую модель',()=>{
  const worker=city.people.find(p=>p.id==='dockworker');
  assert.ok(worker);
  const p=worker.pose(0);
  assert.equal(blocked(city,p.x,p.y,.33),false);
  assert.ok(Math.hypot(p.x-FERRY_STOPS[0].x,p.y-FERRY_STOPS[0].y)<3.2);
  assert.ok(city.actors.some(a=>a.id==='dockworker:body'));
});

test('маршрут заезда проходит по бульвару с габаритом фургона',async()=>{
  const {RACE_POINTS}=await import('../races.js');
  for(let y=-20;y<=120;y+=.25)
    assert.equal(blocked(city,2.4,y,.94),false,`дорога перекрыта на y=${y}`);
  assert.ok(RACE_POINTS.every(p=>!blocked(city,p.x,p.y,.94)));
});


test('персонаж скрывается от первого лица и анимирует конечности при движении',()=>{
  const actor=id=>city.actors.find(a=>a.id===id);
  assert.equal(actor('avatar:body').pose(),null);
  Object.assign(city.avatar,{visible:true,x:4,y:5,yaw:0,stride:Math.PI/2,walking:true});
  const body=actor('avatar:body').pose();assert.equal(body.x,4);assert.equal(body.y,5);assert.ok(body.yawDeg===0);
  const left=actor('avatar:arm:-1').pose(),right=actor('avatar:arm:1').pose();
  assert.equal(left.pitchDeg,-24);assert.equal(right.pitchDeg,24);
  city.avatar.visible=false;
});


test('бывшие выставочные здания больше не содержат вращающихся экспонатов',()=>{
  assert.ok(city.interiors.every(place=>!['ГАЛЕРЕЯ','АРХИВ','ПАВИЛЬОН','МУЗЕЙ'].includes(place.kind)));
  assert.equal(city.actors.some(a=>a.id.startsWith('exhibit-')||a.id.startsWith('beacon-')),false);
  for(const entry of city.interiors)assert.ok(city.entries.some(e=>e.walkIn && e.name===entry.name));
});

test('персонажи магазинов и миссий стоят вне статических стен и имеют модели',async()=>{
  const {CITY_NPCS,FLOOR_NPC}=await import('../npcs.js');
  assert.equal(CITY_NPCS.length,7);
  for(const npc of CITY_NPCS){
    assert.equal(blocked(city,npc.x,npc.y,.33),false,`${npc.id} занят мебелью`);
    assert.ok(city.people.find(p=>p.id===`npc:${npc.id}`));
    assert.ok(city.actors.find(a=>a.id===`npc:${npc.id}:body`));
  }
  for(const entry of city.entries.filter(e=>!e.walkIn))
    assert.equal(furnitureBlocked(buildingInterior(entry.id),FLOOR_NPC.x,FLOOR_NPC.y,.5),false,entry.name);
  assert.ok(city.actors.find(a=>a.id===`floor-npc:${FLOOR_NPC.id}:body`));
});


test('пассажир такси появляется у свободных точек посадки',async()=>{
  const {TAXI_TRIPS}=await import('../taxi.js');
  assert.ok(city.actors.find(a=>a.id==='taxi-passenger:body'));
  for(const trip of TAXI_TRIPS) assert.equal(blocked(city,-5.6,trip.from.y,.33),false);
});

test('маршруты покупателей к магазинам и обратно обходят статическую мебель',async()=>{
  const {SHOPS}=await import('../economy.js');
  const {shopCustomerRoute}=await import('../shop-customers.js');
  for(const shop of SHOPS){
    const path=shopCustomerRoute(shop);
    for(let t=0;t<100;t+=.08){const p=path(t);assert.equal(blocked(city,p.x,p.y,.4),false,`${shop.id} at ${t}`);}
    assert.ok(city.people.find(p=>p.id===`customer:${shop.id}`));
    for(const n of [0,1]){
      const shopper=city.people.find(p=>p.id===`customer:${shop.id}:browse${n}`);
      assert.ok(shopper);
      for(const t of [0,10,100]){
        const p=shopper.pose(t);
        assert.equal(blocked(city,p.x,p.y,.4),false,`${shop.id} browse ${n}`);
        assert.ok(p.y>shop.y-5);
      }
    }
    assert.ok(city.actors.find(a=>a.id===`customer:${shop.id}:shin:1`));
  }
});


test('стойки светофоров включены в рендер, бедро находится ниже тазобедренного шарнира',()=>{
  for(const point of ['0:0','0:32','-32:0','32:0'])assert.ok(city.extras.includes(`signals:${point}`));
  assert.equal(checked(T.build.inspect({mesh:entityMeshes.get('signals:0:0')})).defects.tJunctions,0);
  const thigh=entityMeshes.get('walk-0:leg:1').bounds,shin=entityMeshes.get('walk-0:shin:1').bounds;
  assert.ok(thigh.minY<-.24 && Math.abs(thigh.maxY)<.001,JSON.stringify(thigh));
  assert.ok(shin.minY<-.29 && Math.abs(shin.maxY)<.001,JSON.stringify(shin));
  const hip=city.actors.find(a=>a.id==='walk-0:leg:1').pose(10);
  const knee=city.actors.find(a=>a.id==='walk-0:shin:1').pose(10);
  assert.ok(hip.h>knee.h);
});

test('суставы совпадают с трансформацией RatCore при поворотах, шаге и наклоне',()=>{
  const actors=new Map(city.actors.map(a=>[a.id,a]));
  // Multiplication by the renderer's yaw/pitch model matrix, converted back
  // from scene coordinates [x,h,-y] to world coordinates [x,y,h].
  const transform=(p,lx,ly,lz=0)=>{
    const yaw=p.yawDeg*Math.PI/180, pitch=(p.pitchDeg||0)*Math.PI/180;
    const c=Math.cos(yaw),s=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
    return {x:p.x+c*lx+s*sp*ly+s*cp*lz,
      y:p.y+s*lx-c*sp*ly-c*cp*lz,h:p.h+cp*ly-sp*lz};
  };
  const close=(actual,expected,label)=>{
    for(const k of ['x','y','h'])assert.ok(Math.abs(actual[k]-expected[k])<1e-8,`${label} ${k}: ${actual[k]} != ${expected[k]}`);
  };
  function check(id,t){
    const body=actors.get(`${id}:body`).pose(t);
    for(const side of [-1,1]){
      for(const [limb,lateral,pivot] of [['arm',.205,1.046],['leg',.109,.565]]){
        const part=actors.get(`${id}:${limb}:${side}`).pose(t);
        close(part,transform(body,side*lateral,pivot),`${id}:${limb}:${side}`);
        if(limb==='leg') close(actors.get(`${id}:shin:${side}`).pose(t),transform(part,0,-.25),`${id}:knee:${side}`);
      }
    }
  }
  city.officer.moving=true;
  for(const yaw of [0,45,90,135,180,270]){
    city.officer.yawDeg=yaw;
    for(const t of [0,.14,.35,.7,1.2])check('police',t);
  }
  const resident=city.people.find(p=>p.id==='walk-0');
  resident.hit(10);check('walk-0',10.08);check('walk-0',10.4);
  city.officer.moving=false;
});

test('чужой седан и сервис доступны без статических препятствий',()=>{
 const car=city.fleet.find(c=>c.id==='sedan');assert.ok(car);
 for(const d of [-1.03,0,1.03]) assert.equal(blocked(city,car.x,car.y+d,.94),false);
 assert.equal(blocked(city,car.x+2.05,car.y,.33),false);
 assert.equal(blocked(city,GARAGE.x,GARAGE.y,2.02),false);
});

test('большой уличный поток использует общие меши вместо копирования геометрии',()=>{
 assert.ok(crowdEntities>=1000);assert.ok(crowdMeshIds.size<crowdEntities/3,`${crowdMeshIds.size}/${crowdEntities}`);
});

test('покупатели ходят в свободных проходах и не пересекаются между собой', async()=>{
  const {SHOPS}=await import('../economy.js');
  for(const shop of SHOPS){
    const people=city.people.filter(p=>p.id.startsWith(`customer:${shop.id}`));
    assert.equal(people.length,3,shop.id);
    for(let t=0;t<150;t+=.1){
      const poses=people.map(p=>p.pose(t));
      for(let i=0;i<poses.length;i++){
        const p=poses[i];assert.equal(blocked(city,p.x,p.y,.34),false,`${people[i].id} ${t} ${p.x},${p.y}`);
        for(let j=i+1;j<poses.length;j++)assert.ok(Math.hypot(p.x-poses[j].x,p.y-poses[j].y)>=.74,`${people[i].id} / ${people[j].id} ${t}`);
      }
    }
  }
});

test('житель ходит по свободному коридору всех этажей и ждёт игрока',async()=>{
  const {FLOOR_NPC,nearestNpc}=await import('../npcs.js');
  const resident=city.floorResident,initial=resident.pose(0);
  assert.notEqual(resident.pose(1.5).y,initial.y);
  for(const entry of city.entries.filter(e=>!e.walkIn)){
    const layout=buildingInterior(entry.id);
    for(let t=0;t<10;t+=.1){const p=resident.pose(t);assert.equal(furnitureBlocked(layout,p.x,p.y,.5),false,`${entry.name} ${t}`);}
  }
  const p=resident.pose(20);resident.step(20,.1,()=>true);
  const frozen=resident.pose(20.1);assert.ok(Math.hypot(p.x-frozen.x,p.y-frozen.y)<1e-8);
  const near=nearestNpc([{...FLOOR_NPC,...frozen}],{x:frozen.x,y:frozen.y-1});
  assert.equal(near.id,FLOOR_NPC.id);assert.equal(near.y,frozen.y);
});

test('новые машины стоят на свободной дороге и не перекрывают друг друга',()=>{
  for(const car of city.fleet){
    for(const offset of [-1.03,0,1.03]){
      const x=car.x+Math.sin(car.yaw)*offset,y=car.y+Math.cos(car.yaw)*offset;
      assert.equal(blocked(city,x,y,.94),false,car.id);
    }
    for(const other of city.fleet)if(other!==car)assert.equal(vehicleBlocks(other,car.x,car.y,1.8),false,`${car.id}/${other.id}`);
    assert.ok(city.actors.some(a=>a.id===`car-owned:${car.id}`));
  }
});

test('новые модели освещения, предметов и дальнего берега размещены без изменения границ игры', async () => {
  const {buildingDistrict}=await import('../world.js');
  assert.equal(buildingDistrict(-3),'south');assert.equal(buildingDistrict(0),'center');assert.equal(buildingDistrict(3),'north');
  assert.equal(city.skyline.length,16);
  assert.ok(city.skyline.every(p=>p.x < -HALF && p.y>=-HALF && p.y<=HALF));
  assert.equal(city.chunks.flatMap(c=>c.kitProps).filter(id=>id.startsWith('cc0-lamp:')).length,200);
  const buildings=city.chunks.flatMap(c=>c.buildingProps);
  assert.ok(buildings.length>=30 && buildings.length<=60);
  assert.equal(new Set(buildings).size,buildings.length);
  assert.ok(new Set(importedBuildings.values()).size < buildings.length, 'повторяющиеся модели должны разделять меши');
  const bins=city.chunks.flatMap(c=>c.kitProps).filter(id=>id.startsWith('cc0-bin:'));
  assert.equal(bins.length,33);
  const warnings=city.chunks.flatMap(c=>c.kitProps).filter(id=>id.startsWith('cc0-warning:'));
  assert.ok(warnings.length>0);
  assert.equal(warningsPlaced.length,warnings.length);
  for(const sign of warningsPlaced){
    assert.equal(blocked(city,sign.x,sign.y,0),true,'у знака должна быть коллизия опоры');
    assert.ok(sign.yaw===0 || sign.yaw===Math.PI);
  }
  const props=city.chunks.flatMap(c=>c.kitProps).filter(id=>id.startsWith('cc0-prop:'));
  assert.ok(props.length>=10 && props.length<=30);
  assert.equal(new Set(props).size,props.length);
  assert.equal(blocked(city,SPAWN.x,SPAWN.y),false);
});

// Conservative z-fighting check for coplanar, axis-aligned box tops within
// every outdoor pavement mesh after clipping. Indexed meshes, facades and
// overlaps across separate entities still require other checks and a visual audit.
test('поверхности коробок в покрытиях кварталов не дублируются на одной высоте',()=>{
  assert.equal(surfaceRecipes.size,100);
  for(const [id,ops] of surfaceRecipes){
    const boxes=ops.filter(o=>o.tool==='build.primitive' && o.args.shape==='box');
    for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){
      const a=boxes[i],b=boxes[j], eps=1e-7;
      if(Math.abs(a.offset[1]+a.args.h-b.offset[1]-b.args.h)>eps)continue;
      const overlap=(axis,size)=>Math.min(a.offset[axis]+a.args[size]/2,b.offset[axis]+b.args[size]/2)-Math.max(a.offset[axis]-a.args[size]/2,b.offset[axis]-b.args[size]/2);
      assert.ok(overlap(0,'w')<=eps || overlap(2,'d')<=eps,`${id}: coincident box tops ${i}/${j}`);
    }
  }
});
