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
