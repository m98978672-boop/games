/* Язык дизайна: из чего складывается «похоже по духу» и «другое по факту».

   Задача. Пользователь просит: «сделай мир как GTA III, но по-другому».
   Здесь два разных требования, и их легко перепутать:

     1. ПОХОЖЕ ПО ДУХУ — то же семейство: плотный город, тёплый закатный свет,
        грязные тёплые стены, низкая камера, силуэты читаются.
     2. ДРУГОЕ ПО ФАКТУ — ни одна деталь не является копией: другая палитра,
        другие пропорции, другой ритм.

   Своими руками это не удержать: «сделай похоже, но по-другому» человек
   понимает на глаз, а сеть — нет. Она либо повторяет (копия), либо уходит в
   сторону (уже не тот жанр). Поэтому оба требования переводятся в ЧИСЛА:
   у каждого жанра есть диапазоны, и работу можно проверить по ним.

   Что такое «жанр» здесь. Не название игры и не торговая марка, а описание
   словами: плотность застройки, высота, температура света, характер
   поверхностей, темп, камера. Палитра и композиция задаются ДИАПАЗОНАМИ, а не
   значениями: диапазон нельзя скопировать, из него получается своё.

   Модуль чистый: данные и функции над числами. */

import { RatCoreError } from '../core/seal.js';
import { subjectGuide } from './proportions.js';

/* ─────────────────────────── Жанры ───────────────────────────
   Числа — из того, как эти миры устроены, а не из чужих ассетов:
   «плотный американский город на закате» — это плотность 0.45–0.75,
   высота 0.2–0.55 от ширины квартала, свет 2600–3400 K и т.д. */

export const GENRES = Object.freeze([
  {
    id: 'urban-dusk',
    title: 'плотный город на закате',
    keys: ['гта', 'gta', 'город', 'улиц', 'криминал', 'downtown', 'city', 'urban', 'неонуар'],
    note: 'плотные кварталы вплотную к улице, машины, тёплый низкий свет, грязные стены и асфальт. Мир, в котором живут, а не который показывают.',
    // Что видно сразу: плотность и высота застройки, ширина улиц.
    world: {
      blockDensity: [0.45, 0.75],
      heightToBlock: [0.15, 0.55],
      streetShare: [0.15, 0.3],
      propsPerBlock: [3, 12],
    },
    // Свет: температура, контраст, куда падают тени.
    light: {
      kelvin: [2600, 3600],
      contrast: [0.5, 0.8],
      shadowSoftness: [0.15, 0.45],
    },
    // Поверхности: палитра в HSL, зерно, царапины.
    surface: {
      hue: [15, 45],
      saturation: [0.12, 0.42],
      lightness: [0.18, 0.45],
      grain: [0.15, 0.45],
      wear: [0.2, 0.6],
    },
    // Камера и движение.
    camera: {
      heightToEye: [0.05, 0.25],
      fov: [55, 75],
      speed: [0.4, 0.9],
    },
    mustSee: ['street', 'cars', 'buildings close to road'],
  },
  {
    id: 'bright-platformer',
    title: 'яркий платформер',
    keys: ['платформер', 'прыг', 'марио', 'platformer', 'уровни', 'яркий'],
    note: 'чистые цвета, крупные формы, читаемый силуэт с первого кадра. Игрок понимает, куда прыгать, без текста.',
    world: { blockDensity: [0.1, 0.35], heightToBlock: [0.3, 1.2], streetShare: [0, 0.1], propsPerBlock: [1, 5] },
    light: { kelvin: [5000, 7000], contrast: [0.3, 0.55], shadowSoftness: [0.5, 0.9] },
    surface: { hue: [0, 360], saturation: [0.55, 0.95], lightness: [0.45, 0.7], grain: [0, 0.12], wear: [0, 0.15] },
    camera: { heightToEye: [0.1, 0.35], fov: [40, 60], speed: [0.6, 1] },
    mustSee: ['platforms', 'readable_jump', 'goal'],
  },
  {
    id: 'dark-fantasy',
    title: 'тёмное фэнтези',
    keys: ['фэнтези', 'fantasy', 'средневек', 'замок', 'меч', 'тёмн', 'магия', 'souls'],
    note: 'низкий свет, тяжёлый камень и дерево, туман в низинах. Мир давит, а не приглашает.',
    world: { blockDensity: [0.2, 0.5], heightToBlock: [0.6, 2.0], streetShare: [0.05, 0.2], propsPerBlock: [2, 8] },
    light: { kelvin: [1800, 2800], contrast: [0.65, 0.9], shadowSoftness: [0.1, 0.35] },
    surface: { hue: [200, 280], saturation: [0.05, 0.3], lightness: [0.1, 0.3], grain: [0.3, 0.7], wear: [0.35, 0.8] },
    camera: { heightToEye: [0.08, 0.3], fov: [45, 65], speed: [0.25, 0.6] },
    mustSee: ['stone', 'fog', 'verticality'],
  },
  {
    id: 'space-station',
    title: 'космическая станция',
    keys: ['космос', 'space', 'станц', 'корабл', 'sci-fi', 'футуризм', 'неон'],
    note: 'чистые панели, холодный свет, много металла и тонких линий. Пустота вокруг, порядок внутри.',
    world: { blockDensity: [0.15, 0.45], heightToBlock: [0.2, 0.8], streetShare: [0.05, 0.2], propsPerBlock: [2, 10] },
    light: { kelvin: [6500, 9000], contrast: [0.45, 0.75], shadowSoftness: [0.2, 0.6] },
    surface: { hue: [180, 230], saturation: [0.1, 0.4], lightness: [0.35, 0.65], grain: [0.02, 0.2], wear: [0.05, 0.3] },
    camera: { heightToEye: [0.1, 0.4], fov: [50, 80], speed: [0.3, 0.7] },
    mustSee: ['panels', 'cold_light', 'depth'],
  },
  {
    id: 'sunny-village',
    title: 'солнечная деревня',
    keys: ['деревн', 'village', 'спокойн', 'уютн', 'природ', 'ферм', 'лето'],
    note: 'низкие дома, крыши под углом, зелень и вода. Мир, в который хочется вернуться.',
    world: { blockDensity: [0.1, 0.3], heightToBlock: [0.3, 0.8], streetShare: [0.1, 0.25], propsPerBlock: [1, 6] },
    light: { kelvin: [4500, 6000], contrast: [0.35, 0.6], shadowSoftness: [0.4, 0.8] },
    surface: { hue: [40, 140], saturation: [0.25, 0.6], lightness: [0.35, 0.6], grain: [0.1, 0.35], wear: [0.1, 0.4] },
    camera: { heightToEye: [0.06, 0.25], fov: [50, 70], speed: [0.3, 0.7] },
    mustSee: ['roofs', 'greenery', 'level_horizon'],
  },
]);

