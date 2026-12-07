/*
 * Регрессия перспективы улицы: фасады должны оставаться на линии земли
 * при смене глубины, а ближний план — быть крупнее дальнего.
 * Запуск: node rat-city/tests/renderer2d.test.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sandbox = { Math, Date, console };
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
for (const rel of ['src/core.js', 'src/avatar.js', 'src/renderer2d.js']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), sandbox, { filename: rel });
}

const fills = [];
const noop = () => {};
const gradient = () => ({ addColorStop: noop });
const ctx = new Proxy({
  createLinearGradient: gradient,
  createRadialGradient: gradient,
  measureText: () => ({ width: 10 }),
}, {
  get(target, key) {
    if (key in target) return target[key];
    if (key === 'fillRect') return (...args) => fills.push(args);
    return noop;
  },
  set(target, key, value) { target[key] = value; return true; },
});
const canvas = { width: 1, height: 1, style: {}, getContext: () => ctx };
const render = sandbox.RatCityRender.create({ canvas });
render.resize(393, 852, 1);

const cam = { x: 5000, y: 5000 };
const world = {
  buildings: [], trees: [], pois: [], roads: [],
  water: { top: 0, bottom: 0 },
};
function renderFacadeAtDepth(offset) {
  const building = {
    x: cam.x, y: cam.y + offset - 120,
    w: 300, h: 120, floors: 2, tone: 0,
  };
  world.buildings = [building];
  fills.length = 0;
  render.render({
    world, cam, player: null, remotes: [], dust: [],
    simSec: 12 * 3600,
    phase: { daylight: 1, t: 0 },
  });

  const depth = building.y + building.h;
  const scale = render.depthScale(depth);
  const expectedWidth = building.w * render.state.hs * scale;
  // Фасад — большой прямоугольник, ширина которого равна масштабу дома.
  const facade = fills.find(([x, y, w, h]) =>
    Math.abs(x - render.state.w / 2) < 0.01 &&
    Math.abs(w - expectedWidth) < 0.01 &&
    h > 100 &&
    Math.abs(y + h - render.state.ground) < 0.01,
  );
  return { facade, scale, expectedWidth };
}

const far = renderFacadeAtDepth(-2000);
const near = renderFacadeAtDepth(2000);
assert.ok(far.facade, 'дальний фасад заканчивается точно на линии земли');
assert.ok(near.facade, 'ближний фасад заканчивается точно на линии земли');
assert.ok(far.scale < near.scale, 'дальний дом меньше ближнего');
assert.ok(Math.abs(far.facade[1] + far.facade[3] - render.state.ground) < 0.01,
  'глубина не сдвигает основание дальнего дома в воздух');
assert.ok(Math.abs(near.facade[1] + near.facade[3] - render.state.ground) < 0.01,
  'глубина не затапливает основание ближнего дома');

console.log('✓ Перспектива домов: основания стоят на земле, масштаб дальнего плана меньше.');
