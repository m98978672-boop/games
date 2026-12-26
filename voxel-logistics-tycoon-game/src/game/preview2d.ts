// Лёгкие 2D-миниатюры машин для карточек автосалона и рынка БУ:
// изометрическая проекция боксов фигуры (без WebGL), кэш dataURL на модель.
import { MODELS, PASSENGER_MODELS } from "./catalog";
import { buildPassengerVehicle, buildVehicle, type VehicleShape } from "./vehicles";
import type { Box } from "./voxel";

const cache = new Map<number, string>();
const W = 280, H = 160;

function shade(hex: number, f: number): string {
  const r = Math.min(255, Math.round(((hex >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((hex >> 8) & 255) * f));
  const b = Math.min(255, Math.round((hex & 255) * f));
  return `rgb(${r},${g},${b})`;
}

// проекция: x — ширина, z — длина (+Z вперёд), y — высота от земли.
// Камера смотрит из (+X, +Y, +Z): видны грани +X, +Y, +Z; дальние — с меньшей суммой x+y+z.
const proj = (x: number, y: number, z: number): [number, number] => [(x - z) * 0.866, (x + z) * 0.5 - y];

interface Face { pts: [number, number][]; col: string; depth: number }
interface Entry { b: Box; ox: number; oy: number; oz: number }

function render(shape: VehicleShape): string {
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const g = cv.getContext("2d")!;

  // Собираем боксы со смещениями их систем координат:
  // кузов — от центра машины, прицеп — от шкворня (hitch), подвижная деталь — от её точки крепления (pivot).
  const boxes: Entry[] = [];
  const add = (bs: Box[] | undefined, ox: number, oy: number, oz: number) => { if (bs) for (const b of bs) boxes.push({ b, ox, oy, oz }); };
  add(shape.body, 0, 0, 0);
  if (shape.trailer) add(shape.trailer, 0, 0, shape.hitch);
  if (shape.part) add(shape.part.boxes, shape.part.pivot[0], shape.part.pivot[1], shape.part.pivot[2]);

  // границы проекции (с учётом всех смещений и колёс)
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, groundY = -Infinity;
  const upd = (p: [number, number]) => {
    if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
    if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1];
  };
  for (const { b, ox, oy, oz } of boxes) {
    const [x, y, z, w, h, d] = b;
    for (const cx of [x - w / 2 + ox, x + w / 2 + ox]) for (const cz of [z - d / 2 + oz, z + d / 2 + oz]) {
      upd(proj(cx, y + oy, cz));
      const pg = proj(cx, y + oy, cz);
      if (pg[1] > groundY) groundY = pg[1];
      upd(proj(cx, y + oy + h, cz));
    }
  }
  const wheelCenter = (wh: VehicleShape["wheels"][number]): [number, number] => proj(wh.x, wh.y, wh.z + (wh.t ? shape.hitch : 0));
  for (const wh of shape.wheels) {
    const c = wheelCenter(wh);
    upd([c[0] - wh.r * 1.25, c[1] - wh.r * 1.15]); upd([c[0] + wh.r * 1.25, c[1] + wh.r * 1.15]);
    groundY = Math.max(groundY, c[1] + wh.r * 1.12);
  }
  const sc = Math.min((W - 24) / Math.max(1, maxX - minX), (H - 24) / Math.max(1, maxY - minY));
  const ox = (W - (maxX - minX) * sc) / 2 - minX * sc, oy = (H - (maxY - minY) * sc) / 2 - minY * sc;
  const P = (p: [number, number]): [number, number] => [p[0] * sc + ox, p[1] * sc + oy];

  // тень под машиной по её реальному габариту на земле
  g.fillStyle = "rgba(20,40,35,0.20)";
  g.beginPath();
  g.ellipse(((minX + maxX) / 2) * sc + ox, groundY * sc + oy + 3, Math.max(26, (maxX - minX) * sc * 0.40), 6, 0, 0, Math.PI * 2);
  g.fill();

  // колесо: окружность в плоскости YZ, спроецированная изо-метрически (не «горизонтальный овал»):
  // точка = центр + r*(cos t * eZ + sin t * eY), eZ=(-0.866, 0.5), eY=(0,-1) в экранных осях.
  const drawWheel = (wh: VehicleShape["wheels"][number]) => {
    const side = wh.x < -0.05 ? -1 : 1;
    const zo = wh.t ? shape.hitch : 0;
    const c = P(proj(wh.x + side * wh.w * 0.5, wh.y, wh.z + zo));
    const path = (r: number) => {
      g.beginPath();
      for (let k = 0; k <= 28; k++) {
        const t = (k / 28) * Math.PI * 2;
        const px = c[0] + (-0.866 * Math.cos(t)) * r * sc;
        const py = c[1] + (0.5 * Math.cos(t) - Math.sin(t)) * r * sc;
        if (k) g.lineTo(px, py); else g.moveTo(px, py);
      }
      g.closePath();
    };
    path(wh.r); g.fillStyle = "#22282c"; g.fill();
    g.strokeStyle = "rgba(0,0,0,0.35)"; g.lineWidth = 1; g.stroke();
    path(wh.r * 0.62); g.fillStyle = "#8f979e"; g.fill();
    path(wh.r * 0.30); g.fillStyle = "#565e64"; g.fill();
    path(wh.r * 0.13); g.fillStyle = "#c3c9cd"; g.fill();
  };
  // дальние колёса — до кузова (кузов их закрывает), ближние — поверх
  for (const wh of shape.wheels) if (wh.x < -0.05) drawWheel(wh);

  const faces: Face[] = [];
  boxes.forEach(({ b, ox: bx0, oy: by0, oz: bz0 }, i) => {
    const [x, y, z, w, h, d, c] = b;
    const bx = x + bx0, by = y + by0, bz = z + bz0;
    const pt = (cx: number, cy: number, cz: number) => P(proj(cx, cy, cz));
    const x0 = bx - w / 2, x1 = bx + w / 2, z0 = bz - d / 2, z1 = bz + d / 2, y0 = by, y1 = by + h;
    const tick = i * 0.0001;
    // глубина грани = сумма координат её центра: дальние рисуем первыми
    faces.push({ pts: [pt(x0, y1, z0), pt(x1, y1, z0), pt(x1, y1, z1), pt(x0, y1, z1)], col: shade(c, 1.14), depth: bx + y1 + bz + tick }); // верх
    faces.push({ pts: [pt(x0, y0, z1), pt(x1, y0, z1), pt(x1, y1, z1), pt(x0, y1, z1)], col: shade(c, 0.80), depth: bx + (y0 + y1) / 2 + z1 + tick }); // перед (+Z)
    faces.push({ pts: [pt(x1, y0, z0), pt(x1, y0, z1), pt(x1, y1, z1), pt(x1, y1, z0)], col: shade(c, 0.95), depth: x1 + (y0 + y1) / 2 + bz + tick }); // бок (+X)
  });
  faces.sort((a, b) => a.depth - b.depth);
  for (const f of faces) {
    g.beginPath();
    f.pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
    g.closePath();
    g.fillStyle = f.col;
    g.fill();
    g.strokeStyle = "rgba(15,25,22,0.08)";
    g.stroke();
  }
  for (const wh of shape.wheels) if (wh.x >= -0.05) drawWheel(wh);

  return cv.toDataURL("image/png");
}

export function thumbURL(model: number): string {
  let u = cache.get(model);
  if (u) return u;
  try {
    const shape = model < MODELS.length ? buildVehicle(MODELS[model]) : buildPassengerVehicle(PASSENGER_MODELS[model - MODELS.length]);
    u = render(shape);
  } catch {
    u = "";
  }
  cache.set(model, u);
  return u;
}
