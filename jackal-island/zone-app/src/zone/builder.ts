import { mulberry32 } from "@/game/textures";
import { B } from "./blocks";
import { D, W, type Voxels } from "./voxels";

/** y of the topmost ground block in every flattened area (you stand at G + 1) */
export const G = 24;
/** y of the topmost water block */
export const WATER = 22;

export type PropType =
  | "carA"
  | "carB"
  | "carC"
  | "truck"
  | "bus"
  | "van"
  | "btr"
  | "tractor"
  | "helicopter"
  | "locomotive"
  | "wagon"
  | "tank"
  | "coach"
  | "boat"
  | "bumper"
  | "bench";

export interface PropPlacement {
  type: PropType;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

/** Block lettering; yaw 0 is readable from the south. */
export interface TextPlacement {
  text: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  unit: number;
  color: string;
}

export interface Wire {
  from: [number, number, number];
  to: [number, number, number];
  sag: number;
}

function hash2(ix: number, iz: number) {
  const s = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export function noise(x: number, z: number) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const u = fx * fx * (3 - 2 * fx);
  const v = fz * fz * (3 - 2 * fz);
  return (
    (hash2(ix, iz) * (1 - u) + hash2(ix + 1, iz) * u) * (1 - v) + (hash2(ix, iz + 1) * (1 - u) + hash2(ix + 1, iz + 1) * u) * v
  );
}

export const fbm = (x: number, z: number) =>
  noise(x, z) * 0.55 + noise(x * 2.1 + 7, z * 2.1 + 3) * 0.28 + noise(x * 4.3 + 1, z * 4.3 + 9) * 0.17;

export const smooth = (t: number) => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};

/** Drawing primitives plus the lists of things that are not blocks (vehicles, lettering, wires). */
export class Builder {
  readonly rnd = mulberry32(1986);
  readonly props: PropPlacement[] = [];
  readonly texts: TextPlacement[] = [];
  readonly wires: Wire[] = [];
  /** blinking red aviation lights */
  readonly beacons: [number, number, number][] = [];
  /** rotating searchlights on the watchtowers */
  readonly searchlights: [number, number, number][] = [];

  constructor(readonly v: Voxels) {}

  chance(p: number) {
    return this.rnd() < p;
  }

  int(a: number, b: number) {
    return a + Math.floor(this.rnd() * (b - a + 1));
  }

  pick<T>(list: readonly T[]) {
    return list[Math.floor(this.rnd() * list.length)];
  }

  set(x: number, y: number, z: number, id: number) {
    this.v.set(Math.round(x), Math.round(y), Math.round(z), id);
  }

  /** places a block only into air */
  add(x: number, y: number, z: number, id: number) {
    if (this.v.get(x, y, z) === 0) this.v.set(x, y, z, id);
  }

  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, id: number) {
    for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.v.set(x, y, z, id);
  }

  /** box where every block is picked separately */
  mix(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, ids: readonly number[]) {
    for (let y = y0; y <= y1; y++)
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.v.set(x, y, z, this.pick(ids));
  }

  /** the four vertical walls of a box */
  walls(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, id: number) {
    this.box(x0, y0, z0, x1, y1, z0, id);
    this.box(x0, y0, z1, x1, y1, z1, id);
    this.box(x0, y0, z0, x0, y1, z1, id);
    this.box(x1, y0, z0, x1, y1, z1, id);
  }

  line(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, id: number) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0))));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      this.set(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t, id);
    }
  }

  /** filled disc, or a ring when `width` is given */
  disc(cx: number, y: number, cz: number, r: number, id: number, width = Infinity) {
    for (let z = Math.floor(cz - r - 1); z <= cz + r + 1; z++) {
      for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
        const d = Math.hypot(x - cx, z - cz);
        if (d <= r + 0.3 && d > r + 0.3 - width) this.v.set(x, y, z, id);
      }
    }
  }

  cylinder(cx: number, cz: number, r: number, y0: number, y1: number, id: number, width = Infinity) {
    for (let y = y0; y <= y1; y++) this.disc(cx, y, cz, r, id, width);
  }

  reserve(x0: number, z0: number, x1: number, z1: number, level = 1) {
    for (let z = Math.max(0, z0); z <= Math.min(D - 1, z1); z++) {
      for (let x = Math.max(0, x0); x <= Math.min(W - 1, x1); x++) {
        const i = z * W + x;
        const old = this.v.reserved[i];
        if (old !== 1) this.v.reserved[i] = level;
      }
    }
  }

  isReserved(x: number, z: number) {
    return this.v.inside(x, z) ? this.v.reserved[z * W + x] : 1;
  }

  prop(type: PropType, x: number, z: number, yaw = 0, y?: number) {
    // Models are placed after the terrain, so use the actual surface instead
    // of assuming every road and yard is at the same height.
    const ground = y ?? this.v.floor(x, z, G + 9);
    this.props.push({ type, x, y: ground, z, yaw });
  }

  text(text: string, x: number, y: number, z: number, unit: number, color: string, yaw = 0) {
    this.texts.push({ text, x, y, z, yaw, unit, color });
  }

  /** street lamp: a thin pole with a lantern block; only some of them still work */
  lampPost(x: number, z: number, working: boolean, height = 5) {
    for (let y = G + 1; y < G + height; y++) this.v.set(x, y, z, B.pole);
    this.v.set(x, G + height, z, working ? B.lamp : B.lampOff);
  }

  /** straight fence following the terrain, skipping water and `gap` cells */
  fence(x0: number, z0: number, x1: number, z1: number, gap?: (x: number, z: number) => boolean) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0));
    for (let i = 0; i <= n; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / n);
      const z = Math.round(z0 + ((z1 - z0) * i) / n);
      const y = this.v.top(x, z);
      if (gap?.(x, z) || y < 0 || this.v.get(x, y, z) === B.water) continue;
      const post = i % 8 === 0;
      this.box(x, y + 1, z, x, y + 2, z, post ? B.concreteDark : B.fence);
      this.v.set(x, y + 3, z, B.barbed);
      if (i % 24 === 12) this.v.set(x, y + 3, z, x0 === x1 ? B.signRadX : B.signRad);
      this.reserve(x - 1, z - 1, x + 1, z + 1, 2);
      this.reserve(x, z, x, z);
    }
  }
}
