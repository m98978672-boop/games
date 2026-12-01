/* ============================================================
   MESH STUDIO — ядро редактора (mesh-studio/core.js)

   Здесь нет работы с DOM и нет движка: только чистые операции над
   документом сцены. Поэтому ядро тестируется в Node без браузера.

   Что умеет:
   * хранить сцену: список моделей, каждая — меш движка + цвет + имя;
   * отменять и повторять действия (Ctrl+Z), не теряя сцену;
   * дублировать и удалять модели;
   * отдавать данные для отрисовки и экспорта.

   Геометрию создаёт движок RatCore (tools.build.*), а не этот файл:
   так модели проходят проверку меша и попадают в родной формат.
   ============================================================ */

/* Имя для новой модели: «Куб 1», «Куб 2» и так далее по порядку. */
export function nextName(scene, base) {
  const stem = String(base || 'Модель').trim() || 'Модель';
  const used = new Set(scene.map((m) => m.name));
  let n = 1;
  while (used.has(`${stem} ${n}`)) n++;
  return `${stem} ${n}`;
}

/* Сцена: неизменяемые операции. Возвращаем новый массив, чтобы отмена
   работала копией состояния, а не «магией» с мутациями. */
export function addItem(scene, item) {
  return [...scene, item];
}

export function removeItem(scene, id) {
  return scene.filter((m) => m.id !== id);
}

export function replaceItem(scene, id, patch) {
  return scene.map((m) => (m.id === id ? { ...m, ...patch } : m));
}

/* Дубликат получает новое имя и новый id, но ту же геометрию: меш движка
   неизменяемый, поэтому копия ссылается на тот же проверенный меш. */
export function duplicateItem(scene, id, makeId) {
  const src = scene.find((m) => m.id === id);
  if (!src) return { scene, copy: null };
  const copy = {
    ...src,
    id: makeId(),
    name: nextName(scene, src.base || src.name.replace(/\s+\d+$/, '')),
  };
  return { scene: addItem(scene, copy), copy };
}

/* ---------- история: отмена и повтор ---------- */

export function createHistory(limit = 60) {
  const past = [];
  const future = [];
  let current = [];

  return {
    get state() { return current; },
    init(scene) { current = scene; past.length = 0; future.length = 0; },

    /* Записать новое состояние. История хранит копии массивов: сами модели
       не мутируются, поэтому копия массива — уже полная копия сцены. */
    push(scene) {
      past.push(current);
      if (past.length > limit) past.shift();
      future.length = 0;
      current = scene;
      return current;
    },

    undo() {
      if (!past.length) return null;
      future.push(current);
      current = past.pop();
      return current;
    },

    redo() {
      if (!future.length) return null;
      past.push(current);
      current = future.pop();
      return current;
    },

    get canUndo() { return past.length > 0; },
    get canRedo() { return future.length > 0; },
    get depth() { return past.length; },
    get futureDepth() { return future.length; },
  };
}

/* ---------- статистика сцены ---------- */

export function sceneStats(scene) {
  let tris = 0;
  let meshes = 0;
  for (const m of scene) {
    if (Number.isFinite(m.triCount)) {
      tris += m.triCount;
      meshes++;
    }
  }
  return { meshes, tris, items: scene.length };
}

/* ---------- качество мешей сцены ---------- */

/* Сводка дефектов по сцене для бейджа чёткости. Цифры приходят из движка
   (item.quality), поэтому редактор не придумывает свою метрику. Модели без
   метрики считаются «неизмеренными» и не портят счёт. */
export function sceneQuality(scene) {
  const zero = {
    defects: 0, open: 0, nonManifold: 0, degen: 0, uvZero: 0, uvFlip: 0,
    normalMismatch: 0, tJunctions: 0, clean: 0, measured: 0, total: scene.length,
  };
  return scene.reduce((acc, m) => {
    const q = m && m.quality;
    if (!q) return acc;
    acc.measured += 1;
    acc.defects += q.defects || 0;
    acc.open += q.open || 0;
    acc.nonManifold += q.nonManifold || 0;
    acc.degen += q.degen || 0;
    acc.uvZero += q.uvZero || 0;
    acc.uvFlip += q.uvFlip || 0;
    acc.normalMismatch += q.normalMismatch || 0;
    acc.tJunctions += q.tJunctions || 0;
    if (q.clean) acc.clean += 1;
    return acc;
  }, zero);
}

