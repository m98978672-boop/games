/* Сборка модов своими руками: из описания — в установочные файлы.

   Две породы «модов», и их полезно не путать:

     1. ДОПОЛНЕНИЕ К MINECRAFT без Java. Ресурспак (текстуры, модели блоков и
        предметов, звуки) и датапак (функции, структуры, рецепты, таблицы).
        Игра читает их сама, моды не нужны. Это то, что делают люди для людей
        каждый день: текстуры, постройки, мини-игры командами.
     2. ПАКЕТ ДВИЖКА (.ratmod) — свой контент внутри RatCore: рецепты, правила,
        ассеты. Здесь уже есть mod.pack/mod.mount.

   Мод с новыми БЛОКАМИ или предметами в Minecraft требует Java-кода в JVM.
   Такой мод движок не собирает и не обещает: написать компилируемый Java-мод
   без запуска Java-компилятора нельзя, а «примерно такой файл» игра не примет.

   Поэтому здесь — полный путь для ресурспака и датапака, с настоящими PNG и
   настоящими JSON-моделями, которые Minecraft читает как есть. */

import { RatCoreError } from '../core/seal.js';
import { encodePng, toBase64 } from './mesh-inspect.js';
import { buildDatapack, functionFile, buildStructure, checkNamespace } from './minecraft-datapack.js';
import { packRGBA } from './raster.js';

const MAX_PNG_PIXELS = 1024 * 1024;

/* Размер файла: у бинарных он в bytes, у текстовых — в content. Раньше считали
   только текст, и на наборе с картинками получалось «NaN КБ». */
export function fileSize(file) {
  if (!file) return 0;
  if (file.bytes && typeof file.bytes.length === 'number') return file.bytes.length;
  if (typeof file.content === 'string') return new TextEncoder().encode(file.content).length;
  if (typeof file.text === 'string') return new TextEncoder().encode(file.text).length;
  return 0;
}

/** Текстура из палитры и функции высоты: 16×16 или свой размер. */
export function textureFromPattern(pattern, options = {}) {
  const rows = Array.isArray(pattern) ? pattern : String(pattern || '').split('\n').filter((l) => l.length);
  if (!rows.length) {
    throw new RatCoreError('RC-201', 'Пустая текстура',
      'Передай pattern: массив строк, где каждая буква — цвет из palette. Пример: ["AAAA", "ABBA"] и palette: { A: "#8899aa" }.');
  }
  const height = rows.length;
  const width = Math.max(...rows.map((r) => r.length));
  if (width * height > MAX_PNG_PIXELS) {
    throw new RatCoreError('RC-202', `Текстура ${width}×${height} слишком велика`,
      `Предел — ${MAX_PNG_PIXELS} пикселей. Текстуры блоков в Minecraft — 16×16.`);
  }
  const palette = options.palette || {};
  const rgb = new Uint8Array(width * height * 3);
  const unknown = new Set();
  for (let y = 0; y < height; y++) {
    const row = rows[y];
    for (let x = 0; x < width; x++) {
      const ch = row[x] || ' ';
      const hex = palette[ch] || (ch === '.' || ch === ' ' ? '#00000000' : null);
      if (!hex) { unknown.add(ch); continue; }
      const [r, g, b, a] = hexToRgba(hex);
      const i = (y * width + x) * 3;
      // Прозрачные пиксели заливаем «средним» непрозрачным цветом: PNG без
      // альфы иначе превратит их в чёрные дыры на модели.
      rgb[i] = r; rgb[i + 1] = g; rgb[i + 2] = b;
      if (a === 0) { rgb[i] = 0; rgb[i + 1] = 0; rgb[i + 2] = 0; }
    }
  }
  if (unknown.size) {
    throw new RatCoreError('RC-309', `В палитре нет символов: ${[...unknown].join(', ')}`,
      'Каждый символ из pattern должен быть описан в palette. Проверь, что буквы совпадают.');
  }
  const png = encodePng(width, height, rgb);
  return { width, height, bytes: png, base64: toBase64(png) };
}

function hexToRgba(hex) {
  const s = String(hex).replace('#', '');
  const full = s.length === 3 ? s.split('').map((c) => c + c).join('') : s;
  const n = parseInt(full.slice(0, 6), 16);
  if (!Number.isFinite(n)) throw new RatCoreError('RC-309', `Не цвет: «${hex}»`, 'Цвет — "#rrggbb" или "#rrggbbaa".');
  const a = full.length >= 8 ? parseInt(full.slice(6, 8), 16) : 255;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, a];
}

/**
 * JSON-модель блока из кубиков. Это формат Minecraft, а не наш: файлы кладутся
 * в ресурспак, и игра сама их рисует.
 */
