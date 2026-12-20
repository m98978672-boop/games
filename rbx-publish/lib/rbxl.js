/* ============================================================
   rbx-publish/lib/rbxl.js — парсер бинарных файлов Roblox
   (.rbxl / .rbxm) без сторонних зависимостей, работает и в
   браузере, и в Node.

   Формат: заголовок `<roblox!` + последовательность чанков
   INST / PROP / PRNT / META / SSTR / SIGN / END; тело чанка
   сжато LZ4 block (или не сжато, если compressedLength = 0).

   Спецификация: публичное описание формата сообщества Roblox
   (rbx-dom, rbx-binary-format). Каждый чанк разбирается в
   изоляции: неподдержанный тип свойства роняет только свой
   чанк (предупреждение в warnings), а не весь файл.
   ============================================================ */

const MAGIC = [
  0x3c, 0x72, 0x6f, 0x62, 0x6c, 0x6f, 0x78, 0x21, // "<roblox!"
  0x89, 0xff, 0x0d, 0x0a, 0x1a, 0x0a,
];

const decoder = new TextDecoder('utf-8');

/* ---------- LZ4 block ---------- */

function lz4Decompress(src, start, length, dstSize) {
  const dst = new Uint8Array(dstSize);
  let pos = start;
  const end = start + length;
  let dp = 0;
  while (dp < dstSize && pos < end) {
    const token = src[pos++];
    let litLen = token >>> 4;
    if (litLen === 15) {
      let b;
      do {
        if (pos >= end) throw new Error('LZ4: обрыв данных в длине литералов');
        b = src[pos++];
        litLen += b;
      } while (b === 255);
    }
    if (pos + litLen > end) throw new Error('LZ4: литералы выходят за границу');
    for (let i = 0; i < litLen; i++) dst[dp++] = src[pos++];
    if (dp >= dstSize) break;
    if (pos + 2 > end) throw new Error('LZ4: обрыв данных в смещении');
    const offset = src[pos] | (src[pos + 1] << 8);
    pos += 2;
    if (offset === 0 || offset > dp) throw new Error('LZ4: недопустимое смещение ' + offset);
    let matchLen = token & 0xf;
    if (matchLen === 15) {
      let b;
      do {
        if (pos >= end) throw new Error('LZ4: обрыв данных в длине совпадения');
        b = src[pos++];
        matchLen += b;
      } while (b === 255);
    }
    matchLen += 4;
    let mp = dp - offset;
    for (let i = 0; i < matchLen; i++) dst[dp++] = dst[mp++];
  }
  if (dp !== dstSize) throw new Error(`LZ4: получено ${dp} из ${dstSize} байт`);
  return dst;
}

/* ---------- Поток байтов ---------- */

class ByteReader {
  constructor(bytes) {
    this.b = bytes;
    this.p = 0;
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }
  u8() {
    if (this.p >= this.b.length) throw new Error('неожиданный конец данных');
    return this.b[this.p++];
  }
  u16() {
    const v = this.b[this.p] | (this.b[this.p + 1] << 8);
    this.p += 2;
    return v;
  }
  u32() {
    const b = this.b;
    const p = this.p;
    if (p + 4 > b.length) throw new Error('неожиданный конец данных');
    const v = (b[p] | (b[p + 1] << 8) | (b[p + 2] << 16) | (b[p + 3] << 24)) >>> 0;
    this.p = p + 4;
    return v;
  }
  f32() {
    const v = this.view.getFloat32(this.p, true);
    this.p += 4;
    return v;
  }
  f64() {
    const v = this.view.getFloat64(this.p, true);
    this.p += 8;
    return v;
  }
  bytes(n) {
    if (this.p + n > this.b.length) throw new Error('неожиданный конец данных');
    const out = this.b.subarray(this.p, this.p + n);
    this.p += n;
    return out;
  }
  str() {
    const len = this.u32();
    return decoder.decode(this.bytes(len));
  }
  /* Interleaved-плоскости: plane0 (старший байт) лежит первой. */
  interleaved(count, size) {
    const b = this.b;
    const base = this.p;
    if (base + count * size > b.length) throw new Error('interleaved: данные обрезаны');
    const out = new Array(count).fill(0);
    for (let k = 0; k < size; k++) {
      for (let i = 0; i < count; i++) out[i] = out[i] * 256 + b[base + i + count * k];
    }
    this.p = base + count * size;
    return out;
  }
  interleavedBig(count, size) {
    const b = this.b;
    const base = this.p;
    if (base + count * size > b.length) throw new Error('interleaved: данные обрезаны');
    const out = new Array(count).fill(0n);
    for (let k = 0; k < size; k++) {
      for (let i = 0; i < count; i++) out[i] = (out[i] << 8n) + BigInt(b[base + i + count * k]);
    }
    this.p = base + count * size;
    return out;
  }
  /* Числа «Roblox float»: биты float32, rotl на 1 при записи. */
  rbxFloats(count) {
    const raw = this.interleaved(count, 4);
    const scratch = new DataView(new ArrayBuffer(4));
    return raw.map((v) => {
      const bits = ((v >>> 1) | (v << 31)) >>> 0;
      scratch.setUint32(0, bits, true);
      return scratch.getFloat32(0, true);
    });
  }
  /* Referents: interleaved u32 → zigzag → дельта-кодирование. */
  referents(count) {
    const raw = this.interleaved(count, 4);
    let last = 0;
    return raw.map((v) => {
      const un = v % 2 === 0 ? v / 2 : -(v + 1) / 2;
      last += un;
      return last;
    });
  }
}

