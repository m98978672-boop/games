import * as THREE from 'three';

// Low-res procedural textures (64px, bilinear + mipmaps) — the muddy early-2000s look.
// They are near-white so that per-vertex Roblox colours tint them.

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(size: number, draw: (ctx: CanvasRenderingContext2D, r: () => number, s: number) => void, seed: number) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  draw(ctx, rng(seed), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 1;
  return t;
}

function speckle(ctx: CanvasRenderingContext2D, r: () => number, s: number, base: number, amp: number, n: number, maxSize: number) {
  ctx.fillStyle = `rgb(${base},${base},${base})`;
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < n; i++) {
    const v = Math.max(0, Math.min(255, base + (r() - 0.5) * amp * 2));
    ctx.fillStyle = `rgba(${v},${v * 0.98},${v * 0.95},${0.35 + r() * 0.5})`;
    const w = 1 + r() * maxSize;
    const h = 1 + r() * maxSize;
    const x = r() * s;
    const y = r() * s;
    ctx.fillRect(x, y, w, h);
    ctx.fillRect(x - s, y, w, h);
    ctx.fillRect(x, y - s, w, h);
  }
}

export type TexKind = 'dirt' | 'wood' | 'metal' | 'grass' | 'fabric' | 'concrete' | 'flat' | 'leaf';

export function buildTextures(): Record<TexKind, THREE.Texture> {
  return {
    dirt: makeCanvas(64, (ctx, r, s) => {
      speckle(ctx, r, s, 205, 46, 420, 5);
      for (let i = 0; i < 26; i++) {
        ctx.fillStyle = `rgba(60,50,40,${0.12 + r() * 0.2})`;
        ctx.beginPath();
        ctx.arc(r() * s, r() * s, 1 + r() * 3, 0, 7);
        ctx.fill();
      }
    }, 11),
    wood: makeCanvas(64, (ctx, r, s) => {
      ctx.fillStyle = 'rgb(214,206,196)';
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y++) {
        const v = 180 + r() * 60;
        ctx.fillStyle = `rgba(${v},${v * 0.96},${v * 0.9},0.55)`;
        ctx.fillRect(0, y, s, 1);
      }
      ctx.fillStyle = 'rgba(40,30,20,0.45)';
      for (let y = 0; y < s; y += 16) ctx.fillRect(0, y, s, 1);
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = 'rgba(70,52,36,0.35)';
        ctx.beginPath();
        ctx.ellipse(r() * s, r() * s, 3 + r() * 3, 1.2, 0, 0, 7);
        ctx.fill();
      }
    }, 23),
    metal: makeCanvas(64, (ctx, r, s) => {
      speckle(ctx, r, s, 210, 22, 260, 9);
      ctx.strokeStyle = 'rgba(40,40,40,0.25)';
      for (let i = 0; i < 9; i++) {
        ctx.beginPath();
        const y = r() * s;
        ctx.moveTo(r() * s, y);
        ctx.lineTo(r() * s, y + (r() - 0.5) * 6);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(120,70,40,0.22)';
      for (let i = 0; i < 12; i++) ctx.fillRect(r() * s, r() * s, 2 + r() * 5, 1 + r() * 3);
    }, 37),
    grass: makeCanvas(64, (ctx, r, s) => {
      speckle(ctx, r, s, 200, 60, 700, 2.5);
      for (let i = 0; i < 120; i++) {
        ctx.fillStyle = `rgba(${150 + r() * 100},255,${120 + r() * 60},0.16)`;
        ctx.fillRect(r() * s, r() * s, 1, 2 + r() * 3);
      }
    }, 41),
    leaf: makeCanvas(64, (ctx, r, s) => {
      speckle(ctx, r, s, 190, 70, 520, 4);
      for (let i = 0; i < 60; i++) {
        ctx.fillStyle = `rgba(20,40,20,${0.15 + r() * 0.25})`;
        ctx.beginPath();
        ctx.ellipse(r() * s, r() * s, 2 + r() * 3, 1 + r() * 2, r() * 3, 0, 7);
        ctx.fill();
      }
    }, 43),
    fabric: makeCanvas(64, (ctx, r, s) => {
      ctx.fillStyle = 'rgb(222,220,214)';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < s; i += 2) {
        ctx.fillStyle = `rgba(90,86,76,${0.1 + r() * 0.1})`;
        ctx.fillRect(i, 0, 1, s);
        ctx.fillRect(0, i, s, 1);
      }
    }, 53),
    concrete: makeCanvas(64, (ctx, r, s) => {
      speckle(ctx, r, s, 208, 26, 520, 3);
      ctx.strokeStyle = 'rgba(30,30,30,0.3)';
      ctx.beginPath();
      let x = r() * s;
      let y = 0;
      ctx.moveTo(x, y);
      while (y < s) {
        x += (r() - 0.5) * 10;
        y += 4 + r() * 6;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.fillRect(0, 0, s, 1);
      ctx.fillRect(0, 0, 1, s);
    }, 61),
    flat: makeCanvas(8, (ctx, _r, s) => {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, s, s);
    }, 1),
  };
}

export function materialKind(m: string): TexKind | 'neon' | 'glass' | 'force' {
  switch (m) {
    case 'Ground': case 'Mud': case 'Slate': case 'Sand': case 'Rock':
      return 'dirt';
    case 'Wood': case 'WoodPlanks':
      return 'wood';
    case 'Metal': case 'CorrodedMetal': case 'DiamondPlate':
      return 'metal';
    case 'Grass':
      return 'grass';
    case 'LeafyGrass':
      return 'leaf';
    case 'Fabric':
      return 'fabric';
    case 'Concrete':
      return 'concrete';
    case 'Neon':
      return 'neon';
    case 'Glass':
      return 'glass';
    case 'ForceField':
      return 'force';
    default:
      return 'flat';
  }
}

export function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function ladderTexture() {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = '#d8d0c0';
  ctx.fillRect(0, 0, 5, 32);
  ctx.fillRect(27, 0, 5, 32);
  ctx.fillRect(0, 4, 32, 5);
  ctx.fillRect(0, 20, 32, 5);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  return t;
}

export function waterTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const r = rng(77);
  ctx.fillStyle = 'rgb(150,190,190)';
  ctx.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 70; i++) {
    ctx.strokeStyle = `rgba(255,255,255,${0.1 + r() * 0.25})`;
    ctx.beginPath();
    const x = r() * 64;
    const y = r() * 64;
    ctx.ellipse(x, y, 3 + r() * 7, 1 + r() * 2, r() * 0.6, 0, 7);
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
