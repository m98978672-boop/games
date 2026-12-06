/* Декодер изображений без внешних зависимостей.

   Зачем свой: движок обязан работать офлайн и без сторонних библиотек, а
   путь «сделай модель по фото» начинается с чтения картинки. Node-модуль
   `zlib` в браузерном бандле недоступен, поэтому inflate (zlib/deflate)
   написан здесь целиком — с динамическими кодами Хаффмана, как в
   спецификации RFC 1950/1951. Своим же кодом разбираются фильтры PNG
   (None/Sub/Up/Average/Paeth) и JPEG (базовый последовательный, 8 бит,
   YCbCr и градации серого).

   Наружу отдаётся только то, что нужно для работы: размеры и пиксели в
   виде 0xAABBGGRR (как в остальном движке, см. raster.js). */

import { RatCoreError } from '../core/seal.js';

// ───────────────────────────── inflate ─────────────────────────────

const LEN_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31,
  35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LEN_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2,
  3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DIST_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193,
  257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289,
  16385, 24577];
const DIST_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6,
  7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const CLEN_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

/** Канонический код Хаффмана → таблица «сколько бит → какой символ». */
function buildHuffman(lengths) {
  const maxBits = 15;
  const counts = new Uint16Array(maxBits + 1);
  for (const len of lengths) if (len > 0) counts[len]++;
  if (counts[0] === lengths.length) return { counts, symbols: new Uint16Array(0), maxBits: 0 };
  const offsets = new Uint16Array(maxBits + 1);
  for (let i = 1; i < maxBits; i++) offsets[i + 1] = offsets[i] + counts[i];
  const symbols = new Uint16Array(lengths.length);
  for (let s = 0; s < lengths.length; s++) {
    const len = lengths[s];
    if (len > 0) symbols[offsets[len]++] = s;
  }
  let maxUsed = 0;
  for (let i = maxBits; i > 0; i--) if (counts[i]) { maxUsed = i; break; }
  return { counts, symbols, maxBits: maxUsed };
}

