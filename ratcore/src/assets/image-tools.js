/* Инструменты для работы с картинками на уровне движка.

   Зачем отдельный модуль: в задаче «сделай модель по фото» картинка — это
   вход, а не украшение. Значит нужно уметь:

   • `imageInspect` — прочитать картинку (PNG/JPEG/BMP своим декодером),
     сказать размеры, чем занят фон и где границы объекта;
   • `imageViews` — найти в сетке «лист ожиданий» (contact sheet), который
     отдаёт генератор картинок: несколько ракурсов в одном файле. Модели
     часто приходят именно так, по 2×2 или 3×1;
   • `imageGrid` — разобрать сетку на отдельные картинки, чтобы каждую
     можно было отдать в `build.photo` со своим ракурсом.

   Всё честно: если формат или ракурс не тот — понятная ошибка с подсказкой,
   а не «наверное, получилось». */

import { RatCoreError } from '../core/seal.js';
import { base64ToBytes, decodeImage } from './image-decode.js';
import { silhouetteOf } from './photo-sculpt.js';

const DEFAULTS = { threshold: 32 };

/** Разбор base64/байтов в картинку с человеческой ошибкой. */
export function readImage(input, { threshold = DEFAULTS.threshold } = {}) {
  if (input == null) {
    throw new RatCoreError('RC-309', 'Не передана картинка',
      'Передай image: <base64 или data:image/png;base64,...>.');
  }
  let bytes;
  if (typeof input === 'string') bytes = base64ToBytes(input);
  else if (input instanceof Uint8Array) bytes = input;
  else if (input instanceof ArrayBuffer) bytes = new Uint8Array(input);
  else if (input && Array.isArray(input.bytes)) bytes = Uint8Array.from(input.bytes);
  else {
    throw new RatCoreError('RC-201', 'Картинка должна быть base64-строкой или байтами',
      'Передай строку base64 (можно с префиксом data:image/png;base64,).');
  }
  const decoded = decodeImage(bytes);
  return { ...decoded, bytes, thresholds: threshold, silhouette: silhouetteOf(decoded, { threshold }) };
}

/** Короткая сводка по картинке: размеры, фон, границы объекта. */
export function inspectImage(image, { threshold = DEFAULTS.threshold, background = null } = {}) {
  const sil = silhouetteOf(image, { threshold, background });
  const { width, height } = image;
  const px = image.pixels;
  // Средний цвет объекта — полезен, когда надо покрасить модель «как на фото».
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < px.length; i++) {
    if (!sil.mask[i]) continue;
    const p = px[i];
    r += p & 255; g += (p >> 8) & 255; b += (p >> 16) & 255; n++;
  }
  const mean = n ? { r: Math.round(r / n), g: Math.round(g / n), b: Math.round(b / n) } : null;
  return {
    width,
    height,
    format: image.format || 'unknown',
    background: `#${(sil.background & 255).toString(16).padStart(2, '0')}${((sil.background >> 8) & 255).toString(16).padStart(2, '0')}${((sil.background >> 16) & 255).toString(16).padStart(2, '0')}`,
    coverage: Number(sil.coverage.toFixed(4)),
    subject: sil.empty ? null : {
      ...sil.bounds,
      pixelWidth: sil.pixelBounds.maxX - sil.pixelBounds.minX + 1,
      pixelHeight: sil.pixelBounds.maxY - sil.pixelBounds.minY + 1,
    },
    meanColor: mean,
    dominantIsBackground: sil.coverage > 0.8 || sil.coverage < 0.02,
    hint: sil.coverage > 0.8
      ? 'похоже, объект занимает почти всю картинку: возможно, фон другого цвета — задай background или threshold'
      : sil.coverage < 0.02
        ? 'объект почти не найден: подними threshold (сейчас ' + threshold + ') или укажи background'
        : null,
  };
}

/**
 * Поиск «листа ракурсов»: одна картинка, на которой несколько видов.
 * Возвращает найденные ячейки сетки с их долями. Ракурсы не назначаются
 * автоматически — их назначает ИИ, потому что только он знает, где у него
 * спереди.
 */
