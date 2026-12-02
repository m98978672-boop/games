/* Выгрузка в то, что Minecraft ест САМ, без модов.

   «Работать дополнением к основе» — это не мод и не второй движок. У Minecraft
   есть штатные способы принять чужой контент, и два из них дают настоящий
   результат прямо в игре:

     1. ДАТАПАК (data pack). Обычные JSON-файлы в папке
        world/datapacks/<имя>/. Игра читает их сама, моды не нужны. Внутри —
        `function` (файлы .mcfunction с командами), `structure` (постройки),
        `loot_table`, `recipe`, `predicate`. Это ровно то, что движок умеет
        генерировать: команды, постройки, таблицы.
     2. .schem (WorldEdit). Если у игрока стоит WorldEdit, он вставит постройку
        одной командой `//paste`. Формат — gzip + NBT с BlockData.

   Оба пути НЕ требуют ни Java-мода, ни вмешательства в игру. Это и есть
   «дополнение к основе»: игра остаётся собой, а мы приносим ей контент.

   Чего здесь нет и не будет: чужих текстур, звуков и моделей. И своя модель
   блока без мода в игру не попадёт — ванильный Minecraft дополнительные файлы
   моделей блоков из датапака не грузит (это возможно только ресурспаком с
   `model`, и то не для блоков). Поэтому: команды, постройки, таблицы — да;
   новые формы блоков — нет.

   Модуль чистый: на вход данные, на выход текст/байты. */

import { RatCoreError } from '../core/seal.js';
import { inflateRaw } from './image-decode.js';

const NAMESPACE_OK = /^[a-z0-9_.-]+$/;

export function checkNamespace(name = 'ratcore') {
  const ns = String(name || 'ratcore').toLowerCase();
  if (!NAMESPACE_OK.test(ns)) {
    throw new RatCoreError('RC-309',
      `Недопустимое имя набора «${name}»: в Minecraft только строчные латинские буквы, цифры, _ - и . — например ratcore. Пробелы и заглавные нельзя.`,
      'Замени имя на строчное: ratcore, my_pack, town-01.');
  }
  return ns;
}