/* ─────────────────────── Как читать числа ─────────────────────── */

export function guessGenre(text) {
  const s = String(text || '').toLowerCase();
  if (!s.trim()) return null;
  let best = null;
  for (const g of GENRES) {
    let score = 0;
    for (const k of g.keys) if (s.includes(k)) score += k.length >= 4 ? 2 : 1;
    if (score > 0 && (!best || score > best.score)) best = { id: g.id, score };
  }
  return best ? best.id : null;
}

export function genreGuide(id) {
  return GENRES.find((g) => g.id === id) || null;
}

/* Доля попадания в диапазон: 1 внутри, 0 за пределами. Непрерывно — чтобы
   «почти попал» отличалось от «мимо». */
/* Доля поверхности, чей тон попадает в коридор. Края плавные (±15°), чтобы
   «стена чуть теплее коридора» не считалась промахом. Коридор через 0°
   (например 300–360 и 0–60) склеивается. */
function hueFit(buckets, [min, max]) {
  if (!Array.isArray(buckets) || !buckets.length) return null;
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const center = i * 30 + 15;
    const lo = Math.max(0, min - 15);
    const hi = Math.min(360, max + 15);
    let inside;
    if (lo <= hi) inside = center >= lo && center <= hi;
    else inside = center >= lo || center <= hi;
    if (inside) sum += buckets[i];
  }
  return Math.max(0, Math.min(1, sum * 1.25));
}

function rangeFit(value, [min, max]) {
  if (!Number.isFinite(value)) return null;
  const span = Math.max(1e-9, max - min);
  if (value >= min && value <= max) return 1;
  const dist = value < min ? min - value : value - max;
  // Запас в половину диапазона — уже ноль, не «почти».
  return Math.max(0, 1 - dist / (span * 0.75));
}