/** Распаковка потока deflate. Возвращает Uint8Array. */
export function inflateRaw(data, maxOutput = 64 * 1024 * 1024) {
  const input = data instanceof Uint8Array ? data : new Uint8Array(data);
  let pos = 0;
  let bitBuf = 0;
  let bitCnt = 0;
  const out = [];
  const bits = (n) => {
    while (bitCnt < n) {
      if (pos >= input.length) throw new RatCoreError('RC-201', 'Данные сжатия оборвались', 'Картинка повреждена: поток deflate закончился посреди блока.');
      bitBuf |= input[pos++] << bitCnt;
      bitCnt += 8;
    }
    const v = bitBuf & ((1 << n) - 1);
    bitBuf >>>= n;
    bitCnt -= n;
    return v;
  };
  const decode = (huff) => {
    if (huff.maxBits === 0) return -1;
    let code = 0, first = 0, index = 0;
    for (let len = 1; len <= huff.maxBits; len++) {
      code |= bits(1);
      const count = huff.counts[len];
      if (code - first < count) return huff.symbols[index + (code - first)];
      index += count;
      first = (first + count) << 1;
      code <<= 1;
    }
    throw new RatCoreError('RC-201', 'Битый код Хаффмана', 'Картинка повреждена: код не соответствует ни одному символу.');
  };

  let last = 0;
  while (!last) {
    last = bits(1);
    const type = bits(2);
    if (type === 0) {
      // Stored: выравниваемся на байт и копируем как есть.
      bitBuf = 0; bitCnt = 0;
      if (pos + 4 > input.length) throw new RatCoreError('RC-201', 'Обрыв в блоке без сжатия', 'Картинка повреждена.');
      const len = input[pos] | (input[pos + 1] << 8);
      pos += 4;
      if (pos + len > input.length || out.length + len > maxOutput) throw new RatCoreError('RC-204', 'Некорректный или слишком большой блок сжатия', 'Проверь изображение.');
      for (let i = 0; i < len; i++) out.push(input[pos++]);
      continue;
    }
    let litLen, dist;
    if (type === 1) {
      litLen = buildHuffman(new Uint8Array(288).map((_, i) => (i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8)));
      dist = buildHuffman(new Uint8Array(30).fill(5));
    } else if (type === 2) {
      const hlit = bits(5) + 257;
      const hdist = bits(5) + 1;
      const hclen = bits(4) + 4;
      const clen = new Uint8Array(19);
      for (let i = 0; i < hclen; i++) clen[CLEN_ORDER[i]] = bits(3);
      const clHuff = buildHuffman(clen);
      const lens = new Uint8Array(hlit + hdist);
      let i = 0;
      while (i < lens.length) {
        const sym = decode(clHuff);
        if (sym < 16) { lens[i++] = sym; continue; }
        let repeat = 0, value = 0;
        if (sym === 16) {
          if (i === 0) throw new RatCoreError('RC-201', 'Повтор без предыдущей длины', 'Картинка повреждена.');
          value = lens[i - 1];
          repeat = 3 + bits(2);
        } else if (sym === 17) { value = 0; repeat = 3 + bits(3); }
        else { value = 0; repeat = 11 + bits(7); }
        for (let r = 0; r < repeat && i < lens.length; r++) lens[i++] = value;
      }
      litLen = buildHuffman(lens.subarray(0, hlit));
      dist = buildHuffman(lens.subarray(hlit));
    } else {
      throw new RatCoreError('RC-201', 'Неизвестный тип блока deflate', `Тип ${type}: картинка повреждена или это не deflate.`);
    }

    for (;;) {
      const sym = decode(litLen);
      if (sym < 0) break;
      if (sym < 256) { if (out.length >= maxOutput) throw new RatCoreError('RC-204', 'Распакованные данные слишком велики', 'Проверь изображение.'); out.push(sym); continue; }
      if (sym === 256) break;
      const li = sym - 257;
      if (li >= LEN_BASE.length) throw new RatCoreError('RC-201', 'Недопустимая длина копии', 'Картинка повреждена.');
      const length = LEN_BASE[li] + bits(LEN_EXTRA[li]);
      const di = decode(dist);
      if (di < 0 || di >= DIST_BASE.length) throw new RatCoreError('RC-201', 'Недопустимое расстояние копии', 'Картинка повреждена.');
      const distance = DIST_BASE[di] + bits(DIST_EXTRA[di]);
      const start = out.length - distance;
      if (start < 0) throw new RatCoreError('RC-201', 'Копия ссылается до начала данных', 'Картинка повреждена.');
      if (out.length + length > maxOutput) throw new RatCoreError('RC-204', 'Распакованные данные слишком велики', 'Проверь изображение.');
      for (let k = 0; k < length; k++) out.push(out[start + k]);
    }
  }
  return Uint8Array.from(out);
}

/** Распаковка zlib-обёртки (заголовок 2 байта + deflate + adler32). */
export function inflateZlib(data, maxOutput = 64 * 1024 * 1024) {
  const src = data instanceof Uint8Array ? data : new Uint8Array(data);
  if (src.length < 6) throw new RatCoreError('RC-201', 'Слишком короткие данные zlib', 'Картинка повреждена.');
  const cmf = src[0], flg = src[1];
  if ((cmf & 0x0f) !== 8) throw new RatCoreError('RC-201', 'Это не zlib-поток', 'Ожидался deflate с заголовком zlib.');
  if ((cmf * 256 + flg) % 31 !== 0) throw new RatCoreError('RC-201', 'Заголовок zlib не сходится по контрольной сумме', 'Картинка повреждена.');
  const raw = inflateRaw(src.subarray(2, src.length - 4), maxOutput);
  return raw;
}

// ───────────────────────────── PNG ─────────────────────────────

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

