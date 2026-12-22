import * as THREE from 'three';
import { FACTIONS, type Team } from '../../data/factions';
import type { V3, VModel, Vox } from '../../models/kit';
import { hash, noise } from '../world';

/** Пиксельная текстура: серые тона, умножаются на цвет вершин */
function pixels(size: number, fn: (x: number, y: number) => number) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!, d = g.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const v = Math.max(0, Math.min(255, fn(x, y) * 255)), i = (y * size + x) * 4;
    d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
    d.data[i + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestMipmapLinearFilter;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const wrapN = (x: number, y: number, k: number, s: number, seed: number) => {
  // бесшовный шум: смешиваем с краями
  const u = x / s, v = y / s, n = (a: number, b: number) => noise(a * k, b * k, seed);
  return (n(u, v) * (1 - u) + n(u - 1, v) * u) * (1 - v) + (n(u, v - 1) * (1 - u) + n(u - 1, v - 1) * u) * v;
};

export const unitTex = pixels(32, (x, y) => {
  const n = wrapN(x, y, 6, 32, 7);
  return (n > 0.6 ? 0.8 : n < 0.36 ? 1 : 0.92) + (hash(x, y, 3) - 0.5) * 0.09;
});
export const groundTex = pixels(64, (x, y) => {
  const n = wrapN(x, y, 9, 64, 4), h = hash(x, y, 9);
  return 0.93 + (n - 0.5) * 0.14 + (h < 0.12 ? -0.12 : h > 0.9 ? 0.07 : (h - 0.5) * 0.07);
});
export const waterTex = pixels(32, (x, y) => {
  const n = wrapN(x, y * 2, 5, 32, 13);
  return n > 0.66 ? 1 : n > 0.5 ? 0.9 : 0.84;
});

export const MAT = {
  unit: new THREE.MeshLambertMaterial({ map: unitTex, vertexColors: true }),
  burnt: new THREE.MeshLambertMaterial({ map: unitTex, vertexColors: true, color: 0x57504a }),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
  ghostOk: new THREE.MeshLambertMaterial({ color: 0xa9c08c, transparent: true, opacity: 0.62, depthWrite: false }),
  ghostBad: new THREE.MeshLambertMaterial({ color: 0xb5593a, transparent: true, opacity: 0.55, depthWrite: false }),
};

const PALS = FACTIONS.map((f) => ({ ...f.pal, f: 0xf2bd72 }));
export const palOf = (f: Team) => PALS[f];

const col = new THREE.Color();

/** Собирает боксы одной роли в одну геометрию с цветом вершин и мягким затемнением снизу */
export function bake(list: Vox[], pal: Record<string, number>, piv: V3 = [0, 0, 0]): THREE.BufferGeometry {
  const P: number[] = [], N: number[] = [], U: number[] = [], C: number[] = [], I: number[] = [];
  const quad = (v: number[][], n: number[], uv: number[][], s: number[], r: number, g: number, b: number) => {
    const o = P.length / 3;
    v.forEach((p, i) => { P.push(p[0], p[1], p[2]); N.push(n[0], n[1], n[2]); U.push(uv[i][0] / 4, uv[i][1] / 4); C.push(r * s[i], g * s[i], b * s[i]); });
    I.push(o, o + 1, o + 2, o, o + 2, o + 3);
  };
  list.forEach((b, bi) => {
    col.setHex(pal[b.c] ?? 0xff00ff);
    const { r, g, b: bl } = col, cx = b.x - piv[0], cy = b.y - piv[1], cz = b.z - piv[2], ou = (hash(bi, 1) * 32 | 0) / 8, ov = (hash(bi, 2) * 32 | 0) / 8;
    if (!b.o) {
      const x0 = cx - b.w / 2, x1 = cx + b.w / 2, y0 = cy - b.h / 2, y1 = cy + b.h / 2, z0 = cz - b.d / 2, z1 = cz + b.d / 2, lo = 0.8, hi = 1;
      const uz = (z: number, y: number) => [z + ou, y + ov], ux = (x: number, y: number) => [x + ou, y + ov];
      quad([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], [uz(z1, y0), uz(z0, y0), uz(z0, y1), uz(z1, y1)], [lo, lo, hi, hi], r, g, bl);
      quad([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], [uz(z0, y0), uz(z1, y0), uz(z1, y1), uz(z0, y1)], [lo, lo, hi, hi], r, g, bl);
      quad([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], [ux(x0, y0), ux(x1, y0), ux(x1, y1), ux(x0, y1)], [lo, lo, hi, hi], r, g, bl);
      quad([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1], [ux(x1, y0), ux(x0, y0), ux(x0, y1), ux(x1, y1)], [lo, lo, hi, hi], r, g, bl);
      quad([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], [ux(x0, z1), ux(x1, z1), ux(x1, z0), ux(x0, z0)], [1.05, 1.05, 1.05, 1.05], r, g, bl);
      quad([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], [ux(x0, z0), ux(x1, z0), ux(x1, z1), ux(x0, z1)], [0.6, 0.6, 0.6, 0.6], r, g, bl);
      return;
    }
    // восьмигранник: ось a, поперечные u и v
    const len = b.o === 'x' ? b.w : b.o === 'y' ? b.h : b.d, rad = (b.o === 'x' ? b.h : b.w) / 2 / Math.cos(Math.PI / 8);
    const at = (th: number, s: number): number[] => {
      const p = Math.cos(th) * rad, q = Math.sin(th) * rad, a = (s * len) / 2;
      return b.o === 'x' ? [cx + a, cy + p, cz + q] : b.o === 'y' ? [cx + q, cy + a, cz + p] : [cx + p, cy + q, cz + a];
    };
    const dir = (th: number): number[] => { const p = Math.cos(th), q = Math.sin(th); return b.o === 'x' ? [0, p, q] : b.o === 'y' ? [q, 0, p] : [p, q, 0]; };
    const ax = b.o === 'x' ? [1, 0, 0] : b.o === 'y' ? [0, 1, 0] : [0, 0, 1];
    for (let k = 0; k < 8; k++) {
      const a0 = ((k - 0.5) * Math.PI) / 4, a1 = ((k + 0.5) * Math.PI) / 4, n = dir((a0 + a1) / 2), sh = 0.86 + 0.14 * n[1];
      quad([at(a0, -1), at(a1, -1), at(a1, 1), at(a0, 1)], n, [[k + ou, ov], [k + 0.8 + ou, ov], [k + 0.8 + ou, ov + len], [k + ou, ov + len]], [sh, sh, sh, sh], r, g, bl);
      for (const s of [1, -1]) {
        const o = P.length / 3, pts = s > 0 ? [at(a0, 1), at(a1, 1)] : [at(a1, -1), at(a0, -1)], c = [cx + (ax[0] * s * len) / 2, cy + (ax[1] * s * len) / 2, cz + (ax[2] * s * len) / 2];
        for (const p of [c, ...pts]) { P.push(p[0], p[1], p[2]); N.push(ax[0] * s, ax[1] * s, ax[2] * s); U.push(((b.o === 'x' ? p[2] : p[0]) + ou) / 4, ((b.o === 'y' ? p[2] : p[1]) + ov) / 4); C.push(r * 0.96, g * 0.96, bl * 0.96); }
        I.push(o, o + 1, o + 2);
      }
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  geo.setIndex(I);
  return geo;
}

const roles = new WeakMap<VModel, Map<Record<string, number>, Map<string, THREE.BufferGeometry>>>();
/** Геометрии модели по ролям, с кешем */
export function geosOf(m: VModel, pal: Record<string, number>) {
  let a = roles.get(m);
  if (!a) roles.set(m, (a = new Map()));
  let g = a.get(pal);
  if (!g) {
    g = new Map();
    const by = new Map<string, Vox[]>();
    for (const v of m.v) { const l = by.get(v.r); if (l) l.push(v); else by.set(v.r, [v]); }
    for (const [r, l] of by) g.set(r, bake(l, pal, m.piv[r] ?? [0, 0, 0]));
    a.set(pal, g);
  }
  return g;
}