const clamp01 = (v) => Math.max(0, Math.min(1, v));

/* ─────────────────── Измерение поверхностей ───────────────────
   Вход — пиксели текстуры (Uint32 ABGR, как в RasterSurface) или палитра
   цветов. Выход — те же величины, что в жанре: тон, насыщенность, светлота,
   зерно, износ. Никаких чужих картинок: мерим только то, что модель создала
   сама. */

function toHsl(r, g, b) {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const d = max - min;
  if (d < 1e-9) return { h: 0, s: 0, l };
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
  else if (max === gn) h = ((bn - rn) / d + 2) * 60;
  else h = ((rn - gn) / d + 4) * 60;
  return { h, s, l };
}

/** Сводка по пикселям: средний тон, насыщенность, светлота, зерно, износ. */
export function measureSurface(pixels, width, height) {
  const n = Math.min(pixels.length, width * height);
  if (!n) throw new RatCoreError('RC-201', 'Пустая текстура: нечего мерить', 'Передай pixels из vault.readSealedTexture(handle).pixels.');
  let sh = 0, ss = 0, sl = 0, count = 0;
  let minL = 1, maxL = 0;
  const hues = [];
  for (let i = 0; i < n; i++) {
    const p = pixels[i];
    const r = p & 0xff, g = (p >>> 8) & 0xff, b = (p >>> 16) & 0xff;
    const { h, s, l } = toHsl(r, g, b);
    sh += h; ss += s; sl += l;
    if (l < minL) minL = l;
    if (l > maxL) maxL = l;
    hues.push(h);
    count++;
  }
  // Средний тон по кругу: 350 и 10 — это 0, а не 180.
  let sx = 0, sy = 0;
  for (const h of hues) {
    const rad = (h * Math.PI) / 180;
    sx += Math.cos(rad); sy += Math.sin(rad);
  }
  const meanHue = count ? ((Math.atan2(sy / count, sx / count) * 180) / Math.PI + 360) % 360 : 0;

  // Зерно: средний модуль разницы соседних пикселей, нормированный.
  let diff = 0, pairs = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 1; x < width; x++) {
      const a = pixels[y * width + x - 1];
      const b2 = pixels[y * width + x];
      const dl = Math.abs((a & 0xff) - (b2 & 0xff)) + Math.abs(((a >>> 8) & 0xff) - ((b2 >>> 8) & 0xff)) + Math.abs(((a >>> 16) & 0xff) - ((b2 >>> 16) & 0xff));
      diff += dl / 765;
      pairs++;
    }
  }
  const grain = pairs ? clamp01(diff / pairs * 3.2) : 0;
  // Износ: доля пикселей заметно темнее среднего — потёртости и грязь.
  const meanL = count ? sl / count : 0;
  let worn = 0;
  for (let i = 0; i < n; i++) {
    const p = pixels[i];
    const { l } = toHsl(p & 0xff, (p >>> 8) & 0xff, (p >>> 16) & 0xff);
    if (l < meanL - 0.12) worn++;
  }
  // Доли тона по секторам (12 × 30°). Нужны потому, что средний тон у смеси
  // тёплого и холодного бессмысленен: 29° и 209° в среднем дают 119° —
  // зелёный, которого в модели нет. «Какая доля поверхности тёплая» — вопрос,
  // на который гистограмма отвечает честно.
  const hueBuckets = new Array(12).fill(0);
  for (const h of hues) hueBuckets[Math.floor(h / 30) % 12] += 1;
  for (let i = 0; i < 12; i++) hueBuckets[i] = count ? Number((hueBuckets[i] / count).toFixed(4)) : 0;

  return {
    hue: Number(meanHue.toFixed(1)),
    hueBuckets,
    saturation: Number((count ? ss / count : 0).toFixed(3)),
    lightness: Number(meanL.toFixed(3)),
    grain: Number(grain.toFixed(3)),
    wear: Number((count ? worn / count : 0).toFixed(3)),
    contrast: Number((maxL - minL).toFixed(3)),
    pixels: n,
  };
}