/** Декодирует PNG. Возвращает { width, height, pixels: Uint32Array(0xAABBGGRR) }. */
export function decodePng(bytes) {
  const d = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let i = 0; i < 8; i++) {
    if (d[i] !== sig[i]) throw new RatCoreError('RC-201', 'Это не PNG', 'Сигнатура файла не совпала: проверь формат (PNG/JPEG).');
  }
  let at = 8;
  let width = 0, height = 0, depth = 8, colorType = 6, interlace = 0;
  let palette = null;
  const idat = [];
  let sawIend = false;
  while (at + 8 <= d.length) {
    const len = (d[at] << 24 | d[at + 1] << 16 | d[at + 2] << 8 | d[at + 3]) >>> 0;
    const type = String.fromCharCode(d[at + 4], d[at + 5], d[at + 6], d[at + 7]);
    const body = d.subarray(at + 8, at + 8 + len);
    at += 12 + len;
    if (type === 'IHDR') {
      width = (body[0] << 24 | body[1] << 16 | body[2] << 8 | body[3]) >>> 0;
      height = (body[4] << 24 | body[5] << 16 | body[6] << 8 | body[7]) >>> 0;
      depth = body[8];
      colorType = body[9];
      interlace = body[12];
    } else if (type === 'PLTE') {
      palette = body;
    } else if (type === 'IDAT') {
      idat.push(body);
    } else if (type === 'IEND') {
      sawIend = true;
      break;
    }
  }
  if (!width || !height) throw new RatCoreError('RC-201', 'В PNG нет заголовка IHDR', 'Файл повреждён.');
  if (!sawIend && !idat.length) throw new RatCoreError('RC-201', 'В PNG нет данных изображения', 'Файл повреждён.');
  if (depth !== 8) {
    throw new RatCoreError('RC-202', `PNG с глубиной ${depth} бит не поддерживается`, 'Пересохрани картинку в 8 бит на канал (это делает любой редактор).');
  }
  if (interlace !== 0) {
    throw new RatCoreError('RC-202', 'Чересстрочный PNG (Adam7) не поддерживается', 'Пересохрани картинку без чересстрочности.');
  }
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[colorType];
  if (!channels) throw new RatCoreError('RC-202', `Тип цвета PNG ${colorType} не поддерживается`, 'Нужен PNG в градациях серого, RGB или RGBA.');
  if (colorType === 3 && !palette) throw new RatCoreError('RC-201', 'Индексный PNG без палитры', 'Файл повреждён.');

  const merged = new Uint8Array(idat.reduce((s, b) => s + b.length, 0));
  let off = 0;
  for (const part of idat) { merged.set(part, off); off += part.length; }
  const stride = width * channels;
  const expected = (stride + 1) * height;
  if (!Number.isSafeInteger(expected) || expected > 64 * 1024 * 1024) throw new RatCoreError('RC-204', 'Слишком большое изображение', 'Проверь размеры PNG.');
  const raw = inflateZlib(merged, expected);
  const pixels = new Uint32Array(width * height);
  if (raw.length < (stride + 1) * height) {
    throw new RatCoreError('RC-201', 'Распакованных данных меньше, чем нужно', `Ожидалось ${(stride + 1) * height} байт, получено ${raw.length}.`);
  }
  const px = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const rowIn = y * (stride + 1) + 1;
    const rowOut = y * stride;
    const prevOut = (y - 1) * stride;
    for (let x = 0; x < stride; x++) {
      const cur = raw[rowIn + x];
      const a = x >= channels ? px[rowOut + x - channels] : 0;
      const b = y > 0 ? px[prevOut + x] : 0;
      const c = x >= channels && y > 0 ? px[prevOut + x - channels] : 0;
      let value;
      switch (filter) {
        case 0: value = cur; break;
        case 1: value = cur + a; break;
        case 2: value = cur + b; break;
        case 3: value = cur + ((a + b) >> 1); break;
        case 4: value = cur + paeth(a, b, c); break;
        default: throw new RatCoreError('RC-201', `Неизвестный фильтр PNG ${filter}`, 'Файл повреждён.');
      }
      px[rowOut + x] = value & 0xff;
    }
  }
  for (let i = 0; i < width * height; i++) {
    let r, g, b, a = 255;
    const base = i * channels;
    if (colorType === 0) { r = g = b = px[base]; }
    else if (colorType === 4) { r = g = b = px[base]; a = px[base + 1]; }
    else if (colorType === 2) { r = px[base]; g = px[base + 1]; b = px[base + 2]; }
    else if (colorType === 6) { r = px[base]; g = px[base + 1]; b = px[base + 2]; a = px[base + 3]; }
    else {
      const p = px[base] * 3;
      r = palette[p]; g = palette[p + 1]; b = palette[p + 2];
    }
    pixels[i] = ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
  }
  return { width, height, pixels };
}

