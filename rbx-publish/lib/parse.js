/* ============================================================
   rbx-publish/lib/parse.js — диспетчер: понимает и бинарный
   .rbxl/.rbxm, и XML .rbxlx. Отдаёт { parts, stats, warnings }.
   ============================================================ */

import { parseRbxl } from './rbxl.js';
import { parseRbxlx } from './rbxlx.js';
import { collectScene } from './collect.js';

export function isBinaryPlace(bytes) {
  // Сигнатура бинарного формата: "<roblox!" + 0x89 0xFF 0x0D 0x0A 0x1A 0x0A
  return (
    bytes.length >= 14 &&
    bytes[0] === 0x3c &&
    bytes[1] === 0x72 &&
    bytes[2] === 0x6f &&
    bytes[3] === 0x62 &&
    bytes[4] === 0x6c &&
    bytes[5] === 0x6f &&
    bytes[6] === 0x78 &&
    bytes[7] === 0x21 &&
    bytes[8] === 0x89 &&
    bytes[9] === 0xff
  );
}

export function parsePlaceBuffer(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer, 0, Math.min(arrayBuffer.byteLength, 512));
  let parsed;
  if (isBinaryPlace(bytes)) {
    parsed = parseRbxl(arrayBuffer);
  } else {
    const text = new TextDecoder('utf-8').decode(new Uint8Array(arrayBuffer));
    parsed = parseRbxlx(text);
  }
  const scene = collectScene(parsed);
  scene.format = parsed.format;
  return scene;
}

export async function parsePlaceBlob(blob) {
  return parsePlaceBuffer(await blob.arrayBuffer());
}
