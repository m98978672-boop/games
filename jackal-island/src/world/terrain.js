// Генерация острова: рельеф, биомы, пещеры, руды, дороги, постройки, растительность.
import { SEA, ORIGIN_X as OX, ORIGIN_Z as OZ } from '../core/constants.js';
import { fbm2, noise3, hash2, hash3, smoothstep, lerp } from '../core/noise.js';
import { B } from './blocks.js';
import { LAYOUT, ROAD_LAYOUT } from './sites.js';
import { buildStructures } from './structures.js';
import { vein } from './ores.js';

export const BIOME = { beach: 0, plains: 1, forest: 2, mountain: 3, badlands: 4, sea: 5 };

// x, z — проектные координаты. Остров вытянут на север и по бокам, южный берег прежний.
function baseHeight(x, z, seed) {
  const dist = Math.hypot((x - 192) / 222, (z - 192) / (z < 192 ? 250 : 180));
  const southDamp = smoothstep(14, 60, Math.hypot(x - 192, z - 368));
  const mtDist = Math.hypot(x - 88, z - 92);
  const coast = dist
    + (fbm2(x / 56, z / 56, seed + 3, 3) - 0.5) * 0.42 * southDamp * smoothstep(20, 70, mtDist)
    - Math.max(0, 1 - mtDist / 80) * 0.18;
  const land = smoothstep(1.03, 0.84, coast);
  const hills = fbm2(x / 58, z / 58, seed + 7, 4);
  const detail = fbm2(x / 17, z / 17, seed + 11, 2);
  let h = SEA - 7 + land * (8.6 + Math.max(0, hills - 0.4) * 17 + (detail - 0.5) * 2.4);
  const md = mtDist / 72;
  if (md < 1) {
    h += (Math.pow(1 - md, 1.35) * 24 + (1 - md) * (fbm2(x / 11, z / 11, seed + 13, 3) - 0.5) * 7) * land;
  }
  return h;
}

// Обход всех колонок мира: fn(мировые x, z, проектные x, z, индекс колонки).
function columns(world, fn, margin = 0) {
  const { w, d } = world;
  for (let k = margin; k < d - margin; k++) {
    for (let i = margin; i < w - margin; i++) fn(i, k, i - OX, k - OZ, i + k * w);
  }
}

export function heightmap(world) {
  const { w, d, seed } = world;
  const heights = new Int16Array(w * d);
  const flats = Object.values(LAYOUT);
  columns(world, (i, k, x, z, c) => {
    let h = baseHeight(x, z, seed);
    for (const site of flats) {
      const dx = x - site.x;
      const dz = z - site.z;
      const reach = site.r + site.blend;
      if (dx * dx + dz * dz >= reach * reach) continue;
      h = lerp(h, site.y, smoothstep(reach, site.r, Math.hypot(dx, dz)));
    }
    heights[c] = Math.max(2, Math.min(world.h - 14, Math.round(h)));
  });
  return heights;
}

function biomeAt(x, z, h, seed) {
  if (h < SEA) return BIOME.sea;
  const bad = Math.hypot(x - 292, z - 118) + (fbm2(x / 23, z / 23, seed + 17, 3) - 0.5) * 50;
  if (bad < 70) return BIOME.badlands;
  if (h <= SEA + 1) return BIOME.beach;
  if (h >= 34) return BIOME.mountain;
  if (fbm2(x / 38, z / 38, seed + 19, 3) > 0.53) return BIOME.forest;
  return BIOME.plains;
}

function fillColumns(world, heights, biomes) {
  const { seed } = world;
  columns(world, (i, k, x, z, c) => {
      const h = heights[c];
      const biome = biomeAt(x, z, h, seed);
      biomes[c] = biome;
      let top = B.grass;
      let under = B.dirt;
      if (biome === BIOME.sea) {
        top = hash2(x >> 2, z >> 2, seed + 5) < 0.3 ? B.gravel : B.sand;
        under = B.sand;
      } else if (biome === BIOME.beach) {
        top = B.sand;
        under = B.sand;
      } else if (biome === BIOME.badlands) {
        top = B.red_sand;
        under = B.red_rock;
      } else if (biome === BIOME.mountain) {
        const rough = fbm2(x / 9, z / 9, seed + 23, 2);
        top = h >= 44 ? (rough > 0.62 ? B.stone : B.snowy_grass) : rough > 0.6 ? B.stone : B.grass;
        under = top === B.stone ? B.stone : B.dirt;
      }
      for (let y = 0; y <= h; y++) {
        let id = B.stone;
        if (y === 0) id = B.bedrock;
        else if (y === h) id = top;
        else if (y > h - 4) id = under;
        else if (biome === BIOME.badlands && y > h - 9) id = B.red_rock;
        world.place(i, y, k, id);
      }
      for (let y = h + 1; y <= SEA; y++) world.place(i, y, k, B.water);
  });
}

