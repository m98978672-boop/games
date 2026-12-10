// Regression checks for the added Mud terrain, Eastline service yard, and weather presets.
// Run with: node test/expansion.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const planck = require('planck');

const root = path.join(__dirname, '..', 'src');
const ctx = {
  planck, console, Math, process,
  performance: { now: () => Date.now() },
  localStorage: { getItem() { return null; }, setItem() {} },
};
vm.createContext(ctx);
for (const file of ['00_util.js', '05_data.js', '10_course.js', '11_world.js', '12_economy.js', '15_geom.js', '20_physics.js', '30_palette.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), ctx, { filename: file });
}
vm.runInContext('function Game() {}\nvar window = { __w: {} };', ctx);
vm.runInContext(fs.readFileSync(path.join(root, '71_road.js'), 'utf8'), ctx, { filename: '71_road.js' });
vm.runInContext(fs.readFileSync(path.join(root, '60_hud.js'), 'utf8'), ctx, { filename: '60_hud.js' });

const data = vm.runInContext(`(() => {
  const railRoute = route('rail', 'eastpost', null, () => true);
  const eastRoute = route('eastpost', 'zar', null, () => true);
  const spur = edgePiece('e33');
  const mix = pieceStats(spur).mix;
  const econ = new Economy({});
  return {
    surfaces: SURF.length,
    tireGripLengths: Object.values(TIRES).map(t => t.grip.length),
    mudName: SURF[S_MUD].name,
    mudShare: mix[S_MUD],
    railPath: railRoute.path,
    railEdges: railRoute.edges,
    eastEdges: eastRoute.edges,
    workshops: WORKSHOPS,
    eastGarage: NODES.eastpost.garage,
    eastPumpGas: econ.fuelPrice('eastpost', 'gas'),
    eastPumpDiesel: econ.fuelPrice('eastpost', 'diesel'),
    newWeather: ['rain', 'hail', 'hot'].map(k => WEATHER[k]),
    weatherWeights: Object.entries(WX_NEXT).map(([k, next]) => [k, Object.values(next).reduce((a, b) => a + b, 0)]),
    rainBlend: blendWeather(WEATHER.clear, WEATHER.rain, 0.5),
    hotBlend: blendWeather(WEATHER.clear, WEATHER.hot, 0.5),
    currency: [money(90), money(123456), money(-90), moneyRate(17), RUB_PER_USD],
  };
})()`, ctx);

assert.equal(data.mudName, 'Mud');
assert.ok(data.mudShare > 0, 'Eastline spur includes Mud in its surface profile');
assert.equal(data.surfaces, 9);
assert.deepEqual(Array.from(data.tireGripLengths), Array(6).fill(9), 'every tire has grip data for every surface');
assert.deepEqual(Array.from(data.railPath), ['rail', 'eastj', 'eastpost']);
assert.deepEqual(Array.from(data.railEdges), ['e32', 'e33']);
assert.deepEqual(Array.from(data.eastEdges), ['e34']);
assert.ok(Array.from(data.workshops).includes('eastpost'));
assert.equal(data.eastGarage, true);
assert.ok(data.eastPumpGas > 0 && data.eastPumpDiesel > 0);
assert.ok(data.newWeather.every(Boolean));
for (const [from, sum] of data.weatherWeights) assert.ok(Math.abs(sum - 1) < 1e-9, `${from} weather transitions sum to 1`);
assert.ok(data.rainBlend.wet > 0 && data.rainBlend.rain > 0);
assert.ok(data.hotBlend.nightCool > 0 && data.hotBlend.temp > 0);
assert.deepEqual(Array.from(data.currency), ['$1.00', '$1,371.73', '−$1.00', '$0.19', 90], 'legacy balances and per-litre prices display as USD at the fixed rate');

const muForWet = wet => vm.runInContext(`(() => {
  const course = new Course(19); course.X0 = 0; course.start(0);
  course.sec(30, 0, S_MUD, { amp: 0, rough: 0, shape: 'l' });
  const sim = new Sim(course, { temp: 6, wind: 0, fresh: 0, extraSnow: 0, part: 0, wet: ${wet} });
  const truck = sim.addTruck(TRUCKS.cc, stockCfg('cc'), 10, { player: true });
  const contact = {
    getManifold() { return { pointCount: 1 }; },
    getWorldManifold() { return { points: [planck.Vec2(10, 0)] }; },
    setFriction(value) { this.friction = value; },
  };
  truck.wheelContact(0, contact);
  return { friction: contact.friction, surface: SURF[truck.wheels[0].surf].name };
})()`, ctx);
const dry = muForWet(0), wet = muForWet(1);
assert.equal(dry.surface, 'Mud');
assert.equal(wet.surface, 'Mud');
assert.ok(Number.isFinite(dry.friction) && Number.isFinite(wet.friction), 'mud friction stays finite for tire presets');
assert.ok(wet.friction < dry.friction, 'wet mud reduces tire grip');
const cleanRoad = vm.runInContext(`(() => {
  const course = new Course(57); course.X0 = 0; course.start(0);
  course.sec(500, 0, S_SLABS, { amp: 0, rough: 0, shape: 'l' });
  const sim = new Sim(course, { temp: -10, wind: 0, fresh: 0, extraSnow: 0, part: 0 });
  const truck = sim.addTruck(TRUCKS.cc, stockCfg('cc'), 10, { player: true });
  for (let i = 0; i < 120 * 35; i++) {
    const kmh = Math.abs(truck.vF) * 3.6;
    sim.step(1 / 120, { throttle: kmh < 45 ? 1 : kmh > 50 ? 0 : 0.4, brake: kmh > 56 ? 0.5 : 0 });
  }
  return { x: truck.x, speed: truck.vF * 3.6, damage: truck.damage, hits: sim.events.filter(e => e.type === 'hit').length };
})()`, ctx);
assert.ok(cleanRoad.x > 300 && cleanRoad.speed > 35, 'truck sustains a road speed on smooth concrete');
assert.equal(cleanRoad.damage, 0, 'smooth concrete does not cause false collision damage');
assert.equal(cleanRoad.hits, 0, 'smooth concrete does not emit pothole or impact warnings');
const impact = vm.runInContext(`(() => {
  const course = new Course(23); course.X0 = 0; course.start(0); course.sec(30, 0, S_GRAVEL, { amp: 0, rough: 0, shape: 'l' });
  const sim = new Sim(course, { temp: -10, wind: 0, fresh: 0, extraSnow: 0, part: 0 });
  const truck = sim.addTruck(TRUCKS.cc, stockCfg('cc'), 10, { player: true });
  const before = truck.damage;
  const contact = { getWorldManifold() { return { points: [truck.chassis.getPosition()] }; } };
  truck.impact({ p: 'bumper' }, contact, { normalImpulses: [truck.mass * 1.6] });
  return { before, after: truck.damage, hitT: truck.hitT, hitPoint: truck.hitPoint };
})()`, ctx);
assert.ok(impact.after > impact.before, 'a hard chassis impact damages the body');
assert.ok(impact.hitT > 0 && impact.hitPoint, 'impact records a short-lived visual hit animation');

console.log('USD formatting, Mud grip, Eastline routes/services, weather blends, smooth-road driving, and impact damage/animation passed');
