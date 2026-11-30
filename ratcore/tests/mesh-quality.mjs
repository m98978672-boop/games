/* ============================================================
   MESH QUALITY — контракт «чётких мешей» и самосборки

   Зачем отдельный файл: stage 1–6 проверяют, что геометрия вообще есть,
   а этот — что она ЧИСТАЯ. Метрика одна на всё (meshDefects из
   mesh-builder), поэтому тесты, редактор и бейдж качества в MESH STUDIO
   показывают одни и те же цифры.

   Никаких внешних зависимостей, только Node 22 и file://-импорты.
   ============================================================ */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createEngine } from '../ratcore.js';
import {
  PRIMITIVE_KINDS,
  buildPrimitiveGeometry,
  buildExtrudeGeometry,
  buildLatheGeometry,
  buildVoxelsGreedyGeometry,
  buildAutoGeometry,
  combineGeometries,
  meshDefects,
  signedVolume,
} from '../src/assets/mesh-builder.js';

let checks = 0;
function check(name, fn) {
  fn();
  checks++;
  console.log('  ✓', name);
}

console.log('Примитивы: замкнутые тела без дефектов');
{
  // Плоскость — открытый лист по определению, у неё 4 ребра границы.
  const OPEN = new Set(['plane']);
  for (const kind of PRIMITIVE_KINDS) {
    const geom = buildPrimitiveGeometry({ kind, w: 1.5, h: 1.5, d: 1.5, radius: 0.7, segments: 16 });
    const d = meshDefects(geom.buffers);
    if (OPEN.has(kind)) {
      check(`${kind}: открытый лист — только граница, без мусора`, () => {
        assert.equal(d.open, 4, `${kind}: рёбер границы ${d.open}`);
        assert.equal(d.degen + d.nonManifold + d.uvZero + d.uvFlip + d.normalMismatch + d.tJunctions, 0,
          `${kind}: лишние дефекты ${JSON.stringify(d)}`);
      });
      continue;
    }
    check(`${kind}: 0 дефектов, watertight, объём > 0`, () => {
      assert.equal(d.defects, 0, `${kind}: ${JSON.stringify(d)}`);
      assert.equal(d.watertight, true, `${kind}: не watertight`);
      assert.ok(signedVolume(geom.buffers) > 0, `${kind}: обход вывернут (объём <= 0)`);
    });
  }
}

console.log('Строительные формы: отверстие и полоса');
{
  const frame = buildPrimitiveGeometry({ kind: 'frame', w: 2, h: 2, depth: 0.2, thickness: 0.3 });
  check('рамка: watertight, объём как у рамки', () => {
    const d = meshDefects(frame.buffers);
    assert.equal(d.defects, 0, JSON.stringify(d));
    // 2×2 минус окно 1.4×1.4 = 2.04; толщина 0.2 → 0.408
    assert.ok(Math.abs(signedVolume(frame.buffers) - 0.408) < 0.02, String(signedVolume(frame.buffers)));
  });

  const ring = buildPrimitiveGeometry({ kind: 'ring', radius: 1, thickness: 0.25, segments: 24 });
  check('кольцо: watertight, объём как у шайбы', () => {
    const d = meshDefects(ring.buffers);
    assert.equal(d.defects, 0, JSON.stringify(d));
    assert.ok(Math.abs(signedVolume(ring.buffers) - 0.5027) < 0.03, String(signedVolume(ring.buffers)));
  });

  const arch = buildPrimitiveGeometry({ kind: 'arch', width: 2, height: 2, depth: 0.4, open: 1, rise: 1 });
  check('арка: вогнутый контур закрыт', () => {
    const d = meshDefects(arch.buffers);
    assert.equal(d.defects, 0, JSON.stringify(d));
    assert.ok(signedVolume(arch.buffers) > 0);
  });
}

