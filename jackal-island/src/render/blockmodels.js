// Особые модели блоков (костёр, кактус, топливная бочка) как набор четырёхугольников.
// Один и тот же набор рисуют мешер чанков, предметы в руке и значки инвентаря.
// Точки: низ-лево, низ-право, верх-лево, верх-право (вид спереди грани).

const quads = [];

function quad(pts, uv, tex, shade, extra = {}) {
  return { pts, uv, tex, shade, ...extra };
}

// Кубик в долях блока; UV берутся из соответствующей области тайла.
function box(x0, y0, z0, x1, y1, z1, tex, { top = tex, shade = 1, glow = false, skipBottom = false } = {}) {
  const faces = [
    // +x (восток)
    quad([[x1, y0, z1], [x1, y0, z0], [x1, y1, z1], [x1, y1, z0]], [1 - z1, 1 - y1, 1 - z0, 1 - y0], tex, 0.66, { n: [1, 0, 0] }),
    // -x
    quad([[x0, y0, z0], [x0, y0, z1], [x0, y1, z0], [x0, y1, z1]], [z0, 1 - y1, z1, 1 - y0], tex, 0.66, { n: [-1, 0, 0] }),
    // +z (юг)
    quad([[x0, y0, z1], [x1, y0, z1], [x0, y1, z1], [x1, y1, z1]], [x0, 1 - y1, x1, 1 - y0], tex, 0.82, { n: [0, 0, 1] }),
    // -z
    quad([[x1, y0, z0], [x0, y0, z0], [x1, y1, z0], [x0, y1, z0]], [1 - x1, 1 - y1, 1 - x0, 1 - y0], tex, 0.82, { n: [0, 0, -1] }),
    // верх
    quad([[x0, y1, z1], [x1, y1, z1], [x0, y1, z0], [x1, y1, z0]], [x0, z0, x1, z1], top, 1, { n: [0, 1, 0] }),
  ];
  if (!skipBottom) faces.push(quad([[x0, y0, z0], [x1, y0, z0], [x0, y0, z1], [x1, y0, z1]], [x0, z0, x1, z1], top, 0.5, { n: [0, -1, 0] }));
  for (const f of faces) {
    f.shade *= shade;
    f.glow = glow;
    quads.push(f);
  }
}

// Пламя: две скрещённые двусторонние плоскости с анимированной текстурой.
function flames(x0, z0, x1, z1, y0, y1) {
  quads.push(quad([[x0, y0, z0], [x1, y0, z1], [x0, y1, z0], [x1, y1, z1]], [0, 0, 1, 1], 'flame_0', 1, { glow: true, anim: true, double: true }));
}

function build(fn) {
  quads.length = 0;
  fn();
  return quads.slice();
}

const S = 1 / 16;

export const BLOCK_MODELS = {
  campfire: build(() => {
    // Угли и кольцо из камней.
    box(3 * S, 0, 3 * S, 13 * S, S, 13 * S, 'ember', { glow: true, skipBottom: true });
    const stones = [[1, 5], [1, 9], [5, 1], [9, 1], [12, 5], [12, 9], [5, 12], [9, 12], [2, 2], [11, 2], [2, 11], [11, 11]];
    stones.forEach(([x, z], i) => {
      const h = (2 + (i % 3) * 0.5) * S;
      box(x * S, 0, z * S, (x + 3) * S, h, (z + 3) * S, 'cobblestone', { skipBottom: true });
    });
    // Поленья шалашиком.
    box(3 * S, S, 6 * S, 13 * S, 4 * S, 8.5 * S, 'log_side', { top: 'log_side', skipBottom: true });
    box(3 * S, S, 9 * S, 13 * S, 3.6 * S, 11.5 * S, 'log_side', { top: 'log_side', skipBottom: true });
    box(6.5 * S, 3 * S, 3.5 * S, 9.2 * S, 6 * S, 12.5 * S, 'log_side', { top: 'log_side' });
    flames(3.5 * S, 3.5 * S, 12.5 * S, 12.5 * S, 2 * S, 15 * S);
    flames(3.5 * S, 12.5 * S, 12.5 * S, 3.5 * S, 2 * S, 14 * S);
  }),
  cactus: build(() => {
    // Все размеры — в долях блока. Раньше здесь смешивались 1 и 15/16,
    // из-за чего боковые грани выступали за модель и значок становился кубом.
    box(5 * S, 0, 5 * S, 11 * S, 1, 11 * S, 'cactus_side', { top: 'cactus_top' });
    // Два коротких отростка: горизонтальная перемычка и вертикальный конец.
    box(S, 0.35, 6 * S, 5 * S, 0.6, 10 * S, 'cactus_side', { top: 'cactus_top', skipBottom: true });
    box(S, 0.6, 6 * S, 4 * S, 0.9, 10 * S, 'cactus_side', { top: 'cactus_top', skipBottom: true });
    box(11 * S, 0.55, 6 * S, 15 * S, 0.8, 10 * S, 'cactus_side', { top: 'cactus_top', skipBottom: true });
    box(12 * S, 0.8, 6 * S, 15 * S, 1, 10 * S, 'cactus_side', { top: 'cactus_top', skipBottom: true });
  }),
  drum: build(() => {
    box(3 * S, 0, 2 * S, 13 * S, 1, 14 * S, 'fuel_side', { top: 'fuel_top' });
    box(2 * S, 0, 3 * S, 3 * S, 1, 13 * S, 'fuel_side', { top: 'fuel_top' });
    box(13 * S, 0, 3 * S, 14 * S, 1, 13 * S, 'fuel_side', { top: 'fuel_top' });
  }),
};