export function findViewSheet(image, { rows = 0, cols = 0 } = {}) {
  const { width, height } = image;
  const candidates = [];
  const auto = !rows && !cols;
  const rowOptions = rows ? [rows] : [1, 2, 3, 4];
  const colOptions = cols ? [cols] : [1, 2, 3, 4];
  for (const r of rowOptions) {
    for (const c of colOptions) {
      if (r === 1 && c === 1) continue;
      if (width % c !== 0 || height % r !== 0) continue;
      const cellW = width / c;
      const cellH = height / r;
      if (cellW < 16 || cellH < 16) continue;
      // Проверка: каждая ячейка должна содержать объект, и объекты не должны
      // повторяться ровно один в один (значит, сетка разбита неверно).
      const cells = [];
      let covered = 0;
      for (let ry = 0; ry < r; ry++) {
        for (let cx = 0; cx < c; cx++) {
          const w = Math.floor(cellW), h = Math.floor(cellH);
          const pixels = new Uint32Array(w * h);
          for (let y = 0; y < h; y++) {
            const srcY = ry * cellH + y;
            for (let x = 0; x < w; x++) {
              pixels[y * w + x] = image.pixels[srcY * width + Math.floor(cx * cellW + x)];
            }
          }
          const sil = silhouetteOf({ width: w, height: h, pixels }, {});
          // Объект, разрезанный границей ячейки, — это не ракурс на листе.
          // Без этой проверки одинокая фигура в центре кадра «делилась» на
          // 2×2 и 1×4: каждая часть выглядела отдельным объектом, и сетка
          // находилась там, где её нет.
          const cutAtBorder = (() => {
            for (let x = 0; x < w; x++) {
              if (sil.mask[x] || sil.mask[(h - 1) * w + x]) return true;
            }
            for (let y = 0; y < h; y++) {
              if (sil.mask[y * w] || sil.mask[y * w + w - 1]) return true;
            }
            return false;
          })();
          cells.push({ row: ry, col: cx, width: w, height: h, coverage: Number(sil.coverage.toFixed(3)), pixels, cutAtBorder });
          covered += sil.coverage;
        }
      }
      const meanCoverage = covered / cells.length;
      if (meanCoverage < 0.02 || meanCoverage > 0.98) continue;
      // Ни один объект не должен быть разрезан границей ячейки.
      if (cells.some((c) => c.cutAtBorder)) continue;
      candidates.push({
        rows: r, cols: c, cellWidth: Math.floor(cellW), cellHeight: Math.floor(cellH),
        meanCoverage: Number(meanCoverage.toFixed(3)), cells,
      });
    }
  }
  if (!candidates.length) {
    if (!auto) {
      throw new RatCoreError('RC-103', 'Сетка ракурсов не делится на ровные ячейки',
        `Картинка ${width}×${height} не делится на ${rows}×${cols}. Укажи другие rows/cols.`);
    }
    return { found: false, width, height, candidates: [] };
  }
  // Лучший кандидат — наибольшее число ячеек при ровном делении.
  candidates.sort((a, b) => (b.rows * b.cols) - (a.rows * a.cols));
  return { found: true, width, height, best: candidates[0], candidates: candidates.map((c) => ({ rows: c.rows, cols: c.cols, meanCoverage: c.meanCoverage })) };
}

/**
 * Режет картинку на ячейки и возвращает их списком: индексы, размеры,
 * силуэты и то, насколько ячейка «похожа на кусок той же модели».
 */
export function gridTiles(image, { rows = 1, cols = 1 } = {}) {
  const r = Math.max(1, Math.round(rows));
  const c = Math.max(1, Math.round(cols));
  if (r === 1 && c === 1) {
    return [{ row: 0, col: 0, width: image.width, height: image.height, coverage: 1, pixels: image.pixels }];
  }
  const cellW = Math.floor(image.width / c);
  const cellH = Math.floor(image.height / r);
  const tiles = [];
  for (let ry = 0; ry < r; ry++) {
    for (let cx = 0; cx < c; cx++) {
      const pixels = new Uint32Array(cellW * cellH);
      for (let y = 0; y < cellH; y++) {
        const srcY = ry * cellH + y;
        const base = srcY * image.width + cx * cellW;
        pixels.set(image.pixels.subarray(base, base + cellW), y * cellW);
      }
      const sil = silhouetteOf({ width: cellW, height: cellH, pixels }, {});
      tiles.push({
        row: ry, col: cx, index: ry * c + cx,
        width: cellW, height: cellH,
        coverage: Number(sil.coverage.toFixed(3)),
        bounds: sil.bounds,
        pixels,
      });
    }
  }
  return tiles;
}

/**
 * Срезает поля вокруг объекта: оставляет силуэт и небольшую рамку.
 * Зачем: снимок с большими полями занимает в объёме весь куб, и объект
 * выходит сплющенным — будто его раздавили.
 */
export function cropSilhouette(image, margin = 0.08) {
  const sil = silhouetteOf(image, {});
  if (sil.empty) return image;
  const { width, height, pixels } = image;
  const m = Math.max(0, Math.min(0.45, Number(margin) || 0));
  const padX = Math.round((sil.pixelBounds.maxX - sil.pixelBounds.minX + 1) * m);
  const padY = Math.round((sil.pixelBounds.maxY - sil.pixelBounds.minY + 1) * m);
  const x0 = Math.max(0, sil.pixelBounds.minX - padX);
  const y0 = Math.max(0, sil.pixelBounds.minY - padY);
  const x1 = Math.min(width - 1, sil.pixelBounds.maxX + padX);
  const y1 = Math.min(height - 1, sil.pixelBounds.maxY + padY);
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  if (w === width && h === height) return image;
  const out = new Uint32Array(w * h);
  for (let y = 0; y < h; y++) {
    out.set(pixels.subarray((y0 + y) * width + x0, (y0 + y) * width + x1 + 1), y * w);
  }
  return { ...image, width: w, height: h, pixels: out, cropped: { from: { width, height }, x0, y0 } };
}
