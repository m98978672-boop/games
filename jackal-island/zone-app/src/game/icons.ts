import type { Box } from "./voxel";
import type { WeaponDef } from "./weapons";

/** Renders a Minecraft-style 32×32 inventory icon straight from the weapon's voxel data. */
export function weaponIcon(def: WeaponDef, size = 36) {
  const boxes = (Object.values(def.parts).flat() as Box[]).slice().sort((a, c) => (a[6] ?? 0) + a[4] / 2 - ((c[6] ?? 0) + c[4] / 2));
  const angle = def.fire.mode === "minigun" ? -0.45 : -0.66;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const rot = (x: number, y: number): [number, number] => [x * cos + y * sin, x * sin - y * cos];

  const polys = boxes.map(([x, y, w, h, , color]) => ({
    color,
    pts: [rot(x, y), rot(x + w, y), rot(x + w, y + h), rot(x, y + h)],
  }));
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of polys) {
    for (const [x, y] of p.pts) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }
  const scale = (size - 4) / Math.max(maxX - minX, maxY - minY);
  const ox = (size - (maxX - minX) * scale) / 2;
  const oy = (size - (maxY - minY) * scale) / 2;

  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d", { willReadFrequently: true })!;
  for (const p of polys) {
    g.fillStyle = p.color;
    g.strokeStyle = p.color;
    g.lineWidth = 0.6;
    g.beginPath();
    p.pts.forEach(([x, y], i) => {
      const px = ox + (x - minX) * scale;
      const py = oy + (y - minY) * scale;
      if (i) g.lineTo(px, py);
      else g.moveTo(px, py);
    });
    g.closePath();
    g.fill();
    g.stroke();
  }

  // hard pixel edges + dark outline, like item sprites
  const img = g.getImageData(0, 0, size, size);
  const d = img.data;
  const solid = new Uint8Array(size * size);
  for (let i = 0; i < size * size; i++) {
    solid[i] = d[i * 4 + 3] > 90 ? 1 : 0;
    d[i * 4 + 3] = solid[i] ? 255 : 0;
    if (solid[i]) {
      for (let k = 0; k < 3; k++) d[i * 4 + k] = Math.min(255, d[i * 4 + k] * 1.25 + 14);
    }
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      if (solid[i]) continue;
      const near =
        (x > 0 && solid[i - 1]) || (x < size - 1 && solid[i + 1]) || (y > 0 && solid[i - size]) || (y < size - 1 && solid[i + size]);
      if (near) {
        d[i * 4] = 16;
        d[i * 4 + 1] = 12;
        d[i * 4 + 2] = 14;
        d[i * 4 + 3] = 235;
      }
    }
  }
  g.putImageData(img, 0, 0);
  return canvas.toDataURL();
}