/* ---------- зазор между моделями ---------- */

/* Мировой габарит модели: локальный габарит меша, умноженный на масштаб,
   повёрнутый на yaw и сдвинутый в позицию. Именно расчёт по ЛОКАЛЬНОМУ
   габариту давал щель: модель в масштабе 2 считалась прежней ширины, и
   «вплотную» оставляло пустоту ровно в прирост масштаба. */
export function worldBoundsOf(item) {
  const b = (item && item.bounds) || { minX: 0, minY: 0, minZ: 0, maxX: 0, maxY: 0, maxZ: 0 };
  const s = item && item.scale ? item.scale : 1;
  const yaw = (((item && item.yaw) || 0) * Math.PI) / 180;
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const [px, py, ph] = (item && item.position) || [0, 0, 0];
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const cx of [b.minX, b.maxX]) {
    for (const cy of [b.minY, b.maxY]) {
      for (const cz of [b.minZ, b.maxZ]) {
        const lx = cx * s, ly = cy * s, lz = cz * s;
        const wx = px + lx * cosY - lz * sinY;
        const wz = ph + lx * sinY + lz * cosY;
        const wy = py + ly;
        if (wx < minX) minX = wx; if (wx > maxX) maxX = wx;
        if (wy < minY) minY = wy; if (wy > maxY) maxY = wy;
        if (wz < minZ) minZ = wz; if (wz > maxZ) maxZ = wz;
      }
    }
  }
  return { minX, minY, minZ, maxX, maxY, maxZ };
}

/* Ближайшие соседи в сцене: для каждой модели — самая маленькая щель до
   любой другой. Отрицательная щель означает наложение. direction — куда
   двигать, чтобы закрыть: { axis: 'x'|'y', sign: +1|-1 }. */
export function sceneGaps(scene) {
  const bounds = scene.map((m) => ({ item: m, box: worldBoundsOf(m) }));
  const out = [];
  for (let i = 0; i < bounds.length; i++) {
    let best = null;
    for (let j = 0; j < bounds.length; j++) {
      if (i === j) continue;
      const A = bounds[i].box;
      const B = bounds[j].box;
      // Щель по каждой оси отдельно, затем минимальная: если модели
      // перекрываются по X, но далеки по Y — они не соседи.
      const gapX = Math.max(B.minX - A.maxX, A.minX - B.maxX);
      const gapY = Math.max(B.minZ - A.maxZ, A.minZ - B.maxZ);
      const gap = Math.max(gapX, gapY, 0);
      const axis = gapX <= gapY ? 'x' : 'y';
      const sign = axis === 'x'
        ? ((B.minX + B.maxX) / 2 >= (A.minX + A.maxX) / 2 ? 1 : -1)
        : ((B.minZ + B.maxZ) / 2 >= (A.minZ + A.maxZ) / 2 ? 1 : -1);
      if (!best || gap < best.gap) best = { other: bounds[j].item, gap, axis, sign, overlapX: gapX, overlapY: gapY };
    }
    out.push({ item: bounds[i].item, nearest: best });
  }
  return out;
}

/* Сводка для бейджа: наименьшая щель по сцене и сколько моделей стоят
   вплотную. «идеально» — когда все щели нулевые, то есть сборка без дыр. */
export function gapSummary(scene, tolerance = 0.02) {
  if (scene.length < 2) return { min: null, tight: 0, loose: 0, total: scene.length };
  const gaps = sceneGaps(scene);
  let min = Infinity;
  let tight = 0;
  let loose = 0;
  for (const g of gaps) {
    if (!g.nearest) continue;
    min = Math.min(min, g.nearest.gap);
    if (g.nearest.gap <= tolerance) tight++;
    else loose++;
  }
  return {
    min: Number.isFinite(min) ? min : null,
    tight,
    loose,
    total: scene.length,
  };
}

/* ---------- габариты для кадрирования камеры ---------- */

/* Берём общий bounding box всех моделей с учётом смещения, чтобы камера
   сама подбирала дистанцию. Пустая сцена — безопасные значения. */
