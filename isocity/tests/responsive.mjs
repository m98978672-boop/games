import assert from 'node:assert/strict';
import { cameraBounds } from '../src/responsive.js';
for (const [w, h] of [[320, 568], [390, 844], [844, 390], [768, 1024], [1920, 1080], [1, 1]]) {
  const c = cameraBounds(w, h, 27);
  assert.ok(Object.values(c).every(Number.isFinite));
  assert.ok(c.right - c.left >= 54 - 1e-9, `${w}×${h}: горизонтальный обзор не обрезан`);
  assert.ok(c.top - c.bottom >= 54 - 1e-9, `${w}×${h}: вертикальный обзор не обрезан`);
  assert.ok(Math.abs((c.right - c.left) / (c.top - c.bottom) - w / h) < 1e-9, `${w}×${h}: соотношение сторон`);
}
assert.deepEqual(cameraBounds(100, 0, 27), { left: -2700, right: 2700, top: 27, bottom: -27 });
console.log('Адаптивная камера: вертикальные, горизонтальные и квадратные экраны проверены');
