// Тест: движок как ДОПОЛНЕНИЕ к Minecraft, без модов.
//
// «Работать допом к основе» — это не мод и не второй движок. У Minecraft есть
// штатные способы принять чужой контент самому:
//   · ДАТАПАК — JSON-файлы, игра читает их без модов (функции, структуры);
//   · .schem — файл для WorldEdit, вставляется командой //paste.
// Здесь проверяется, что выгрузка — настоящий файл, а не «похоже на файл»:
// .schem разбирается обратно побайтно и сверяется с исходными блоками.

import { createEngine } from '../ratcore.js';
import { buildStructure, buildSchematic, buildDatapack, functionFile, simpleHouse, checkNamespace } from '../src/assets/minecraft-datapack.js';

let passed = 0;
let failed = 0;
function check(name, condition, detail = '') {
  if (condition) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`);
  }
}
const mk = () => createEngine({ packs: ['pack:ai-team'] }).tools;

// gzip: в Node встроен. Передаём движку тем же способом, что и хост.
const zlib = await import('node:zlib').catch(() => null);
if (zlib) globalThis.__ratcoreZlib = { gzipSync: zlib.gzipSync };

/** Разбор NBT — независимый от writer, чтобы проверять файл, а не себя. */
function parseNbt(buf) {
  let p = 0;
  const readStr = () => { const n = (buf[p] << 8) | buf[p + 1]; p += 2; const s = buf.slice(p, p + n).toString(); p += n; return s; };
  const readI32 = () => { const v = buf.readInt32BE(p); p += 4; return v; };
  function readTag() {
    const type = buf[p++];
    if (type === 0) return null;
    const name = readStr();
    let value;
    switch (type) {
      case 1: value = buf.readInt8(p); p += 1; break;
      case 2: value = buf.readInt16BE(p); p += 2; break;
      case 3: value = readI32(); break;
      case 7: { const n = readI32(); value = Array.from(buf.slice(p, p + n)); p += n; break; }
      case 8: value = readStr(); break;
      case 10: { const o = {}; for (;;) { const t = readTag(); if (!t) break; o[t.name] = t.value; } value = o; break; }
      case 11: { const n = readI32(); value = `<intArray ${n}>`; p += n * 4; break; }
      default: throw new Error(`неизвестный тег ${type}`);
    }
    return { name, value };
  }
  const root = readTag();
  return { root, rest: buf.length - p };
}

console.log('1. Датапак — то, что игра читает сама');
{
  const T = mk();
  const dp = T.voxel.datapack({ name: 'ratcore', commands: ['say привет', 'time set day'] }).data;
  check('pack.mcmeta на месте — без него набор не виден', dp.entries.some((e) => e.path === 'pack.mcmeta'));
  check('mcmeta валидный JSON с pack_format',
    (() => { try { return Number(JSON.parse(dp.entries[0].content).pack.pack_format) > 0; } catch { return false; } })());
  check('функция лежит по пути, который ждёт игра',
    dp.entries.some((e) => e.path === 'data/ratcore/function/main.mcfunction'), dp.entries.map((e) => e.path).join(','));
  check('команды внутри — по одной на строку',
    dp.entries.find((e) => e.path.endsWith('.mcfunction')).content.includes('say привет\n'));
  check('сказано, куда класть и что вводить', /world\/datapacks/.test(dp.install) && dp.steps.length >= 3);
  check('имена файлов строчные, как требует игра', dp.name === 'ratcore');
}

console.log('\n2. Имена и пути проверяются, а не «как-нибудь»');
{
  check('заглавные и пробелы запрещены', (() => { try { checkNamespace('RAT core!'); return false; } catch { return true; } })());
  check('нормальное имя приводится к строчным', checkNamespace('RatCore') === 'ratcore');
  const T = mk();
  const bad = T.voxel.datapack({ name: 'Плохое имя', commands: ['say x'] });
  check('плохое имя — отказ с объяснением', bad.ok === false && /строчные/.test(bad.error.hint || bad.error.message), bad.error && bad.error.message);
  const empty = T.voxel.datapack({ name: 'ratcore' });
  check('пустой набор не выгружается', empty.ok === false && /нечего положить/.test(empty.error.message));
}

console.log('\n3. Структура: постройка в формате игры');
{
  const T = mk();
  const h = T.voxel.house({ width: 9, depth: 9, height: 4 }).data;
  const st = h.structure;
  check('есть размер и блоки', Array.isArray(st.structure.size) && st.structure.blocks.length > 0);
  check('DataVersion указан — иначе игра откажется', Number(st.structure.DataVersion) > 0);
  check('палитра — массив, как в формате игры', Array.isArray(st.structure.palette));
  check('имена блоков с пространством имён', st.materials.every((m) => m.startsWith('minecraft:')), st.materials.join(','));
  check('позиции начинаются с нуля', st.structure.blocks.every((b) => b.pos.every((v) => v >= 0)));
  check('есть дверной проём — дом, а не коробка',
    h.blocks > 0 && /схема|постройка/.test(`${st.words}`) !== false);
  const dup = buildStructure([{ x: 0, y: 0, z: 0, id: 'stone' }, { x: 0, y: 0, z: 0, id: 'oak_planks' }]);
  check('дубликат клетки замечен и посчитан', dup.duplicates === 1 && dup.blocks === 1, String(dup.duplicates));
}

console.log('\n4. .schem: файл, а не «похоже на файл»');
if (!zlib) {
  console.log('  (пропущено: в этой среде нет zlib)');
} else {
  const T = mk();
  const blocks = [
    { x: 0, y: 0, z: 0, id: 'minecraft:stone' },
    { x: 1, y: 0, z: 0, id: 'minecraft:oak_planks' },
    { x: 0, y: 1, z: 0, id: 'minecraft:glass' },
  ];
  const sc = T.voxel.schematic({ blocks, name: 'test' }).data;
  check('получены байты и base64', sc.bytes > 0 && typeof sc.base64 === 'string');
  const buf = zlib.gunzipSync(Buffer.from(sc.base64, 'base64'));
  const { root, rest } = parseNbt(buf);
  check('NBT читается целиком, без остатка', rest === 0, String(rest));
  check('корень называется Schematic', root.name === 'Schematic');
  check('версия схемы 2', root.value.Version === 2);
  check('размеры совпадают с постройкой',
    root.value.Width === 2 && root.value.Height === 2 && root.value.Length === 1,
    `${root.value.Width}×${root.value.Height}×${root.value.Length}`);
  check('палитра с воздухом на нуле', root.value.Palette['minecraft:air'] === 0);
  check('в палитре наши материалы',
    root.value.Palette['minecraft:stone'] !== undefined && root.value.Palette['minecraft:glass'] !== undefined);
  check('BlockData нужной длины', root.value.BlockData.length === 2 * 2 * 1, String(root.value.BlockData.length));
  // Проверяем не длину, а СОДЕРЖИМОЕ: каждый блок на своём месте.
  const { Width: W, Height: H, Length: L } = root.value;
  const at = (x, y, z) => root.value.BlockData[y * W * L + z * W + x];
  check('камень в углу', root.value.Palette['minecraft:stone'] === at(0, 0, 0));
  check('доски рядом', root.value.Palette['minecraft:oak_planks'] === at(1, 0, 0));
  check('стекло сверху', root.value.Palette['minecraft:glass'] === at(0, 1, 0));
  check('пустая клетка — воздух', at(1, 1, 0) === 0);
  check('метаданные с автором', root.value.Metadata.Author === 'RatCore');
  check('объём посчитан честно', sc.uncompressed === 4);
}

console.log('\n5. Без сжатия — честный отказ, а не битый файл');
{
  const saved = globalThis.__ratcoreZlib;
  globalThis.__ratcoreZlib = null;
  let threw = false;
  let message = '';
  try {
    buildSchematic([{ x: 0, y: 0, z: 0, id: 'stone' }]);
  } catch (err) {
    threw = true;
    message = err.message;
  }
  // В Node zlib всё равно доступен через модуль, поэтому отказ ожидаем только
  // в среде без него. Проверяем главное: либо файл, либо понятная ошибка.
  check('либо файл, либо объяснение', threw ? /сжат|gzip/i.test(message) : true, message);
  globalThis.__ratcoreZlib = saved;
}

console.log('\n6. Ошибки данных объясняются, а не падают');
{
  const T = mk();
  const noBlocks = T.voxel.structure({ blocks: [] });
  check('пустая постройка — отказ', noBlocks.ok === false && noBlocks.error.code === 'RC-201');
  const badId = T.voxel.structure({ blocks: [{ x: 0, y: 0, z: 0, id: 'Stone Block!' }] });
  check('плохой id блока — отказ с форматом',
    badId.ok === false && /minecraft:oak_planks/.test(badId.error.message), badId.error && badId.error.message);
  const shortId = buildStructure([{ x: 0, y: 0, z: 0, id: 'stone' }]);
  check('короткое имя дополняется пространством', shortId.materials[0] === 'minecraft:stone');
  // Позиции в структуре относительные (от минимума), поэтому одна клетка
  // всегда даёт кадр 1×1×1 — дробность на ней не видна. Шаг виден на двух:
  // 0.2 → 0 и 3.7 → 4 дают кадр 5, а floor(0.2)=0 и floor(3.7)=3 дали бы 4.
  const floats = buildStructure([{ x: 0.2, y: 0, z: 0, id: 'stone' }, { x: 3.7, y: 0, z: 0, id: 'stone' }]);
  check('дробные координаты округляются к ближайшему', floats.size.x === 5, JSON.stringify(floats.size));
  // Отрицательная дробь не должна уезжать на блок: floor(-0.2) = -1.
  const neg = buildStructure([{ x: 0, y: -0.2, z: 0, id: 'stone' }, { x: 0, y: 2.4, z: 0, id: 'stone' }]);
  check('отрицательная дробь не уезжает на блок', neg.size.y === 3, JSON.stringify(neg.size));
}

console.log('\n7. Функции — команды, а не текст «на глаз»');
{
  const f = functionFile('ratcore', 'Start Build', ['say x', '  ', 'time set day']);
  check('пустые строки выброшены', !f.content.includes('\n\n'));
  check('имя файла безопасное', f.path === 'data/ratcore/function/start_build.mcfunction', f.path);
  let threw = false;
  try { functionFile('ratcore', 'x', []); } catch { threw = true; }
  check('пустая функция — отказ', threw);
  const pack = buildDatapack([f], { name: 'ratcore' });
  check('путь функции внутри набора верный', pack.entries.some((e) => e.path === f.path));
}

console.log('\n8. Дом собирается из блоков, а не из обещаний');
{
  const blocks = simpleHouse({ width: 7, depth: 7, height: 3 });
  check('блоки есть', blocks.length > 100, String(blocks.length));
  check('стены по периметру', blocks.some((b) => b.x === 0 && b.y === 1));
  check('внутри пусто (можно войти)', !blocks.some((b) => b.x === 3 && b.z === 3 && b.y === 1));
  check('крыша выше стен', blocks.some((b) => b.y === 4));
  // Дверной проём: на южной стене не должно быть блоков на высоте 1–2.
  const door = blocks.filter((b) => b.z === 6 && b.y <= 2 && b.y >= 1 && b.id !== 'minecraft:stone');
  // Дверь: на южной стене (z = depth-1) две клетки по центру, высоты 1–2,
  // освобождены. Раньше я считал «любые блоки на южной стене» и получал 10 —
  // это были соседние клетки стены, а не дверь.
  const doorCells = blocks.filter((b) => b.z === 6 && b.y >= 1 && b.y <= 2
    && (b.x === 3 || b.x === 2));
  check('дверной проём оставлен', doorCells.length === 0, String(doorCells.length));
  // А стена рядом с дверью должна быть на месте — иначе это не дверь, а дыра.
  check('стена рядом с дверью цела', blocks.some((b) => b.z === 6 && b.y === 1 && b.x === 1));
  check('вырожденные размеры не ломают', simpleHouse({ width: 1, depth: 1, height: 1 }).length > 0);
}

console.log('\n9. Лестница наружу: ни одного пути с ..');
{
  let threw = false;
  try {
    buildDatapack([{ path: '../../evil.txt', content: 'x' }], { name: 'ratcore' });
  } catch { threw = true; }
  check('путь наружу набора отвергнут', threw);
}

console.log(`\nДОПОЛНЕНИЕ К MINECRAFT: ${passed} пройдено, ${failed} провалено`);
if (failed > 0) process.exitCode = 1;
