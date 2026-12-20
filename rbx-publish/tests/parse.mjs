/* Тесты парсеров RBX Publish: бинарный .rbxl/.rbxm и XML .rbxlx.
   Запуск:  npm install --prefix rbx-publish --no-save --no-package-lock jsdom
            node rbx-publish/tests/parse.mjs                     */
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');

const { parseRbxl } = await import('../lib/rbxl.js');
const { parseRbxlx } = await import('../lib/rbxlx.js');
const { collectScene } = await import('../lib/collect.js');
const { parsePlaceBuffer, isBinaryPlace } = await import('../lib/parse.js');

let failed = 0;
function ok(cond, msg) {
  if (cond) console.log('  ✓ ' + msg);
  else {
    console.error('  ✗ ' + msg);
    failed++;
  }
}
function load(rel) {
  const buf = readFileSync(path.join(root, rel));
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
}

console.log('RBX PUBLISH — парсеры мест Roblox');

/* ---------- XML (.rbxlx) ---------- */
console.log('\nXML sample.rbxlx');
let DOMParserCtor = null;
try {
  const { JSDOM } = await import('jsdom');
  DOMParserCtor = new JSDOM('').window.DOMParser;
  globalThis.DOMParser = DOMParserCtor;
} catch {
  console.log('  ! jsdom не установлен — XML-тесты пропущены');
}

if (DOMParserCtor) {
  const sampleText = readFileSync(path.join(root, 'samples/sample.rbxlx'), 'utf8');
  const xmlParsed = parseRbxlx(sampleText, DOMParserCtor);
  ok(xmlParsed.items.length === 26, `разобрано 26 инстансов (фактически ${xmlParsed.items.length})`);

  const scene = collectScene(xmlParsed);
  ok(scene.stats.parts === 10, `частей на карте 10 (фактически ${scene.stats.parts})`);
  ok(scene.stats.wedges === 1, `клин-контур 1 (фактически ${scene.stats.wedges})`);
  ok(scene.stats.models === 1, `моделей 1 (фактически ${scene.stats.models})`);
  ok(scene.stats.scripts === 1, `скриптов 1 (фактически ${scene.stats.scripts})`);
  ok(scene.stats.spawns === 1, `спавнов 1 (фактически ${scene.stats.spawns})`);
  ok(scene.stats.hiddenParts === 1, `скрытая деталь в ServerStorage не показана (1, фактически ${scene.stats.hiddenParts})`);

  const baseplate = scene.parts.find((p) => p.name === 'Baseplate');
  ok(Boolean(baseplate), 'Baseplate найден');
  if (baseplate) {
    ok(baseplate.size[0] === 512 && baseplate.size[1] === 20, 'размер Baseplate 512×20');
    ok(baseplate.p[1] === -10, 'Baseplate на Y = -10');
    ok(
      baseplate.color[0] === 91 && baseplate.color[1] === 138 && baseplate.color[2] === 74,
      `цвет Baseplate (91,138,74), фактически ${baseplate.color.join(',')}`,
    );
  }
  const glass = scene.parts.find((p) => p.name === 'GlassWall');
  ok(Boolean(glass) && Math.abs(glass.transparency - 0.5) < 1e-6, 'прозрачность стены 0.5');
  const p2 = scene.parts.find((p) => p.name === 'Platform2');
  ok(
    Boolean(p2) && Math.abs(p2.r[0] - 0.7071) < 0.001,
    'Platform2 повёрнута на 45° (R00 ≈ 0.7071)',
  );
  const tower = scene.parts.filter((p) => p.name.startsWith('Tower'));
  ok(tower.length === 3, `башня из 3 блоков (фактически ${tower.length})`);
  ok(scene.parts.every((p) => p.name !== 'HiddenSpare'), 'HiddenSpare не попал в превью');

  const viaDispatcher = parsePlaceBuffer(
    readFileSync(path.join(root, 'samples/sample.rbxlx')).buffer.slice(0),
  );
  ok(viaDispatcher.format === 'xml', 'диспетчер определяет XML');
  ok(viaDispatcher.parts.length === 10, `диспетчер: 10 частей (фактически ${viaDispatcher.parts.length})`);
}

/* ---------- Бинарный (.rbxm/.rbxl) ---------- */
console.log('\nБинарные фикстуры');

const five = parseRbxl(load('tests/fixtures/fivePartsAndAModel.rbxm'));
{
  const scene = collectScene(five);
  ok(scene.stats.parts === 5, `fivePartsAndAModel: 5 частей (фактически ${scene.stats.parts})`);
  ok(scene.stats.models === 1, `fivePartsAndAModel: 1 модель (фактически ${scene.stats.models})`);
  ok(
    scene.parts.every((p) => p.size.every((n) => Number.isFinite(n) && n > 0)),
    'у всех частей конечный положительный размер',
  );
  const withCf = scene.parts.filter((p) => p.p.every(Number.isFinite));
  ok(withCf.length === 5, 'у всех частей конечная позиция');
}

const partsFile = parseRbxl(load('tests/fixtures/parts.rbxm'));
{
  const scene = collectScene(partsFile);
  ok(scene.stats.parts >= 2, `parts.rbxm: не меньше 2 частей (фактически ${scene.stats.parts})`);
  ok(
    scene.parts.some((p) => p.color[0] === 163 && p.color[1] === 162),
    'цвет Medium stone grey (163,162,165) прочитан из файла',
  );
}

const colors = parseRbxl(load('tests/fixtures/color3Values.rbxm'));
ok(colors.items.length > 0, `color3Values.rbxm разобран: ${colors.items.length} инстансов`);

/* Настоящее место: классический Crossroads (121 КБ, фикстура формата). */
console.log('\nНастоящее место crossroads.rbxl');
if (existsSync(path.join(root, 'tests/fixtures/crossroads.rbxl'))) {
  const cross = parseRbxl(load('tests/fixtures/crossroads.rbxl'));
  const scene = collectScene(cross);
  ok(scene.stats.parts > 100, `частей больше 100 (фактически ${scene.stats.parts})`);
  ok(scene.stats.total > 300, `инстансов больше 300 (фактически ${scene.stats.total})`);
  ok(scene.parts.some((p) => p.name === 'Baseplate' || p.size[0] >= 100), 'среди частей есть крупная база');
  ok(
    scene.parts.every((p) => p.p.every((n) => Number.isFinite(n) && Math.abs(n) < 100000)),
    'все позиции в разумных пределах',
  );
  const hardWarnings = cross.warnings.filter(
    (w) => !w.includes('не поддержан') && !w.includes('неизвестный чанк'),
  );
  ok(hardWarnings.length === 0, `без жёстких ошибок парсинга${hardWarnings.length ? ': ' + hardWarnings.join(' | ') : ''}`);
  console.log(`    предупреждений формата: ${cross.warnings.length}`);
} else {
  ok(false, 'фикстура crossroads.rbxl отсутствует');
}

/* ---------- Сигнатуры ---------- */
console.log('\nДиспетчер форматов');
ok(isBinaryPlace(new Uint8Array(load('tests/fixtures/parts.rbxm'))), '.rbxm распознан как бинарный');
ok(
  !isBinaryPlace(new TextEncoder().encode('<roblox version="4"></roblox>')),
  'XML не распознан как бинарный',
);

if (failed) {
  console.error(`\n✗ Провалено проверок: ${failed}`);
  process.exit(1);
}
console.log('\n✓ Все проверки парсеров пройдены.');