/** Сводка по списку цветов (#rrggbb или [r,g,b]) — палитра, а не картинка. */
export function measurePalette(colors) {
  const list = (colors || []).map((c) => {
    if (Array.isArray(c)) return c;
    const s = String(c).replace('#', '');
    const n = parseInt(s.length === 3 ? s.split('').map((x) => x + x).join('') : s.slice(0, 6), 16);
    return Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [128, 128, 128];
  });
  if (!list.length) throw new RatCoreError('RC-309', 'Пустая палитра', 'Передай colors: ["#8a6a4a", "#c9a227", ...].');
  const w = list.length;
  const px = new Uint32Array(w * 1);
  list.forEach(([r, g, b], i) => {
    px[i] = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
  });
  const m = measureSurface(px, Math.max(1, w), 1);
  // Для палитры «зерно» — это разброс, а не соседние пиксели: считаем по светлоте.
  const ls = list.map(([r, g, b]) => toHsl(r, g, b).l);
  const mean = ls.reduce((a, b) => a + b, 0) / ls.length;
  const spread = Math.sqrt(ls.reduce((a, b) => a + (b - mean) ** 2, 0) / ls.length);
  return { ...m, grain: Number(clamp01(spread * 2.5).toFixed(3)), colors: list.length };
}

export function describeSurface(surface) {
  if (!surface) return null;
  const hint = (key, pairs) => {
    for (const [range, text] of pairs) {
      if (surface[key] >= range[0] && surface[key] <= range[1]) return text;
    }
    return 'необычно';
  };
  return {
    tone: hint('lightness', [[0, 0.2], [0.2, 0.4], [0.4, 0.6], [0.6, 0.8], [0.8, 1]]),
    warmth: hint('hue', [[0, 40], [40, 90], [90, 160], [160, 240], [240, 300], [300, 360]]),
    punch: hint('saturation', [[0, 0.12], [0.12, 0.3], [0.3, 0.55], [0.55, 0.8], [0.8, 1]]),
    words: `${hint('lightness', [[0, 0.2], [0.2, 0.4], [0.4, 0.6], [0.6, 0.8], [0.8, 1]])}, ${hint('saturation', [[0, 0.12], [0.12, 0.3], [0.3, 0.55], [0.55, 0.8], [0.8, 1]])}, зерно ${(surface.grain * 100) | 0}%, износ ${(surface.wear * 100) | 0}%`,
  };
}

/* ───────────────────────── Сходство ─────────────────────────
   Два числа, и они НЕ складываются в одно:
   · likeness  — насколько это тот же жанр (0..1);
   · identity  — насколько это своё, а не повтор (0..1).
   Хороший аналог: likeness высокий, identity высокий. */

const GROUP_WEIGHT = { world: 1, light: 0.8, surface: 1, camera: 0.6 };

export function scoreGenre(genreId, measure = {}) {
  const g = genreGuide(genreId);
  if (!g) return null;
  const groups = {};
  let sum = 0, weightSum = 0;
  for (const group of Object.keys(GROUP_WEIGHT)) {
    const spec = g[group];
    if (!spec) continue;
    const got = measure[group] || {};
    let partSum = 0, partCount = 0;
    const fields = {};
    for (const [field, range] of Object.entries(spec)) {
      // Тон: если есть гистограмма — считаем долю поверхности в коридоре.
      const fit = (field === 'hue' && got.hueBuckets)
        ? hueFit(got.hueBuckets, range)
        : rangeFit(Number(got[field]), range);
      if (fit === null) { fields[field] = { value: null, fit: null, range }; continue; }
      fields[field] = { value: Number(got[field]), fit: Number(fit.toFixed(3)), range };
      partSum += fit; partCount++;
    }
    if (!partCount) { groups[group] = { fit: null, fields }; continue; }
    const fit = partSum / partCount;
    groups[group] = { fit: Number(fit.toFixed(3)), fields };
    sum += fit * GROUP_WEIGHT[group];
    weightSum += GROUP_WEIGHT[group];
  }
  const likeness = weightSum ? sum / weightSum : 0;
  return {
    genre: genreId,
    title: g.title,
    likeness: Number(likeness.toFixed(3)),
    groups,
  };
}

/**
 * Своя ли это работа: сравниваем палитру и пропорции с эталонными диапазонами
 * жанра. Внутри диапазона — это стиль. РОВНО в середине всех диапазонов и с
 * совпадающими пропорциями — подозрительно похоже на образец.
 * identity низкая, когда все детали «в яблочко»: живой мир так не выглядит.
 */