console.log('Прочие генераторы');
{
  const stairs = buildPrimitiveGeometry({ kind: 'stairs', w: 2, h: 2, d: 2, steps: 4 });
  check('ступени: объём призмы по контуру ступенек', () => {
    assert.equal(meshDefects(stairs.buffers).defects, 0);
    const v = signedVolume(stairs.buffers);
    assert.ok(v > 4.9 && v < 5.1, String(v));
  });

  const wedge = buildPrimitiveGeometry({ kind: 'wedge', w: 2, h: 1, d: 3 });
  check('клин: объём = 0.5*w*h*d', () => {
    assert.equal(meshDefects(wedge.buffers).defects, 0);
    assert.ok(Math.abs(signedVolume(wedge.buffers) - 3) < 1e-6, String(signedVolume(wedge.buffers)));
  });

  const lathe = buildLatheGeometry({ profile: [[0, 0], [1, 0], [1, 1], [0, 1.5]], segments: 16 });
  check('lathe: крышки смотрят наружу, рёбра спарены', () => {
    assert.equal(meshDefects(lathe.buffers).defects, 0);
    assert.ok(signedVolume(lathe.buffers) > 0);
  });

  const extrude = buildExtrudeGeometry({ contour: [[0, 0], [2, 0], [2, 1], [0, 1]], height: 2 });
  check('extrude: призма 2x1x2', () => {
    assert.equal(meshDefects(extrude.buffers).defects, 0);
    assert.ok(Math.abs(signedVolume(extrude.buffers) - 4) < 1e-6);
  });

  const voxels = buildVoxelsGreedyGeometry({
    voxels: [{ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }],
    voxelSize: 1,
  });
  check('воксели: greedy + разрез T-стыков без дефектов', () => {
    const d = meshDefects(voxels.buffers);
    assert.equal(d.defects, 0, JSON.stringify(d));
    assert.equal(d.tJunctions, 0);
  });
}

console.log('Сборка из деталей');
{
  const parts = [
    { buffers: buildPrimitiveGeometry({ kind: 'box', w: 2.4, h: 1.6, d: 2 }).buffers, offset: [0, 0, 0] },
    { buffers: buildPrimitiveGeometry({ kind: 'roof', w: 2.6, h: 0.9, d: 2.2 }).buffers, offset: [0, 1.6, 0] },
  ];
  const assembled = combineGeometries(parts);
  check('дом из двух деталей: без дефектов после сборки', () => {
    const d = meshDefects(assembled.buffers);
    assert.equal(d.defects, 0, JSON.stringify(d));
    assert.equal(assembled.buffers.uvs.length, (assembled.buffers.positions.length / 3) * 2,
      'UV на каждую вершину');
  });
}

