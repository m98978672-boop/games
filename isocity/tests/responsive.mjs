import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { cameraBounds, truckCameraZoom, followTruck } from '../src/responsive.js';
for (const [w, h] of [[320, 568], [390, 844], [844, 390], [768, 1024], [1920, 1080], [1, 1]]) {
  const c = cameraBounds(w, h, 27);
  assert.ok(Object.values(c).every(Number.isFinite));
  assert.ok(c.right - c.left >= 54 - 1e-9, `${w}×${h}: горизонтальный обзор не обрезан`);
  assert.ok(c.top - c.bottom >= 54 - 1e-9, `${w}×${h}: вертикальный обзор не обрезан`);
  assert.ok(Math.abs((c.right - c.left) / (c.top - c.bottom) - w / h) < 1e-9, `${w}×${h}: соотношение сторон`);
}
assert.deepEqual(cameraBounds(100, 0, 27), { left: -2700, right: 2700, top: 27, bottom: -27 });
assert.equal(truckCameraZoom(20, 0.01), 12);
assert.equal(truckCameraZoom(20, 99), 28);
assert.equal(truckCameraZoom(20, 1.1), 22);
const target = { set(x, y, z) { Object.assign(this, { x, y, z }); } };
followTruck(target, { x: 10, z: -4 });
assert.deepEqual({ x: target.x, y: target.y, z: target.z }, { x: 10, y: 0, z: -4 });
followTruck(target, { x: -80, z: 27 }); // После движения или смены города.
assert.deepEqual({ x: target.x, y: target.y, z: target.z }, { x: -80, y: 0, z: 27 });
// Все локальные модули одной версии, чтобы браузер не смешивал старый и новый код.
const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const version = html.match(/import\(['\"]\.\/src\/main\.js\?v=([^'\"]+)['\"]\)/)?.[1];
assert.ok(version, 'у точки входа есть версия для обновления кеша');
assert.ok(html.includes(`style.css?v=${version}`));
for (const name of await readdir(new URL('../src/', import.meta.url))) {
  if (!name.endsWith('.js')) continue;
  const source = await readFile(new URL(`../src/${name}`, import.meta.url), 'utf8');
  for (const match of source.matchAll(/from\s+['"]\.\/[a-zA-Z0-9-]+\.js([^'"]*)['"]/g)) {
    assert.equal(match[1], `?v=${version}`, `${name}: версия локального импорта`);
  }
}
console.log('Адаптивная камера: вертикальные, горизонтальные и квадратные экраны проверены');