export function scoreIdentity(genreId, measure = {}) {
  const g = genreGuide(genreId);
  if (!g) return null;
  const notes = [];
  let spread = 0, counted = 0;
  for (const group of ['surface', 'world', 'light']) {
    const spec = g[group] || {};
    const got = measure[group] || {};
    for (const [field, [min, max]] of Object.entries(spec)) {
      const v = Number(got[field]);
      if (!Number.isFinite(v)) continue;
      const mid = (min + max) / 2;
      const half = Math.max(1e-9, (max - min) / 2);
      // 0 — точно в середине коридора (повтор образца), 1 — на краю.
      spread += Math.min(1, Math.abs(v - mid) / half);
      counted++;
    }
  }
  const deviation = counted ? spread / counted : 0;
  // Палитра: сколько разных тонов. Один-два цвета — это копия образца.
  //
  // Это влияние, а НЕ оценка: раньше «своё лицо» считалось только по
  // отклонению от середины коридоров, и бедная палитра из двух тонов при
  // отклонённой середине проходила как «своё». Теперь за бедность палитры
  // оценка снижается, но не обнуляется — это честнее.
  // Важно: «мало оттенков» и «мало цветов» — разные вещи. Тёплая грязная
  // палитра жанра из четырёх близких тонов — это ОДИН оттенок по корзинам,
  // но решение осознанное. Поэтому штраф только когда цветов действительно
  // мало (два-три): там своего решения нет, там взят образец.
  const hues = Number(measure.surface && measure.surface.distinctHues);
  const colors = Number(measure.surface && measure.surface.colors);
  let palettePenalty = 0;
  if (Number.isFinite(hues)) {
    const poor = colors < 4 ? hues < 3 : hues < 2;
    if (poor) {
      palettePenalty = 0.2;
      notes.push(`в палитре ${hues} тона на ${Number.isFinite(colors) ? colors : '?'} цвета — мало своих решений`);
    } else if (hues >= 4) {
      palettePenalty = -0.15; // свой набор цветов — в плюс
      notes.push(`в палитре ${hues} тонов — своя палитра`);
    }
  }
  return {
    genre: genreId,
    identity: Number(clamp01(deviation - palettePenalty).toFixed(3)),
    deviation: Number(deviation.toFixed(3)),
    palettePenalty,
    notes,
  };
}

// ─────────────── Аналог ПРЕДМЕТА (а не жанра игры) ───────────────
//
// Дыра, найденная прогоном: «сделай аналог стула» — это тип `analog`, финал
// требует двух замеров `style.check`, а жанров в движке пять, и стула среди них
// нет. Задача была нерешаема: инструмент отказывал, и работа не могла закрыться
// никогда. Здесь мерится вторая порода аналога — от ОБРАЗЦА, по числам самого
// предмета: коридоры из `proportions` дают «как у канона», отклонение от них —
// «своё». Это не поблажка: канон задан числами, и своё лицо тоже считается
// числом, а не словами.

const REF_FIELDS = Object.freeze({
  w: 'ширина', h: 'высота', d: 'глубина',
});

function ratioIn(value, range) {
  const [min, max] = range;
  if (!Number.isFinite(value) || !Number.isFinite(min) || !Number.isFinite(max) || max <= min) return 0;
  if (value < min) return clamp01(1 - (min - value) / Math.max(min, 1e-6));
  if (value > max) return clamp01(1 - (value - max) / Math.max(max, 1e-6));
  return 1;
}

/**
 * Аналог предмета: насколько форма держится канона и насколько далеко ушла.
 * likeness НЕ стремится к 1: у аналогаDeviation есть коридор. Копия (ровно
 * канон) — это likeness 1 и identity 0, и она не принимается.
 */