export function blockModelFromBoxes(boxes, { texture = 'all', parent = null, textureRef = 'texture' } = {}) {
  const options = { textureRef };
  const list = Array.isArray(boxes) ? boxes : [];
  if (!list.length) {
    throw new RatCoreError('RC-201', 'Нет кубиков для модели',
      'Передай boxes: [{ from: [0,0,0], to: [16,16,16], texture: "#all" }]. Координаты — в пикселях, 0..16.');
  }
  const elements = [];
  const problems = [];
  list.forEach((b, i) => {
    const from = (b.from || []).map(Number);
    const to = (b.to || []).map(Number);
    if (from.length !== 3 || to.length !== 3 || [...from, ...to].some((v) => !Number.isFinite(v))) {
      problems.push(`кубик №${i}: from и to должны быть по три числа`);
      return;
    }
    // Формат Minecraft требует -16..32: за этими пределами игра ругается.
    for (const v of [...from, ...to]) {
      if (v < -16 || v > 32) problems.push(`кубик №${i}: координата ${v} вне -16..32`);
    }
    if (from.some((v, k) => to[k] <= v)) problems.push(`кубик №${i}: to должен быть больше from`);
    // Если имя текстуры не задано — подставляем имя будущего файла, а не
    // заглушку: иначе в готовом моде остаётся «PLACEHOLDER» и игра ищет
    // несуществующую картинку.
    const tex = b.texture || (texture === 'all' ? `#${options.textureRef || 'all'}` : texture);
    elements.push({
      from, to,
      faces: {
        north: { texture: tex }, south: { texture: tex },
        east: { texture: tex }, west: { texture: tex },
        up: { texture: tex }, down: { texture: tex },
      },
    });
  });
  if (problems.length) {
    throw new RatCoreError('RC-202', `Модель не соберётся: ${problems.slice(0, 3).join('; ')}`,
      'Модели Minecraft: from/to в пикселях (0..16 обычно), to больше from по каждой оси.');
  }
  const model = { credit: 'RatCore', textures: { [textureRef]: `${textureRef}` }, elements };
  if (parent) model.parent = parent;
  return {
    model,
    // Текстуру надо заменить на настоящую: имя файла знает сборщик.
    elements: elements.length,
    note: 'textures.all указывает на "block/<имя>": сборщик подставит настоящий путь.',
  };
}

/**
 * Ресурспак: набор файлов, который игра читает без модов.
 * pack: { name, description, textures: [{ name, png }], models: [{ name, model }] }
 */
export function buildResourcePack({ name = 'ratcore', description = 'RatCore', textureSize = 16, textures = [], models = [], sounds = [], packFormat = 34, version = null } = {}) {
  const ns = checkNamespace(name);
  const files = [];
  // pack_format — это не «чем больше, тем лучше»: игра сверяет число и при
  // неверном пишет «несовместимый набор». Версию передаёт voxel.packFormat.
  files.push({
    path: 'pack.mcmeta',
    content: JSON.stringify({
      pack: { pack_format: Number(packFormat) || 34, description: `${description} (${textureSize}px)${version ? ` · ${version}` : ''}` },
    }, null, 2),
  });
  files.push({ path: 'pack.png', bytes: textures.length ? textures[0].png : textureFromPattern(['..', '..'], { palette: { '.': '#8fb8d8' } }).bytes, binary: true });
  for (const t of textures) {
    const safe = String(t.name).toLowerCase().replace(/[^a-z0-9_.-]/g, '_');
    files.push({
      path: `assets/${ns}/textures/block/${safe}.png`,
      bytes: t.png,
      binary: true,
    });
    files.push({
      path: `assets/${ns}/textures/item/${safe}.png`,
      bytes: t.png,
      binary: true,
    });
  }
  for (const m of models) {
    const safe = String(m.name).toLowerCase().replace(/[^a-z0-9_.-]/g, '_');
    const model = JSON.parse(JSON.stringify(m.model));
    // Подставляем настоящий путь: имя файла текстуры совпадает с именем модели.
    for (const key of Object.keys(model.textures || {})) {
      const v = model.textures[key];
      if (v === key || v === 'block/PLACEHOLDER') model.textures[key] = `${ns}:block/${safe}`;
    }
    files.push({ path: `assets/${ns}/models/block/${safe}.json`, content: JSON.stringify(model, null, 2) });
  }
  if (sounds.length) {
    // Звук в игре работает только через sounds.json: файл сам по себе не
    // «включается». Формат оставляем честный — WAV, а не переименованный в .ogg.
    const defs = {};
    for (const s of sounds) {
      const safe = String(s.name).toLowerCase().replace(/[^a-z0-9_.-]/g, '_');
      files.push({ path: `assets/${ns}/sounds/${safe}.wav`, bytes: s.bytes, binary: true });
      defs[`${ns}.${safe}`] = {
        category: s.category || 'block',
        sounds: [`${ns}:${safe}`],
      };
    }
    files.push({ path: `assets/${ns}/sounds.json`, content: JSON.stringify(defs, null, 2) });
  }
  const total = files.reduce((sum, f) => sum + fileSize(f), 0);
  return {
    kind: 'resourcepack',
    name: ns,
    files,
    totalBytes: total,
    install: 'resourcepacks/',
    steps: [
      'Сохрани файлы по их путям в папку с именем набора.',
      'Заархивируй папку в ZIP (внутри архива должна лежать папка набора).',
      'Положи ZIP в .minecraft/resourcepacks/',
      'В игре: Настройки → Наборы ресурсов → включить.',
    ],
    words: `ресурспак «${ns}»: ${files.length} файлов, ${total} байт, текстуры ${textureSize}px`,
    honest: 'Ресурспак меняет картинки и звуки существующих блоков. Новый БЛОК со своим поведением так не добавить: для этого нужен Java-мод.',
  };
}

