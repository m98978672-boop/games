// Pure checks for the 2D forward-facing cab projection and its renderer wiring.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const src = path.join(__dirname, '..', 'src');
let wheelTurn = '';
const wheel = { style: { setProperty: (key, value) => { if (key === '--wheel-turn') wheelTurn = value; } } };
const helpers = vm.createContext({
  clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
  lerp: (a, b, t) => a + (b - a) * t,
  noise1: (x, seed) => Math.sin(x * 0.17 + seed * 0.03),
  hashf: (i, seed) => { const n = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453; return n - Math.floor(n); },
  mixc: (a, b, t) => a.map((v, i) => v + (b[i] - v) * t),
  css: c => 'rgb(' + c.map(v => Math.round(v)).join(',') + ')',
  hex: () => [128, 128, 128],
  V2: (x, y) => ({ x, y }),
  TAU: Math.PI * 2,
  document: { getElementById: id => id === 'steerWheel' ? wheel : null },
});
vm.runInContext('class Renderer {}\nconst S_SNOW=0,S_DEEP=1,S_ICE=2,S_GRAVEL=3,S_RUTS=4,S_ROCK=5,S_WOOD=6,S_SLABS=7;', helpers);
vm.runInContext(fs.readFileSync(path.join(src, '46_render_cab.js'), 'utf8') +
  '\nthis.cabTest = { cabRoadBend, cabRoadSamples, cabSurfaceColor, frameCab: Renderer.prototype.frameCab };', helpers);
const cab = helpers.cabTest;

assert.equal(cab.cabRoadBend(123, 7), cab.cabRoadBend(123, 7), 'road curve is deterministic');
assert.notEqual(cab.cabRoadBend(123, 7), cab.cabRoadBend(180, 7), 'road bends vary along the route');
const course = {
  hAt: x => Math.sin(x / 70) * 3,
  surfAt: x => Math.floor(Math.abs(x / 90)) % 8,
};
const road = cab.cabRoadSamples(course, { x: 40 }, 844, 390, 1, 7, 0.25);
assert.equal(road.samples.length, 45, 'road projection samples the full depth');
assert.equal(road.samples[0].p, 0, 'first sample meets the horizon');
assert.equal(road.samples[44].p, 1, 'last sample reaches the bonnet');
for (const q of road.samples) {
  assert.ok(Number.isFinite(q.cx) && Number.isFinite(q.y) && Number.isFinite(q.hw), 'projection coordinates are finite');
  assert.ok(q.hw > 0, 'road remains visible at every depth');
}
assert.ok(road.samples[44].hw > road.samples[0].hw * 10, 'road widens toward the viewer');
const P = { ice: [120, 180, 205], snowShade: [185, 205, 220], soil: [90, 70, 55], soilDeep: [55, 43, 34], farShade: [120, 145, 157], near: [225, 232, 237], far: [180, 195, 205], trunk: [80, 60, 45], nearTree: [40, 58, 52], midTree: [65, 80, 75], nearSnow: [240, 245, 248] };
assert.match(cab.cabSurfaceColor(P, 2), /^rgb\(/, 'surface colors resolve in the 2D palette');
assert.notEqual(cab.cabSurfaceColor(P, 2), cab.cabSurfaceColor(P, 3), 'ice and gravel read as different surfaces');
const gradient = { addColorStop() {} };
const draw = new Proxy({ canvas: { width: 844, height: 390 }, createLinearGradient: () => gradient, createRadialGradient: () => gradient }, {
  get: (target, key) => key in target ? target[key] : () => {},
  set: (target, key, value) => { target[key] = value; return true; },
});
const color = [160, 180, 195];
const palette = Object.fromEntries(['far', 'farSnow', 'farShade', 'ridge', 'mid', 'midSnow', 'midTree', 'near', 'nearSnow', 'nearTree', 'trunk', 'snow', 'snowShade', 'soil', 'soilDeep', 'ice', 'outline'].map(k => [k, color]));
palette.w = { part: 0.4, sleet: false, vis: 300 }; palette.dark = 0;
const truck = { x: 40, vF: 0, clearance: 1, sinkAvg: 0, stuckT: 0, hitT: 0, joltT: 0, lights: false, crashed: false,
  chassis: { getWorldVector: () => ({ x: 1, y: 0 }), getAngle: () => 0 }, wheels: Array.from({ length: 4 }, () => ({ vt: 0, bump: 0 })) };
const sim = { truck, course: { seed: 7, hAt: x => Math.sin(x / 70) * 3, surfAt: x => Math.floor(Math.abs(x / 90)) % 8 }, env: { wind: 0 } };
const renderer = { ctx: draw, W: 844, H: 390, k: 1, quality: 0.8, bg: { drawSky() {} }, wr: { drawWeather() {} } };
const game = { sim, pal: palette, palVer: 1, camVx: 0, data: { secrets: {} } };
cab.frameCab.call(renderer, game, 0.016, 0.1);
assert.match(wheelTurn, /deg$/, 'the steering wheel receives an animated turn angle');
truck.sinkAvg = 1.1; truck.stuckT = 6; truck.wheels.forEach(w => { w.vt = 7; });
for (let i = 0; i < 18; i++) cab.frameCab.call(renderer, game, 0.05, i * 0.05);
assert.equal(renderer.cabWasStuck, true, 'wheelspin in deep snow latches the stuck animation');
truck.vF = 3; truck.sinkAvg = 0; truck.stuckT = -1; truck.wheels.forEach(w => { w.vt = 3; });
cab.frameCab.call(renderer, game, 0.05, 1.1);
assert.equal(renderer.cabWasStuck, false, 'traction clears the stuck state');
assert.ok(renderer.cabSnowBurst.length > 0 && renderer.cabRelease > 0, 'pulling free throws a short snow burst across the glass');
assert.match(fs.readFileSync(path.join(src, '45_render.js'), 'utf8'), /return this\.frameCab\(G, dt, t\)/, 'drive, pause and results dispatch through the cab view');
assert.match(fs.readFileSync(path.join(src, 'template.html'), 'utf8'), /id="steerWheel"/, 'the animated steering wheel is in the HUD');
console.log('cab view pass');