function carveCaves(world, heights) {
  const { w, d, h: H, seed } = world;
  const step = 4;
  const gx = Math.floor(w / step) + 2;
  const gy = Math.floor(H / step) + 2;
  const gz = Math.floor(d / step) + 2;
  const a = new Float32Array(gx * gy * gz);
  const b = new Float32Array(gx * gy * gz);
  for (let j = 0; j < gy; j++) {
    for (let k = 0; k < gz; k++) {
      for (let i = 0; i < gx; i++) {
        const idx = i + gx * (k + gz * j);
        const px = (i * step - OX) / 21;
        const pz = (k * step - OZ) / 21;
        a[idx] = noise3(px, (j * step) / 12, pz, seed + 101);
        b[idx] = noise3(px, (j * step) / 12, pz, seed + 202);
      }
    }
  }
  const sample = (grid, x, y, z) => {
    const i = x >> 2;
    const j = y >> 2;
    const k = z >> 2;
    const tx = (x & 3) / 4;
    const ty = (y & 3) / 4;
    const tz = (z & 3) / 4;
    const base = i + gx * (k + gz * j);
    const up = base + gx * gz;
    const c00 = lerp(grid[base], grid[base + 1], tx);
    const c01 = lerp(grid[base + gx], grid[base + gx + 1], tx);
    const c10 = lerp(grid[up], grid[up + 1], tx);
    const c11 = lerp(grid[up + gx], grid[up + gx + 1], tx);
    return lerp(lerp(c00, c01, tz), lerp(c10, c11, tz), ty);
  };
  const flats = Object.values(LAYOUT);
  columns(world, (wx, wz, x, z, c) => {
    const h = heights[c];
    if (h <= SEA + 1) return;
    let ceiling = h - 4;
    let nearSite = false;
    for (const s of flats) {
      const dx = x - s.x;
      const dz = z - s.z;
      if (dx * dx + dz * dz < (s.r + 6) * (s.r + 6)) {
        nearSite = true;
        ceiling = Math.min(ceiling, s.y - 11);
      }
    }
    if (!nearSite && h >= 36) ceiling = h;
    for (let y = 3; y <= ceiling; y++) {
      if (Math.abs(sample(a, wx, y, wz) - 0.5) < 0.042 && Math.abs(sample(b, wx, y, wz) - 0.5) < 0.055) {
        world.place(wx, y, wz, B.air);
      }
    }
  });
}

function placeOres(world, heights) {
  const { w, d, seed } = world;
  const ores = [
    { id: B.coal_ore, count: 16, size: 9, min: 3, max: 42 },
    { id: B.iron_ore, count: 7, size: 6, min: 3, max: 30 },
    { id: B.sulfur_ore, count: 4, size: 5, min: 3, max: 24 },
    { id: B.gold_ore, count: 2, size: 4, min: 2, max: 13 },
  ];
  for (let cz = -OZ / 16; cz < (d - OZ) / 16; cz++) {
    for (let cx = -OX / 16; cx < (w - OX) / 16; cx++) {
      ores.forEach((ore, o) => {
        for (let n = 0; n < ore.count; n++) {
          const x = cx * 16 + Math.floor(hash3(cx, o, n, seed + 41) * 16) + OX;
          const z = cz * 16 + Math.floor(hash3(cx, o + 7, n + cz * 131, seed + 43) * 16) + OZ;
          const top = Math.min(ore.max, heights[x + z * w] - 3);
          if (top <= ore.min) continue;
          const y = ore.min + Math.floor(hash3(n, cz, o + cx * 57, seed + 47) * (top - ore.min));
          vein(world, x, y, z, ore.id, ore.size, seed + o * 13);
        }
      });
    }
  }
  // Выходы руды на склонах горы — видно издалека.
  for (let n = 0; n < 60; n++) {
    const x = 50 + Math.floor(hash2(n, 3, seed + 51) * 90) + OX;
    const z = 60 + Math.floor(hash2(n, 5, seed + 53) * 90) + OZ;
    const y = heights[x + z * w];
    const id = n % 3 === 0 ? B.iron_ore : B.coal_ore;
    vein(world, x, y, z, id, 4, seed + n, [B.stone]);
  }
}

function layRoads(world, heights) {
  const { w } = world;
  for (const road of ROAD_LAYOUT) {
    for (let s = 0; s + 1 < road.length; s++) {
      const [x0, z0] = [road[s][0] + OX, road[s][1] + OZ];
      const [x1, z1] = [road[s + 1][0] + OX, road[s + 1][1] + OZ];
      const len = Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0));
      for (let t = 0; t <= len; t++) {
        const px = Math.round(lerp(x0, x1, t / len));
        const pz = Math.round(lerp(z0, z1, t / len));
        for (const [ox, oz] of [[0, 0], [1, 0], [0, 1]]) {
          const x = px + ox;
          const z = pz + oz;
          const y = heights[x + z * w];
          const id = world.get(x, y, z);
          if (id === B.grass || id === B.dirt || id === B.snowy_grass || id === B.sand) world.place(x, y, z, B.path);
        }
      }
    }
  }
}

