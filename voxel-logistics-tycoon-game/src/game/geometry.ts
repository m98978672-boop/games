import * as THREE from "three";
import { hash2, type Box, type Win } from "./voxel";

const LIN = new Float32Array(256).map((_, i) => {
  const c = i / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
});

/** Общий uniform: сила ночного свечения окон и фар */
export const uNight = { value: 0 };

export function voxelMaterial(extra?: Partial<THREE.MeshLambertMaterialParameters>) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, ...extra });
  m.onBeforeCompile = (s) => {
    s.uniforms.uNight = uNight;
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float glow;\nvarying float vGlow;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGlow = glow;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vGlow;\nuniform float uNight;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vGlow * uNight;");
  };
  m.customProgramCacheKey = () => "voxel";
  return m;
}

// нормаль и 4 угла для каждой грани (против часовой стрелки снаружи)
const FACES: [number[], number[][]][] = [
  [[1, 0, 0], [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]]],
  [[-1, 0, 0], [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]]],
  [[0, 0, 1], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]],
  [[0, 0, -1], [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]]],
  [[0, 1, 0], [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]]],
  [[0, -1, 0], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]],
];

export interface GeoOpts { ao?: boolean; bottom?: boolean }

export function voxelGeometry(boxes: Box[], wins: Win[] = [], { ao = false, bottom = false }: GeoOpts = {}) {
  const nf = bottom ? 6 : 5;
  const quads = boxes.length * nf + wins.reduce((s, w) => s + w.n * 2, 0);
  const pos = new Float32Array(quads * 12), nor = new Float32Array(quads * 12), col = new Float32Array(quads * 12), glow = new Float32Array(quads * 4);
  const idx = new Uint32Array(quads * 6);
  let v = 0, q = 0;
  const quad = () => {
    const a = v - 4;
    idx.set([a, a + 1, a + 2, a, a + 2, a + 3], q * 6);
    q++;
  };
  for (const [x, y, z, w, h, d, c, g = 0] of boxes) {
    const r = LIN[(c >> 16) & 255], gg = LIN[(c >> 8) & 255], b = LIN[c & 255];
    const dark = ao && y < 0.6 && h > 1.6 ? 0.62 : ao && h > 0.5 ? 0.86 : 1;
    for (let f = 0; f < nf; f++) {
      const [n, cs] = FACES[f];
      for (const p of cs) {
        pos[v * 3] = x + (p[0] - 0.5) * w;
        pos[v * 3 + 1] = y + p[1] * h;
        pos[v * 3 + 2] = z + (p[2] - 0.5) * d;
        nor.set(n, v * 3);
        const k = p[1] === 0 && f < 4 ? dark : 1;
        col[v * 3] = r * k; col[v * 3 + 1] = gg * k; col[v * 3 + 2] = b * k;
        glow[v] = g;
        v++;
      }
      quad();
    }
  }
  for (const w of wins) {
    const F = FACES[w.axis === "x" ? (w.dir > 0 ? 0 : 1) : w.dir > 0 ? 2 : 3];
    for (let i = 0; i < w.n; i++) {
      const o = -w.len / 2 + ((i + 0.5) * w.len) / w.n;
      const rnd = hash2(w.x + o * 3.1, w.y * 1.7 + w.z + w.dir);
      const lit = rnd < w.lit;
      // рама и стекло
      for (let layer = 0; layer < 2; layer++) {
        const e = layer ? 0.07 : 0.035, sw = w.w + (layer ? 0 : 0.34), sh = w.h + (layer ? 0 : 0.34);
        const base = layer ? w.color : 0xe7e2d4, tone = layer ? 0.78 + rnd * 0.45 : 0.8;
        for (const p of F[1]) {
          const u = w.axis === "x" ? p[2] - 0.5 : p[0] - 0.5;
          pos[v * 3] = w.axis === "x" ? w.x + w.dir * e : w.x + o + u * sw;
          pos[v * 3 + 1] = w.y + (layer ? 0 : -0.17) + p[1] * sh;
          pos[v * 3 + 2] = w.axis === "x" ? w.z + o + u * sw : w.z + w.dir * e;
          nor.set(F[0], v * 3);
          const up = layer && p[1] ? 1.35 : 1;
          const warm = layer && lit;
          col[v * 3] = LIN[(base >> 16) & 255] * tone * up + (warm ? 0.42 : 0);
          col[v * 3 + 1] = LIN[(base >> 8) & 255] * tone * up + (warm ? 0.22 : 0);
          col[v * 3 + 2] = LIN[base & 255] * tone * up;
          glow[v] = warm ? 1.5 : 0;
          v++;
        }
        quad();
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  geo.setAttribute("glow", new THREE.BufferAttribute(glow, 1));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  return geo;
}

/** Колесо единичного радиуса и ширины, ось вдоль X: шина с протектором, диск, ступицы и гайки */
export function wheelGeometry() {
  const T = 0x26282a;
  const b: Box[] = [
    [0, -1, 0, 1, 2, 0.8, T], [0, -0.4, 0, 1, 0.8, 2, T], [0, -0.74, 0, 0.98, 1.48, 1.48, 0x2e3133],
    [0, -0.5, 0, 1.06, 1, 1, 0x9aa1a3], [0, -0.5, 0, 1.1, 1, 0.2, 0x565c5f], [0, -0.1, 0, 1.1, 0.2, 1, 0x565c5f], [0, -0.18, 0, 1.18, 0.36, 0.36, 0xc7cbcb],
    [0.56, -0.56, 0, 0.1, 1.12, 1.12, 0xb9bfc2], [-0.56, -0.56, 0, 0.1, 1.12, 1.12, 0xb9bfc2],
    [0.64, -0.15, 0, 0.12, 0.3, 0.3, 0xd6dadd], [-0.64, -0.15, 0, 0.12, 0.3, 0.3, 0xd6dadd],
  ];
  for (const sx of [0.62, -0.62]) for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    b.push([sx, Math.sin(a) * 0.3 - 0.05, Math.cos(a) * 0.3 - 0.05, 0.07, 0.1, 0.1, 0x2b2e30]);
  }
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + 0.39;
    b.push([0, Math.sin(a) * 0.99 - 0.1, Math.cos(a) * 0.99 - 0.1, 1.04, 0.2, 0.2, 0x1f2123]);
  }
  return voxelGeometry(b, [], { bottom: true });
}