console.log('Алиасы видов');
{
  // Багоискатель ловит «kольцо» (латинская k) и повторяющиеся ключи: алиас,
  // который никто не сможет набрать, — это тихо потерянный вид.
  const src = readFileSync(new URL('../src/assets/mesh-builder.js', import.meta.url), 'utf8');
  const kindBody = src.split('KIND_ALIASES = Object.freeze({')[1].split('});')[0];
  const mixed = [...kindBody.matchAll(/([^\s,{}:]+)\s*:\s*'/g)]
    .map((m) => m[1])
    .filter((k) => /[A-Za-z]/.test(k) && /[А-Яа-яЁё]/.test(k));
  check('нет алиасов со смешанной кириллицей и латиницей', () => assert.deepEqual(mixed, []));
  for (const blockName of ['KIND_ALIASES', 'AUTO_ALIASES']) {
    const body = src.split(`${blockName} = Object.freeze({`)[1].split('});')[0];
    const keys = [...body.matchAll(/([^\s,{}:]+)\s*:\s*'/g)].map((m) => m[1]);
    const dup = keys.filter((k, i) => keys.indexOf(k) !== i);
    check(`${blockName}: ключи не повторяются`, () => assert.deepEqual(dup, []));
  }
  check('каждый вид строится и без алиаса', () => {
    for (const k of PRIMITIVE_KINDS) {
      assert.ok(buildPrimitiveGeometry({ kind: k, w: 1, h: 1, d: 1, segments: 12 }).triCount > 0, k);
    }
  });
}

console.log('Самосборка: модели строят себя сами');
{
  const names = ['стол', 'колесо', 'бочка', 'дом', 'машина', 'робот', 'башня'];
  for (const name of names) {
    const geom = buildAutoGeometry({ name });
    check(`«${name}»: семейство найдено, меш чистый`, () => {
      assert.equal(geom.synthesis.source, 'family', `${name}: источник ${geom.synthesis.source}`);
      assert.ok(geom.triCount > 0);
      assert.equal(meshDefects(geom.buffers).defects, 0);
      assert.ok(signedVolume(geom.buffers) > 0);
      assert.ok(Math.abs(geom.bounds.minY) < 1e-6, `${name}: не посажен на пол`);
    });
  }

  for (const name of ['ядерный_реактор', 'фывапролдж', 'ракета']) {
    const geom = buildAutoGeometry({ name });
    check(`«${name}»: незнакомое имя -> процедурная форма`, () => {
      assert.equal(geom.synthesis.source, 'procedural-lathe');
      assert.equal(meshDefects(geom.buffers).defects, 0);
      assert.ok(signedVolume(geom.buffers) > 0);
    });
  }

  check('одно имя — один и тот же меш (детерминизм)', () => {
    const a = buildAutoGeometry({ name: 'нечто' });
    const b = buildAutoGeometry({ name: 'нечто' });
    assert.deepEqual(Array.from(a.buffers.positions), Array.from(b.buffers.positions));
  });
}

console.log('Движок: RC-202 больше не отказ');
{
  // pack:ai-team нужен для bridge.exportMesh — без него стыка не проверить.
  const engine = createEngine({ seed: 424242, packs: ['pack:ai-team'] });

  const unknown = engine.tools.build.primitive({ kind: 'летающая_табуретка' });
  check('build.primitive с незнакомым видом уходит в автосборку', () => {
    assert.equal(unknown.ok, true, JSON.stringify(unknown.error));
    assert.equal(unknown.data.origin.auto, true);
    assert.ok(unknown.data.triCount > 0);
  });

  const known = engine.tools.build.primitive({ kind: 'box', width: 1, height: 1, depth: 1 });
  check('build.primitive с известным видом не помечен как авто', () => {
    assert.equal(known.data.origin.auto, false);
  });

  const auto = engine.tools.build.auto({ name: 'колесо' });
  check('build.auto возвращает запечатанный меш без дефектов', () => {
    assert.equal(auto.ok, true, JSON.stringify(auto.error));
    const d = engine.meshDefects(auto.data);
    assert.equal(d.defects, 0, JSON.stringify(d));
  });

  check('engine.signedVolume считает объём по закрытым буферам', () => {
    const v = engine.signedVolume(known.data);
    assert.ok(Math.abs(v - 1) < 1e-6, String(v));
  });

  const recipe = engine.tools.build.fromRecipe({
    ops: [
      { tool: 'build.primitive', args: { kind: 'бочка' } },
      { tool: 'build.auto', args: { name: 'стол' }, offset: [2, 0, 0] },
    ],
  });
  // Правка формы отдаёт геометрию назад через build.indexed, и он не должен
  // сам портить развёртку: раньше куб после «правки» показывал uvFlip:6 при
  // полностью чистой оболочке — бейдж качества пугал человека без причины.
  {
    const box = engine.tools.build.primitive({ kind: 'box', width: 1, height: 1, depth: 1 });
    const out = engine.tools.bridge.exportMesh({ mesh: box.data });
    const back = engine.tools.build.indexed({
      positions: out.data.payload.positions,
      indices: out.data.payload.index,
      color: '#8fb8d8',
    });
    check('build.indexed не ломает развёртку', () => {
      assert.equal(back.ok, true, JSON.stringify(back.error));
      const d = engine.meshDefects(back.data);
      assert.equal(d.uvFlip, 0, JSON.stringify(d));
      assert.equal(d.uvZero, 0, JSON.stringify(d));
      assert.equal(d.defects, 0, JSON.stringify(d));
    });
  }

  check('fromRecipe собирает и авто-детали, и незнакомые виды', () => {
    assert.equal(recipe.ok, true, JSON.stringify(recipe.error));
    assert.ok(recipe.data.triCount > 0);
    assert.equal(engine.meshDefects(recipe.data).defects, 0, 'сборка рецепта без дефектов');
  });
}

console.log(`\nMESH QUALITY: OK (${checks} проверок)`);
