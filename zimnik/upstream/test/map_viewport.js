// Regression checks for upright portrait handling and canvas geometry in both orientations.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const viewState = { width: 390, height: 844 };
const rootVars = {};
const classes = new Set();
const app = {
  classList: {
    toggle(name, force) {
      if (force) classes.add(name);
      else classes.delete(name);
    },
  },
  style: {},
};
const notice = { hidden: true };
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
    getElementById: id => id === 'app' ? app : id === 'orientationNotice' ? notice : null,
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
assert.deepEqual(view(), { w: 390, h: 844, u: 390 / 190, rot: false, portrait: true }, 'portrait devices retain their upright viewport and use the width-fitted UI scale');
assert.equal(app.style.width, '390px');
assert.equal(app.style.height, '844px');
assert.equal(app.style.transform, '', 'portrait app is not CSS-rotated');
assert.equal(classes.has('rot'), false);
assert.equal(classes.has('portrait'), true);
assert.equal(notice.hidden, false, 'portrait mode shows the rotate-device prompt');
assert.equal(rootVars['--vw'], '3.900px');
assert.equal(rootVars['--vh'], '8.440px');
assert.equal(rootVars['--u'], '2.053px');

const canvas = {
  clientWidth: 390,
  clientHeight: 844,
  width: 300,
  height: 150,
  getBoundingClientRect() {
    const v = view();
    return { left: 0, top: 0, right: v.w, bottom: v.h, width: v.w, height: v.h };
  },
};
const map = new MapView({});
map.cv = canvas;
assert.equal(map.resize(), true);
assert.equal(map.W, 780, 'portrait backing width follows the unrotated CSS canvas width');
assert.equal(map.H, 1688, 'portrait backing height follows the unrotated CSS canvas height');
map.fit();
const bounds = [-1050, -1120, 4050, 1080];
assert.equal(map.base, Math.min(map.W / (bounds[2] - bounds[0]), map.H / (bounds[3] - bounds[1])) * 1.02);
const center = map.clientToPx(195, 422);
assert.deepEqual(Array.from(center), [390, 844], 'portrait screen center maps directly to canvas center');
assert.equal(map.clientToPx(195, 432)[1] - center[1], 20, 'portrait vertical movement stays on canvas y-axis');
assert.equal(map.clientToPx(205, 422)[0] - center[0], 20, 'portrait horizontal movement stays on canvas x-axis');
const info = { getBoundingClientRect: () => ({ left: 190, top: 300, right: 390, bottom: 844, width: 200, height: 544 }) };
assert.equal(map.rightInsetPx(info), 400, 'portrait map info panel reserves its right-side width');

map.zoom = 2;
viewState.height = 600; // the visible viewport shrinks while browser chrome is present
layout();
canvas.clientHeight = 600;
assert.equal(map.resize(), true, 'viewport changes resize the map canvas');
assert.equal(map.W, 780);
assert.equal(map.H, 1200);
assert.equal(map.zoom, 2, "resizing preserves the user's relative zoom");
assert.equal(map.base, Math.min(map.W / (bounds[2] - bounds[0]), map.H / (bounds[3] - bounds[1])) * 1.02);
assert.equal(map.resize(), false, 'unchanged viewports do not reset the canvas');

viewState.width = 844;
viewState.height = 390;
ctx.window.innerWidth = 844;
ctx.window.innerHeight = 390;
layout();
assert.deepEqual(view(), { w: 844, h: 390, u: 3.9, rot: false, portrait: false }, 'landscape devices use their native viewport and height-fitted UI scale');
assert.equal(app.style.width, '844px');
assert.equal(app.style.height, '390px');
assert.equal(app.style.transform, '');
assert.equal(classes.has('portrait'), false);
assert.equal(notice.hidden, true, 'landscape mode hides the rotate-device prompt');
canvas.clientWidth = 844;
canvas.clientHeight = 390;
assert.equal(map.resize(), true);
assert.equal(map.W, 1688);
assert.equal(map.H, 780);
assert.equal(map.zoom, 2);
assert.deepEqual(Array.from(map.clientToPx(422, 195)), [844, 390], 'landscape screen center maps to canvas center');

ctx.window.visualViewport = null;
ctx.window.innerWidth = 390;
ctx.window.innerHeight = 844;
layout();
assert.deepEqual(view(), { w: 390, h: 844, u: 390 / 190, rot: false, portrait: true }, 'older browsers use the upright innerWidth/innerHeight fallback and the same UI scale');
assert.equal(notice.hidden, false);

for (const [w, h] of [[568, 320], [667, 375], [844, 390], [1024, 768], [1568, 704], [1920, 1080]]) {
  ctx.window.innerWidth = w;
  ctx.window.innerHeight = h;
  layout();
  const expectedUnit = Math.min(h / 100, w / 190);
  assert.equal(view().u, expectedUnit, `${w}×${h} gets the smaller width/height fit scale`);
  assert.equal(rootVars['--u'], expectedUnit.toFixed(3) + 'px', `${w}×${h} publishes the same unit to CSS`);
  assert.equal(app.style.width, w + 'px');
  assert.equal(app.style.height, h + 'px');
  assert.equal(notice.hidden, true, `${w}×${h} landscape viewport keeps gameplay available`);
}

console.log('responsive UI units and upright portrait/landscape viewports pass');
