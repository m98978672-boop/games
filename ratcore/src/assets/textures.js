// RatCore Assets — Процедурный генератор текстур RatTex + нормали Собеля + повреждённая версия (A-13)

import { clamp, fbm2D } from '../core/math.js';
import { packRGBA, unpackRGBA } from './raster.js';

function parseHexRGB(hex, fallback = [140, 160, 180]) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// A-13: Автоматическая карта нормалей (оператор Собеля)
export function computeSobelNormals(pixels, width, height, strength = 2.0) {
  const normals = new Uint32Array(width * height);
  const lumAt = (x, y) => {
    const cx = ((x % width) + width) % width;
    const cy = ((y % height) + height) % height;
    const [r, g, b] = unpackRGBA(pixels[cy * width + cx]);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const tl = lumAt(x - 1, y - 1);
      const t = lumAt(x, y - 1);
      const tr = lumAt(x + 1, y - 1);
      const l = lumAt(x - 1, y);
      const r = lumAt(x + 1, y);
      const bl = lumAt(x - 1, y + 1);
      const b = lumAt(x, y + 1);
      const br = lumAt(x + 1, y + 1);

      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr);
      const nx = -dx * strength;
      const ny = -dy * strength;
      const nz = 1.0;
      const len = Math.hypot(nx, ny, nz);
      normals[y * width + x] = packRGBA(
        clamp(((nx / len) * 0.5 + 0.5) * 255, 0, 255) | 0,
        clamp(((ny / len) * 0.5 + 0.5) * 255, 0, 255) | 0,
        clamp(((nz / len) * 0.5 + 0.5) * 255, 0, 255) | 0,
        255
      );
    }
  }
  return normals;
}

// Автоматическая повреждённая версия текстуры (для слота t + 2048)
export function buildDamagedPixels(pixels, width, height, seed = 101) {
  const out = new Uint32Array(pixels.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const [r, g, b, a] = unpackRGBA(pixels[idx]);
      const crack = Math.abs(fbm2D(x * 0.18, y * 0.18, { octaves: 3, seed }));
      const soot = Math.max(0, fbm2D(x * 0.08 + 7, y * 0.08 - 3, { octaves: 2, seed: seed + 19 }));
      const mult = crack < 0.08 ? 0.25 : (1 - soot * 0.45);
      out[idx] = packRGBA(clamp(r * mult, 0, 255) | 0, clamp(g * mult, 0, 255) | 0, clamp(b * mult, 0, 255) | 0, a);
    }
  }
  return out;
}

const palette = [[179,111,85],[148,155,147],[111,146,151],[191,163,115],[149,119,153],[111,147,113],[98,109,129],[200,188,164]];
function hash(x,y,seed) {
  let n=Math.imul(x+1,374761393)^Math.imul(y+1,668265263)^Math.imul(seed+1,1274126177);
  n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967296;
}
const mod=(x,n)=>((x%n)+n)%n;
function pattern(kind,x,y,n,seed) {
  const a=hash(x,y,seed)-.5, row=Math.floor(y/n), col=Math.floor(x/n);
  switch(kind) {
    case 0: return mod(y,n)<1 || mod(x+(row%2)*n,n*2)<1 ? -29 : 13*hash(Math.floor((x+(row%2)*n)/(n*2)),row,seed)+a*8;
    case 1: return mod(y,n)<1 || mod(x+row*n,n*4)<1 ? -27 : 12*Math.sin(x*.3+Math.sin(y*.8)*2)+17*(hash(0,row,seed)-.5);
    case 2: return a>.31 ? 44 : a<-.33 ? -32 : a*7;
    case 3: return 20*Math.sin(y*.42+2*Math.sin(x*.13))+a*10;
    case 4: return mod(y,n)<1 || mod(x,n)<1 ? -24 : 14*(1-mod(y,n)/n)+a*3;
    case 5: return a*18 + 13*(hash(col,row,seed)-.5);
    case 6: return a*56 + Math.sin((x+y)*.19)*11;
    case 7: return ((x%2===y%2)?12:-12) + a*8;
    case 8: return Math.sin(x*.11+y*.15)*22+a*8;
    case 9: return ((col+row)%2?18:-14)+a*5;
    case 10:return 42*(hash(x>>1,y>>1,seed)-.5)+a*28;
    case 11:return 16*(hash(x>>2,y>>2,seed)-.5)+a*10;
    case 12:return mod(y,n)<2?-31:mod(x+(row%2)*n/2,n)<1?-18:13*(1-mod(y,n)/n)+a*13;
    case 13:return mod(y,n)<1||mod(x,n)<1?-34:48*(hash(col,row,seed)-.5);
    case 14:{const ridge=mod(x+(row%2)*n/2,n), cross=mod(y,n);return Math.abs(ridge-cross)<1.4 && cross>1 && cross<n-1 ? 27 : -6+a*9;}
    case 15:return a*27+(hash(x>>2,y>>1,seed)>.82?-26:8);
  }
}
// Authored urban finishes: recesses, face-specific wear and staggered motifs.
function urbanPixels(w,h,seed,options) {
  const {family,palette:color,grade,variant,side}=options;
  for(const [v,max] of [[family,15],[color,7],[grade,7],[variant,3],[side,5]]) {
    if(!Number.isInteger(v)||v<0||v>max) throw new RangeError('Invalid urban material recipe');
  }
  const pixels=new Uint32Array(w*h);
  const tone=[0,-4,-2,3,12,-13][side];
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const u=Math.floor(i*64/w),v=Math.floor(j*64/h);
    const x=(side%2?v:u)+variant*7, y=(side%2?u:v)+side*3;
    const broad=hash(u>>3,v>>3,seed)-.5;
    const dirt=(hash(u>>2,v>>4,seed+9)-.5)*Math.max(0,v-37)*.38;
    const edge=Math.min(u,v,63-u,63-v);
    const wear=variant===3 && hash(u,v,seed+17)>.97 ? 22 : 0;
    const value=pattern(family,x,y,4+grade,seed)*(.90+variant*.11)+variant*4+(grade-3)*2
      +broad*9+dirt+wear+tone+(edge<2?(side===4?9:-8):0);
    const patina=family===8 && variant>0 ? Math.max(0, Math.min(.75,(variant*.16+hash(u>>3,v>>3,seed+8)*.5-.23))) : 0;
    const raw=family===8?[178,111,74]:palette[color];
    const target=[74,125,111];
    const [r,g,b]=raw.map((c,k)=>clamp(Math.round(c+(target[k]-c)*patina+value+(k===0?dirt*.45:0)),0,255));
    pixels[j*w+i]=packRGBA(r,g,b,255);
  }
  return pixels;
}

