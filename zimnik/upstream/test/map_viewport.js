// Regression checks for the map's logical canvas sizing and rotated mobile viewport.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const viewState = { width: 390, height: 844 };
const rootVars = {};
const app = { classList: { toggle() {} }, style: {} };
const ctx = vm.createContext({
  window: {
    innerWidth: 390,
    innerHeight: 844,
    devicePixelRatio: 3,
    visualViewport: {
      get width() { return viewState.width; },
      get height() { return viewState.height; },
    },
  },
  document: {
    documentElement: { style: { setProperty: (key, value) => { rootVars[key] = value; } } },
    getElementById: id => id === 'app' ? app : null,
  },
  localStorage: { getItem: () => null, setItem() {} },
  performance: { now: () => 0 },
  MAP_B: [-1050, -1120, 4050, 1080],
});

const src = path.join(__dirname, '..', 'src');
vm.runInContext(fs.readFileSync(path.join(src, '00_util.js'), 'utf8'), ctx, { filename: '00_util.js' });
const mapSrc = fs.readFileSync(path.join(src, '48_map.js'), 'utf8');
const classAt = mapSrc.indexOf('class MapView {');
assert.notEqual(classAt, -1, 'MapView class exists');
vm.runInContext(mapSrc.slice(classAt) + '\nthis.MapViewForTest = MapView;', ctx, { filename: '48_map.js' });
const MapView = ctx.MapViewForTest;
const view = () => JSON.parse(vm.runInContext('JSON.stringify(VIEW)', ctx));
const layout = () => vm.runInContext('layoutView()', ctx);

layout();
assert.deepEqual(view(), { w: 844, h: 390, rot: true }, 'portrait devices use a logical landscape viewport');
assert.equal(app.style.width, '844px');
assert.equal(app.style.height, '390px');
assert.equal(app.style.transform, 'translateX(390px) rotate(90deg)');
assert.equal(rootVars['--vw'], '8.440px');
assert.equal(rootVars['--vh'], '3.900px');

const canvas = {
  clientWidth: 844,
  clientHeight: 390,
  width: 300,
  height: 150,
  getBoundingClientRect() {
    const v = view();
    return v.rot
      ? { left: 0, top: 0, right: v.h, bottom: v.w, width: v.h, height: v.w }
      : { left: 0, top: 0, right: v.w, bottom: v.h, width: v.w, height: v.h };
  },
};
const map = new MapView({});
map.cv = canvas;
assert.equal(map.resize(), true);
assert.equal(map.W, 1688, 'canvas backing width uses its unrotated CSS width');
assert.equal(map.H, 780, 'canvas backing height uses its unrotated CSS height');
map.fit();
const bounds = [-1050, -1120, 4050, 1080];
assert.equal(map.base, Math.min(map.W / (bounds[2] - bounds[0]), map.H / (bounds[3] - bounds[1])) * 1.02);
assert.deepEqual(Array.from(map.clientToPx(195, 422)), [844, 390], 'portrait screen center maps to canvas center');
const above = map.clientToPx(195, 420), below = map.clientToPx(195, 430), right = map.clientToPx(205, 422);
assert.equal(below[0] - above[0], 20, 'portrait vertical movement maps to the canvas x-axis');
assert.equal(right[1] - map.clientToPx(195, 422)[1], -20, 'portrait horizontal movement maps to the reversed canvas y-axis');

const info = { getBoundingClientRect: () => ({ left: 0, top: 540, right: 390, bottom: 844, width: 390, height: 304 }) };
assert.equal(map.rightInsetPx(info), 608, 'rotated info panel reserves its logical width');

map.zoom = 2;
viewState.height = 600; // the visible viewport shrinks while the browser chrome is present
layout();
canvas.clientWidth = 600;
canvas.clientHeight = 390;
assert.equal(map.resize(), true, 'viewport changes resize the map canvas');
assert.equal(map.W, 1200);
assert.equal(map.H, 780);
assert.equal(map.zoom, 2, "resizing preserves the user's relative zoom");
assert.equal(map.base, Math.min(map.W / (bounds[2] - bounds[0]), map.H / (bounds[3] - bounds[1])) * 1.02);
assert.equal(map.resize(), false, 'unchanged viewports do not reset the canvas');

viewState.width = 844;
viewState.height = 390;
ctx.window.innerWidth = 844;
ctx.window.innerHeight = 390;
layout();
canvas.clientWidth = 844;
canvas.clientHeight = 390;
assert.deepEqual(view(), { w: 844, h: 390, rot: false }, 'landscape devices use the same logical canvas without rotation');
assert.equal(map.resize(), true);
assert.equal(map.W, 1688);
assert.equal(map.H, 780);
assert.equal(map.zoom, 2);
assert.deepEqual(Array.from(map.clientToPx(422, 195)), [844, 390], 'landscape screen center maps to canvas center');

ctx.window.visualViewport = null;
ctx.window.innerWidth = 390;
ctx.window.innerHeight = 844;
layout();
assert.deepEqual(view(), { w: 844, h: 390, rot: true }, 'older browsers fall back to innerWidth and innerHeight');

console.log('map viewport pass');