// ───────────────────────────── JPEG ─────────────────────────────

const ZIGZAG = new Uint8Array([
  0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5,
  12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28,
  35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51,
  58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63,
]);

/** Декодирует базовый JPEG (8 бит, без прогрессивной развёртки). */
export function decodeJpeg(bytes) {
  const d = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (d[0] !== 0xff || d[1] !== 0xd8) throw new RatCoreError('RC-201', 'Это не JPEG', 'Нет метки SOI.');
  let at = 2;
  let qt = [];
  const huffDC = [], huffAC = [];
  let frame = null;
  let restartInterval = 0;
  let scanData = null;
  let adobe = false;

  while (at + 4 <= d.length) {
    if (d[at] !== 0xff) { at++; continue; }
    const marker = d[at + 1];
    at += 2;
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (marker === 0xd9) break;
    const len = (d[at] << 8) | d[at + 1];
    const seg = d.subarray(at + 2, at + len);
    at += len;

    if (marker === 0xdb) {
      let p = 0;
      while (p < seg.length) {
        const info = seg[p++];
        const prec = info >> 4, id = info & 15;
        if (prec !== 0) throw new RatCoreError('RC-202', 'JPEG с 16-битными коэффициентами не поддерживается', 'Пересохрани картинку в обычном 8-битном JPEG.');
        const table = new Uint16Array(64);
        for (let i = 0; i < 64; i++) table[ZIGZAG[i]] = seg[p++];
        qt[id] = table;
      }
    } else if (marker === 0xc4) {
      let p = 0;
      while (p < seg.length) {
        const info = seg[p++];
        const cls = info >> 4, id = info & 15;
        const counts = new Uint8Array(17);
        let total = 0;
        for (let i = 1; i <= 16; i++) { counts[i] = seg[p++]; total += counts[i]; }
        const values = new Uint8Array(total);
        for (let i = 0; i < total; i++) values[i] = seg[p++];
        // Канонические коды: firstCode[l] — первый код длины l, offset[l] —
        // индекс в values, с которого начинаются коды этой длины. Без этих
        // двух массивов расшифровка неверна, и картинка выходит серой: коды
        // листаются по битам, а соответствие «код → значение» теряется.
        const firstCode = new Int32Array(17);
        const offset = new Int32Array(17);
        let code = 0, k = 0;
        for (let l = 1; l <= 16; l++) {
          firstCode[l] = code;
          offset[l] = k;
          for (let c = 0; c < counts[l]; c++) k++;
          code += counts[l];
          code <<= 1;
        }
        const table = { counts, values, firstCode, offset };
        if (cls === 0) huffDC[id] = table; else huffAC[id] = table;
      }
    } else if (marker === 0xdd) {
      restartInterval = (seg[0] << 8) | seg[1];
    } else if (marker === 0xee) {
      if (String.fromCharCode(seg[0], seg[1], seg[2], seg[3], seg[4]) === 'Adobe') adobe = true;
    } else if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      const precision = seg[0];
      const height = (seg[1] << 8) | seg[2];
      const width = (seg[3] << 8) | seg[4];
      const nComp = seg[5];
      if (precision !== 8) throw new RatCoreError('RC-202', 'JPEG с точностью не 8 бит не поддерживается', 'Пересохрани картинку.');
      const comps = [];
      let p = 6;
      for (let i = 0; i < nComp; i++) {
        comps.push({ id: seg[p], h: seg[p + 1] >> 4, v: seg[p + 1] & 15, tq: seg[p + 2] });
        p += 3;
      }
      frame = { width, height, comps, progressive: marker === 0xc2 || marker === 0xc6 || marker === 0xca || marker === 0xce };
    } else if (marker === 0xda) {
      if (!frame) throw new RatCoreError('RC-201', 'JPEG: скан до заголовка кадра', 'Файл повреждён.');
      if (frame.progressive) {
        throw new RatCoreError('RC-202', 'Прогрессивный JPEG не поддерживается', 'Пересохрани картинку в обычном (baseline) JPEG или в PNG — так надёжнее.');
      }
      const nScan = seg[0];
      const scanComps = [];
      let p = 1;
      for (let i = 0; i < nScan; i++) {
        const sc = { id: seg[p], td: seg[p + 1] >> 4, ta: seg[p + 1] & 15 };
        scanComps.push(sc);
        // Номера таблиц живут в скане, а нужны при разборе блоков: раньше они
        // оставались в scanComps, и код молча брал таблицу №0 для всех
        // компонентов — цветные каналы разбирались чужими кодами.
        const comp = frame.comps.find((c) => c.id === sc.id);
        if (comp) { comp.td = sc.td; comp.ta = sc.ta; }
        p += 2;
      }
      // Данные скана — до следующей метки, кроме стаффинга FF00 и RSTn.
      const chunks = [];
      let q = at;
      while (q + 1 < d.length) {
        if (d[q] === 0xff) {
          const m = d[q + 1];
          if (m === 0x00) { chunks.push(0xff); q += 2; continue; }
          if (m >= 0xd0 && m <= 0xd7) { q += 2; continue; }
          break;
        }
        chunks.push(d[q]);
        q++;
      }
      scanData = Uint8Array.from(chunks);
      at = q;
      break;
    }
  }
  if (!frame || !scanData) throw new RatCoreError('RC-201', 'JPEG без данных изображения', 'Файл повреждён или это не JPEG.');
  const { width, height, comps } = frame;
  if (width <= 0 || height <= 0) throw new RatCoreError('RC-201', 'JPEG нулевого размера', 'Файл повреждён.');

  const hMax = Math.max(...comps.map((c) => c.h));
  const vMax = Math.max(...comps.map((c) => c.v));
  for (const c of comps) {
    c.blocksW = Math.ceil(Math.ceil((width * c.h) / hMax) / 8);
    c.blocksH = Math.ceil(Math.ceil((height * c.v) / vMax) / 8);
    c.plane = new Float32Array(c.blocksW * 8 * c.blocksH * 8);
    c.pred = 0;
  }

  let bitPos = 0;
  const readBit = () => {
    const byte = scanData[bitPos >> 3];
    if (byte === undefined) return 0;
    const bit = (byte >> (7 - (bitPos & 7))) & 1;
    bitPos++;
    return bit;
  };
  const receive = (n) => {
    let v = 0;
    for (let i = 0; i < n; i++) v = (v << 1) | readBit();
    return v;
  };
  const extend = (v, n) => (v < (1 << (n - 1)) ? v - (1 << n) + 1 : v);
  const decodeHuff = (table) => {
    let code = 0;
    for (let l = 1; l <= 16; l++) {
      code = (code << 1) | readBit();
      const count = table.counts[l];
      if (count) {
        const shift = code - table.firstCode[l];
        if (shift >= 0 && shift < count) return table.values[table.offset[l] + shift];
      }
    }
    return 0;
  };

  const idctPut = (plane, block, bw, bx, by, quant, stride) => {
    // Обратное ДКП по строкам-столбцам (простая и точная форма).
    const out = new Float32Array(64);
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        let sum = 0;
        for (let v = 0; v < 8; v++) {
          for (let u = 0; u < 8; u++) {
            const cu = u === 0 ? Math.SQRT1_2 : 1;
            const cv = v === 0 ? Math.SQRT1_2 : 1;
            sum += cu * cv * block[v * 8 + u] *
              Math.cos(((2 * x + 1) * u * Math.PI) / 16) *
              Math.cos(((2 * y + 1) * v * Math.PI) / 16);
          }
        }
        out[y * 8 + x] = sum / 4;
      }
    }
    void quant;
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const px = bx * 8 + x, py = by * 8 + y;
        if (px >= bw * 8) continue;
        plane[py * stride + px] = out[y * 8 + x] + 128;
      }
    }
  };

  const mcu = [];
  for (const c of comps) mcu.push(c);
  const totalBlocksX = Math.ceil(width / (8 * hMax));
  const totalBlocksY = Math.ceil(height / (8 * vMax));

  for (let my = 0; my < totalBlocksY; my++) {
    for (let mx = 0; mx < totalBlocksX; mx++) {
      for (const c of mcu) {
        for (let by = 0; by < c.v; by++) {
          for (let bx = 0; bx < c.h; bx++) {
            const block = new Float32Array(64);
            const dcTable = huffDC[c.td ?? 0];
            const acTable = huffAC[c.ta ?? 0];
            if (!dcTable || !acTable) throw new RatCoreError('RC-201', 'JPEG без таблиц Хаффмана', 'Файл повреждён: таблицы идут до скана.');
            const t = decodeHuff(dcTable);
            c.pred += extend(receive(t), t);
            const q0 = qt[c.tq ?? 0];
            block[0] = c.pred * (q0 ? q0[0] : 1);
            let k = 1;
            while (k < 64) {
              const rs = decodeHuff(acTable);
              const run = rs >> 4, size = rs & 15;
              if (size === 0) {
                if (run === 15) { k += 16; continue; }
                break;
              }
              k += run;
              if (k > 63) break;
              const value = extend(receive(size), size);
              block[ZIGZAG[k]] = value * (q0 ? q0[ZIGZAG[k]] : 1);
              k++;
            }
            const planeStride = c.blocksW * 8;
            idctPut(c.plane, block, c.blocksW,
              mx * c.h + bx, my * c.v + by, null, planeStride);
          }
        }
      }
      if (restartInterval && (my * totalBlocksX + mx + 1) % restartInterval === 0) {
        for (const c of comps) c.pred = 0;
        bitPos = (bitPos + 7) & ~7;
      }
    }
  }

  // Собираем RGB. При трёх компонентах это YCbCr (или RGB, если есть метка
  // Adobe и она говорит «без преобразования»).
  const pixels = new Uint32Array(width * height);
  const sample = (c, x, y) => {
    const bw = c.blocksW * 8;
    const sx = Math.min(bw - 1, Math.floor((x * c.h) / hMax));
    const sy = Math.min(c.blocksH * 8 - 1, Math.floor((y * c.v) / vMax));
    return c.plane[sy * bw + sx];
  };
  const toRgb = comps.length >= 3 && !adobe;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let r, g, b;
      if (comps.length === 1) {
        r = g = b = sample(comps[0], x, y);
      } else {
        const Y = sample(comps[0], x, y);
        const Cb = sample(comps[1], x, y) - 128;
        const Cr = sample(comps[2], x, y) - 128;
        if (toRgb) {
          r = Y + 1.402 * Cr;
          g = Y - 0.344136 * Cb - 0.714136 * Cr;
          b = Y + 1.772 * Cb;
        } else {
          r = Y; g = Cb + 128; b = Cr + 128;
        }
      }
      const cl = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
      pixels[y * width + x] = (255 << 24 | cl(b) << 16 | cl(g) << 8 | cl(r)) >>> 0;
    }
  }
  return { width, height, pixels };
}

