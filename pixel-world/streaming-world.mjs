// Deterministic chunk storage. Coordinates are global, including negative ones.
// Edits live separately from generated data so evicting a chunk never loses them.
export const STREAM_CHUNK = 16;
const mix = n => { n = Math.imul(n ^ n >>> 16, 0x7feb352d); n = Math.imul(n ^ n >>> 15, 0x846ca68b); return (n ^ n >>> 16) >>> 0; };
function hash(seed, x, z, salt = 0) {
  return mix(seed ^ Math.imul(x, 0x1f123bb5) ^ Math.imul(z, 0x5f356495) ^ salt) / 4294967295;
}
function noise(seed, x, z, scale, salt) {
  const px = x / scale, pz = z / scale, ix = Math.floor(px), iz = Math.floor(pz);
  let fx = px - ix, fz = pz - iz;
  fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
  const a = hash(seed, ix, iz, salt), b = hash(seed, ix + 1, iz, salt);
  const c = hash(seed, ix, iz + 1, salt), d = hash(seed, ix + 1, iz + 1, salt);
  return (a + (b - a) * fx) * (1 - fz) + (c + (d - c) * fx) * fz;
}

// The same global coordinates always produce the same column, independent of
// which neighbour was generated first. Rivers cross chunk boundaries smoothly.
export function terrainColumn(seed, x, z, version = 2) {
  const heat = noise(seed, x, z, 700, 1) * .75 + noise(seed, x, z, 260, 2) * .25;
  const biome = heat < .37 ? 'cold' : heat > .64 ? 'warm' : 'temperate';
  const continental = noise(seed, x, z, 560, 3);
  const sea = continental < .27;
  const riverCenter = Math.sin((x + seed % 4096) / 130) * 29 +
    Math.sin((x - seed % 997) / 43) * 8;
  const river = !sea && Math.abs((z % 512 + 512) % 512 - 256 - riverCenter) < 2.8;
  let height = Math.round(19 + 15 * continental + 4 * (noise(seed, x, z, 72, 4) - .5));
  height = Math.max(13, Math.min(38, height));
  // Each river rises gradually to a watershed and descends towards the next
  // lowland. Steps occur at integer x positions, independent of chunk order.
  const phase = ((x + seed % 4096) % 4096 + 4096) % 4096;
  const elevation = Math.floor(Math.min(phase, 4095 - phase) / 512);
  if (sea) height = 23;
  else if (river) height = 23 + (version >= 2 ? elevation : 0);
  const surface = sea || river || (biome === 'warm' && noise(seed, x, z, 90, 5) > .53) ? 'sand' : 'grass';
  return {height, biome, water: sea ? 'sea' : river ? 'river' : null, waterY: sea || river ? height + 1 : null, surface};
}