function zigzag(n) {
  return n % 2 === 0 ? n / 2 : -(n + 1) / 2;
}

/* ---------- Ориентации CFrame (24 поворота куба) ---------- */

const ORIENT = {
  0x02: [1, 0, 0, 0, 1, 0, 0, 0, 1],
  0x03: [1, 0, 0, 0, 0, -1, 0, 1, 0],
  0x05: [1, 0, 0, 0, -1, 0, 0, 0, -1],
  0x06: [1, 0, 0, 0, 0, 1, 0, -1, 0],
  0x07: [0, 1, 0, 1, 0, 0, 0, 0, -1],
  0x09: [0, 0, 1, 1, 0, 0, 0, 1, 0],
  0x0a: [0, -1, 0, 1, 0, 0, 0, 0, 1],
  0x0c: [0, 0, -1, 1, 0, 0, 0, -1, 0],
  0x0d: [0, 1, 0, 0, 0, 1, 1, 0, 0],
  0x0e: [0, 0, -1, 0, 1, 0, 1, 0, 0],
  0x10: [0, -1, 0, 0, 0, -1, 1, 0, 0],
  0x11: [0, 0, 1, 0, -1, 0, 1, 0, 0],
  0x14: [-1, 0, 0, 0, 1, 0, 0, 0, -1],
  0x15: [-1, 0, 0, 0, 0, 1, 0, 1, 0],
  0x17: [-1, 0, 0, 0, -1, 0, 0, 0, 1],
  0x18: [-1, 0, 0, 0, 0, -1, 0, -1, 0],
  0x19: [0, 1, 0, -1, 0, 0, 0, 0, 1],
  0x1b: [0, 0, -1, -1, 0, 0, 0, 1, 0],
  0x1c: [0, -1, 0, -1, 0, 0, 0, 0, -1],
  0x1e: [0, 0, 1, -1, 0, 0, 0, -1, 0],
  0x1f: [0, 1, 0, 0, 0, -1, -1, 0, 0],
  0x20: [0, 0, 1, 0, 1, 0, -1, 0, 0],
  0x22: [0, -1, 0, 0, 0, 1, -1, 0, 0],
  0x23: [0, 0, -1, 0, -1, 0, -1, 0, 0],
};
const IDENTITY = [1, 0, 0, 0, 1, 0, 0, 0, 1];

/* ---------- Читатели типов свойств ----------
   Возвращают массив из `count` значений. Неподдержанные типы
   бросают исключение — чанк отбрасывается целиком. */