/** Определяет формат по сигнатуре и декодирует. */
export function decodeImage(bytes) {
  const d = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (d.length < 8) throw new RatCoreError('RC-201', 'Файл слишком мал для картинки', 'Проверь, что это файл изображения, а не пустая строка.');
  if (d[0] === 0x89 && d[1] === 0x50) return { ...decodePng(d), format: 'png' };
  if (d[0] === 0xff && d[1] === 0xd8) return { ...decodeJpeg(d), format: 'jpeg' };
  // BMP без сжатия — частый выход скриншотов.
  if (d[0] === 0x42 && d[1] === 0x4d) return { ...decodeBmp(d), format: 'bmp' };
  throw new RatCoreError('RC-202', 'Формат картинки не распознан',
    'Поддерживаются PNG (8 бит, без чересстрочности), обычный JPEG и несжатый BMP. Пересохрани картинку в PNG.');
}

/** BMP без сжатия (24/32 бита). */
export function decodeBmp(d) {
  const offset = d[10] | (d[11] << 8) | (d[12] << 16) | (d[13] << 24);
  const width = d[18] | (d[19] << 8) | (d[20] << 16) | (d[21] << 24);
  const rawHeight = d[22] | (d[23] << 8) | (d[24] << 16) | (d[25] << 24);
  const bpp = d[28] | (d[29] << 8);
  const compression = d[30] | (d[31] << 8);
  if (compression !== 0) throw new RatCoreError('RC-202', 'BMP со сжатием не поддерживается', 'Пересохрани картинку в PNG.');
  if (bpp !== 24 && bpp !== 32) throw new RatCoreError('RC-202', `BMP с ${bpp} битами не поддерживается`, 'Нужен BMP 24 или 32 бита.');
  const height = Math.abs(rawHeight);
  const bottomUp = rawHeight > 0;
  const rowSize = Math.floor((bpp * width + 31) / 32) * 4;
  const pixels = new Uint32Array(width * height);
  for (let y = 0; y < height; y++) {
    const srcRow = offset + (bottomUp ? height - 1 - y : y) * rowSize;
    for (let x = 0; x < width; x++) {
      const p = srcRow + x * (bpp / 8);
      const b = d[p], g = d[p + 1], r = d[p + 2];
      const a = bpp === 32 ? d[p + 3] : 255;
      pixels[y * width + x] = ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
    }
  }
  return { width, height, pixels };
}

