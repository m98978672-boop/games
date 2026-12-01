// Помощник для тестов: картинки без внешних зависимостей.
//
// Здесь только то, что нужно, чтобы проверить чужой код на прочность:
// собрать настоящий PNG (со сжатием через stored-блоки) и разобрать base64.
// Кодировщик намеренно независим от движка — иначе тест проверял бы сам
// себя: сломанный декодер «прочитал» бы сломанный файл.

export function encodePngRaw(width, height, rgb) {
  const raw = new Uint8Array(height * (width * 3 + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (width * 3 + 1)] = 0;
    raw.set(rgb.subarray(y * width * 3, (y + 1) * width * 3), y * (width * 3 + 1) + 1);
  }
  const blocks = [];
  const MAX = 65535;
  for (let i = 0; i < raw.length; i += MAX) {
    const part = raw.subarray(i, Math.min(raw.length, i + MAX));
    const last = i + MAX >= raw.length ? 1 : 0;
    const head = new Uint8Array(5);
    head[0] = last;
    head[1] = part.length & 0xff;
    head[2] = (part.length >>> 8) & 0xff;
    head[3] = ~part.length & 0xff;
    head[4] = (~part.length >>> 8) & 0xff;
    blocks.push(head, part);
  }
  const zlib = new Uint8Array(2 + blocks.reduce((s, b) => s + b.length, 0) + 4);
  zlib[0] = 0x78;
  zlib[1] = 0x01;
  let at = 2;
  for (const b of blocks) { zlib.set(b, at); at += b.length; }
  const adler = adler32(raw);
  zlib[at] = (adler >>> 24) & 0xff;
  zlib[at + 1] = (adler >>> 16) & 0xff;
  zlib[at + 2] = (adler >>> 8) & 0xff;
  zlib[at + 3] = adler & 0xff;

  const ihdr = new Uint8Array(13);
  const view = new DataView(ihdr.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  ihdr[8] = 8;
  ihdr[9] = 2;

  const parts = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib),
    chunk('IEND', new Uint8Array(0)),
  ];
  const total = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let p = 0;
  for (const part of parts) { out.set(part, p); p += part.length; }
  return out;
}

function chunk(type, data) {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  const body = out.subarray(4, 8 + data.length);
  let crc = 0xffffffff;
  for (let i = 0; i < body.length; i++) {
    crc ^= body[i];
    for (let k = 0; k < 8; k++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  view.setUint32(8 + data.length, (crc ^ 0xffffffff) >>> 0);
  return out;
}

function adler32(bytes) {
  let a = 1, b = 0;
  for (let i = 0; i < bytes.length; i++) {
    a = (a + bytes[i]) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

/** base64 → байты. */
export function base64ToBytes(text) {
  const s = String(text || '').replace(/^data:[^,]*,/, '').replace(/\s+/g, '');
  const table = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const lookup = new Int16Array(256).fill(-1);
  for (let i = 0; i < table.length; i++) lookup[table.charCodeAt(i)] = i;
  const out = [];
  let buffer = 0, bits = 0;
  for (let i = 0; i < s.length; i++) {
    const v = lookup[s.charCodeAt(i)];
    if (v < 0) { if (s[i] === '=') break; continue; }
    buffer = (buffer << 6) | v;
    bits += 6;
    if (bits >= 8) { bits -= 8; out.push((buffer >> bits) & 0xff); }
  }
  return Uint8Array.from(out);
}

export { decodeImage } from '../src/assets/image-decode.js';
