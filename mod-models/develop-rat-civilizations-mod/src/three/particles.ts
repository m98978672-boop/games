import * as THREE from "three";

export type ParticleKind = "dust" | "heart" | "zzz" | "spark" | "crumb";

export interface SpawnOpts {
  count?: number;
  color?: string;
  life?: number;
  size?: number;
  sizeEnd?: number;
  speed?: number;
  spread?: number;
}

interface Particle {
  sprite: THREE.Sprite;
  material: THREE.SpriteMaterial;
  active: boolean;
  kind: ParticleKind;
  life: number;
  maxLife: number;
  vel: THREE.Vector3;
  gravity: number;
  drag: number;
  size0: number;
  size1: number;
  opacity: number;
  spin: number;
  phase: number;
  sway: number;
}

const HEART = [
  ".XX..XX.",
  "XXXXXXXX",
  "XXXXXXXX",
  "XXXXXXXX",
  ".XXXXXX.",
  "..XXXX..",
  "...XX...",
  "........",
];

const SPARK = [
  "...X...",
  "...X...",
  "..XXX..",
  "XXXXXXX",
  "..XXX..",
  "...X...",
  "...X...",
];

const DUST = [
  "..XXXX..",
  ".XXXXXX.",
  "XXXXXXXX",
  "XXXXXXXX",
  "XXXXXXXX",
  "XXXXXXXX",
  ".XXXXXX.",
  "..XXXX..",
];

const CRUMB = [
  ".XXX.",
  "XXXXX",
  "XXXX.",
  ".XXXX",
  "..XX.",
];

function pixelTexture(rows: string[], cell = 6): THREE.CanvasTexture {
  const cols = Math.max(...rows.map((r) => r.length));
  const canvas = document.createElement("canvas");
  canvas.width = cols * cell;
  canvas.height = rows.length * cell;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#ffffff";
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] === "X") ctx.fillRect(x * cell, y * cell, cell, cell);
    }
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  return tex;
}

function zTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, 64, 64);
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 54px Georgia, 'Times New Roman', serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("z", 34, 34);
  ctx.font = "700 30px Georgia, 'Times New Roman', serif";
  ctx.fillText("z", 13, 16);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

const PALETTE: Record<ParticleKind, string> = {
  dust: "#eadcc2",
  heart: "#e2665a",
  zzz: "#f7ecd6",
  spark: "#ffe08a",
  crumb: "#b98a5a",
};

interface KindPreset {
  size: number;
  sizeEnd: number;
  life: number;
  opacity: number;
  gravity: number;
  drag: number;
  upMin: number;
  upMax: number;
  side: number;
  spread: number;
  spin: number;
  sway: number;
}

const PRESETS: Record<ParticleKind, KindPreset> = {
  dust: { size: 0.07, sizeEnd: 0.26, life: 0.75, opacity: 0.5, gravity: 0.04, drag: 1.3, upMin: 0.08, upMax: 0.28, side: 0.16, spread: 0.1, spin: 0.5, sway: 0 },
  heart: { size: 0.1, sizeEnd: 0.16, life: 1.2, opacity: 0.95, gravity: 0.22, drag: 1.7, upMin: 0.22, upMax: 0.34, side: 0.06, spread: 0.08, spin: 0.0, sway: 0.12 },
  zzz: { size: 0.14, sizeEnd: 0.42, life: 2.1, opacity: 0.92, gravity: 0.02, drag: 0.5, upMin: 0.18, upMax: 0.26, side: 0.06, spread: 0.03, spin: 0.3, sway: 0.22 },
  spark: { size: 0.11, sizeEnd: 0.02, life: 0.6, opacity: 1, gravity: 2.6, drag: 0.9, upMin: 0.35, upMax: 1.25, side: 1.05, spread: 0.06, spin: 2.0, sway: 0 },
  crumb: { size: 0.055, sizeEnd: 0.028, life: 0.62, opacity: 1, gravity: 5.0, drag: 0.2, upMin: 0.55, upMax: 1.05, side: 0.42, spread: 0.05, spin: 3.0, sway: 0 },
};

export class ParticleSystem {
  private pool: Particle[] = [];
  private cursor = 0;
  private textures: Record<ParticleKind, THREE.Texture>;