function readString(r, count) {
  const out = [];
  for (let i = 0; i < count; i++) out.push(r.str());
  return out;
}
function readBool(r, count) {
  const out = [];
  for (let i = 0; i < count; i++) out.push(r.u8() === 1);
  return out;
}
function readInt32(r, count) {
  return r.interleaved(count, 4).map(zigzag);
}
function readFloat32(r, count) {
  return r.rbxFloats(count);
}
function readFloat64(r, count) {
  const out = [];
  for (let i = 0; i < count; i++) out.push(r.f64());
  return out;
}
function readUDim(r, count) {
  const scales = r.rbxFloats(count);
  const offsets = r.interleaved(count, 4).map(zigzag);
  return scales.map((s, i) => ({ scale: s, offset: offsets[i] }));
}
function readUDim2(r, count) {
  const xs = r.rbxFloats(count);
  const ys = r.rbxFloats(count);
  const xo = r.interleaved(count, 4).map(zigzag);
  const yo = r.interleaved(count, 4).map(zigzag);
  return xs.map((x, i) => ({ xs: x, ys: ys[i], xo: xo[i], yo: yo[i] }));
}
function readRay(r, count) {
  const out = [];
  for (let i = 0; i < count; i++) {
    out.push([r.f32(), r.f32(), r.f32(), r.f32(), r.f32(), r.f32()]);
  }
  return out;
}
function readBrickColor(r, count) {
  return r.interleaved(count, 4);
}
function readColor3(r, count) {
  const rs = r.rbxFloats(count);
  const gs = r.rbxFloats(count);
  const bs = r.rbxFloats(count);
  return rs.map((v, i) => [Math.round(v * 255), Math.round(gs[i] * 255), Math.round(bs[i] * 255)]);
}
function readVector2(r, count) {
  const xs = r.rbxFloats(count);
  const ys = r.rbxFloats(count);
  return xs.map((x, i) => [x, ys[i]]);
}
function readVector3(r, count) {
  const xs = r.rbxFloats(count);
  const ys = r.rbxFloats(count);
  const zs = r.rbxFloats(count);
  return xs.map((x, i) => [x, ys[i], zs[i]]);
}
function readCFrame(r, count) {
  const rots = [];
  for (let i = 0; i < count; i++) {
    const id = r.u8();
    if (id === 0) {
      rots.push([r.f32(), r.f32(), r.f32(), r.f32(), r.f32(), r.f32(), r.f32(), r.f32(), r.f32()]);
    } else {
      // Неизвестная ориентация не должна ронять чанк: позиция части
      // важнее точного поворота в превью.
      rots.push(ORIENT[id] || IDENTITY);
    }
  }
  const xs = r.rbxFloats(count);
  const ys = r.rbxFloats(count);
  const zs = r.rbxFloats(count);
  return rots.map((m, i) => ({ p: [xs[i], ys[i], zs[i]], r: m }));
}
function readToken(r, count) {
  return r.interleaved(count, 4);
}
function readReferent(r, count) {
  return r.referents(count);
}
function readNumberSequence(r, count) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const n = r.u32();
    const kps = [];
    for (let k = 0; k < n; k++) kps.push([r.f32(), r.f32(), r.f32()]);
    out.push(kps);
  }
  return out;
}
function readColorSequence(r, count) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const n = r.u32();
    const kps = [];
    for (let k = 0; k < n; k++) {
      kps.push([r.f32(), r.f32(), r.f32(), r.f32(), r.u32()]);
    }
    out.push(kps);
  }
  return out;
}
function readNumberRange(r, count) {
  const out = [];
  for (let i = 0; i < count; i++) out.push([r.f32(), r.f32()]);
  return out;
}
function readRect(r, count) {
  const a = r.rbxFloats(count);
  const b = r.rbxFloats(count);
  const c = r.rbxFloats(count);
  const d = r.rbxFloats(count);
  return a.map((v, i) => [v, b[i], c[i], d[i]]);
}
function readPhysicalProperties(r, count) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const custom = r.u8();
    if (custom !== 0) out.push([r.f32(), r.f32(), r.f32(), r.f32(), r.f32()]);
    else out.push(null);
  }
  return out;
}
function readColor3uint8(r, count) {
  return r.interleaved(count, 3).map((v) => [(v >> 16) & 255, (v >> 8) & 255, v & 255]);
}
function readInt64(r, count) {
  return r.interleavedBig(count, 8).map((v) => {
    const un = (v & 1n) === 0n ? v >> 1n : -((v + 1n) >> 1n);
    return Number(un);
  });
}
function readSharedString(r, count, ctx) {
  const idx = r.interleaved(count, 4);
  return idx.map((i) => {
    const s = ctx.sharedStrings[i];
    if (s === undefined) throw new Error('SSTR: ссылка на несуществующую строку ' + i);
    return s;
  });
}
/* Редкие типы: размер известен, содержимое для превью не нужно. */
function readFaces(r, count) {
  const out = [];
  for (let i = 0; i < count; i++) out.push(r.u8());
  return out;
}
function readAxes(r, count) {
  const out = [];
  for (let i = 0; i < count; i++) out.push(r.u8());
  return out;
}
function readVector2int16(r, count) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const a = r.u16();
    const b = r.u16();
    out.push([a > 32767 ? a - 65536 : a, b > 32767 ? b - 65536 : b]);
  }
  return out;
}
function readVector3int16(r, count) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const v = [];
    for (let k = 0; k < 3; k++) {
      const x = r.u16();
      v.push(x > 32767 ? x - 65536 : x);
    }
    out.push(v);
  }
  return out;
}
function readQuaternion(r, count) {
  const out = [];
  for (let i = 0; i < count; i++) out.push([r.f32(), r.f32(), r.f32(), r.f32()]);
  return out;
}
function readUniqueId(r, count) {
  const out = [];
  for (let i = 0; i < count; i++) out.push(Array.from(r.bytes(12)));
  return out;
}