export function subjectRefVerdict({ subject, size = {}, deviation = {}, palette = null } = {}) {
  const guide = subjectGuide(subject);
  if (!guide) return null;
  const own = guide.size || {};
  const likenessParts = [];
  const identityParts = [];
  const notes = [];
  for (const [field, title] of Object.entries(REF_FIELDS)) {
    const got = Number(size[field]);
    const base = Number(own[field]);
    if (!Number.isFinite(got) || got <= 0 || !Number.isFinite(base) || base <= 0) continue;
    const ratio = got / base;
    const [lo, hi] = deviation[field] || [0.85, 1.18];
    // Попадание в канон с точностью ±15% — «похоже»; сильнее — уже не тот предмет.
    const fit = ratioIn(ratio, [0.85, Math.max(1.18, hi)]);
    likenessParts.push({ field, title, ratio: Number(ratio.toFixed(3)), fit: Number(fit.toFixed(3)), range: [lo, hi] });
    // Своё: чем дальше от канона, тем больше. Ноль — копия образца.
    // Сдвиг в 25% от канона — это уже полноценное своё решение: так предмет
    // узнаётся, но не повторяет образец. Меряем по САМОМУ крупному сдвигу
    // (ниже), а не по среднему: одно сильное решение и есть лицо работы.
    const dist = Math.abs(ratio - 1);
    const span = Math.max(0.25, Math.max(1 - lo, hi - 1));
    identityParts.push(Math.min(1, dist / span));
    if (ratio < lo) notes.push(`${title} ${Math.round((ratio - 1) * 100)}% от канона — ниже названного коридора`);
    if (ratio > hi) notes.push(`${title} +${Math.round((ratio - 1) * 100)}% от канона — выше названного коридора`);
  }
  if (!likenessParts.length) {
    return {
      subject, title: guide.title, mismatch: true, measured: false,
      verdict: `нечего мерить: ни одного размера в метрах (${Object.keys(guide.size).join(', ')})`,
      likeness: 0, identity: 0, likenessOk: false, identityOk: false,
      fixes: [`передай size: { w, h, d } в метрах — канон «${guide.title}» ${guide.size.w}×${guide.size.h}×${guide.size.d}`],
    };
  }
  // Сходство — это «слабое звено», а не среднее: шкаф 0.45×2.0×0.45 даёт по
  // ширине и глубине 1.0, и арифметическое среднее (0.67) объявляло шкаф
  // каноном стула. Гармоническое среднее тянется к худшему полю: 0.03.
  // Так «похоже на стул» значит «похоже по ВСЕМ габаритам», а не «в среднем».
  const harmonic = likenessParts.reduce((a, b) => a + 1 / Math.max(1e-6, b.fit), 0);
  const likeness = likenessParts.length / Math.max(1e-6, harmonic);
  // Своё лицо: самый крупный сдвиг от канона + своя палитра, если её дали.
  let identity = Math.max(...identityParts);
  const pal = palette && palette.colors ? palette.colors : null;
  const palNotes = [];
  if (pal) {
    const hues = pal.distinctHues;
    if (hues >= 3) {
      identity = Math.min(1, identity + 0.1);
      palNotes.push(`своя палитра: ${hues} тона`);
    }
  }
  const likenessOk = likeness >= VERDICT.LIKENESS_OK;
  const identityOk = identity >= VERDICT.IDENTITY_OK;
  const ok = likenessOk && identityOk;
  const pct = (x) => Math.round(x * 100);
  let verdict;
  if (ok) verdict = `аналог «${guide.title}»: канон узнаётся (${pct(likeness)}%), своё лицо ${pct(identity)}%`;
  else if (likenessOk && !identityOk) verdict = `копия канона «${guide.title}»: ${pct(likeness)}% сходства и ${pct(identity)}% своего — это не аналог, а повтор`;
  else if (!likenessOk && identityOk) verdict = `это уже не «${guide.title}»: канон ${pct(likeness)}% — форма ушла слишком далеко`;
  else verdict = `ни то, ни другое: и на «${guide.title}» не похоже (${pct(likeness)}%), и своего мало (${pct(identity)}%)`;
  const fixes = [];
  for (const f of likenessParts) {
    if (f.fit >= 0.8) continue;
    fixes.push(`${f.title} ${f.ratio} от канона: для «${guide.title}» держись 0.85–1.18, а своё бери в ДРУГОМ (детали, палитра, ритм)`);
  }
  if (likenessOk && !identityOk) fixes.push('сдвинь крупное решение на 10–25% от канона (высоту, глубину, палитру) — этого хватит, чтобы форма осталась узнаваемой');
  return {
    subject, title: guide.title, measured: true,
    likeness: Number(likeness.toFixed(3)),
    identity: Number(identity.toFixed(3)),
    likenessOk, identityOk,
    verdict,
    byField: likenessParts,
    notes: [...notes, ...palNotes],
    fixes,
    scope: 'subject',
    honest: 'Сверка идёт по числам предмета, а не по картинке: «похоже на стул» подтверждено габаритом и каноном, «своё» — отклонением от него.',
  };
}

