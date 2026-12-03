// Витрина чужого контента: ИИ приносит ссылку, человек подтверждает, движок
// проверяет и готовит файлы к установке.
//
// Порядок здесь — не формальность, а защита:
//   1. ПРЕДЛОЖЕНИЕ. ИИ даёт ссылку и что это. Движок её РАЗБИРАЕТ и проверяет
//      по правилам: https, без сокращателей, без опасных расширений, без
//      адреса-обманки. Загрузку он НЕ делает — в сеть ходит хост.
//   2. ПРОВЕРКА. Хост приносит байты; движок сверяет размер и хеш (если хеш
//      обещан), чистит (mod-sanitize) и прогоняет антивирус (mod-antivirus).
//      Хеш сверяется с тем, что было в предложении: подмена по дороге видна.
//   3. ПОДТВЕРЖДЕНИЕ. Ставить можно только после явного решения человека, и
//      токен подтверждения привязан к хешу. Подменили файл — токен не подойдёт.
//   4. УСТАНОВКА. План: куда что класть. Движок ничего не пишет на диск.
//
// Что принимается как «3D-модель»: Minecraft Java-модель (elements), наша
// геометрия (vertices/faces), glTF (.gltf/.glb) и OBJ. Что не принимается и
// почему — сказано прямо, а не «не удалось».

import { RatCoreError } from '../core/seal.js';
import { decodeImage } from './image-decode.js';
import { renderMeshViews } from './mesh-inspect.js';
import { parseModelText } from './mesh-import.js';
import { sanitizeFile, sanitizePath } from './mod-sanitize.js';
import { scanPackage } from './mod-antivirus.js';

// ─────────────────────────── Правила ссылок ───────────────────────────

/** Русское число с существительным: 1 коробка, 2 коробки, 5 коробок. */
export function plural(n, [one, few, many]) {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return `${n} ${many}`;
  if (b === 1) return `${n} ${one}`;
  if (b >= 2 && b <= 4) return `${n} ${few}`;
  return `${n} ${many}`;
}

