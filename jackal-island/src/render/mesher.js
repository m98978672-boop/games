// Построение геометрии чанка 16×64×16: только видимые грани, мягкий свет и AO.
// Без зависимости от Three.js — возвращает типизированные массивы.
import { B, BLOCKS } from '../world/blocks.js';
import { textureIndex } from './textures.js';
import { BLOCK_MODELS } from './blockmodels.js';

const SIZE = 16;

// Углы граней: позиция и UV (v=1 — низ текстуры).
const FACES = [
  { n: [-1, 0, 0], shade: 0.62, c: [[0, 1, 0, 0, 0], [0, 0, 0, 0, 1], [0, 1, 1, 1, 0], [0, 0, 1, 1, 1]] },
  { n: [1, 0, 0], shade: 0.62, c: [[1, 1, 1, 0, 0], [1, 0, 1, 0, 1], [1, 1, 0, 1, 0], [1, 0, 0, 1, 1]] },
  { n: [0, -1, 0], shade: 0.5, c: [[1, 0, 1, 1, 1], [0, 0, 1, 0, 1], [1, 0, 0, 1, 0], [0, 0, 0, 0, 0]] },
  { n: [0, 1, 0], shade: 1, c: [[0, 1, 1, 1, 0], [1, 1, 1, 0, 0], [0, 1, 0, 1, 1], [1, 1, 0, 0, 1]] },
  { n: [0, 0, -1], shade: 0.8, c: [[1, 0, 0, 0, 1], [0, 0, 0, 1, 1], [1, 1, 0, 0, 0], [0, 1, 0, 1, 0]] },
  { n: [0, 0, 1], shade: 0.8, c: [[0, 0, 1, 0, 1], [1, 0, 1, 1, 1], [0, 1, 1, 0, 0], [1, 1, 1, 1, 0]] },
];
const AO = [0.45, 0.62, 0.8, 1];

const layers = BLOCKS.map((b) => (b.tex ? {
  top: textureIndex(b.tex.top), side: textureIndex(b.tex.side), bottom: textureIndex(b.tex.bottom),
} : null));

class Builder {
  constructor() {
    this.cap = 4096;
    this.pos = new Float32Array(this.cap * 3);
    this.uv = new Float32Array(this.cap * 3); // u, v, слой
    this.light = new Uint8Array(this.cap * 3); // небо, блок, тень
    this.n = 0;
    this.index = [];
  }

  reset() {
    this.n = 0;
    this.index.length = 0;
  }

  grow() {
    this.cap *= 2;
    for (const key of ['pos', 'uv', 'light']) {
      const next = new this[key].constructor(this.cap * 3);
      next.set(this[key]);
      this[key] = next;
    }
  }

  vertex(x, y, z, u, v, layer, sky, glow, shade) {
    if (this.n >= this.cap) this.grow();
    const i = this.n * 3;
    this.pos[i] = x;
    this.pos[i + 1] = y;
    this.pos[i + 2] = z;
    this.uv[i] = u;
    this.uv[i + 1] = v;
    this.uv[i + 2] = layer;
    this.light[i] = sky * 17;
    this.light[i + 1] = glow * 17;
    this.light[i + 2] = shade * 255;
    return this.n++;
  }

  quad(a, flip = false) {
    if (flip) this.index.push(a, a + 1, a + 3, a, a + 3, a + 2);
    else this.index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
  }

  result() {
    if (!this.n) return null;
    const n = this.n * 3;
    return {
      position: this.pos.slice(0, n),
      uv: this.uv.slice(0, n),
      light: this.light.slice(0, n),
      index: this.n > 65535 ? new Uint32Array(this.index) : new Uint16Array(this.index),
    };
  }
}

const solidBuilder = new Builder();
const waterBuilder = new Builder();

