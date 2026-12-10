// Real-soil regression: soft ground forms collision-backed ruts under load; hard surfaces do not.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const planck = require('planck');

const ctx = {
  planck, console, Math, performance: { now: () => Date.now() },
  localStorage: { getItem() { return null; }, setItem() {} }, process,
};
vm.createContext(ctx);
for (const file of ['00_util.js', '05_data.js', '10_course.js', '11_world.js', '12_economy.js', '15_geom.js', '20_physics.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', file), 'utf8'), ctx, { filename: file });
}

const run = vm.runInContext(`
function soilRun(surface, softness, pressure, startX, digSeconds, brakeInput) {
  const course = new Course(71); course.X0 = 0; course.start(0);
  course.s[0] = surface; course.soft[0] = softness;
  course.sec(800, 0, surface, { amp: 0, rough: 0, shape: 'l', softFn: () => softness });
  const sim = new Sim(course, { temp: -5, wind: 0, fresh: 0, extraSnow: 0, part: 0, wet: surface === S_MUD ? 0.7 : 0 });
  const localSyncTimes = [], syncGround = sim.syncGround.bind(sim);
  sim.syncGround = function () {
    if (this.course.dirtyFrom === Infinity && this.course.localDirty && this.course.localDirty.length) localSyncTimes.push(this.time);
    return syncGround();
  };
  const truck = sim.addTruck(TRUCKS.cc, stockCfg('cc'), startX === undefined ? 300 : startX, { player: true });
  truck.awd = true; truck.diff = true;
  if (pressure !== undefined) { truck.pressure = pressure; truck.pTarget = pressure; }
  for (let i = 0; i < 120; i++) sim.step(1 / 120, { throttle: 0, brake: 0 });
  const y0 = truck.chassis.getPosition().y, mu0 = truck.wheels[0].mu, groundBefore = sim.gsegs.map(s => [s.i0, s.f]);
  const brake = brakeInput === undefined ? 1 : brakeInput;
  for (let i = 0; i < 120 * (digSeconds || 5); i++) sim.step(1 / 120, { throttle: 1, brake });
  const automaticLocalSyncTimes = localSyncTimes.slice();
  sim.syncGround(); // flush the last post-step rut update before checking which fixtures were rebuilt
  let maxRut = 0;
  for (const rut of course.rut) maxRut = Math.max(maxRut, rut);
  const groundAfter = new Map(sim.gsegs.map(s => [s.i0, s.f]));
  const replacedSegments = groundBefore.filter(([i, f]) => groundAfter.get(i) !== f).map(([i]) => i);
  const cacheChunk = Math.floor(truck.x / 24) * 24;
  return {
    maxRut, drop: y0 - truck.chassis.getPosition().y,
    centerRut: course.rutAt(truck.chassis.getPosition().x),
    sink: truck.sinkAvg, rutAvg: truck.rutAvg, digging: truck.soilDig,
    soilActive: truck.soilActive, mu0, mu1: truck.wheels[0].mu,
    contacts: truck.wheels.filter(w => w.touch).length,
    localSyncTimes: automaticLocalSyncTimes,
    structuralEdits: course.vers.length, localChunks: course.localVers.size,
    nearTerrainVersion: course.verAt(cacheChunk, cacheChunk + 24),
    farTerrainVersion: course.verAt(cacheChunk + 72, cacheChunk + 96),
    replacedSegments,
  };
}
({ soilRun, mud: S_MUD, deep: S_DEEP, slabs: S_SLABS });
`, ctx);
const soilRun = run.soilRun;

const mud = soilRun(run.mud, 0.42);
const deepSnow = soilRun(run.deep, 0.5);
const hard = soilRun(run.slabs, 0);
const airedDown = soilRun(run.mud, 0.42, 0.7);
const boundaryMud = soilRun(run.mud, 0.42, undefined, 64);
const spinning = soilRun(run.mud, 0.42, undefined, undefined, 10, 0);
const buried = soilRun(run.mud, 0.42, undefined, undefined, 15);

assert.equal(boundaryMud.replacedSegments.length, 2, 'a rut across a fixture seam rebuilds both adjacent collision chains');
assert.ok(mud.localSyncTimes.length >= 3, 'local ruts are synchronized repeatedly while the truck digs');
for (let i = 1; i < mud.localSyncTimes.length; i++) {
  const interval = mud.localSyncTimes[i] - mud.localSyncTimes[i - 1];
  assert.ok(interval >= 0.05 - 1e-8, `local collision syncs are batched at 20 Hz (got ${interval.toFixed(4)} s)`);
}
assert.ok(mud.contacts > 0 && mud.soilActive, 'the truck stays in contact with the muddy soil');
assert.ok(mud.maxRut > 0.12, `brake + throttle visibly digs a physical rut in mud (got ${mud.maxRut.toFixed(3)} m)`);
assert.ok(mud.drop > 0.1, `the truck body settles into the rut (got ${mud.drop.toFixed(3)} m)`);
assert.ok(mud.digging > 0.5, 'the sinking indicator reaches a clear warning level while both pedals are held');
assert.ok(spinning.maxRut > 0.8 && spinning.digging > 0.5, 'throttle and driven-wheel spin keep excavating wet soil without requiring the brake');
assert.ok(buried.maxRut > 2.5, `sustained digging excavates a pit deeper than a truck (got ${buried.maxRut.toFixed(2)} m)`);
assert.ok(buried.centerRut > 2 && buried.drop > 2, `the vehicle chassis sinks into the excavated terrain (rut ${buried.centerRut.toFixed(2)} m, drop ${buried.drop.toFixed(2)} m)`);
assert.ok(buried.contacts > 0 && buried.soilActive && buried.digging > 0.9, 'the buried vehicle remains supported by deforming soil and the HUD warning stays active');
assert.ok(mud.mu1 < mud.mu0, 'churned mud loses grip as the rut deepens');
assert.equal(mud.structuralEdits, 0, 'rutting does not append one global course version per physics tick');
assert.ok(mud.localChunks > 0 && mud.nearTerrainVersion > 0, 'only the nearby terrain cache gets invalidated by a rut');
assert.equal(mud.farTerrainVersion, 0, 'a distant terrain cache stays reusable');
assert.equal(mud.replacedSegments.length, 1, 'rut synchronization rebuilds only the local collision chain');
assert.ok(deepSnow.maxRut > 0.1 && deepSnow.drop > 0.08, 'deep snow also compacts into a visible, physical track');
assert.equal(hard.maxRut, 0, 'concrete does not deform under the same inputs');
assert.ok(Math.abs(hard.drop) < 0.04 && hard.digging === 0, 'hard ground neither sinks the truck nor raises the soil warning');
assert.ok(airedDown.maxRut < mud.maxRut, 'lower tire pressure floats better and cuts a shallower rut');
console.log(`Mud rut ${mud.maxRut.toFixed(2)} m; wheelspin rut ${spinning.maxRut.toFixed(2)} m; buried-truck pit ${buried.centerRut.toFixed(2)} m (drop ${buried.drop.toFixed(2)} m); boundary edits rebuild ${boundaryMud.replacedSegments.length} local fixtures; deep snow rut ${deepSnow.maxRut.toFixed(2)} m; hard surface unchanged; airing down shallows the rut.`);