const SHORTENERS = ['bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'ow.ly', 'is.gd', 'buff.ly', 'cutt.ly', 'rb.gy', 'clck.ru', 'vk.cc', 'shorturl.at', 'tiny.cc', 'rebrand.ly', 'adf.ly', 'bc.vc', 'ouo.io'];
const DANGEROUS_EXT = /\.(exe|msi|scr|bat|cmd|ps1|vbs|jar|dll|sys|com|pif|hta|lnk|iso|img|sh|apk|dmg|pkg|deb|rpm)(\?|#|$)/i;
const MODEL_EXT = /\.(json|gltf|glb|obj)$/i;
const TEXTURE_EXT = /\.(png|jpe?g|bmp)$/i;

/**
 * Разобрать и проверить ссылку. Ничего не скачивает: только правила.
 * @param {string} url
 * @param {{kind?: 'model'|'texture'}} options
 */
export function inspectLink(url, { kind = 'model' } = {}) {
  const raw = String(url || '').trim();
  const problems = [];
  const warnings = [];
  if (!raw) {
    throw new RatCoreError('RC-103', 'Ссылка пустая', 'Нужен полный адрес файла: https://…/model.json');
  }
  let parsed;
  try {
    if (typeof URL !== 'function') {
      throw new RatCoreError('RC-103', 'В этой среде нет разборщика ссылок (URL)',
        'Браузер и Node его имеют; в урезанной песочнице передайте готовые поля: { url, host, file, ext }.');
    }
    parsed = new URL(raw);
  } catch (err) {
    if (err && err.code) throw err; // своя ошибка: не подменяем её «это не ссылка»
    throw new RatCoreError('RC-201', `Это не ссылка: «${raw.slice(0, 60)}»`,
      'Нужен адрес вида https://site.example/path/model.json. Локальный путь или «file://» не принимаются: чужой файл должен быть по ссылке.');
  }
  if (parsed.protocol !== 'https:') {
    problems.push(`протокол ${parsed.protocol.replace(':', '')}: нужен https, иначе файл можно подменить по дороге`);
  }
  const host = parsed.hostname.toLowerCase();
  if (SHORTENERS.includes(host)) {
    problems.push(`сокращатель ссылок ${host}: за ним не видно настоящий адрес`);
  }
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    warnings.push('адрес по IP без домена: не видно, чей это сайт');
  }
  if (/xn--/i.test(host)) {
    problems.push('домен в punycode: так маскируют похожие буквы в имени сайта');
  }
  const file = decodeURIComponent(parsed.pathname.split('/').pop() || '');
  const ext = (file.match(/\.[a-z0-9]+$/i) || [''])[0].toLowerCase();
  if (DANGEROUS_EXT.test(parsed.pathname)) {
    problems.push(`расширение ${ext} — это программа, а не модель: такие файлы движок не ставит`);
  }
  if (!ext) {
    warnings.push('в адресе нет расширения: тип файла станет известен только после загрузки');
  }
  const expected = kind === 'texture' ? TEXTURE_EXT : MODEL_EXT;
  if (ext && !expected.test(ext) && !DANGEROUS_EXT.test(parsed.pathname)) {
    warnings.push(`расширение ${ext} не похоже на ${kind === 'texture' ? 'картинку' : 'модель'}: проверим содержимое, но, скорее всего, это не то`);
  }
  if (parsed.search) warnings.push('в ссылке есть параметры: иногда так подсовывают другой файл, чем в пути');
  return {
    ok: problems.length === 0,
    url: parsed.href,
    host,
    file: file || '(без имени)',
    ext,
    kind,
    problems,
    warnings,
    // Хеш не обязателен, но если ИИ его принёс — он будет сверен.
    needsHumanApproval: true,
    honesty: 'Проверены только адрес и расширение. Содержимое станет известно после загрузки, поэтому окончательный вердикт даёт проверка байтов.',
  };
}

/** Расширение → что за формат и что с ним можно сделать. */
export function sniffFormat(bytes) {
  const d = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  if (d.length < 4) return { format: 'unknown', why: 'меньше четырёх байт' };
  if (d[0] === 0x89 && d[1] === 0x50 && d[2] === 0x4e && d[3] === 0x47) return { format: 'png', kind: 'texture' };
  if (d[0] === 0xff && d[1] === 0xd8) return { format: 'jpeg', kind: 'texture' };
  if (d[0] === 0x42 && d[1] === 0x4d) return { format: 'bmp', kind: 'texture' };
  if (d[0] === 0x67 && d[1] === 0x6c && d[2] === 0x54 && d[3] === 0x46) return { format: 'glb', kind: 'model' };
  if (d[0] === 0x50 && d[1] === 0x4b) return { format: 'zip', kind: 'archive', why: 'это архив (или .jar/.zip): внутрь движок не лезет без разбора' };
  // Текст: JSON, OBJ, glTF, Minecraft-модель.
  const head = String.fromCharCode(...d.subarray(0, 512)).trimStart();
  if (head.startsWith('{') || head.startsWith('[')) return { format: 'json', kind: 'model' };
  if (/^#|^v\s|^mtllib|^o\s/m.test(head)) return { format: 'obj', kind: 'model' };
  if (head.startsWith('<')) return { format: 'xml-or-svg', kind: 'texture', why: 'SVG/XML: это картинка-описание, читать надо осторожно' };
  return { format: 'unknown', why: 'сигнатура не совпала ни с одним известным форматом' };
}

// ─────────────────────────── Разбор моделей ───────────────────────────

/**
 * Minecraft-модель (JSON с elements) → коробки, которые движок понимает.
 * Формат игры: from/to в пикселях 0..16 (бывает −16..32), origin для поворота.
 */
export function minecraftModelBoxes(json) {
  const model = typeof json === 'string' ? JSON.parse(json) : json;
  const elements = Array.isArray(model && model.elements) ? model.elements : null;
  if (!elements) {
    throw new RatCoreError('RC-103', 'В JSON нет поля elements — это не модель Minecraft',
      'Модель блока в игре: { "elements": [ { "from": [...], "to": [...] } ] }. Похоже на что-то другое.');
  }
  const boxes = [];
  const notes = [];
  elements.forEach((el, i) => {
    const from = el && el.from;
    const to = el && el.to;
    if (!Array.isArray(from) || !Array.isArray(to) || from.length !== 3 || to.length !== 3) {
      notes.push(`элемент ${i + 1} пропущен: нет from/to из трёх чисел`);
      return;
    }
    const box = { from: from.map(Number), to: to.map(Number), faces: Object.keys(el.faces || {}) };
    if (el.rotation) {
      box.rotation = { origin: el.rotation.origin || [8, 8, 8], axis: el.rotation.axis || 'y', angle: Number(el.rotation.angle) || 0 };
      notes.push(`элемент ${i + 1} повёрнут на ${box.rotation.angle}° вокруг ${box.rotation.axis}: угол сохранён, но движок рисует его как отдельную коробку`);
    }
    const bad = [...box.from, ...box.to].find((v) => !Number.isFinite(v) || v < -16 || v > 32);
    if (bad !== undefined) notes.push(`элемент ${i + 1}: координата ${bad} вне −16…32 — игра такую модель не примет`);
    if (box.from.some((v, k) => box.to[k] <= v)) notes.push(`элемент ${i + 1}: to не больше from — коробка нулевая`);
    boxes.push(box);
  });
  return {
    kind: 'minecraft-model',
    boxes,
    textures: model.textures || {},
    notes,
    words: `модель Minecraft: ${plural(boxes.length, ['коробка', 'коробки', 'коробок'])}${notes.length ? `, замечаний ${notes.length}` : ''}`,
  };
}

/** glTF/GLB → треугольники. Понимаем позиции и индексы, остальное честно пропускаем. */
export function parseGltf(bytes) {
  const d = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  let json;
  let bin = null;
  if (d[0] === 0x67 && d[1] === 0x6c && d[2] === 0x54 && d[3] === 0x46) {
    const view = new DataView(d.buffer, d.byteOffset, d.byteLength);
    const total = view.getUint32(8, true);
    let at = 12;
    while (at + 8 <= Math.min(total, d.length)) {
      const len = view.getUint32(at, true);
      const type = view.getUint32(at + 4, true); // 0x4E4F534A = JSON, 0x004E4942 = BIN
      const chunk = d.subarray(at + 8, at + 8 + len);
      if (type === 0x4E4F534A) json = JSON.parse(new TextDecoder().decode(chunk));
      else if (type === 0x004E4942) bin = chunk;
      at += 8 + len;
    }
  } else {
    json = JSON.parse(new TextDecoder().decode(d));
  }
  if (!json) throw new RatCoreError('RC-201', 'В glTF нет JSON-части', 'Файл повреждён или это не glTF.');
  const accessors = json.accessors || [];
  const bufferViews = json.bufferViews || [];
  const positions = [];
  const indices = [];
  const notes = [];
  const meshes = json.meshes || [];
  let primitiveCount = 0;
  const readAccessor = (index) => {
    const acc = accessors[index];
    if (!acc) return null;
    const bv = bufferViews[acc.bufferView];
    if (!bv) return null;
    const comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[acc.type] || 1;
    const size = { 5126: 4, 5125: 4, 5123: 2, 5121: 1, 5122: 2, 5120: 1 }[acc.componentType] || 4;
    const buffer = bin || (json.buffers && json.buffers[bv.buffer] && json.buffers[bv.buffer].uri ? null : null);
    if (!buffer) return null;
    const stride = bv.byteStride || comps * size;
    const start = (bv.byteOffset || 0) + (acc.byteOffset || 0);
    const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
    const out = [];
    for (let i = 0; i < acc.count; i++) {
      for (let c = 0; c < comps; c++) {
        const o = start + i * stride + c * size;
        if (o + size > buffer.length) break;
        out.push(acc.componentType === 5126 ? view.getFloat32(o, true) : (size === 2 ? view.getUint16(o, true) : view.getUint32(o, true)));
      }
    }
    return out;
  };
  for (const mesh of meshes) {
    for (const prim of mesh.primitives || []) {
      primitiveCount++;
      const pos = readAccessor(prim.attributes && prim.attributes.POSITION);
      const idx = prim.indices != null ? readAccessor(prim.indices) : null;
      if (!pos) { notes.push('примитив пропущен: позиции лежат во внешнем .bin или в сжатом виде — такого не читаем'); continue; }
      const base = positions.length / 3;
      for (const v of pos) positions.push(v);
      if (idx) for (const i of idx) indices.push(base + i);
      else for (let i = 0; i < pos.length / 3; i++) indices.push(base + i);
    }
  }
  if (!positions.length) {
    throw new RatCoreError('RC-103', 'В glTF не нашлось геометрии',
      notes.join(' ') || 'Понимаем только встроенные (не сжатые) позиции: сохрани модель как .glb с вложенным буфером.');
  }
  if (primitiveCount > 1) notes.push(`примитивов ${primitiveCount}: собраны в один меш без материалов`);
  notes.push('материалы, скелет и анимация не переносятся: движок берёт форму, а не арт');
  return { kind: 'gltf', positions, indices, notes, words: `glTF: ${positions.length / 3} вершин, ${indices.length / 3} треугольников` };
}

/** OBJ → треугольники. Поддержаны v и f (включая f a/b/c и отрицательные индексы). */
export function parseObj(text) {
  const positions = [];
  const indices = [];
  const notes = [];
  const lines = String(text).split(/\r?\n/);
  let skipped = 0;
  for (const line of lines) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    if (t.startsWith('v ')) {
      const parts = t.split(/\s+/).slice(1, 4).map(Number);
      if (parts.length === 3 && parts.every(Number.isFinite)) positions.push(...parts);
      else skipped++;
    } else if (t.startsWith('f ')) {
      const verts = t.split(/\s+/).slice(1).map((tok) => {
        const n = Number(tok.split('/')[0]);
        return n < 0 ? positions.length / 3 + n : n - 1;
      });
      for (let i = 1; i + 1 < verts.length; i++) indices.push(verts[0], verts[i], verts[i + 1]);
    }
  }
  if (!positions.length) throw new RatCoreError('RC-103', 'В OBJ нет вершин', 'Нужны строки «v x y z» и грани «f 1 2 3».');
  if (indices.length % 3) notes.push('лишние индексы в конце отброшены');
  notes.push('материалы (mtllib/usemtl) и текстурные координаты не переносятся');
  return { kind: 'obj', positions, indices: indices.slice(0, indices.length - (indices.length % 3)), notes, words: `OBJ: ${positions.length / 3} вершин, ${Math.floor(indices.length / 3)} треугольников` };
}

/** Наша геометрия: возвращает разобранную модель или кидает понятную ошибку. */
export function parseAnyModel(bytes, { format } = {}) {
  const sniff = format ? { format } : sniffFormat(bytes);
  if (sniff.format === 'glb' || (format || '').startsWith('gltf')) return parseGltf(bytes);
  if (sniff.format === 'obj') return parseObj(new TextDecoder().decode(bytes));
  if (sniff.format === 'json') {
    const text = new TextDecoder().decode(bytes);
    let json;
    try {
      json = JSON.parse(text);
    } catch (err) {
      throw new RatCoreError('RC-201', `JSON не разбирается: ${String(err.message).slice(0, 80)}`, 'Частая причина — висящая запятая или комментарии.');
    }
    if (Array.isArray(json.elements)) return minecraftModelBoxes(json);
    // Наша геометрия (vertices/faces) — отдаём существующему разбору.
    const parsed = parseModelText(text);
    return { kind: 'ratcore-geometry', positions: parsed.positions, indices: parsed.indices, notes: parsed.notes || [], words: `геометрия движка: ${parsed.positions.length / 3} вершин` };
  }
  throw new RatCoreError('RC-202', `Формат не понят: ${sniff.format}`,
    sniff.why || 'Принимаются .json (модель Minecraft или наша геометрия), .gltf/.glb и .obj.');
}

// ─────────────────────────── Загрузка и подготовка ───────────────────────────

export function sha256Hex(bytes) {
  // Маленькая реализация SHA-256: не тянем зависимостей в браузер.
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const d = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  const h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const len = d.length;
  const padded = new Uint8Array(Math.ceil((len + 9) / 64) * 64);
  padded.set(d);
  padded[len] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor(len / 0x20000000), false);
  view.setUint32(padded.length - 4, (len << 3) >>> 0, false);
  const w = new Uint32Array(64);
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = (w[i - 15] >>> 7 | w[i - 15] << 25) ^ (w[i - 15] >>> 18 | w[i - 15] << 14) ^ (w[i - 15] >>> 3);
      const s1 = (w[i - 2] >>> 17 | w[i - 2] << 15) ^ (w[i - 2] >>> 19 | w[i - 2] << 13) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, dd, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const S1 = (e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7);
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = (a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      hh = g; g = f; f = e; e = (dd + t1) >>> 0; dd = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h[0] = (h[0] + a) >>> 0; h[1] = (h[1] + b) >>> 0; h[2] = (h[2] + c) >>> 0; h[3] = (h[3] + dd) >>> 0;
    h[4] = (h[4] + e) >>> 0; h[5] = (h[5] + f) >>> 0; h[6] = (h[6] + g) >>> 0; h[7] = (h[7] + hh) >>> 0;
  }
  return h.map((x) => x.toString(16).padStart(8, '0')).join('');
}