/** Сколько разных тонов в наборе цветов (шаг 30°). */
export function distinctHues(colors) {
  const set = new Set();
  for (const c of colors || []) {
    const s = String(c).replace('#', '');
    const n = parseInt(s.length === 3 ? s.split('').map((x) => x + x).join('') : s.slice(0, 6), 16);
    if (!Number.isFinite(n)) continue;
    const { h, s: sat } = toHsl((n >> 16) & 255, (n >> 8) & 255, n & 255);
    if (sat < 0.05) continue;
    set.add(Math.floor(h / 30));
  }
  return set.size;
}

export const VERDICT = Object.freeze({
  LIKENESS_OK: 0.62,
  IDENTITY_OK: 0.4,
});

/**
 * Главный ответ на «как там, но по-другому».
 * Возвращает вердикт и, если что-то не так, — что именно менять.
 */
export function analogyVerdict({ genre, measure, title = null }) {
  const g = genreGuide(genre);
  if (!g) return null;
  const scored = scoreGenre(genre, measure);
  const ident = scoreIdentity(genre, {
    ...measure,
    surface: {
      ...(measure.surface || {}),
      distinctHues: (measure.colors && measure.colors.length)
        ? distinctHues(measure.colors)
        : measure.surface && measure.surface.distinctHues,
      // Число цветов нужно вместе с оттенками: 4 близких тона — своё решение,
      // 2 тона — взятый образец.
      colors: (measure.colors && measure.colors.length)
        ? measure.colors.length
        : measure.surface && measure.surface.colors,
    },
  });
  const problems = [];
  const fixes = [];
  for (const [group, data] of Object.entries(scored.groups)) {
    if (data.fit === null) {
      problems.push(`${group}: не измерено`);
      continue;
    }
    if (data.fit < VERDICT.LIKENESS_OK) {
      const off = Object.entries(data.fields)
        .filter(([, f]) => f.fit !== null && f.fit < 0.6)
        .sort((a, b) => (a[1].fit - b[1].fit));
      for (const [field, f] of off.slice(0, 2)) {
        const [min, max] = f.range;
        fixes.push(`${group}.${field}: сейчас ${typeof f.value === 'number' ? f.value.toFixed(2) : '—'}, а для «${g.title}» нужно ${min}–${max}`);
      }
    }
  }
  if (ident && ident.identity < VERDICT.IDENTITY_OK) {
    problems.push('слишком похоже на образец: все решения ровно в середине коридоров');
    fixes.push('сдвинь палитру и пропорции к краю коридора: возьми свой сдвиг тона (±15–30°), свою высоту застройки, свой ритм. Аналог узнаётся по духу, а не по совпадению');
  }
  const likeness = scored.likeness;
  const likenessOk = likeness >= VERDICT.LIKENESS_OK;
  const identityOk = !ident || ident.identity >= VERDICT.IDENTITY_OK;
  const ok = likenessOk && identityOk;
  let verdict;
  if (ok) verdict = `аналог: тот жанр («${g.title}») и своё лицо (сходство ${(likeness * 100) | 0}%, своё ${(ident.identity * 100) | 0}%)`;
  else if (!likenessOk && identityOk) verdict = `не тот жанр: до «${g.title}» не дотягивает (сходство ${(likeness * 100) | 0}%)`;
  else if (likenessOk && !identityOk) verdict = `копия, а не аналог: по жанру всё верно, но своих решений нет (своё ${(ident.identity * 100) | 0}%)`;
  else verdict = `ни то, ни другое: и на «${g.title}» не похоже, и своего мало`;
  return {
    genre,
    title: title || g.title,
    ok,
    likeness: scored.likeness,
    identity: ident ? ident.identity : null,
    likenessOk,
    identityOk,
    verdict,
    problems,
    fixes,
    groups: scored.groups,
    note: g.note,
  };
}
