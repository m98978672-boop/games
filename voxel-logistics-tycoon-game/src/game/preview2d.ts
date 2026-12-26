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

// проекция: x — ширина, z — длина (+Z вперёд), y — высота от земли
const proj = (x: number, y: number, z: number): [number, number] => [(x - z) * 0.866, (x + z) * 0.5 - y];

interface Face { pts: [number, number][]; col: string; depth: number }

function render(shape: VehicleShape): string {
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const g = cv.getContext("2d")!;
  const boxes: { b: Box; zo: number }[] = [];
  const add = (bs: Box[] | undefined, zo: number) => { if (bs) for (const b of bs) boxes.push({ b, zo }); };
  add(shape.body, 0);
  if (shape.trailer) add(shape.trailer, shape.hitch);
  add(shape.part?.boxes, 0);

  // границы проекции
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  const corners = (b: Box, zo: number): [number, number][] => {
    const [x, y, z, w, h, d] = b;
    const out: [number, number][] = [];
    for (const cx of [x - w / 2, x + w / 2]) for (const cz of [z - d / 2 + zo, z + d / 2 + zo]) for (const cy of [y, y + h]) {
      const p = proj(cx, cy, cz);
      if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
      if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1];
      out.push(p);
    }
    return out;
  };
  const allRaw = boxes.map(({ b, zo }) => corners(b, zo));
  for (const wh of shape.wheels) {
    const p = proj(wh.x, 0, wh.z);
    minX = Math.min(minX, p[0] - wh.r); maxX = Math.max(maxX, p[0] + wh.r);
    minY = Math.min(minY, p[1] - wh.r * 0.6); maxY = Math.max(maxY, p[1] + wh.r * 0.2);
  }
  const sc = Math.min((W - 24) / Math.max(1, maxX - minX), (H - 24) / Math.max(1, maxY - minY));
  const ox = (W - (maxX - minX) * sc) / 2 - minX * sc, oy = (H - (maxY - minY) * sc) / 2 - minY * sc;
  const P = (p: [number, number]): [number, number] => [p[0] * sc + ox, p[1] * sc + oy];

  // тень
  g.fillStyle = "rgba(20,40,35,0.18)";
  g.beginPath();
  g.roundRect(14, H - 26, W - 28, 12, 6);
  g.fill();

  const faces: Face[] = [];
  boxes.forEach(({ b, zo }, i) => {
    const [x, y, z, w, h, d, c] = b;
    const zz = z + zo;
    const pt = (cx: number, cy: number, cz: number) => P(proj(cx, cy, cz));
    const x0 = x - w / 2, x1 = x + w / 2, z0 = zz - d / 2, z1 = zz + d / 2, y0 = y, y1 = y + h;
    const depth = (x + zz) * 2 - y * 0.4 + i * 0.0001; // дальние рисуем первыми
    faces.push({ pts: [pt(x0, y1, z0), pt(x1, y1, z0), pt(x1, y1, z1), pt(x0, y1, z1)], col: shade(c, 1.14), depth }); // верх
    faces.push({ pts: [pt(x0, y0, z1), pt(x1, y0, z1), pt(x1, y1, z1), pt(x0, y1, z1)], col: shade(c, 0.78), depth: depth - 0.01 }); // перед (+Z)
    faces.push({ pts: [pt(x1, y0, z0), pt(x1, y0, z1), pt(x1, y1, z1), pt(x1, y1, z0)], col: shade(c, 0.94), depth: depth - 0.02 }); // бок (+X)
    void allRaw;
  });
  faces.sort((a, b) => a.depth - b.depth);
  for (const f of faces) {
    g.beginPath();
    f.pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
    g.closePath();
    g.fillStyle = f.col;
    g.fill();
    g.strokeStyle = "rgba(15,25,22,0.10)";
    g.stroke();
  }
  // колёса поверх
  for (const wh of [...shape.wheels].sort((a, b) => a.z - b.z)) {
    const zo = wh.t ? shape.hitch : 0;
    const p = P(proj(wh.x, wh.y, wh.z + zo));
    g.fillStyle = "#22282c";
    g.beginPath();
    g.ellipse(p[0], p[1], wh.r * sc * 0.95, wh.r * sc * 0.8, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#9aa4ab";
    g.beginPath();
    g.ellipse(p[0], p[1], wh.r * sc * 0.42, wh.r * sc * 0.34, 0, 0, Math.PI * 2);
    g.fill();
  }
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