/** base64 → байты (data-URL тоже понимает). */
export function base64ToBytes(text) {
  let s = String(text || '').trim();
  const comma = s.indexOf(',');
  if (s.startsWith('data:') && comma >= 0) s = s.slice(comma + 1);
  s = s.replace(/\s+/g, '');
  if (!s.length) throw new RatCoreError('RC-309', 'Пустые данные картинки', 'Передай base64 или data-URL файла PNG/JPEG.');
  const table = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const lookup = new Int16Array(256).fill(-1);
  for (let i = 0; i < table.length; i++) lookup[table.charCodeAt(i)] = i;
  lookup['-'.charCodeAt(0)] = 62;
  lookup['_'.charCodeAt(0)] = 63;
  const out = [];
  let buffer = 0, bitsCount = 0;
  for (let i = 0; i < s.length; i++) {
    const v = lookup[s.charCodeAt(i)];
    if (v < 0) {
      if (s[i] === '=') break;
      throw new RatCoreError('RC-201', 'В base64 недопустимый символ', `Символ «${s[i]}» в позиции ${i}: данные повреждены.`);
    }
    buffer = (buffer << 6) | v;
    bitsCount += 6;
    if (bitsCount >= 8) {
      bitsCount -= 8;
      out.push((buffer >> bitsCount) & 0xff);
    }
  }
  return Uint8Array.from(out);
}