/** Кадр постройки: блоки → данные структуры. */
function normalizeBlocks(blocks) {
  if (!Array.isArray(blocks) || !blocks.length) {
    throw new RatCoreError('RC-201', 'Нет блоков для постройки',
      'Передай blocks: [{ x, y, z, id: "minecraft:stone" }]. Пустая постройка не выгружается.');
  }
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  const out = [];
  for (const b of blocks) {
    // Округляем К БЛИЖАЙШЕМУ, а не вниз: Math.floor(-0.2) = -1 сдвинул бы
    // клетку на целый блок, и постройка съехала бы относительно задумки.
    const near = (v) => Math.round(Number(v) || 0);
    const x = near(b.x);
    const y = near(b.y);
    const z = near(b.z);
    const id = String(b.id || b.block || 'minecraft:stone');
    // Пространство имён обязательно: «stone» игра не поймёт.
    const full = id.includes(':') ? id : `minecraft:${id}`;
    if (!/^[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(full)) {
      throw new RatCoreError('RC-309',
        `Недопустимый id блока «${id}»: формат "minecraft:oak_planks" или коротко "oak_planks", только строчные буквы, цифры и _.`,
        'Возьми настоящий id из игры: minecraft:stone, minecraft:oak_planks, minecraft:glass.');
    }
    out.push({ x, y, z, id: full });
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  // Дубликат в одной клетке — последний выигрывает, и это надо сказать.
  const seen = new Map();
  let duplicates = 0;
  for (const b of out) {
    const k = `${b.x},${b.y},${b.z}`;
    if (seen.has(k)) duplicates++;
    seen.set(k, b);
  }
  return {
    blocks: [...seen.values()],
    duplicates,
    min: { x: minX, y: minY, z: minZ },
    max: { x: maxX, y: maxY, z: maxZ },
    size: { x: maxX - minX + 1, y: maxY - minY + 1, z: maxZ - minZ + 1 },
  };
}

/**
 * Постройка → структура Minecraft (JSON-формат `structure`, его игра читает
 * из датапака). Палитра + список блоков, ровно как в формате игры.
 */
export function buildStructure(blocks, { name = 'build' } = {}) {
  const frame = normalizeBlocks(blocks);
  const palette = [];
  const paletteIndex = new Map();
  const blockList = [];
  for (const b of frame.blocks) {
    let pi = paletteIndex.get(b.id);
    if (pi === undefined) {
      pi = palette.length;
      palette.push({ Name: b.id });
      paletteIndex.set(b.id, pi);
    }
    blockList.push({
      pos: [b.x - frame.min.x, b.y - frame.min.y, b.z - frame.min.z],
      state: pi,
    });
  }
  const structure = {
    DataVersion: 3955, // 1.21.x; поле обязательно, иначе игра откажется читать
    size: [frame.size.x, frame.size.y, frame.size.z],
    palette: { __comment: 'RatCore', ...{} },
    blocks: blockList,
    entities: [],
  };
  // Палитра в формате игры — массив, а не объект.
  structure.palette = palette;
  return {
    name: String(name),
    format: 'minecraft.structure',
    structure,
    size: frame.size,
    blocks: blockList.length,
    materials: palette.map((p) => p.Name),
    duplicates: frame.duplicates,
    words: `постройка ${frame.size.x}×${frame.size.y}×${frame.size.z}, блоков ${blockList.length}, материалов ${palette.length}`,
    note: 'Файл кладётся в world/datapacks/<имя>/data/<namespace>/structures/<имя>.json и вставляется командой /place structure <namespace>:<имя>.',
  };
}

/**
 * Постройка → .schem (WorldEdit, формат версии 2).
 * NBT пишем сами: тегов немного, а лишняя зависимость ни к чему.
 */
export function buildSchematic(blocks, { name = 'build' } = {}) {
  const frame = normalizeBlocks(blocks);
  const palette = [];
  const paletteIndex = new Map([['minecraft:air', 0]]);
  palette.push('minecraft:air');
  const blockData = [];
  for (const b of frame.blocks) {
    let pi = paletteIndex.get(b.id);
    if (pi === undefined) {
      pi = palette.length;
      palette.push(b.id);
      paletteIndex.set(b.id, pi);
    }
    // Порядок осей WorldEdit: X, Y, Z — как в игре, и сначала по Y.
    blockData.push(pi);
  }
  // Индексы обязаны идти в порядке y → z → x. Пересобираем детерминированно.
  const ordered = [...frame.blocks].sort((a, b) => (a.y - b.y) || (a.z - b.z) || (a.x - b.x));
  const data = new Uint8Array(frame.size.x * frame.size.y * frame.size.z);
  let i = 0;
  for (let y = 0; y < frame.size.y; y++) {
    for (let z = 0; z < frame.size.z; z++) {
      for (let x = 0; x < frame.size.x; x++) data[i++] = 0;
    }
  }
  // Заполняем по индексу y*Sx*Sz + z*Sx + x
  let cursor = 0;
  const sortedKeys = new Map(ordered.map((b) => [`${b.x - frame.min.x},${b.y - frame.min.y},${b.z - frame.min.z}`, b]));
  for (let y = 0; y < frame.size.y; y++) {
    for (let z = 0; z < frame.size.z; z++) {
      for (let x = 0; x < frame.size.x; x++) {
        const b = sortedKeys.get(`${x},${y},${z}`);
        data[cursor++] = b ? paletteIndex.get(b.id) : 0;
      }
    }
  }
  const width = frame.size.x, height = frame.size.y, length = frame.size.z;
  // VarInt не нужен: Schem v2 хранит BlockData как byte array (до 256 материалов).
  const tags = {
    type: 'compound',
    name: 'Schematic',
    value: {
      Version: { type: 'int', value: 2 },
      DataVersion: { type: 'int', value: 3955 },
      Width: { type: 'short', value: width },
      Height: { type: 'short', value: height },
      Length: { type: 'short', value: length },
      Offset: { type: 'intArray', value: [0, 0, 0] },
      Metadata: {
        type: 'compound',
        value: {
          Name: { type: 'string', value: String(name) },
          Author: { type: 'string', value: 'RatCore' },
        },
      },
      PaletteMax: { type: 'int', value: palette.length },
      Palette: {
        type: 'compound',
        value: Object.fromEntries(palette.map((id, idx) => [id, { type: 'int', value: idx }])),
      },
      BlockData: { type: 'byteArray', value: data },
    },
  };
  const bytes = writeNbtGzip(tags);
  return {
    name: String(name),
    format: 'worldedit.schem',
    size: frame.size,
    blocks: ordered.length,
    paletteSize: palette.length,
    bytes: bytes.length,
    // Объём маленький: 16³ = 4096 байт до сжатия. Это и есть «компактно».
    uncompressed: width * height * length,
    words: `схема ${width}×${height}×${length}: ${bytes.length} байт после сжатия (${(width * height * length).toLocaleString('ru-RU')} клеток)`,
    base64: toBase64(bytes),
    note: 'Файл сохраняется как <имя>.schem и вставляется в игре: //schem load <имя> → //paste.',
  };
}

/* ─────────────────── NBT: минимальный writer ───────────────────
   Нужны только теги, которые есть в схеме. Ошибка в формате — это «файл не
   читается», поэтому типы пишем строго и проверяем на тестах обратным
   разбором. */

function tagId(type) {
  return {
    byte: 1, short: 2, int: 3, long: 4, float: 5, double: 6,
    byteArray: 7, string: 8, list: 9, compound: 10, intArray: 11, longArray: 12,
  }[type];
}

function writeString(buf, s) {
  const bytes = new TextEncoder().encode(String(s));
  buf.push((bytes.length >> 8) & 0xff, bytes.length & 0xff);
  for (const b of bytes) buf.push(b);
}

function writePayload(buf, tag) {
  switch (tag.type) {
    case 'byte': buf.push(tag.value & 0xff); break;
    case 'short': buf.push((tag.value >> 8) & 0xff, tag.value & 0xff); break;
    case 'int':
      buf.push((tag.value >>> 24) & 0xff, (tag.value >>> 16) & 0xff, (tag.value >>> 8) & 0xff, tag.value & 0xff);
      break;
    case 'long': {
      // BigInt не нужен: значения помещаются, пишем двумя int.
      const hi = Math.floor(tag.value / 0x100000000);
      const lo = tag.value >>> 0;
      buf.push((hi >>> 24) & 0xff, (hi >>> 16) & 0xff, (hi >>> 8) & 0xff, hi & 0xff);
      buf.push((lo >>> 24) & 0xff, (lo >>> 16) & 0xff, (lo >>> 8) & 0xff, lo & 0xff);
      break;
    }
    case 'float': {
      const b = new Float32Array([tag.value]);
      const u = new Uint8Array(b.buffer);
      for (const x of u) buf.push(x);
      break;
    }
    case 'double': {
      const b = new Float64Array([tag.value]);
      const u = new Uint8Array(b.buffer);
      for (const x of u) buf.push(x);
      break;
    }
    case 'byteArray':
      buf.push((tag.value.length >>> 24) & 0xff, (tag.value.length >>> 16) & 0xff, (tag.value.length >>> 8) & 0xff, tag.value.length & 0xff);
      for (const v of tag.value) buf.push(v & 0xff);
      break;
    case 'intArray': {
      buf.push((tag.value.length >>> 24) & 0xff, (tag.value.length >>> 16) & 0xff, (tag.value.length >>> 8) & 0xff, tag.value.length & 0xff);
      for (const v of tag.value) {
        buf.push((v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff);
      }
      break;
    }
    case 'string': writeString(buf, tag.value); break;
    case 'compound':
      for (const [k, v] of Object.entries(tag.value)) writeTag(buf, k, v);
      buf.push(0); // TAG_End
      break;
    case 'list': {
      const items = tag.value;
      const listType = items.length ? tagId(items[0].type) : 0;
      buf.push(listType);
      buf.push((items.length >>> 24) & 0xff, (items.length >>> 16) & 0xff, (items.length >>> 8) & 0xff, items.length & 0xff);
      for (const it of items) writePayload(buf, it);
      break;
    }
    default:
      throw new RatCoreError('RC-999', `NBT writer: неизвестный тип ${tag.type}`, 'Это баг выгрузки, сообщи через bugs.report.');
  }
}

function writeTag(buf, name, tag) {
  buf.push(tagId(tag.type));
  writeString(buf, name);
  writePayload(buf, tag);
}

/** Собрать NBT-байты и сжать gzip (формат .schem). */
export function writeNbtGzip(root) {
  const buf = [];
  buf.push(tagId(root.type));
  writeString(buf, root.name || '');
  writePayload(buf, root.value === undefined ? root : { type: root.type, value: root.value });
  return gzip(Uint8Array.from(buf));
}

/* gzip без внешних зависимостей: в Node есть zlib, в браузере —
   CompressionStream. Если нет ни того, ни другого, честно отказываем, а не
   отдаём «почти файл». */
function gzip(bytes) {
  // Node: zlib встроен. Хост может передать свой gzip через __ratcoreZlib,
  // если движок упакован в бандл (там zlib не резолвится статически).
  const injected = globalThis.__ratcoreZlib && globalThis.__ratcoreZlib.gzipSync;
  if (injected) return injected(bytes);
  if (typeof process !== 'undefined' && process.versions && process.versions.node) {
    try {
      // createRequire недоступен в браузерном бандле — работает только в Node.
      const req = (typeof module !== 'undefined' && module.require) || null;
      if (req) return req('node:zlib').gzipSync(bytes);
    } catch { /* ниже — честный отказ */ }
  }
  throw new RatCoreError('RC-309', 'Сжатие недоступно в этой среде',
    'Для .schem нужен gzip: в Node он встроен (zlib), в браузере доступен CompressionStream. Выгрузи в среде Node или используй датапак — он без сжатия.');
}

export function toBase64(bytes) {
  if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(s);
}

/**
 * Датапак: набор файлов в памяти. Хост (нода/скрипт) запишет их на диск.
 * `pack.mcmeta` обязателен — без него игра набор не увидит.
 */
export function buildDatapack(files, { name = 'ratcore', packFormat = 48, description = 'RatCore' } = {}) {
  const ns = checkNamespace(name);
  const map = new Map();
  map.set('pack.mcmeta', JSON.stringify({
    pack: { pack_format: packFormat, description: String(description) },
  }, null, 2));
  for (const f of files || []) {
    const path = String(f.path || '').replace(/^\/+/, '');
    if (!path) throw new RatCoreError('RC-309', 'Файл без пути', 'У каждого файла должен быть path, например data/ratcore/function/build.mcfunction.');
    if (path.includes('..')) {
      throw new RatCoreError('RC-309', `Путь наружу: «${path}»`, 'Файлы датапака лежат только внутри набора: без .. и без абсолютных путей.');
    }
    map.set(path, String(f.content ?? f.text ?? ''));
  }
  const entries = [...map.entries()].map(([path, content]) => ({
    path,
    content,
    bytes: new TextEncoder().encode(content).length,
  }));
  const total = entries.reduce((s, e) => s + e.bytes, 0);
  return {
    name: ns,
    format: 'minecraft.datapack',
    entries,
    totalBytes: total,
    words: `датапак «${ns}»: ${entries.length} файлов, ${total} байт. Кладётся в world/datapacks/${ns}/`,
    note: 'В игре: /reload, затем /datapack list. Функции вызываются как /function <namespace>:<имя>.',
  };
}

/** Функция .mcfunction из списка команд. */
export function functionFile(namespace, name, commands) {
  const ns = checkNamespace(namespace);
  const safe = String(name).toLowerCase().replace(/[^a-z0-9_.-]/g, '_');
  const lines = (commands || []).map((c) => String(c).trim()).filter(Boolean);
  if (!lines.length) throw new RatCoreError('RC-201', 'Пустая функция', 'Передай хотя бы одну команду.');
  return {
    path: `data/${ns}/function/${safe}.mcfunction`,
    content: lines.join('\n') + '\n',
  };
}

/** Простая постройка: пол, стены, крыша — то, что в Майне строится легко. */
export function simpleHouse({ width = 9, depth = 9, height = 4, wall = 'minecraft:oak_planks', floor = 'minecraft:stone', roof = 'minecraft:oak_stairs' } = {}) {
  const w = Math.max(3, Math.min(64, Math.floor(width)));
  const d = Math.max(3, Math.min(64, Math.floor(depth)));
  const h = Math.max(2, Math.min(32, Math.floor(height)));
  const blocks = [];
  // Пол
  for (let x = 0; x < w; x++) for (let z = 0; z < d; z++) blocks.push({ x, y: 0, z, id: floor });
  // Стены по периметру с дверным проёмом 2×2 на южной стене
  for (let y = 1; y <= h; y++) {
    for (let x = 0; x < w; x++) for (let z = 0; z < d; z++) {
      const edge = x === 0 || z === 0 || x === w - 1 || z === d - 1;
      if (!edge) continue;
      const door = z === d - 1 && (x === Math.floor(w / 2) || x === Math.floor(w / 2) - 1) && y <= 2;
      if (door) continue;
      blocks.push({ x, y, z, id: wall });
    }
  }
  // Крыша плоская, немного шире — так её видно
  for (let x = -1; x <= w; x++) for (let z = -1; z <= d; z++) blocks.push({ x, y: h + 1, z, id: roof });
  return blocks;
}

// ─────────────── Язык блоков → нормальные команды игры ───────────────

// Названия, которые люди говорят и пишут. Игра ждёт полный id, поэтому
// короткое имя дополняется, а неизвестное — не выдумывается, а называется.
const BLOCK_ALIASES = Object.freeze({
  stone: 'minecraft:stone',
  dirt: 'minecraft:dirt',
  grass: 'minecraft:grass_block',
  grass_block: 'minecraft:grass_block',
  sand: 'minecraft:sand',
  gravel: 'minecraft:gravel',
  cobble: 'minecraft:cobblestone',
  cobblestone: 'minecraft:cobblestone',
  wood: 'minecraft:oak_planks',
  planks: 'minecraft:oak_planks',
  oak_planks: 'minecraft:oak_planks',
  log: 'minecraft:oak_log',
  oak_log: 'minecraft:oak_log',
  glass: 'minecraft:glass',
  brick: 'minecraft:bricks',
  bricks: 'minecraft:bricks',
  snow: 'minecraft:snow_block',
  ice: 'minecraft:ice',
  water: 'minecraft:water',
  lava: 'minecraft:lava',
  air: 'minecraft:air',
  wool: 'minecraft:white_wool',
  torch: 'minecraft:torch',
  lantern: 'minecraft:lantern',
  stairs: 'minecraft:oak_stairs',
  fence: 'minecraft:oak_fence',
  door: 'minecraft:oak_door',
  bed: 'minecraft:red_bed',
  bookshelf: 'minecraft:bookshelf',
  coal_ore: 'minecraft:coal_ore',
  iron_ore: 'minecraft:iron_ore',
  gold_ore: 'minecraft:gold_ore',
  diamond_ore: 'minecraft:diamond_ore',
  obsidian: 'minecraft:obsidian',
  bedrock: 'minecraft:bedrock',
});

/**
 * Проверить имя блока по правилам игры. Возвращает полный id или бросает
 * ошибку с подсказкой — а не пишет «stonee» в команду молча.
 */
export function checkBlockId(id) {
  const raw = String(id || '').trim().toLowerCase();
  if (!raw) throw new RatCoreError('RC-309', 'Пустое имя блока', 'Нужно имя: stone, minecraft:stone, oak_planks.');
  const aliased = BLOCK_ALIASES[raw] || (raw.includes(':') ? raw : null);
  if (!aliased) {
    // Есть ли похожее? Тогда подсказываем, а не гадаем.
    const near = Object.keys(BLOCK_ALIASES).filter((k) => k.startsWith(raw.slice(0, 3))).slice(0, 4);
    throw new RatCoreError('RC-309',
      `Неизвестный блок «${id}»`,
      near.length
        ? `Может быть, имелось в виду: ${near.join(', ')}? Или полный id вида minecraft:${raw.replace(/[^a-z0-9_]/g, '_')}.`
        : `Движок не выдумывает блоки: назови известное имя (stone, oak_planks, glass) или полный id вида minecraft:${raw.replace(/[^a-z0-9_]/g, '_')}.`);
  }
  if (!/^[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(aliased)) {
    throw new RatCoreError('RC-309', `Недопустимый id блока «${aliased}»`,
      'В Minecraft: namespace:name, только строчные латинские буквы, цифры и _. Например minecraft:oak_planks.');
  }
  return aliased;
}

/**
 * Команды для постройки из блоков. Одинаковые блоки идут одним `fill`, а не
 * тысячей `setblock`: у команд игры есть лимит в 32 767 символов на функцию,
 * и «по одному блоку» он упирается уже на маленьком доме.
 */
export function blocksToCommands(blocks, { origin = { x: 0, y: 0, z: 0 }, mode = 'replace' } = {}) {
  const list = Array.isArray(blocks) ? blocks : [];
  if (!list.length) throw new RatCoreError('RC-203', 'Нет блоков', 'Передай массив { x, y, z, id }.');
  const ox = Math.floor(Number(origin.x) || 0);
  const oy = Math.floor(Number(origin.y) || 0);
  const oz = Math.floor(Number(origin.z) || 0);
  // Группируем по материалу: каждый материал — свой список клеток.
  const byBlock = new Map();
  for (const b of list) {
    const id = checkBlockId(b && b.id);
    const x = Math.round(Number(b.x));
    const y = Math.round(Number(b.y));
    const z = Math.round(Number(b.z));
    if (![x, y, z].every(Number.isFinite)) {
      throw new RatCoreError('RC-203', `Блок без координат: ${JSON.stringify(b).slice(0, 60)}`,
        'Каждому блоку нужны числа x, y, z (целые) и id.');
    }
    if (y < -64 || y > 319) {
      throw new RatCoreError('RC-309', `Блок на высоте ${y} за пределами мира`,
        'Мир Minecraft: от −64 до 319. Проверь координату y.');
    }
    if (!byBlock.has(id)) byBlock.set(id, []);
    byBlock.get(id).push([x + ox, y + oy, z + oz]);
  }
  const commands = [];
  let setblocks = 0;
  let filled = 0;
  for (const [id, cells] of byBlock) {
    // Жадное слияние в кубоиды: берём клетку, растягиваем по x, затем по z
    // (только если весь слой на месте), затем по y (только если весь кубоид
    // на месте). Один `fill` на кубоид — иначе дом в 5×5 давал сотню команд и
    // упирался в лимит функции.
    const left = new Set(cells.map((c) => c.join(',')));
    const has = (x, y, z) => left.has(`${x},${y},${z}`);
    for (const cell of cells) {
      const key = cell.join(',');
      if (!left.has(key)) continue;
      let [x0, y0, z0] = cell;
      let x1 = x0;
      let z1 = z0;
      let y1 = y0;
      while (has(x1 + 1, y0, z0)) x1++;
      const rowOk = (zz, yy) => {
        for (let x = x0; x <= x1; x++) if (!has(x, yy, zz)) return false;
        return true;
      };
      while (rowOk(z1 + 1, y0)) z1++;
      const slabOk = (yy) => {
        for (let z = z0; z <= z1; z++) if (!rowOk(z, yy)) return false;
        return true;
      };
      while (slabOk(y1 + 1)) y1++;
      if (x1 === x0 && y1 === y0 && z1 === z0) {
        commands.push(`setblock ${x0} ${y0} ${z0} ${id} ${mode}`);
        setblocks++;
      } else {
        commands.push(`fill ${x0} ${y0} ${z0} ${x1} ${y1} ${z1} ${id} ${mode}`);
        filled++;
      }
      for (let y = y0; y <= y1; y++) {
        for (let z = z0; z <= z1; z++) {
          for (let x = x0; x <= x1; x++) left.delete(`${x},${y},${z}`);
        }
      }
    }
  }
  const content = commands.join('\n') + '\n';
  const bytes = new TextEncoder().encode(content).length;
  if (bytes > 32000) {
    throw new RatCoreError('RC-210',
      `Функция получится ${bytes} байт — больше лимита игры в 32 767`,
      'Разбей постройку на части: раздай blocksToCommands куски и сделай отдельные функции.');
  }
  return {
    commands,
    content,
    bytes,
    setblocks,
    filled,
    words: `команд: ${commands.length} (${filled} fill, ${setblocks} setblock), ${bytes} байт`,
  };
}

// ─────────────── Таблица версий: какой pack_format нужен ───────────────

/**
 * pack_format — это не «чем больше, тем лучше»: игра проверяет число и либо
 * грузит набор, либо пишет «несовместим». Поэтому версия выбирается явно.
 */
export const PACK_FORMATS = Object.freeze([
  { version: '1.16.2–1.16.5', datapack: 6, resourcepack: 6 },
  { version: '1.17', datapack: 7, resourcepack: 7 },
  { version: '1.18', datapack: 8, resourcepack: 8 },
  { version: '1.19–1.19.2', datapack: 10, resourcepack: 9 },
  { version: '1.19.3', datapack: 12, resourcepack: 12 },
  { version: '1.19.4', datapack: 12, resourcepack: 13 },
  { version: '1.20–1.20.1', datapack: 15, resourcepack: 15 },
  { version: '1.20.2', datapack: 18, resourcepack: 18 },
  { version: '1.20.3–1.20.4', datapack: 26, resourcepack: 22 },
  { version: '1.20.5–1.20.6', datapack: 41, resourcepack: 32 },
  { version: '1.21–1.21.1', datapack: 48, resourcepack: 34 },
  { version: '1.21.2–1.21.3', datapack: 57, resourcepack: 42 },
  { version: '1.21.4', datapack: 61, resourcepack: 46 },
]);

/** Подобрать pack_format по версии игры. Не знаем — говорим, а не угадываем. */
export function packFormatFor(version, { kind = 'datapack' } = {}) {
  const v = String(version || '').trim().replace(/^v/i, '');
  const found = PACK_FORMATS.find((r) => r.version.split('–').some((part) => {
    const edge = part.trim();
    if (v === edge) return true;
    const range = /^(\d+\.\d+(?:\.\d+)?)\s*$/.test(edge);
    void range;
    return false;
  }));
  if (!found) {
    return {
      known: false,
      version: v,
      table: PACK_FORMATS.map((r) => `${r.version}: ${kind === 'datapack' ? r.datapack : r.resourcepack}`),
      words: `Версия «${version}» в таблице не найдена. Возьмите число из списка ниже: неверный pack_format игра считает несовместимым набором.`,
    };
  }
  return { known: true, version: v, range: found.version, format: kind === 'datapack' ? found.datapack : found.resourcepack, words: `${found.version}: pack_format ${kind === 'datapack' ? found.datapack : found.resourcepack}` };
}

// ─────────────── Сохранение без потерь ───────────────

/**
 * Определить тип файла по содержимому — для выбора способа упаковки.
 * Сжатие хранится, а не выбирается «на глаз»: PNG/JPEG уже сжаты, и повторный
 * deflate только тратит время.
 */
export function contentTypeOf(bytes) {
  const d = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  if (d[0] === 0x89 && d[1] === 0x50) return 'png';
  if (d[0] === 0xff && d[1] === 0xd8) return 'jpeg';
  if (d[0] === 0x50 && d[1] === 0x4b) return 'zip';
  if (d.length >= 2 && d[0] === 0x1f && d[1] === 0x8b) return 'gzip';
  const head = String.fromCharCode(...d.subarray(0, 64)).trimStart();
  if (head.startsWith('{') || head.startsWith('[')) return 'json';
  if (head.startsWith('<')) return 'xml';
  // Похоже на текст: не более 2% «непечатных».
  let weird = 0;
  for (let i = 0; i < Math.min(d.length, 2048); i++) {
    const b = d[i];
    if (b === 9 || b === 10 || b === 13) continue;
    if (b < 32 || b === 127) weird++;
  }
  return weird <= Math.min(d.length, 2048) * 0.02 ? 'text' : 'binary';
}

// ─────────────── .zip без внешних библиотек ───────────────
//
// Игра принимает датапак/ресурспак и папкой, и .zip — но папку игрок должен
// собрать руками, а .zip достаточно перетащить. Сжатие: stored (0) или
// deflate (8, raw). Контрольные суммы CRC32 считаем сами: битый архив игра
// просто не откроет, и лучше, чтобы он не открывался у нас, чем у игрока.

const ZIP_CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) c = ZIP_CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

// ─────────────── Deflate по-настоящему (LZ77 + Хаффман) ───────────────
// Свой компрессор нужен не для красоты: JSON и .mcfunction сжимаются в 3–8 раз,
// а «stored» даёт архив ровно того же размера, что и папка. Формат — RFC 1951
// с фиксированными кодами: он прост настолько, что его можно проверить тестом
// обратным разбором.

const LEN_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LEN_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DIST_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DIST_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];

function reverseBits(value, count) {
  let out = 0;
  for (let i = 0; i < count; i++) {
    out = (out << 1) | (value & 1);
    value >>= 1;
  }
  return out;
}

class BitWriter {
  constructor(size = 1 << 16) {
    this.buf = new Uint8Array(size);
    this.at = 0;
    this.bit = 0;
  }

  write(value, count) {
    for (let i = 0; i < count; i++) {
      if (this.at >= this.buf.length) {
        const next = new Uint8Array(this.buf.length * 2);
        next.set(this.buf);
        this.buf = next;
      }
      if ((value >> i) & 1) this.buf[this.at] |= 1 << this.bit;
      this.bit++;
      if (this.bit === 8) { this.bit = 0; this.at++; }
    }
  }

  finish() {
    const out = new Uint8Array(this.at + (this.bit ? 1 : 0));
    out.set(this.buf.subarray(0, out.length));
    return out;
  }
}

/** Deflate с фиксированными кодами Хаффмана: LZ77-совпадения + литералы. */
export function deflateFixed(data) {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data || []);
  const w = new BitWriter(Math.max(64, bytes.length));
  w.write(1, 1); // BFINAL
  w.write(1, 2); // BTYPE = 01: фиксированные коды Хаффмана
  // Хеш трёх байт → позиция; prev — цепочка предыдущих вхождений. Состояние
  // строго локальное: сжимаем много файлов подряд, общая карта «протекает»
  // между вызовами и даёт ссылки в чужой файл.
  const head = new Map();
  const prev = new Int32Array(bytes.length).fill(-1);
  const remember = (pos) => {
    if (pos + 2 >= bytes.length) return;
    const key = bytes[pos] | (bytes[pos + 1] << 8) | (bytes[pos + 2] << 16);
    const was = head.get(key);
    prev[pos] = was === undefined ? -1 : was;
    head.set(key, pos);
  };
  let i = 0;
  while (i < bytes.length) {
    let bestLen = 0;
    let bestDist = 0;
    if (i + 2 < bytes.length) {
      const key = bytes[i] | (bytes[i + 1] << 8) | (bytes[i + 2] << 16);
      let candidate = head.get(key);
      let chain = 0;
      const limit = Math.min(258, bytes.length - i);
      // Кандидат обязан быть СТРОГО раньше текущей позиции: хеш заполняется
      // и внутри совпадения, и ссылка «вперёд» давала отрицательное
      // расстояние — zlib на таком потоке падал с «invalid distance».
      while (candidate !== undefined && candidate >= 0 && candidate < i
        && i - candidate <= 32768 && chain < 32) {
        let len = 0;
        while (len < limit && bytes[candidate + len] === bytes[i + len]) len++;
        if (len > bestLen) {
          bestLen = len;
          bestDist = i - candidate;
          if (len === limit) break;
        }
        chain++;
        candidate = prev[candidate];
      }
    }
    if (bestLen >= 3) {
      let li = LEN_BASE.length - 1;
      while (li > 0 && LEN_BASE[li] > bestLen) li--;
      // Коды длин в фиксированной таблице: 257..279 — семь бит (symbol − 256),
      // 280..285 — восемь бит (symbol − 88). Длины от 115 байт попадают во
      // вторую группу: записать их семью битами значит сдвинуть весь поток.
      const sym = li + 257;
      if (sym <= 279) w.write(reverseBits(sym - 256, 7), 7);
      else w.write(reverseBits(sym - 88, 8), 8);
      if (LEN_EXTRA[li]) w.write(bestLen - LEN_BASE[li], LEN_EXTRA[li]);
      let di = DIST_BASE.length - 1;
      while (di > 0 && DIST_BASE[di] > bestDist) di--;
      w.write(reverseBits(di, 5), 5);
      if (DIST_EXTRA[di]) w.write(bestDist - DIST_BASE[di], DIST_EXTRA[di]);
      for (let k = 0; k < bestLen; k++) remember(i + k);
      i += bestLen;
    } else {
      const b = bytes[i];
      if (b < 144) w.write(reverseBits(0x30 + b, 8), 8);
      else w.write(reverseBits(0x190 + (b - 144), 9), 9);
      remember(i);
      i++;
    }
  }
  w.write(0, 7); // конец блока: код 256 — семь нулевых бит
  return w.finish();
}

/**
 * Собрать .zip из файлов. Никаких внешних библиотек: только то, что нужно,
 * чтобы игра открыла архив. Каждый файл: имя → байты. Способ выбирается по
 * содержимому: уже сжатое (png/jpeg/zip) кладётся как есть, текст и JSON
 * сжимаются — иначе .zip ресурспака весит столько же, сколько папка.
 *
 * @param {Array<{path: string, content?: string, bytes?: Uint8Array}>} files
 */
export function buildZip(files, { compress = true } = {}) {
  const list = Array.isArray(files) ? files : [];
  if (!list.length) throw new RatCoreError('RC-203', 'Нечего упаковывать', 'Передай хотя бы один файл: { path, content }.');

  const entries = [];
  let offset = 0;
  for (const f of list) {
    const path = String(f.path || '').replace(/^\/+/, '');
    if (!path) throw new RatCoreError('RC-309', 'Файл без пути', 'У каждого файла должен быть path.');
    if (path.includes('..')) throw new RatCoreError('RC-309', `Путь наружу: «${path}»`, 'В архив попадают только файлы внутри набора.');
    // В архиве игры имена всегда через прямой слэш, даже если собрали на Windows.
    const name = path.replace(/\\/g, '/');
    const data = typeof f.content === 'string'
      ? new TextEncoder().encode(f.content)
      : (f.bytes instanceof Uint8Array ? f.bytes : new Uint8Array(f.bytes || []));
    const type = contentTypeOf(data);
    const alreadyCompressed = type === 'png' || type === 'jpeg' || type === 'zip' || type === 'gzip';
    const useDeflate = compress && !alreadyCompressed && data.length > 256;
    const body = useDeflate ? deflateFixed(data) : data;
    // Deflate может «сжать» в плюс: тогда кладём без сжатия.
    const method = useDeflate && body.length < data.length ? 8 : 0;
    const stored = method === 0 ? data : body;
    entries.push({ name, crc: crc32(data), size: data.length, stored, method, offset, type });
    offset += 30 + name.length + stored.length;
  }

  const cdStart = offset;
  let cdSize = 0;
  for (const e of entries) cdSize += 46 + e.name.length;
  const out = new Uint8Array(cdStart + cdSize + 22);
  const view = new DataView(out.buffer);
  let at = 0;
  const u16 = (v) => { view.setUint16(at, v, true); at += 2; };
  const u32 = (v) => { view.setUint32(at, v >>> 0, true); at += 4; };

  for (const e of entries) {
    u32(0x04034b50); // локальный заголовок
    u16(20); // версия для распаковки
    u16(0); // флаги
    u16(e.method);
    u16(0); u16(0); // время и дата: ноль = «без даты», детерминированный архив
    u32(e.crc);
    u32(e.stored.length);
    u32(e.size);
    u16(e.name.length);
    u16(0); // extra
    for (let i = 0; i < e.name.length; i++) out[at++] = e.name.charCodeAt(i) & 0xFF;
    out.set(e.stored, at);
    at += e.stored.length;
  }

  const cdOffset = at;
  for (const e of entries) {
    u32(0x02014b50); // центральный заголовок
    u16(20); u16(20);
    u16(0); u16(e.method);
    u16(0); u16(0);
    u32(e.crc);
    u32(e.stored.length);
    u32(e.size);
    u16(e.name.length);
    u16(0); u16(0); // extra, comment
    u16(0); // номер диска
    u16(0); // внутренние атрибуты
    u32(0); // внешние атрибуты
    u32(e.offset);
    for (let i = 0; i < e.name.length; i++) out[at++] = e.name.charCodeAt(i) & 0xFF;
  }
  const cdBytes = at - cdOffset;
  u32(0x06054b50); // конец центрального каталога
  u16(0); u16(0);
  u16(entries.length); u16(entries.length);
  u32(cdBytes);
  u32(cdOffset);
  u16(0);

  const total = entries.reduce((s, e) => s + e.size, 0);
  const packed = entries.reduce((s, e) => s + e.stored.length, 0);
  return {
    bytes: out.subarray(0, at),
    entries: entries.map((e) => ({ path: e.name, bytes: e.size, stored: e.stored.length, method: e.method === 8 ? 'deflate' : 'stored', type: e.type })),
    totalBytes: total,
    packedBytes: packed,
    ratio: total ? Number((packed / total).toFixed(3)) : 0,
    words: `архив .zip: ${entries.length} файлов, ${total} Б → ${packed} Б (${total ? Math.round((1 - packed / total) * 100) : 0}% экономии)`,
  };
}

/**
 * Проверить .zip своим разбором: заголовки, CRC каждого файла, совпадение
 * размеров. Архив, который игра не откроет, лучше не отдавать вовсе.
 */
export function inspectZip(bytes) {
  const d = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  if (d.length < 22) return { ok: false, reason: 'файл короче конца центрального каталога' };
  const view = new DataView(d.buffer, d.byteOffset, d.byteLength);
  // Конец каталога ищем с хвоста: там может быть комментарий архива.
  let eocd = -1;
  for (let i = d.length - 22; i >= 0 && i >= d.length - 65558; i--) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) return { ok: false, reason: 'не найден конец центрального каталога: это не zip' };
  const count = view.getUint16(eocd + 10, true);
  const cdOffset = view.getUint32(eocd + 16, true);
  const files = [];
  let at = cdOffset;
  for (let i = 0; i < count; i++) {
    if (view.getUint32(at, true) !== 0x02014b50) return { ok: false, reason: `центральный заголовок ${i + 1} повреждён` };
    const method = view.getUint16(at + 10, true);
    const crc = view.getUint32(at + 16, true);
    const packedSize = view.getUint32(at + 20, true);
    const size = view.getUint32(at + 24, true);
    const nameLen = view.getUint16(at + 28, true);
    const extraLen = view.getUint16(at + 30, true);
    const commentLen = view.getUint16(at + 32, true);
    const localOffset = view.getUint32(at + 42, true);
    const name = String.fromCharCode(...d.subarray(at + 46, at + 46 + nameLen));
    // Данные берём по локальному заголовку: там своя длина имени и extra.
    if (view.getUint32(localOffset, true) !== 0x04034b50) return { ok: false, reason: `локальный заголовок «${name}» повреждён` };
    const lNameLen = view.getUint16(localOffset + 26, true);
    const lExtraLen = view.getUint16(localOffset + 28, true);
    const start = localOffset + 30 + lNameLen + lExtraLen;
    const stored = d.subarray(start, start + packedSize);
    let data = stored;
    let note = null;
    if (method === 8) {
      try {
        // Свой inflate: он проверен обратным разбором на настоящих потоках, и
        // работает одинаково в браузере и в Node — без ветки «а тут require».
        data = inflateRaw(stored);
      } catch (err) {
        return { ok: false, reason: `«${name}» не распаковывается: ${err.message}` };
      }
    } else if (method !== 0) {
      return { ok: false, reason: `«${name}»: способ сжатия ${method} не поддерживается` };
    }
    const crcOk = crc32(data) === crc;
    if (!crcOk) note = 'контрольная сумма не сходится';
    const sizeOk = data.length === size;
    files.push({ path: name, bytes: data.length, crcOk, sizeOk, note, content: data });
    at += 46 + nameLen + extraLen + commentLen;
  }
  const bad = files.filter((f) => !f.crcOk || !f.sizeOk);
  return {
    ok: bad.length === 0 && files.length === count,
    count,
    files,
    words: bad.length
      ? `архив битый: ${bad.length} файлов с ошибками`
      : `архив проверен: ${files.length} файлов, все CRC сходятся`,
  };
}