export function sceneBounds(scene) {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  let found = false;
  for (const m of scene) {
    const b = m.bounds || (m.mesh && m.mesh.bounds);
    if (!b) continue;
    const [ox, oy, oz] = m.position || [0, 0, 0];
    minX = Math.min(minX, b.minX + ox); maxX = Math.max(maxX, b.maxX + ox);
    minY = Math.min(minY, b.minY + oy); maxY = Math.max(maxY, b.maxY + oy);
    minZ = Math.min(minZ, b.minZ + oz); maxZ = Math.max(maxZ, b.maxZ + oz);
    found = true;
  }
  if (!found) {
    return { center: [0, 0.5, 0], radius: 1.6, empty: true };
  }
  const center = [(minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2];
  const dx = maxX - minX, dy = maxY - minY, dz = maxZ - minZ;
  const radius = Math.max(0.4, Math.sqrt(dx * dx + dy * dy + dz * dz) / 2);
  return { center, radius, empty: false };
}

/* ---------- разбор пользовательского ввода ---------- */

/* «0,0; 0.6,0; 0.6,1» → [[0,0],[0.6,0],[0.6,1]]. Терпим к запятым внутри
   пар и к точке с запятой как разделителю пар. */
export function parsePoints(text) {
  const out = [];
  for (const chunk of String(text || '').split(';')) {
    const part = chunk.trim();
    if (!part) continue;
    const m = part.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
    if (!m) throw new Error(`Не разобрать точку «${part}» — нужно «x, y»`);
    const x = Number(m[1]);
    const y = Number(m[2]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error(`Не число в точке «${part}»`);
    out.push([x, y]);
  }
  if (out.length < 3) throw new Error('Нужно хотя бы три точки');
  return out;
}

/* Слоёная запись движка: «(0;0)H1()» — воксель в начале координат,
   «(0;0)h3(1,0;0,1;1,1)» — наклонный слой из четырёх ячеек. Заглавная H —
   строго вертикальный, строчная h — наклонный. Проверяем ровно то, что
   примет движок, чтобы ошибка была понятной до вызова. */
export function parseLayer(text) {
  const raw = String(text || '').trim();
  if (!raw) throw new Error('Пустое обозначение слоя');
  const m = raw.match(/^\(\s*(-?\d+)\s*;\s*(-?\d+)\s*\)\s*([Hh])(?:\[(\d+)\]|(\d+))\s*\(([^()]*)\)$/);
  if (!m) {
    throw new Error('Нужен формат (X;Y)H1(смещения): например (0;0)H1() или (0;0)h3(1,0;0,1;1,1)');
  }
  const [, x, y, mode, pBracket, pPlain, pairs] = m;
  const pRaw = pBracket || pPlain || '1';
  const list = pairs.split(';').map((p) => p.trim()).filter(Boolean);
  for (const p of list) {
    if (!/^-?\d+\s*,\s*-?\d+$/.test(p)) {
      throw new Error(`Смещение «${p}» не похоже на «dx,dy»`);
    }
  }
  if (mode === 'H' && list.length) {
    throw new Error('Заглавная H — строго вертикальный слой, смещения для неё недопустимы');
  }
  // Движок требует ровно p − 1 пар смещения: слой из p ячеек задаётся
  // смещениями между соседними. Проверяем заранее, чтобы не ловить RC-303.
  const p = Number(pRaw || 1);
  if (mode !== 'H' && list.length !== Math.max(0, p - 1)) {
    throw new Error(`Слой из ${p} ячеек требует ${Math.max(0, p - 1)} пар смещения, а дано ${list.length}`);
  }
  return raw;
}

/* Рецепт сцены: последовательность операций движка. Это и есть «сохранить
   проект» — по нему модели восстанавливаются один в один через build.fromRecipe.
   Буферы движок наружу не отдаёт, и это правильно: рецепт компактнее и
   переживает смену версии геометрии. */
export function toRecipe(scene) {
  return scene.map((m) => ({
    name: m.name,
    color: m.color,
    position: m.position,
    op: m.op,
    args: m.args,
  }));
}


/* ---------- имена файлов ---------- */

export function fileName(prefix, ext, date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-`
    + `${pad(date.getHours())}${pad(date.getMinutes())}`;
  return `${prefix}-${stamp}.${ext}`;
}

export default {
  nextName, addItem, removeItem, replaceItem, duplicateItem,
  createHistory, sceneStats, sceneQuality, sceneBounds,
  parsePoints, parseLayer, toRecipe, fileName,
};