export function meshChunk(world, cx, cz) {
  const { data, sky, glow, w, d, h } = world;
  const area = w * d;
  solidBuilder.reset();
  waterBuilder.reset();

  const inside = (x, y, z) => x >= 0 && z >= 0 && y >= 0 && x < w && z < d && y < h;
  const blockAt = (x, y, z) => {
    if (inside(x, y, z)) return data[x + w * z + area * y];
    return world.get(x, y, z);
  };
  const skyAt = (x, y, z) => (inside(x, y, z) ? sky[x + w * z + area * y] : 15);
  const glowAt = (x, y, z) => (inside(x, y, z) ? glow[x + w * z + area * y] : 0);
  const occludes = (id) => BLOCKS[id].opaque;

  const x0 = cx * SIZE;
  const z0 = cz * SIZE;
  let maxY = 0;

  const corner = { sky: 0, glow: 0, ao: 3 };
  // Свет и AO вершины: четыре клетки вокруг неё со стороны грани.
  function sample(nx, ny, nz, ax, ay, az, bx, by, bz) {
    const s1 = occludes(blockAt(nx + ax, ny + ay, nz + az));
    const s2 = occludes(blockAt(nx + bx, ny + by, nz + bz));
    const cid = blockAt(nx + ax + bx, ny + ay + by, nz + az + bz);
    const cr = occludes(cid);
    let sl = skyAt(nx, ny, nz);
    let gl = glowAt(nx, ny, nz);
    let count = 1;
    if (!s1) { sl += skyAt(nx + ax, ny + ay, nz + az); gl += glowAt(nx + ax, ny + ay, nz + az); count++; }
    if (!s2) { sl += skyAt(nx + bx, ny + by, nz + bz); gl += glowAt(nx + bx, ny + by, nz + bz); count++; }
    if (!cr && !(s1 && s2)) {
      sl += skyAt(nx + ax + bx, ny + ay + by, nz + az + bz);
      gl += glowAt(nx + ax + bx, ny + ay + by, nz + az + bz);
      count++;
    }
    corner.sky = sl / count;
    corner.glow = gl / count;
    corner.ao = s1 && s2 ? 0 : 3 - (s1 + s2 + cr);
  }

  const aoValues = [0, 0, 0, 0];

  function cubeFace(builder, f, x, y, z, layer, height, smooth, emissive) {
    const face = FACES[f];
    const [dx, dy, dz] = face.n;
    const nx = x + dx;
    const ny = y + dy;
    const nz = z + dz;
    const base = builder.n;
    for (let k = 0; k < 4; k++) {
      const [px, py, pz, u, v] = face.c[k];
      let s = 0;
      let g = 0;
      let ao = 3;
      if (smooth) {
        // Две касательные оси к грани, в сторону этой вершины.
        const tx = dx ? 0 : px ? 1 : -1;
        const ty = dy ? 0 : py ? 1 : -1;
        const tz = dz ? 0 : pz ? 1 : -1;
        if (dx) sample(nx, ny, nz, 0, ty, 0, 0, 0, tz);
        else if (dy) sample(nx, ny, nz, tx, 0, 0, 0, 0, tz);
        else sample(nx, ny, nz, tx, 0, 0, 0, ty, 0);
        s = corner.sky;
        g = corner.glow;
        ao = corner.ao;
      } else {
        s = skyAt(x, y, z);
        g = glowAt(x, y, z);
      }
      aoValues[k] = ao + s / 20;
      const yy = py ? height : 0;
      const vv = dy ? v : py ? 1 - height : 1;
      builder.vertex(x + px, y + yy, z + pz, u, vv, layer, emissive ? Math.max(s, 10) : s, emissive ? 15 : g, face.shade * AO[ao]);
    }
    builder.quad(base, aoValues[1] + aoValues[2] < aoValues[0] + aoValues[3]);
  }

  // Бокс внутри клетки (факел, фонарь): UV берутся из соответствующей области тайла.
  function box(x, y, z, bx0, by0, bz0, bx1, by1, bz1, layer, emissive) {
    const s = skyAt(x, y, z);
    const g = glowAt(x, y, z);
    for (let f = 0; f < 6; f++) {
      const face = FACES[f];
      const [dx, dy] = face.n;
      const base = solidBuilder.n;
      for (let k = 0; k < 4; k++) {
        const [px, py, pz] = face.c[k];
        const lx = px ? bx1 : bx0;
        const ly = py ? by1 : by0;
        const lz = pz ? bz1 : bz0;
        let u;
        let v;
        if (dy) { u = lx; v = 1 - by1 + (lz - bz0); } else if (dx) { u = lz; v = 1 - ly; } else { u = lx; v = 1 - ly; }
        solidBuilder.vertex(x + lx, y + ly, z + lz, u, v, layer, s, emissive ? 15 : g, emissive ? 1 : face.shade);
      }
      solidBuilder.quad(base);
    }
  }

  // Особая модель (костёр, кактус, бочка): набор четырёхугольников из blockmodels.js.
  function model(x, y, z, parts) {
    const s = skyAt(x, y, z);
    const g = glowAt(x, y, z);
    for (const q of parts) {
      const layer = textureIndex(q.tex) + (q.anim ? 1000 : 0);
      const [u0, v0, u1, v1] = q.uv;
      const uvs = [[u0, v1], [u1, v1], [u0, v0], [u1, v0]];
      for (const order of q.double ? [[0, 1, 2, 3], [1, 0, 3, 2]] : [[0, 1, 2, 3]]) {
        const base = solidBuilder.n;
        for (const k of order) {
          const [px, py, pz] = q.pts[k];
          solidBuilder.vertex(x + px, y + py, z + pz, uvs[k][0], uvs[k][1], layer, s, q.glow ? 15 : g, q.glow ? 1 : q.shade);
        }
        solidBuilder.quad(base);
      }
    }
  }

  // Двусторонний квад по 4 точкам (снизу-слева, снизу-справа, сверху-слева, сверху-справа).
  function plane(points, layer, s, g, shade) {
    const uvs = [[0, 1], [1, 1], [0, 0], [1, 0]];
    let base = solidBuilder.n;
    points.forEach(([px, py, pz], k) => solidBuilder.vertex(px, py, pz, uvs[k][0], uvs[k][1], layer, s, g, shade));
    solidBuilder.quad(base);
    base = solidBuilder.n;
    [1, 0, 3, 2].forEach((k) => {
      const [px, py, pz] = points[k];
      solidBuilder.vertex(px, py, pz, uvs[k][0], uvs[k][1], layer, s, g, shade);
    });
    solidBuilder.quad(base);
  }

  for (let y = 0; y < h; y++) {
    for (let z = z0; z < z0 + SIZE; z++) {
      let i = x0 + w * z + area * y;
      for (let x = x0; x < x0 + SIZE; x++, i++) {
        const id = data[i];
        if (id === B.air) continue;
        if (y > maxY) maxY = y;
        const info = BLOCKS[id];
        const tex = layers[id];
        if (info.model) {
          model(x, y, z, BLOCK_MODELS[info.model]);
        } else if (info.shape === 'cube') {
          if (info.liquid) {
            const above = blockAt(x, y + 1, z);
            const height = above === id ? 1 : 0.875;
            for (let f = 0; f < 6; f++) {
              const [dx, dy, dz] = FACES[f].n;
              const nid = blockAt(x + dx, y + dy, z + dz);
              if (nid === id || BLOCKS[nid].opaque) continue;
              if (dy === -1 && y === 0) continue;
              cubeFace(waterBuilder, f, x, y, z, tex.side, height, true, false);
            }
            continue;
          }
          const same = info.cutout;
          for (let f = 0; f < 6; f++) {
            const [dx, dy, dz] = FACES[f].n;
            const ny = y + dy;
            if (ny < 0) continue;
            const nid = blockAt(x + dx, ny, z + dz);
            const other = BLOCKS[nid];
            if (other.opaque || (same && nid === id)) continue;
            const layer = dy > 0 ? tex.top : dy < 0 ? tex.bottom : tex.side;
            cubeFace(solidBuilder, f, x, y, z, layer, 1, true, info.light > 0);
          }
        } else if (info.shape === 'slab') {
          for (let f = 0; f < 6; f++) {
            const [dx, dy, dz] = FACES[f].n;
            if (dy !== 1 && BLOCKS[blockAt(x + dx, y + dy, z + dz)].opaque) continue;
            const layer = dy > 0 ? tex.top : dy < 0 ? tex.bottom : tex.side;
            cubeFace(solidBuilder, f, x, y, z, layer, info.height, false, info.light > 0);
          }
        } else if (info.shape === 'cross') {
          const s = skyAt(x, y, z);
          const g = glowAt(x, y, z);
          const layer = tex.side;
          plane([[x + 0.15, y, z + 0.15], [x + 0.85, y, z + 0.85], [x + 0.15, y + 1, z + 0.15], [x + 0.85, y + 1, z + 0.85]], layer, s, g, 0.95);
          plane([[x + 0.15, y, z + 0.85], [x + 0.85, y, z + 0.15], [x + 0.15, y + 1, z + 0.85], [x + 0.85, y + 1, z + 0.15]], layer, s, g, 0.95);
        } else if (info.shape === 'torch') {
          if (id === B.torch) {
            box(x, y, z, 7 / 16, 0, 7 / 16, 9 / 16, 10 / 16, 9 / 16, tex.side, false);
            box(x, y, z, 6 / 16, 10 / 16, 6 / 16, 10 / 16, 14 / 16, 10 / 16, tex.side, true);
          } else {
            box(x, y, z, 5 / 16, 0, 5 / 16, 11 / 16, 7 / 16, 11 / 16, tex.side, true);
          }
        } else if (info.shape === 'ladder') {
          const s = skyAt(x, y, z);
          const g = glowAt(x, y, z);
          const o = 1 / 16;
          const quads = {
            n: [[x, y, z + o], [x + 1, y, z + o], [x, y + 1, z + o], [x + 1, y + 1, z + o]],
            s: [[x + 1, y, z + 1 - o], [x, y, z + 1 - o], [x + 1, y + 1, z + 1 - o], [x, y + 1, z + 1 - o]],
            w: [[x + o, y, z + 1], [x + o, y, z], [x + o, y + 1, z + 1], [x + o, y + 1, z]],
            e: [[x + 1 - o, y, z], [x + 1 - o, y, z + 1], [x + 1 - o, y + 1, z], [x + 1 - o, y + 1, z + 1]],
          };
          plane(quads[info.facing], tex.side, s, g, 0.85);
        }
      }
    }
  }
  return { solid: solidBuilder.result(), water: waterBuilder.result(), maxY };
}
