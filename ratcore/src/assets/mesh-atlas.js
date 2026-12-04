// RatCore Assets — Атлас материалов при сборке (mesh-atlas).
//
// Зачем. Детали собираются в одну модель, а материалы у них разные: у дома
// стены кирпичные, а крыша — тёмный фальц; у машины кузов красный, колёса
// чёрные. Одна текстура на модель этого не умеет: либо всё одно, либо всё
// другое. Движок складывает текстуры деталей в один атлас и перекладывает
// UV-остров каждой детали в свою ячейку — фактур у модели становится
// столько, сколько деталей, а текстура по-прежнему одна.
//
// Атлас едет ВМЕСТЕ с мешем (entry.atlasTexture), поэтому build.snapshot
// без аргумента texture нарисует детали их собственными фактурами.

import { packRGBA } from './raster.js';

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

/**
 * Сложить текстуры деталей в атлас.
 * @param {Array<{width:number, height:number, pixels:Uint32Array, relief?:number}|null>} textures
 *   по одной записи на деталь (в порядке деталей); null — у детали своей
 *   текстуры нет, она получает белую ячейку (тон задаст краска вершин).
 */
export function buildMaterialAtlas(textures) {
  const n = Math.max(1, textures.length);
  let cell = 64;
  for (const t of textures) {
    if (t) cell = Math.max(cell, t.width || 64, t.height || 64);
  }
  cell = Math.min(cell, 512);
  const cols = Math.ceil(Math.sqrt(n));
  const rows = Math.ceil(n / cols);
  // Пока не влезем в 2048 — уменьшаем ячейку (атлас больше 2048 не нужен).
  while (cell > 32 && (cell * cols > 2048 || cell * rows > 2048)) cell >>= 1;
  const width = cell * cols, height = cell * rows;
  const pixels = new Uint32Array(width * height);
  let relief = 0;
  for (let k = 0; k < textures.length; k++) {
    const tx = k % cols, ty = Math.floor(k / cols);
    const x0 = tx * cell, y0 = ty * cell;
    const t = textures[k] || null;
    if (t && Number.isFinite(t.relief)) relief = Math.max(relief, t.relief);
    if (!t) {
      // Белая ячейка-заглушка: краска вершины под ней видна как есть.
      for (let y = 0; y < cell; y++) {
        const row = (y0 + y) * width + x0;
        for (let x = 0; x < cell; x++) pixels[row + x] = packRGBA(235, 235, 235, 255);
      }
      continue;
    }
    if (!t.pixels || !t.width || !t.height) continue; // повреждённая запись — белая ячейка
    for (let y = 0; y < cell; y++) {
      // PNG-строка 0 — верх; ячейка — такая же текстура, как любая другая,
      // переворот v делает сэмплер рендера, не мы.
      const sy = Math.min(t.height - 1, Math.floor((y * t.height) / cell));
      const sRow = sy * t.width;
      const dRow = (y0 + y) * width + x0;
      for (let x = 0; x < cell; x++) {
        const sx = Math.min(t.width - 1, Math.floor((x * t.width) / cell));
        pixels[dRow + x] = t.pixels[sRow + sx];
      }
    }
  }
  if (relief === 0) relief = 1;
  // Небольшой отступ внутрь ячейки — на границах острова линейная
  // фильтрация не должна тянуть соседей через шов.
  const inset = 0.5 / cell;
  const du = 1 / cols, dv = 1 / rows;
  const uvCell = (part) => {
    const tx = part % cols, ty = Math.floor(part / cols);
    return [tx * du + inset, ty * dv + inset, du - inset * 2, dv - inset * 2];
  };
  return { width, height, pixels, uvCell, relief, cols, rows, cell };
}

/**
 * Переложить острова UV 0..1 каждой детали в её ячейку атласа.
 * @param uvs Float32Array (2 на вершину)
 * @param partOf Uint8Array (1 на вершину) — из combineGeometries
 */
export function remapUVsToAtlas(uvs, partOf, atlas) {
  const out = new Float32Array(uvs.length);
  for (let i = 0; i < partOf.length; i++) {
    const [u0, v0, du, dv] = atlas.uvCell(partOf[i]);
    out[i * 2] = u0 + clamp01(uvs[i * 2]) * du;
    out[i * 2 + 1] = v0 + clamp01(uvs[i * 2 + 1]) * dv;
  }
  return out;
}