export function synthesizeTextureData({
  kind = 'noise',
  width = 32,
  height = 32,
  baseColor = '#6688aa',
  accentColor = '#33485c',
  seed = 1337,
  urban = {},
  withNormals = true,
  withDamaged = true,
} = {}) {
  const w = clamp(width | 0, 4, 256);
  const h = clamp(height | 0, 4, 256);
  const pixels = kind === 'urban' ? urbanPixels(w,h,seed,urban) : new Uint32Array(w * h);
  const base = parseHexRGB(baseColor, [102, 136, 170]);
  const accent = parseHexRGB(accentColor, [51, 72, 92]);

  for (let y = 0; kind !== 'urban' && y < h; y++) {
    for (let x = 0; x < w; x++) {
      let t = 0;
      const n = fbm2D((x / w) * 6, (y / h) * 6, { octaves: 3, seed }) * 0.5 + 0.5;
      if (kind === 'solid') {
        t = 0;
      } else if (kind === 'bricks') {
        const row = Math.floor(y / Math.max(4, h / 8));
        const bx = (x + (row % 2) * Math.floor(w / 8)) % Math.max(6, Math.floor(w / 4));
        const by = y % Math.max(4, Math.floor(h / 8));
        const mortar = bx === 0 || by === 0;
        t = mortar ? 0.85 : n * 0.35;
      } else if (kind === 'panels' || kind === 'metal') {
        const seam = x % Math.max(8, w >> 2) === 0 || y % Math.max(8, h >> 2) === 0;
        t = seam ? 0.75 : n * 0.25;
      } else if (kind === 'wood') {
        const grain = Math.sin((y / h) * 18 + n * 4) * 0.5 + 0.5;
        t = grain * 0.55;
      } else if (kind === 'water') {
        const wave = Math.sin((x / w) * Math.PI * 4 + n * 3) * 0.5 + 0.5;
        t = wave * 0.45;
      } else {
        // noise / grass / asphalt
        t = n * 0.65;
      }

      const r = clamp(base[0] + (accent[0] - base[0]) * t, 0, 255) | 0;
      const g = clamp(base[1] + (accent[1] - base[1]) * t, 0, 255) | 0;
      const b = clamp(base[2] + (accent[2] - base[2]) * t, 0, 255) | 0;
      pixels[y * w + x] = packRGBA(r, g, b, 255);
    }
  }

  return {
    width: w,
    height: h,
    pixels,
    normals: withNormals ? computeSobelNormals(pixels, w, h) : null,
    damagedPixels: withDamaged ? buildDamagedPixels(pixels, w, h, seed + 55) : null,
  };
}
