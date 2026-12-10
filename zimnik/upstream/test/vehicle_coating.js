// Vehicle surface buildup regression: wet soil and snow adhere to the tractor and its trailer.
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

const result = vm.runInContext(`(() => {
  const course = new Course(83); course.X0 = 0; course.start(0);
  course.sec(240, 0, S_MUD, { amp: 0, rough: 0, shape: 'l', softFn: () => 0.42 });
  const sim = new Sim(course, { temp: -8, wind: 0, fresh: 0, extraSnow: 0, part: 0, wet: 0.8, sleet: false });
  const tractor = sim.addTruck(TRUCKS.skt, stockCfg('skt'), 40, { player: true });
  const trailer = sim.attachTrailer(tractor, 'tr_flat', 'crates');
  const env = { temp: -8, part: 0, wet: 0.8, rain: 0, hail: 0, sleet: false };
  const setContact = (vehicle, surface, speed, slip) => {
    vehicle.vF = speed;
    for (const w of vehicle.wheels) {
      w.touch = true; w.surf = surface; w.slip = slip; w.vg = speed; w.vt = speed + slip;
    }
  };
  setContact(tractor, S_MUD, 8, 0.6); setContact(trailer, S_MUD, 8, 0.6);
  for (let i = 0; i < 30 * 120; i++) { tractor.collectAdhesion(1 / 120, env); trailer.collectAdhesion(1 / 120, env); }
  const mud = { tractor: tractor.cfg.dirt, trailer: trailer.cfg.dirt };

  env.part = 0.8; env.wet = 0; setContact(tractor, S_DEEP, 4, 0.2); setContact(trailer, S_DEEP, 4, 0.2);
  for (let i = 0; i < 20 * 120; i++) { tractor.collectAdhesion(1 / 120, env); trailer.collectAdhesion(1 / 120, env); }
  const snow = { tractor: [tractor.snowBuild, tractor.snowSplash], trailer: [trailer.snowBuild, trailer.snowSplash] };
  env.part = 0; env.temp = 2;
  for (let i = 0; i < 12 * 120; i++) { tractor.collectAdhesion(1 / 120, env); trailer.collectAdhesion(1 / 120, env); }
  const thaw = { tractor: [tractor.snowBuild, tractor.snowSplash], trailer: [trailer.snowBuild, trailer.snowSplash] };
  const beforeRespawn = { dirt: trailer.cfg.dirt, snowBuild: trailer.snowBuild, snowSplash: trailer.snowSplash };
  const restoredTractor = sim.respawn(tractor, 60), restoredTrailer = restoredTractor.semi;
  const restored = { dirt: restoredTrailer.cfg.dirt, snowBuild: restoredTrailer.snowBuild, snowSplash: restoredTrailer.snowSplash };

  const rainy = sim.addTruck(TRUCKS.cc, stockCfg('cc'), 70, { player: false });
  rainy.cfg.dirt = 0.6;
  for (let i = 0; i < 30 * 120; i++) rainy.collectAdhesion(1 / 120, { temp: 4, part: 0, wet: 1, rain: 1, hail: 0, sleet: false });
  const washedDirt = rainy.cfg.dirt;
  const hard = sim.addTruck(TRUCKS.cc, stockCfg('cc'), 80, { player: false });
  setContact(hard, S_SLABS, 8, 0.6);
  for (let i = 0; i < 30 * 120; i++) hard.collectAdhesion(1 / 120, { temp: -8, part: 0, wet: 0.8, rain: 0, hail: 0, sleet: false });
  const noContact = sim.addTruck(TRUCKS.cc, stockCfg('cc'), 100, { player: false });
  noContact.vF = 1;
  noContact.collectAdhesion(10, { temp: -8, part: 0.8, wet: 1, rain: 0, hail: 0, sleet: true });
  const sleetSnow = noContact.snowBuild;
  noContact.snowBuild = 0.6; noContact.vF = 14;
  noContact.collectAdhesion(1, { temp: -8, part: 0, wet: 0, rain: 0, hail: 0, sleet: false });
  return { mud, snow, thaw, beforeRespawn, restored, washedDirt, hardDirt: hard.cfg.dirt, noContactDirt: noContact.cfg.dirt, sleetSnow, fastSnow: noContact.snowBuild };
})()`, ctx);

assert.ok(result.mud.tractor > 0.10, `mud accumulates on the tractor (${result.mud.tractor.toFixed(2)})`);
assert.ok(result.mud.trailer > 0.25, `mud independently accumulates on the trailer (${result.mud.trailer.toFixed(2)})`);
assert.ok(result.snow.tractor[0] > 0.5 && result.snow.trailer[0] > 0.5, 'falling snow settles on both the tractor and trailer');
assert.ok(result.snow.tractor[1] > 0.2 && result.snow.trailer[1] > 0.2, 'deep snow thrown by the wheels sticks to both lower bodies');
for (const vehicle of ['tractor', 'trailer']) {
  assert.ok(result.thaw[vehicle][0] < result.snow[vehicle][0], `${vehicle} upper-body snow melts in above-freezing temperatures`);
  assert.ok(result.thaw[vehicle][1] < result.snow[vehicle][1], `${vehicle} wheel-thrown snow melts in above-freezing temperatures`);
}
for (const field of ['dirt', 'snowBuild', 'snowSplash']) {
  assert.ok(Math.abs(result.beforeRespawn[field] - result.restored[field]) < 1e-8, `trailer ${field} survives respawn/re-hitching`);
}
assert.ok(result.hardDirt < 0.02, 'hard concrete does not collect the same mud coating');
assert.ok(result.washedDirt < 0.595, 'rain gradually washes road grime even while a rig is parked');
assert.equal(result.noContactDirt, 0, 'a rig with no wheel contact does not accumulate road grime');
assert.equal(result.sleetSnow, 0, 'sleet does not leave fresh snow on the rig');
assert.ok(result.fastSnow < 0.6, 'speed strips loose snow from the upper body');
console.log(`Vehicle coating: tractor mud ${result.mud.tractor.toFixed(2)}, trailer mud ${result.mud.trailer.toFixed(2)}, snow buildup ${result.snow.tractor[0].toFixed(2)}/${result.snow.trailer[0].toFixed(2)}.`);