  constructor(scene: THREE.Object3D, size = 96) {
    this.textures = {
      dust: pixelTexture(DUST),
      heart: pixelTexture(HEART),
      zzz: zTexture(),
      spark: pixelTexture(SPARK),
      crumb: pixelTexture(CRUMB, 8),
    };
    for (let i = 0; i < size; i++) {
      const material = new THREE.SpriteMaterial({
        map: this.textures.dust,
        transparent: true,
        depthWrite: false,
        opacity: 0,
      });
      material.toneMapped = false;
      const sprite = new THREE.Sprite(material);
      sprite.visible = false;
      sprite.renderOrder = 5;
      scene.add(sprite);
      this.pool.push({
        sprite,
        material,
        active: false,
        kind: "dust",
        life: 0,
        maxLife: 1,
        vel: new THREE.Vector3(),
        gravity: 0,
        drag: 0,
        size0: 0.1,
        size1: 0.1,
        opacity: 1,
        spin: 0,
        phase: 0,
        sway: 0,
      });
    }
  }

  spawn(kind: ParticleKind, pos: { x: number; y: number; z: number }, opts: SpawnOpts = {}): void {
    const base = PRESETS[kind];
    const count = opts.count ?? 1;
    const spread = opts.spread ?? base.spread;
    const speedMul = opts.speed ?? 1;
    const life = opts.life ?? base.life;
    const size = opts.size ?? base.size;
    const sizeEnd = opts.sizeEnd ?? base.sizeEnd;
    const color = opts.color ?? PALETTE[kind];

    for (let c = 0; c < count; c++) {
      let p: Particle | null = null;
      for (let i = 0; i < this.pool.length; i++) {
        const cand = this.pool[(this.cursor + i) % this.pool.length];
        if (!cand.active) {
          p = cand;
          this.cursor = (this.cursor + i + 1) % this.pool.length;
          break;
        }
      }
      if (!p) {
        p = this.pool[this.cursor];
        this.cursor = (this.cursor + 1) % this.pool.length;
      }
      const ang = Math.random() * Math.PI * 2;
      const rad = Math.sqrt(Math.random()) * base.side * speedMul;
      p.active = true;
      p.kind = kind;
      p.life = life * (0.85 + Math.random() * 0.3);
      p.maxLife = p.life;
      p.size0 = size * (0.85 + Math.random() * 0.3);
      p.size1 = sizeEnd * (0.85 + Math.random() * 0.3);
      p.opacity = base.opacity;
      p.gravity = base.gravity;
      p.drag = base.drag;
      p.spin = (Math.random() - 0.5) * 2 * base.spin;
      p.phase = Math.random() * Math.PI * 2;
      p.sway = base.sway * (0.6 + Math.random() * 0.8);
      p.vel.set(
        Math.cos(ang) * rad,
        (base.upMin + Math.random() * (base.upMax - base.upMin)) * speedMul,
        Math.sin(ang) * rad * 0.8,
      );
      p.sprite.position.set(
        pos.x + (Math.random() - 0.5) * spread * 2,
        pos.y + (Math.random() - 0.5) * spread,
        pos.z + (Math.random() - 0.5) * spread * 2,
      );
      p.material.map = this.textures[kind];
      p.material.color.set(color);
      p.material.opacity = base.opacity;
      p.material.needsUpdate = true;
      p.sprite.scale.setScalar(p.size0);
      p.sprite.visible = true;
    }
  }

  update(dt: number, time: number): void {
    for (const p of this.pool) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.sprite.visible = false;
        continue;
      }
      const k = 1 - p.life / p.maxLife;
      p.vel.y -= p.gravity * dt;
      p.vel.multiplyScalar(Math.max(0, 1 - p.drag * dt));
      p.sprite.position.x += (p.vel.x + Math.sin(time * 2.2 + p.phase) * p.sway) * dt;
      p.sprite.position.y += p.vel.y * dt;
      p.sprite.position.z += p.vel.z * dt;
      const size = p.size0 + (p.size1 - p.size0) * k;
      p.sprite.scale.setScalar(Math.max(0.001, size));
      p.material.rotation = p.spin * k;
      const fade = p.kind === "dust" ? Math.sin(Math.PI * Math.min(1, k * 1.15)) : 1 - k * k;
      p.material.opacity = p.opacity * Math.max(0, fade);
    }
  }

  clear(): void {
    for (const p of this.pool) {
      p.active = false;
      p.sprite.visible = false;
    }
  }
}
