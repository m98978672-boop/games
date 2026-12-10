// Lift-kit clearance/travel and procedural rock density regression.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const planck = require('planck');

const ctx = { planck, console, Math, performance: { now: () => Date.now() }, localStorage: { getItem() { return null; }, setItem() {} }, process };
vm.createContext(ctx);
for (const file of ['00_util.js', '05_data.js', '10_course.js', '11_world.js', '12_economy.js', '15_geom.js', '20_physics.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', file), 'utf8'), ctx, { filename: file });
}

const result = JSON.parse(vm.runInContext(`(() => {
  const run = liftId => {
    const c = new Course(9); c.X0 = 0; c.start(0);
    c.sec(140, 0, S_GRAVEL, { amp: 0, rough: 0, shape: 'l', bumps: [[90, 0.28, 0.7]] });
    const s = new Sim(c, { temp: -18, wind: 0, fresh: 0, extraSnow: 0, part: 0 });
    const cfg = stockCfg('cc'); cfg.parts.lift = liftId;
    const t = s.addTruck(TRUCKS.cc, cfg, 10, { player: true, cargo: null });
    let maxBump = 0;
    for (let i = 0; i < 120 * 60 && t.x < 130; i++) {
      s.step(1 / 120, { throttle: t.vF < 8 ? 1 : 0, brake: 0 });
      for (const w of t.wheels) maxBump = Math.max(maxBump, Math.abs(w.bump));
    }
    return { clearance: t.clearance, up: t.up, down: t.down, maxBump };
  };
  let maxRocks = 0, maxGardens = 0;
  for (const id of Object.keys(EDGES)) {
    const hz = edgePiece(id).haz || {};
    maxRocks = Math.max(maxRocks, hz.rocks || 0);
    maxGardens = Math.max(maxGardens, hz.gardens || 0);
  }
  return JSON.stringify({ stock: run('l0'), lifted: run('l4'), maxRocks, maxGardens });
})()`, ctx));

assert.ok(result.lifted.clearance >= result.stock.clearance + 0.16, 'the full lift and larger tyres count toward ground clearance');
assert.ok(result.lifted.up > result.stock.up + 0.06, 'lift kit adds useful upward bump travel');
assert.ok(result.lifted.down > result.stock.down + 0.03, 'lift kit adds suspension droop as well');
assert.ok(result.stock.maxBump > 0, 'the stock truck reaches its bump stop on the test boulder');
assert.ok(result.lifted.maxBump < result.stock.maxBump * 0.5, 'the lifted truck clears the same boulder with less suspension impact');
assert.ok(result.maxRocks <= 4, 'ordinary boulders stay occasional on every route');
assert.ok(result.maxGardens <= 2, 'rock gardens stay sparse on every route');
console.log(`Rock clearance: clearance ${result.stock.clearance.toFixed(2)} → ${result.lifted.clearance.toFixed(2)} m; bump-stop force ${Math.round(result.stock.maxBump)} → ${Math.round(result.lifted.maxBump)} N; route maxima ${result.maxRocks} boulders, ${result.maxGardens} gardens.`);