const TYPES = {
  0x01: readString,
  0x02: readBool,
  0x03: readInt32,
  0x04: readFloat32,
  0x05: readFloat64,
  0x06: readUDim,
  0x07: readUDim2,
  0x08: readRay,
  0x09: readFaces,
  0x0a: readAxes,
  0x0b: readBrickColor,
  0x0c: readColor3,
  0x0d: readVector2,
  0x0e: readVector3,
  0x0f: readVector2int16,
  0x10: readCFrame,
  0x11: readQuaternion,
  0x12: readToken,
  0x13: readReferent,
  0x14: readVector3int16,
  0x15: readNumberSequence,
  0x16: readColorSequence,
  0x17: readNumberRange,
  0x18: readRect,
  0x19: readPhysicalProperties,
  0x1a: readColor3uint8,
  0x1b: readInt64,
  0x1c: readSharedString,
  0x1d: readString, // устаревший байткод скриптов — тоже строка
  0x1f: readUniqueId,
  // 0x1e OptionalCFrame — не поддержан (редко, чанк отбрасывается)
};

/* Нормализация имени свойства → ключ, который ждёт collect.js */
function propKey(name) {
  const low = name.toLowerCase();
  if (low === 'name') return 'name';
  if (low === 'cframe') return 'cframe';
  if (low === 'size') return 'size';
  if (low === 'transparency') return 'transparency';
  if (low === 'color3uint8' || low === 'color') return 'color';
  return null;
}

function applyProp(item, key, value) {
  switch (key) {
    case 'name':
      item.props.name = String(value);
      break;
    case 'cframe':
      if (value && Array.isArray(value.p) && Array.isArray(value.r)) item.props.cframe = value;
      break;
    case 'size':
      if (Array.isArray(value) && value.length === 3) item.props.size = value;
      break;
    case 'transparency':
      if (typeof value === 'number') item.props.transparency = value;
      break;
    case 'color':
      if (Array.isArray(value) && value.length === 3) item.props.color = value;
      break;
  }
}

/* ---------- Разбор файла ---------- */

