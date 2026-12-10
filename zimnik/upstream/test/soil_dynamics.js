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
function soilRun(surface, softness, pressure, startX, digSeconds, brakeInput, wetInput) {
  const course = new Course(71); course.X0 = 0; course.start(0);
  course.s[0] = surface; course.soft[0] = softness;
  course.sec(800, 0, surface, { amp: 0, rough: 0, shape: 'l', softFn: () => softness });
  const sim = new Sim(course, { temp: -5, wind: 0, fresh: 0, extraSnow: 0, part: 0, wet: wetInput === undefined ? (surface === S_MUD ? 0.7 : 0) : wetInput });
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
  let maxDigging = truck.soilDig || 0;
  for (let i = 0; i < 120 * (digSeconds || 5); i++) {
    sim.step(1 / 120, { throttle: 1, brake });
    maxDigging = Math.max(maxDigging, truck.soilDig || 0);
  }
  const automaticLocalSyncTimes = localSyncTimes.slice();
  sim.syncGround(); // flush the last post-step rut update before checking which fixtures were rebuilt
  let maxRut = 0, maxMound = 0, moundMaterial = -1, moundIndex = -1;
  const spoilByMaterial = Array(9).fill(0);
  for (let i = 0; i < course.rut.length; i++) maxRut = Math.max(maxRut, course.rut[i]);
  for (let i = 0; i < course.spoil.length; i++) {
    const mound = course.spoilHeightAtIndex(i);
    if (mound > maxMound) { maxMound = mound; moundMaterial = course.spoilMatAtIndex(i); moundIndex = i; }
    const stack = course.spoil[i];
    if (stack) for (const layer of stack) spoilByMaterial[layer.mat] += layer.mass * DX * SOIL_TRACK_WIDTH;
  }
  const moundSegment = moundIndex >= 0 ? sim.gsegs.find(s => moundIndex >= s.i0 && moundIndex <= s.i1) : null;
  const moundCollisionY = moundSegment ? moundSegment.f.getShape().getVertex(moundIndex - moundSegment.i0).y : NaN;
  const moundX = moundIndex >= 0 ? course.X0 + moundIndex * DX : NaN;
  const moundOffset = moundIndex >= 0 ? Math.min(...truck.wheels.map(w => Math.abs(moundX - w.body.getPosition().x))) : NaN;
  const groundAfter = new Map(sim.gsegs.map(s => [s.i0, s.f]));
  const replacedSegments = groundBefore.filter(([i, f]) => groundAfter.get(i) !== f).map(([i]) => i);
  const cacheChunk = Math.floor(truck.x / 24) * 24;
  return {
    maxRut, drop: y0 - truck.chassis.getPosition().y,
    centerRut: course.rutAt(truck.chassis.getPosition().x),
    sink: truck.sinkAvg, rutAvg: truck.rutAvg, digging: truck.soilDig, maxDigging,
    soilActive: truck.soilActive, mu0, mu1: truck.wheels[0].mu,
    contacts: truck.wheels.filter(w => w.touch).length,
    spoilMass: course.materialMass(), excavatedMass: course.excavatedMass,
    spoilByMaterial, maxMound, moundMaterial, moundIndex, moundX, moundOffset,
    moundProfileY: moundIndex >= 0 ? course.y[moundIndex] : NaN, moundCollisionY,
    localSyncTimes: automaticLocalSyncTimes,
    structuralEdits: course.vers.length, localChunks: course.localVers.size,
    nearTerrainVersion: course.verAt(cacheChunk, cacheChunk + 24),
    farTerrainVersion: course.verAt(cacheChunk + 72, cacheChunk + 96),
    replacedSegments,
  };
}
({ soilRun, snow: S_SNOW, deep: S_DEEP, ice: S_ICE, gravel: S_GRAVEL, ruts: S_RUTS, rock: S_ROCK, wood: S_WOOD, slabs: S_SLABS, mud: S_MUD });
`, ctx);
const soilRun = run.soilRun;
const bermProfile = vm.runInContext(`(() => {
  const course = new Course(93); course.X0 = 0; course.start(0);
  course.sec(120, 0, S_MUD, { amp: 0, rough: 0, shape: 'l', softFn: () => 0.42 });
  const x = 50, reach = 1.5, mass = 5000, inner = reach + 0.25, outer = inner + SOIL_BEHAVIOR[S_MUD].spread;
  course._depositSpoil(x, reach, new Map([[S_MUD, mass]]));
  let peak = 0, leftPeak = 0, rightPeak = 0;
  for (let i = 0; i < course.n; i++) {
    const xi = course.X0 + i * DX, h = course.spoilHeightAtIndex(i);
    if (Math.abs(xi - x) < inner || Math.abs(xi - x) > outer) continue;
    peak = Math.max(peak, h);
    if (xi < x) leftPeak = Math.max(leftPeak, h); else rightPeak = Math.max(rightPeak, h);
  }
  const tailX = outer - DX * 0.5;
  return {
    peak, leftPeak, rightPeak,
    leftTail: course.spoilHeightAtIndex(course.ii(x - tailX)),
    rightTail: course.spoilHeightAtIndex(course.ii(x + tailX)),
    mass: course.materialMass(), expectedMass: mass,
  };
})()`, ctx);
assert.ok(bermProfile.peak > 0.02, 'a spoil berm has a visible central rise');
assert.ok(bermProfile.leftTail < bermProfile.peak * 0.08 && bermProfile.rightTail < bermProfile.peak * 0.08, 'both berm toes taper down instead of leaving raised shelves');
assert.ok(Math.abs(bermProfile.leftPeak - bermProfile.rightPeak) < 1e-9, 'the bank is smooth and balanced on both sides of the rut');
assert.ok(Math.abs(bermProfile.mass - bermProfile.expectedMass) < 1e-6, 'smoothing the berm preserves the excavated soil mass');

const mud = soilRun(run.mud, 0.42);
const dryMud = soilRun(run.mud, 0.42, undefined, undefined, 5, 1, 0);
const packedSnow = soilRun(run.snow, 0.04);
const deepSnow = soilRun(run.deep, 0.5);
const gravel = soilRun(run.gravel, 0.03);
const frozenRuts = soilRun(run.ruts, 0.1);
const ice = soilRun(run.ice, 0);
const rock = soilRun(run.rock, 0);
const timber = soilRun(run.wood, 0);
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
assert.ok(spinning.maxRut > 0.8 && spinning.maxDigging > 0.5, 'throttle and driven-wheel spin excavate wet soil without requiring the brake');
assert.ok(buried.maxRut > 2.5, `sustained digging excavates a pit deeper than a truck (got ${buried.maxRut.toFixed(2)} m)`);
assert.ok(buried.centerRut > 2 && buried.drop > 2, `the vehicle chassis sinks into the excavated terrain (rut ${buried.centerRut.toFixed(2)} m, drop ${buried.drop.toFixed(2)} m)`);
assert.ok(buried.contacts > 0 && buried.soilActive && buried.digging > 0.9, 'the buried vehicle remains supported by deforming soil and the HUD warning stays active');
assert.ok(mud.mu1 < mud.mu0, 'churned mud loses grip as the rut deepens');
assert.equal(mud.structuralEdits, 0, 'rutting does not append one global course version per physics tick');
assert.ok(mud.localChunks > 0 && mud.nearTerrainVersion > 0, 'only the nearby terrain cache gets invalidated by a rut');
assert.equal(mud.farTerrainVersion, 0, 'a distant terrain cache stays reusable');
assert.equal(mud.replacedSegments.length, 1, 'rut synchronization rebuilds only the local collision chain');
assert.ok(deepSnow.maxRut > 0.1 && deepSnow.drop > 0.08, 'deep snow also compacts into a visible, physical track');
const yieldingSoils = [
  ['packed snow', run.snow, packedSnow, 0.08],
  ['deep snow', run.deep, deepSnow, 0.1],
  ['gravel', run.gravel, gravel, 0.1],
  ['frozen ruts', run.ruts, frozenRuts, 0.2],
  ['mud', run.mud, mud, 0.12],
];
for (const [name, material, result, minRut] of yieldingSoils) {
  assert.ok(result.maxRut > minRut, `${name} deforms according to its own yield strength`);
  assert.ok(result.spoilMass > 0 && result.maxMound > 0.02, `${name} excavate visibly represented spoil instead of deleting material`);
  assert.ok(result.moundOffset > 2.5, `${name} spoil is banked beside the tire track rather than redeposited in the rut`);
  assert.equal(result.moundMaterial, material, `${name} spoil retains its surface material`);
  assert.ok(result.spoilByMaterial[material] > 0, `${name} spoil is tracked in its own material layer`);
  assert.ok(Math.abs(result.moundCollisionY - result.moundProfileY) < 1e-8, `${name} spoil is in the same profile used by the collision mesh`);
  assert.ok(Math.abs(result.spoilMass - result.excavatedMass) < Math.max(0.01, result.excavatedMass * 1e-8), `${name} conserves excavated mass (${result.spoilMass.toFixed(2)} kg on the surface vs ${result.excavatedMass.toFixed(2)} kg removed)`);
}
assert.ok(mud.maxRut > frozenRuts.maxRut && frozenRuts.maxRut > gravel.maxRut && gravel.maxRut > packedSnow.maxRut, 'mud, broken frozen ruts, loose gravel and packed snow have distinct deformation resistance');
const rigidSurfaces = [['ice', ice], ['rock', rock], ['timber', timber], ['concrete', hard]];
for (const [name, result] of rigidSurfaces) {
  assert.equal(result.maxRut, 0, `${name} does not yield under tire load`);
  assert.equal(result.spoilMass, 0, `${name} is not spuriously excavated`);
  assert.equal(result.excavatedMass, 0, `${name} produces no unsupported soil mass`);
  assert.equal(result.digging, 0, `${name} does not report a false stuck warning`);
}
assert.equal(hard.maxRut, 0, 'concrete does not deform under the same inputs');
assert.ok(Math.abs(hard.drop) < 0.04 && hard.digging === 0, 'hard ground neither sinks the truck nor raises the soil warning');
assert.ok(airedDown.maxRut < mud.maxRut, 'lower tire pressure floats better and cuts a shallower rut');
assert.ok(mud.maxRut > dryMud.maxRut, 'wet mud shears and excavates more readily than dry mud');
const mixedStack = vm.runInContext(`(() => {
  const c = new Course(91); c.X0 = 0; c.start(0);
  c.sec(20, 0, S_DEEP, { amp: 0, rough: 0, shape: 'l' });
  const i = 8;
  c._addSpoilMassAt(i, S_DEEP, 1000);
  c._addSpoilMassAt(i, S_GRAVEL, 1000);
  const surfaceBefore = c.spoilMatAtIndex(i), gravelHeight = c.spoilLayerHeight(S_GRAVEL, c.spoil[i][1]);
  const removed = new Map(); c._takeSpoilAt(i, gravelHeight + 0.01, removed);
  return { surfaceBefore, surfaceAfter: c.spoilMatAtIndex(i), gravelRemoved: removed.get(S_GRAVEL) || 0, deepRemoved: removed.get(S_DEEP) || 0 };
})()`, ctx);
assert.equal(mixedStack.surfaceBefore, run.gravel, 'a new material is stacked above existing spoil');
assert.equal(mixedStack.surfaceAfter, run.deep, 'excavation exposes the lower material after removing the top layer');
assert.ok(mixedStack.gravelRemoved > 0 && mixedStack.deepRemoved > 0, 'the material ledger preserves stratified spoil when a cut crosses layers');
console.log(`Soil mass conserved on five yielding surfaces; ice, rock, timber and concrete stay rigid; mud rut ${mud.maxRut.toFixed(2)} m; deep snow rut ${deepSnow.maxRut.toFixed(2)} m; wheelspin pit ${spinning.maxRut.toFixed(2)} m; buried-truck pit ${buried.centerRut.toFixed(2)} m (drop ${buried.drop.toFixed(2)} m); boundary edits rebuild ${boundaryMud.replacedSegments.length} local fixtures.`);