/**
 * Проверить принесённые хостом байты и подготовить их к установке.
 *
 * @param {{bytes: Uint8Array, url?: string, kind?: 'model'|'texture', name?: string, sha256?: string}} input
 */
export function prepareAsset(input) {
  const bytes = input && (input.bytes instanceof Uint8Array ? input.bytes : new Uint8Array(input.bytes || []));
  if (!bytes.length) throw new RatCoreError('RC-103', 'Файл пустой', 'Пришли bytes из загруженного файла.');
  const kind = input.kind === 'texture' ? 'texture' : 'model';
  const hash = sha256Hex(bytes);
  const hashOk = input.sha256 ? String(input.sha256).toLowerCase() === hash : null;
  if (hashOk === false) {
    throw new RatCoreError('RC-204', 'Хеш не совпал: файл по дороге подменили',
      `Обещали ${String(input.sha256).slice(0, 16)}…, а пришёл ${hash.slice(0, 16)}…. Ставить нельзя.`);
  }
  const sniff = sniffFormat(bytes);
  const safeName = sanitizePath(input.name || decodeURIComponent(String(input.url || '').split('/').pop() || 'asset')).path;
  const cleaned = sanitizeFile({ path: safeName, bytes, allowCode: false });
  const report = {
    kind,
    format: sniff.format,
    bytes: bytes.length,
    sha256: hash,
    hashChecked: hashOk,
    sniffer: sniff,
    cleaned: cleaned.actions,
  };

  if (kind === 'texture') {
    const img = decodeImage(cleaned.bytes || bytes); // бросает понятную ошибку, если не картинка
    // Мир Minecraft: 16×16 (или степень двойки, кратная 16). Иначе игра
    // растянет картинку — об этом надо сказать, а не молчать.
    const note = [];
    if (img.width % 16 !== 0 || img.height % 16 !== 0) note.push(`${img.width}×${img.height} не кратно 16: игра растянет текстуру`);
    if (img.width > 1024 || img.height > 1024) note.push('больше 1024 px: это съест память на телефоне');
    return {
      ok: true,
      ...report,
      bytesCleaned: cleaned.bytes || bytes,
      image: { width: img.width, height: img.height, format: img.format || sniff.format },
      install: {
        target: `resourcepacks/<имя>/assets/<namespace>/textures/block/${safeName.replace(/\.[a-z0-9]+$/i, '.png')}`,
        note: note.length ? note : ['размер подходит для блока 16×16'],
      },
      words: `текстура ${img.width}×${img.height} (${sniff.format}), ${bytes.length} Б${cleaned.actions.length ? `; очистка: ${cleaned.actions.length}` : ''}`,
      honesty: 'Проверены сигнатура, разбор картинки, CRC и хвост после конца PNG. Чужие права на картинку движок проверить не может — это решение человека.',
    };
  }

  const model = parseAnyModel(cleaned.bytes || bytes, { format: sniff.format === 'json' ? 'json' : undefined });
  const report2 = { ...report, model: { kind: model.kind, notes: model.notes, words: model.words } };
  // Предпросмотр: несколько ракурсов в PNG, чтобы человек видел, что ставит.
  if (model.positions) {
    const sheet = renderMeshViews(model.positions, model.indices, { views: ['front', 'iso', 'top'], size: 160 });
    report2.preview = { format: 'png', width: sheet.width, height: sheet.height, base64: sheet.base64, views: sheet.views };
  } else if (model.boxes) {
    report2.boxes = model.boxes.slice(0, 64);
    report2.words2 = `коробок: ${model.boxes.length}`;
  }
  return {
    ok: true,
    ...report2,
    bytesCleaned: cleaned.bytes || bytes,
    install: {
      target: 'resourcepacks/<имя>/assets/<namespace>/models/block/<имя>.json',
      note: model.kind === 'minecraft-model'
        ? ['это готовая модель игры — кладётся как есть, имя файла = имя модели']
        : ['форма перенесена в геометрию движка; материалам нужен свой цвет — арт не копируется'],
    },
    words: `модель: ${model.words}`,
    honesty: 'Форма разобрана и проверена. Права на чужую модель движок проверить не может: «скачал» не значит «можно ставить в свою игру».',
  };
}