export function parseRbxl(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const warnings = [];

  if (bytes.length < 32) throw new Error('файл слишком мал');
  for (let i = 0; i < MAGIC.length; i++) {
    if (bytes[i] !== MAGIC[i]) throw new Error('неверная сигнатура .rbxl/.rbxm');
  }

  const head = new ByteReader(bytes);
  head.p = 14;
  const version = head.u16();
  if (version !== 0) throw new Error('неподдерживаемая версия формата: ' + version);
  const typeCount = head.u32();
  const headerInstanceCount = head.u32();
  head.p += 8; // зарезервированные байты

  const items = [];
  const refToIdx = new Map();
  const instChunks = new Map(); // classId → {className, refs}
  const ctx = { sharedStrings: [] };
  let parentMapSeen = false;

  const r = new ByteReader(bytes);
  r.p = head.p;

  let guard = 0;
  for (;;) {
    if (r.p + 16 > bytes.length) {
      warnings.push('файл оборван до чанка END');
      break;
    }
    const nameBytes = r.bytes(4);
    const name = decoder.decode(nameBytes);
    const cLen = r.u32();
    const dLen = r.u32();
    r.u32(); // зарезервированный int

    let data;
    if (cLen !== 0) {
      if (r.p + cLen > bytes.length) {
        warnings.push('чанк ' + JSON.stringify(name) + ' обрезан');
        break;
      }
      data = lz4Decompress(bytes, r.p, cLen, dLen);
      r.p += cLen;
    } else {
      data = bytes.subarray(r.p, r.p + dLen);
      r.p += dLen;
    }

    try {
      if (name === 'INST') {
        const rr = new ByteReader(data);
        const classId = rr.u32();
        const className = rr.str();
        const format = rr.u8();
        const count = rr.u32();
        const refs = rr.referents(count);
        if (format !== 0) rr.bytes(count); // маркеры сервисов
        instChunks.set(classId, { className, refs });
        for (const ref of refs) {
          refToIdx.set(ref, items.length);
          items.push({ cls: className, props: {}, parent: -1 });
        }
      } else if (name === 'PROP') {
        const rr = new ByteReader(data);
        const instId = rr.u32();
        const propName = rr.str();
        const typeId = rr.u8();
        const chunk = instChunks.get(instId);
        if (!chunk) {
          warnings.push(`PROP: неизвестный INST #${instId} (${propName})`);
          continue;
        }
        const reader = TYPES[typeId];
        if (!reader) {
          warnings.push(
            `пропущено свойство ${chunk.className}.${propName}: тип 0x${typeId.toString(16)} не поддержан`,
          );
          continue;
        }
        try {
          const values = reader(rr, chunk.refs.length, ctx);
          const key = propKey(propName);
          if (key) {
            for (let i = 0; i < chunk.refs.length; i++) {
              const idx = refToIdx.get(chunk.refs[i]);
              if (idx !== undefined) applyProp(items[idx], key, values[i]);
            }
          }
        } catch (err) {
          warnings.push(`пропущено свойство ${chunk.className}.${propName}: ${err.message}`);
        }
      } else if (name === 'PRNT') {
        const rr = new ByteReader(data);
        rr.u8(); // версия чанка
        const count = rr.u32();
        const children = rr.referents(count);
        const parents = rr.referents(count);
        for (let i = 0; i < count; i++) {
          const idx = refToIdx.get(children[i]);
          if (idx === undefined) continue;
          const parentRef = parents[i];
          if (parentRef === -1) {
            items[idx].parent = -1;
          } else {
            const pIdx = refToIdx.get(parentRef);
            items[idx].parent = pIdx === undefined ? -1 : pIdx;
          }
        }
        parentMapSeen = true;
      } else if (name === 'SSTR') {
        const rr = new ByteReader(data);
        rr.u32(); // версия
        const count = rr.u32();
        const list = [];
        for (let i = 0; i < count; i++) {
          rr.bytes(16); // md5-хэш, не проверяем
          list.push(rr.str());
        }
        ctx.sharedStrings = list;
      } else if (name === 'META' || name === 'SIGN') {
        // метаданные для превью не нужны
      } else if (name.charCodeAt(0) === 69 && name.startsWith('END')) {
        break;
      } else {
        warnings.push('неизвестный чанк ' + JSON.stringify(name) + ' — пропущен');
      }
    } catch (err) {
      warnings.push(`чанк ${JSON.stringify(name)} не разобран: ${err.message}`);
    }

    if (++guard > 1_000_000) break;
  }

  if (!parentMapSeen) warnings.push('в файле нет чанка PRNT — иерархия не восстановлена');
  if (headerInstanceCount !== items.length) {
    warnings.push(`заявлено инстансов ${headerInstanceCount}, прочитано ${items.length}`);
  }
  void typeCount;

  return { items, warnings, format: 'binary' };
}