// x, z — проектные координаты.
function nearAnySite(x, z, pad) {
  for (const s of Object.values(LAYOUT)) if (Math.hypot(x - s.x, z - s.z) < s.r + pad) return true;
  return false;
}

function leafBlob(world, x, y, z, r, seed, trimCorners = true) {
  for (let dz = -r; dz <= r; dz++) {
    for (let dx = -r; dx <= r; dx++) {
      if (trimCorners && Math.abs(dx) === r && Math.abs(dz) === r && hash3(x + dx, y, z + dz, seed) < 0.75) continue;
      if (world.get(x + dx, y, z + dz) === B.air) world.place(x + dx, y, z + dz, B.leaves);
    }
  }
}

export function plantTree(world, x, ground, z, kind, seed) {
  if (kind === 'pine') {
    const h = 6 + Math.floor(hash2(x, z, seed) * 2);
    for (let y = 1; y <= h; y++) world.place(x, ground + y, z, B.log);
    for (let y = 3; y <= h; y++) leafBlob(world, x, ground + y, z, (h - y) % 2 === 0 ? 2 : 1, seed);
    leafBlob(world, x, ground + h + 1, z, 1, seed);
    world.place(x, ground + h + 2, z, B.leaves);
  } else {
    const h = 4 + Math.floor(hash2(x, z, seed) * 2);
    for (let y = 1; y <= h; y++) world.place(x, ground + y, z, B.log);
    leafBlob(world, x, ground + h - 1, z, 2, seed);
    leafBlob(world, x, ground + h, z, 2, seed);
    leafBlob(world, x, ground + h + 1, z, 1, seed, false);
    world.place(x, ground + h + 2, z, B.leaves);
  }
  world.place(x, ground, z, B.dirt);
}

function vegetation(world, heights, biomes) {
  const { w, d, seed } = world;
  const cell = 5;
  for (let cz = Math.ceil(-OZ / cell) + 1; cz < (d - OZ) / cell - 1; cz++) {
    for (let cx = Math.ceil(-OX / cell) + 1; cx < (w - OX) / cell - 1; cx++) {
      const x = cx * cell + Math.floor(hash2(cx, cz, seed + 31) * 4);
      const z = cz * cell + Math.floor(hash2(cx, cz, seed + 33) * 4);
      const wx = x + OX;
      const wz = z + OZ;
      const h = heights[wx + wz * w];
      const biome = biomes[wx + wz * w];
      const r = hash2(cx, cz, seed + 35);
      let p = 0;
      let kind = 'oak';
      if (biome === BIOME.forest) p = 0.78;
      else if (biome === BIOME.plains) p = 0.055;
      else if (biome === BIOME.mountain) { p = 0.22; kind = 'pine'; }
      else if (biome === BIOME.badlands) {
        if (r < 0.06 && world.get(wx, h, wz) === B.red_sand && world.get(wx, h + 1, wz) === B.air && !nearAnySite(x, z, 3)) {
          for (let y = 1; y <= 2 + (r < 0.03 ? 1 : 0); y++) world.place(wx, h + y, wz, B.cactus);
        }
        continue;
      }
      if (r >= p || nearAnySite(x, z, 3)) continue;
      const top = world.get(wx, h, wz);
      if (top !== B.grass && top !== B.snowy_grass) continue;
      if (world.get(wx, h + 1, wz) !== B.air) continue;
      plantTree(world, wx, h, wz, biome === BIOME.forest && r < 0.1 ? 'pine' : kind, seed + 37);
    }
  }
  columns(world, (wx, wz, x, z, c) => {
    const h = heights[c];
    if (world.get(wx, h + 1, wz) !== B.air || world.get(wx, h + 3, wz) !== B.air || world.get(wx, h + 4, wz) !== B.air) return;
    const top = world.get(wx, h, wz);
    const r = hash2(x, z, seed + 61);
    const biome = biomes[c];
    if (top === B.grass) {
      if (nearAnySite(x, z, -6)) return;
      if (r < (biome === BIOME.forest ? 0.05 : 0.08)) world.place(wx, h + 1, wz, B.tall_grass);
      else if (r < 0.093) world.place(wx, h + 1, wz, r < 0.087 ? B.flower_yellow : B.flower_red);
      else if (biome === BIOME.forest && r < 0.099) world.place(wx, h + 1, wz, B.berry_bush);
      else if (biome === BIOME.forest && r < 0.103) world.place(wx, h + 1, wz, B.mushroom);
      else if (biome === BIOME.plains && r < 0.096) world.place(wx, h + 1, wz, B.berry_bush);
    } else if (top === B.red_sand && r < 0.012) {
      world.place(wx, h + 1, wz, B.dead_bush);
    }
  }, 2);
}

export function generateWorld(world) {
  const heights = heightmap(world);
  const biomes = new Uint8Array(world.w * world.d);
  fillColumns(world, heights, biomes);
  carveCaves(world, heights);
  placeOres(world, heights);
  layRoads(world, heights);
  const features = buildStructures(world, heights);
  vegetation(world, heights, biomes);
  features.heights = heights;
  features.biomes = biomes;
  return features;
}