export class StreamingWorld {
  constructor(seed, tiles, height = 56, maxLoaded = 256, version = 2) {
    this.seed = seed >>> 0; this.tiles = tiles; this.height = height; this.version = version >= 2 ? 2 : 1;
    this.maxLoaded = Math.max(1, Math.floor(maxLoaded));
    this.loaded = new Map(); this.edits = new Map();
  }
  key(cx, cz) { return cx + ',' + cz; }
  locate(x, y, z) {
    const cx = Math.floor(x / STREAM_CHUNK), cz = Math.floor(z / STREAM_CHUNK);
    const lx = x - cx * STREAM_CHUNK, lz = z - cz * STREAM_CHUNK;
    return {cx, cz, index: (y * STREAM_CHUNK + lz) * STREAM_CHUNK + lx};
  }
  generate(cx, cz) {
    const T = this.tiles, data = new Uint8Array(STREAM_CHUNK * STREAM_CHUNK * this.height);
    for (let z = 0; z < STREAM_CHUNK; z++) for (let x = 0; x < STREAM_CHUNK; x++) {
      const gx = cx * STREAM_CHUNK + x, gz = cz * STREAM_CHUNK + z;
      const c = terrainColumn(this.seed, gx, gz, this.version);
      for (let y = 0; y <= c.height && y < this.height; y++) {
        let tile = y === 0 ? T.BEDROCK : y === c.height ? (c.surface === 'sand' ? T.SAND : T.GRASS) : y >= c.height - 3 ? T.DIRT : T.STONE;
        if (tile === T.STONE && y > 3 && y < c.height - 4) {
          // Coherent caves, deterministic in every direction and across chunk edges.
          const cave = noise(this.seed ^ Math.imul(Math.floor(y / 5), 8911), gx, gz, 27, 6);
          if (cave > .76) tile = T.AIR;
          else {
            const ore = hash(this.seed ^ Math.imul(y, 113), gx, gz, 7);
            if (ore > .994) tile = T.COAL;
            else if (ore > .99 && y < 15) tile = T.IRON;
          }
        }
        data[(y * STREAM_CHUNK + z) * STREAM_CHUNK + x] = tile;
      }
      if (c.water && c.waterY < this.height) data[(c.waterY * STREAM_CHUNK + z) * STREAM_CHUNK + x] = T.WATER;
    }
    const modifications = this.edits.get(this.key(cx, cz));
    if (modifications) for (const [index, tile] of modifications) data[index] = tile;
    return data;
  }
  chunk(cx, cz) {
    const key = this.key(cx, cz);
    if (!this.loaded.has(key)) {
      this.loaded.set(key, this.generate(cx, cz));
      while (this.loaded.size > this.maxLoaded) this.loaded.delete(this.loaded.keys().next().value);
    }
    return this.loaded.get(key);
  }
  // Adopt worker output only if the chunk is still absent; edits made while the
  // worker was running are replayed before the chunk can be read.
  acceptGenerated(cx, cz, data) {
    const key=this.key(cx,cz);
    if (!(data instanceof Uint8Array) || data.length !== STREAM_CHUNK * STREAM_CHUNK * this.height || this.loaded.has(key)) return false;
    const modifications=this.edits.get(key);
    if (modifications) for (const [index,tile] of modifications) data[index]=tile;
    this.loaded.set(key,data);
    while (this.loaded.size > this.maxLoaded) this.loaded.delete(this.loaded.keys().next().value);
    return true;
  }
  get(x, y, z) {
    if (y < 0) return this.tiles.BEDROCK;
    if (y >= this.height) return this.tiles.AIR;
    const p = this.locate(x, y, z);
    return this.chunk(p.cx, p.cz)[p.index];
  }
  set(x, y, z, tile) {
    if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(z) || y < 0 || y >= this.height || !Number.isInteger(tile) || tile < 0 || tile > 255) return false;
    const p = this.locate(x, y, z), key = this.key(p.cx, p.cz);
    this.chunk(p.cx, p.cz)[p.index] = tile;
    if (!this.edits.has(key)) this.edits.set(key, new Map());
    this.edits.get(key).set(p.index, tile);
    return true;
  }
  unload(cx, cz) { this.loaded.delete(this.key(cx, cz)); }
  snapshot() { return [...this.edits].map(([key, edits]) => [key, [...edits]]); }
  restore(snapshot) {
    const edits = new Map();
    if (Array.isArray(snapshot)) for (const entry of snapshot) {
      if (!Array.isArray(entry) || !/^-?\d+,-?\d+$/.test(entry[0]) || !Array.isArray(entry[1])) continue;
      const values = new Map();
      for (const pair of entry[1]) if (Array.isArray(pair) && Number.isInteger(pair[0]) && pair[0] >= 0 && pair[0] < STREAM_CHUNK * STREAM_CHUNK * this.height && Number.isInteger(pair[1]) && pair[1] >= 0 && pair[1] <= 255) values.set(pair[0], pair[1]);
      if (values.size) edits.set(entry[0], values);
    }
    this.edits = edits; this.loaded.clear();
  }
}

// Return render/load work in near-first order and evictions separately. A host
// can consume a few entries per frame instead of blocking on an entire ring.
export function planChunkWindow(cx, cz, radius, loadedKeys) {
  if (!Number.isSafeInteger(cx) || !Number.isSafeInteger(cz) || !Number.isInteger(radius) || radius < 0 || radius > 32) throw new RangeError('Invalid chunk window');
  const wanted = [], keep = new Set();
  for (let dz = -radius; dz <= radius; dz++) for (let dx = -radius; dx <= radius; dx++) {
    const key = (cx + dx) + ',' + (cz + dz);
    keep.add(key);
    wanted.push({cx:cx+dx, cz:cz+dz, key, distance:dx*dx+dz*dz});
  }
  wanted.sort((a,b) => a.distance - b.distance || a.cz - b.cz || a.cx - b.cx);
  const loaded = new Set(loadedKeys);
  return {load:wanted.filter(c => !loaded.has(c.key)), unload:[...loaded].filter(key => !keep.has(key))};
}

// Natural decoration depends on global position rather than generation order.
// The caller owns growth, removal and persistence of materialized vegetation.
export function naturalDecorAt(seed, x, z, version = 2) {
  const col = terrainColumn(seed, x, z, version);
  if (col.surface !== 'grass' || col.water) return null;
  const r = hash(seed, x, z, 0x51f15e);
  if (r < .018) {
    const v = hash(seed, x, z, 0x79c342);
    const type = col.biome === 'cold' ? (v < .68 ? 'spruce' : v < .9 ? 'pine' : 'birch') :
      col.biome === 'warm' ? (v < .8 ? 'oak' : v < .95 ? 'pine' : 'birch') :
      (v < .4 ? 'spruce' : v < .65 ? 'oak' : v < .85 ? 'birch' : 'pine');
    return {x,z,gy:col.height,type,variant:1,stage:1+Math.floor(hash(seed,x,z,0x2e71)*3)};
  }
  const nearWater = [[3,0],[-3,0],[0,3],[0,-3],[2,2],[2,-2],[-2,2],[-2,-2]]
    .some(([dx,dz]) => terrainColumn(seed,x+dx,z+dz,version).water);
  if (r < (nearWater ? .14 : .08)) return {x,z,gy:col.height,type:'flower',variant:1+Math.floor(hash(seed,x,z,0x1abc)*3)};
  if (r < (nearWater ? .48 : .25)) return {x,z,gy:col.height,type:'tuft',variant:1+Math.floor(hash(seed,x,z,0x1abc)*3)};
  return null;
}