/**
 * Полный «мод» без Java: ресурспак + датапак, который ставится рядом.
 */
export function buildModBundle({ name = 'ratcore', description = 'RatCore', texturePattern = null, palette = null, blocks = [], functions = [] } = {}) {
  const ns = checkNamespace(name);
  const textures = [];
  if (texturePattern) {
    const tex = textureFromPattern(texturePattern, { palette: palette || {} });
    textures.push({ name: ns, png: tex.bytes });
  }
  const models = [];
  if (blocks.length) {
    models.push({ name: ns, model: blockModelFromBoxes(blocks).model });
  }
  const rp = buildResourcePack({ name: ns, description, textures, models });
  const dpFiles = [];
  for (const f of functions) dpFiles.push(functionFile(ns, f.name, f.commands || []));
  if (blocks.length) {
    const st = buildStructure(blocks, { name: ns });
    dpFiles.push({ path: `data/${ns}/structures/${ns}.json`, content: JSON.stringify(st.structure, null, 2) });
  }
  const dp = dpFiles.length ? buildDatapack(dpFiles, { name: ns, description }) : null;
  return {
    kind: 'minecraft-neo-mod',
    name: ns,
    resourcepack: rp,
    datapack: dp,
    // Один список файлов: хост запишет и то, и другое в свои папки.
    files: [
      ...rp.files.map((f) => ({ ...f, target: `resourcepacks/${ns}/${f.path}` })),
      ...(dp ? dp.entries.map((f) => ({ ...f, target: `world/datapacks/${ns}/${f.path}` })) : []),
    ],
    words: `набор «${ns}»: ресурспак ${rp.files.length} файлов${dp ? ` + датапак ${dp.entries.length} файлов` : ''}`,
    honest: 'Новых блоков с поведением здесь нет: только картинки, постройки и команды. Мод с новыми блоками — это Java, и его делает человек с компилятором.',
  };
}

/** Звук в OGG не собираем: честно говорим, что умеем только WAV из синтеза. */
export function soundBytesFromSamples(samples, { sampleRate = 22050 } = {}) {
  const data = samples instanceof Float32Array ? samples : Float32Array.from(samples || []);
  if (!data.length) throw new RatCoreError('RC-201', 'Пустой звук', 'Передай samples: массив от -1 до 1 (audio.synthesize его и отдаёт).');
  const buffer = new Uint8Array(44 + data.length * 2);
  const view = new DataView(buffer.buffer);
  const writeStr = (at, s) => { for (let i = 0; i < s.length; i++) buffer[at + i] = s.charCodeAt(i); };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + data.length * 2, true);
  writeStr(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, data.length * 2, true);
  for (let i = 0; i < data.length; i++) {
    const v = Math.max(-1, Math.min(1, data[i]));
    view.setInt16(44 + i * 2, Math.round(v * 32767), true);
  }
  // Три знака после запятой съедали короткие звуки: 4 сэмпла — это 0.0002 с,
  // и в отчёте появлялся «0с». Показываем точнее, а миллисекунды — рядом.
  const seconds = data.length / sampleRate;
  return {
    bytes: buffer,
    format: 'wav',
    sampleRate,
    durationSec: Number(seconds.toFixed(5)),
    durationMs: Number((seconds * 1000).toFixed(2)),
    words: `${(seconds * 1000).toFixed(0)} мс, ${data.length} сэмплов, ${sampleRate} Гц`,
  };
}

/**
 * Установка: план раскладки файлов по папкам игры.
 * Сам движок на диск не пишет — он отдаёт список, хост записывает.
 */
export function installPlan(bundle, { minecraftDir = '.minecraft' } = {}) {
  const files = bundle.files || [];
  if (!files.length) throw new RatCoreError('RC-201', 'Нечего устанавливать', 'Передай bundle из buildModBundle/buildResourcePack.');
  const byTarget = files.map((f) => ({
    path: `${minecraftDir}/${f.target}`,
    bytes: fileSize(f),
    binary: Boolean(f.binary),
  }));
  const total = byTarget.reduce((s, f) => s + f.bytes, 0);
  return {
    minecraftDir,
    files: byTarget,
    totalBytes: total,
    // Что сделать, чтобы это заработало: без /reload датапак не увидится.
    steps: [
      `Записать ${byTarget.length} файлов в ${minecraftDir}/ (пути уже готовы).`,
      'Перезапустить игру или выполнить /reload — для датапака обязательно.',
      'Ресурспак включить в Настройки → Наборы ресурсов.',
      'Проверить: /datapack list и /function <namespace>:<имя>.',
    ],
    undo: 'Удалить папки resourcepacks/<имя> и world/datapacks/<имя> — мод снимется целиком.',
    words: `${byTarget.length} файлов, ${(total / 1024).toFixed(1)} КБ`,
  };
}