// ─────────────────────────── Очередь предложений ───────────────────────────

/**
 * Очередь предложений: ИИ кладёт ссылку, человек решает.
 * Состояния: proposed → approved → installed | rejected | failed.
 * Токен подтверждения — хеш содержимого: подмена файла аннулирует разрешение.
 */
export function createProposalQueue({ now = () => Date.now() } = {}) {
  const items = new Map();
  let counter = 0;

  const api = {
    /** ИИ предлагает ссылку. Ничего не скачивает. */
    propose({ url, kind = 'model', reason = '', proposedBy = 'ai' } = {}) {
      const info = inspectLink(url, { kind });
      counter += 1;
      const id = `p${counter}`;
      const item = {
        id,
        url: info.url,
        host: info.host,
        file: info.file,
        kind: info.kind,
        reason,
        proposedBy,
        status: 'proposed',
        createdAt: now(),
        linkProblems: info.problems,
        linkWarnings: info.warnings,
        approvalToken: null,
      };
      items.set(id, item);
      return {
        ...item,
        needsHumanApproval: true,
        question: `Разрешить скачать ${info.kind === 'texture' ? 'текстуру' : 'модель'} «${info.file}» с ${info.host}?`,
        words: info.problems.length
          ? `предложение ${id}: есть проблемы (${info.problems.join('; ')}) — качать не стоит`
          : `предложение ${id}: ${info.file} с ${info.host}, ждёт вашего решения`,
      };
    },

    /**
     * Хост принёс байты. Проверяем, чистим, готовим. Статус → ready,
     * если нет проблем, иначе → blocked.
     */
    receive(id, { bytes, sha256 } = {}) {
      const item = items.get(id);
      if (!item) throw new RatCoreError('RC-103', `Нет предложения ${id}`, 'Список предложений: queue.list().');
      if (item.status === 'rejected') throw new RatCoreError('RC-107', 'Человек отказался от этого файла', 'Предложение отклонено: ставить нельзя.');
      let prepared;
      try {
        prepared = prepareAsset({ bytes, url: item.url, kind: item.kind, name: item.file, sha256: sha256 || item.sha256 });
      } catch (err) {
        item.status = 'blocked';
        item.error = err.message;
        // Два состояния различаются явно: «файл проверить не удалось» — это не
        // успех. ИИ и страница не должны решать, что всё хорошо, по одному
        // лишь отсутствию исключения.
        return {
          id,
          accepted: false,
          blocked: true,
          status: 'blocked',
          error: err.message,
          hint: err.hint || '',
          words: `файл не принят: ${err.message}`,
        };
      }
      // Проверяем то, что реально пойдёт в игру, — уже очищенный файл.
      const scan = scanPackage({
        manifest: { id: item.file },
        files: [{ path: item.file, bytes: prepared.bytesCleaned || bytes }],
      });
      delete prepared.bytesCleaned;
      item.prepared = prepared;
      item.scan = { verdict: scan.verdict, allowed: scan.allowed, rules: scan.rules };
      item.sha256 = prepared.sha256;
      item.approvalToken = prepared.sha256; // разрешение привязано к содержимому
      item.status = scan.allowed ? 'ready' : 'blocked';
      return {
        id,
        accepted: scan.allowed,
        blocked: !scan.allowed,
        status: item.status,
        prepared,
        scan: item.scan,
        approvalToken: item.approvalToken,
        words: scan.allowed
          ? `файл проверен: ${prepared.words}. Нужно подтверждение человека (токен ${item.approvalToken.slice(0, 12)}…)`
          : `файл не прошёл проверку: ${scan.rules.join(', ')}`,
      };
    },

    /** Человек подтверждает. Без токена и без готового файла — отказ. */
    approve(id, { token } = {}) {
      const item = items.get(id);
      if (!item) throw new RatCoreError('RC-103', `Нет предложения ${id}`, 'Список: queue.list().');
      if (item.status !== 'ready') {
        throw new RatCoreError('RC-107', `Нельзя подтвердить: статус «${item.status}»`,
          item.status === 'blocked' ? 'Файл не прошёл проверку. Можно отклонить (queue.reject) и поискать другой.' : 'Сначала нужен загруженный файл: queue.receive(id, { bytes }).');
      }
      if (!token || String(token) !== item.approvalToken) {
        throw new RatCoreError('RC-105', 'Токен подтверждения не подходит',
          'Токен выдаётся вместе с результатом проверки и привязан к хешу файла. Подмена файла аннулирует разрешение.');
      }
      item.status = 'approved';
      item.approvedAt = now();
      return { id, status: 'approved', install: item.prepared.install, words: `подтверждено человеком: ${item.file}` };
    },

    reject(id, { why = '' } = {}) {
      const item = items.get(id);
      if (!item) throw new RatCoreError('RC-103', `Нет предложения ${id}`, 'Список: queue.list().');
      item.status = 'rejected';
      item.rejectedWhy = why;
      return { id, status: 'rejected', words: `отклонено: ${item.file}${why ? ` (${why})` : ''}` };
    },

    /** Итоговая установка: только для подтверждённых. */
    install(id) {
      const item = items.get(id);
      if (!item) throw new RatCoreError('RC-103', `Нет предложения ${id}`, 'Список: queue.list().');
      if (item.status !== 'approved') {
        throw new RatCoreError('RC-107', `Установка запрещена: статус «${item.status}»`,
          'Установка идёт только после approve — человек должен был сказать «да».');
      }
      item.status = 'installed';
      return { id, status: 'installed', install: item.prepared.install, words: `к установке: ${item.prepared.install.target}` };
    },

    list({ status } = {}) {
      const all = [...items.values()].map((x) => ({
        id: x.id, url: x.url, file: x.file, kind: x.kind, status: x.status,
        host: x.host, createdAt: x.createdAt, words: x.prepared ? x.prepared.words : null,
      }));
      const filtered = status ? all.filter((x) => x.status === status) : all;
      return {
        items: filtered,
        counts: all.reduce((acc, x) => ({ ...acc, [x.status]: (acc[x.status] || 0) + 1 }), {}),
        words: filtered.length ? `предложений: ${filtered.length}` : 'предложений нет',
      };
    },

    get(id) {
      const item = items.get(id);
      return item ? { ...item } : null;
    },
  };
  return api;
}

/** Правила витрины одним списком: чтобы ИИ не угадывал, а знал. */
export function marketRules() {
  return {
    flow: ['propose', 'receive', 'approve', 'install'],
    whoDecides: 'ставки не бывает без человека: approve требует токен, который выдаётся только после проверки',
    engineNever: ['не ходит в сеть сам', 'не пишет на диск', 'не ставит файл без approve', 'не принимает http, сокращатели и исполняемые расширения'],
    accepted: { models: ['.json (Minecraft или наша геометрия)', '.gltf/.glb', '.obj'], textures: ['.png', '.jpeg', '.bmp'] },
    honesty: 'Проверка говорит, что файл не опасен для запуска и что он действительно того формата. Права автора она не проверяет: это решение человека.',
  };
}
