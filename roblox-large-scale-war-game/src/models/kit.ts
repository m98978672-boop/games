/** Воксельный конструктор. Перёд модели — +Z, земля — y = 0, единица — метр. */
export type V3 = [number, number, number];

export interface Vox {
  /** роль: hull, turret, gun, wheel0…, rotor, radar, m0… — по ней работает анимация */
  r: string;
  /** центр */
  x: number; y: number; z: number;
  w: number; h: number; d: number;
  /** ключ палитры */
  c: string;
  /** восьмигранник вдоль оси (колёса, бочки, трубы) */
  o?: 'x' | 'y' | 'z';
}

export interface VModel {
  v: Vox[];
  piv: Record<string, V3>;
  par: Record<string, string>;
  /** дульные срезы в координатах модели */
  mz: V3[];
  /** полуразмеры корпуса и полная высота */
  hx: number; hz: number; h: number;
}

const r3 = (n: number) => Math.round(n * 1000) / 1000;

export class Kit {
  v: Vox[] = [];
  piv: Record<string, V3> = { hull: [0, 0, 0] };
  par: Record<string, string> = {};
  mz: V3[] = [];
  private role = 'hull';

  on(role: string, piv?: V3, parent = 'hull') {
    this.role = role;
    if (piv) {
      this.piv[role] = [r3(piv[0]), r3(piv[1]), r3(piv[2])];
      this.par[role] = parent;
    }
    return this;
  }

  /** x, z — центр, y — низ */
  box(x: number, y: number, z: number, w: number, h: number, d: number, c = 'p') {
    this.v.push({ r: this.role, x: r3(x), y: r3(y + h / 2), z: r3(z), w: r3(w), h: r3(h), d: r3(d), c });
    return this;
  }

  /** два бокса, зеркально по X */
  pair(x: number, y: number, z: number, w: number, h: number, d: number, c = 'p') {
    return this.box(x, y, z, w, h, d, c).box(-x, y, z, w, h, d, c);
  }

  /** восьмигранник, координаты центра */
  oct(o: 'x' | 'y' | 'z', x: number, y: number, z: number, r: number, len: number, c = 'p') {
    const s = r * 2;
    const [w, h, d] = o === 'x' ? [len, s, s] : o === 'y' ? [s, len, s] : [s, s, len];
    this.v.push({ r: this.role, x: r3(x), y: r3(y), z: r3(z), w: r3(w), h: r3(h), d: r3(d), c, o });
    return this;
  }

  muzzle(x: number, y: number, z: number) {
    this.mz.push([r3(x), r3(y), r3(z)]);
    return this;
  }

  done(): VModel {
    let hx = 0.3, hz = 0.3, h = 0.3;
    for (const b of this.v) {
      if (/^(rotor|tail|gun|m\d|prop|radar|flag)/.test(b.r)) continue;
      hx = Math.max(hx, Math.abs(b.x) + b.w / 2);
      hz = Math.max(hz, Math.abs(b.z) + b.d / 2);
      h = Math.max(h, b.y + b.h / 2);
    }
    return { v: this.v, piv: this.piv, par: this.par, mz: this.mz, hx: r3(hx), hz: r3(hz), h: r3(h) };
  }
}
