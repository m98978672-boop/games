// ===== course: terrain profile, surfaces, decor =====
// A drive is one side-on profile sampled every DX metres. It is assembled from pieces (yards, junction pads and
// roads, see 11_world.js) and keeps growing while you drive: when you pick a road at a junction, the stretch past
// the junction is cut off and the chosen road is appended. Everything that caches terrain (physics ground, terrain
// chunks) looks at the edit list to find out what changed.
const DX = 0.5;
const S_SNOW = 0, S_DEEP = 1, S_ICE = 2, S_GRAVEL = 3, S_RUTS = 4, S_ROCK = 5, S_WOOD = 6, S_SLABS = 7, S_MUD = 8;
const SURF = [
  { id: 'snow', name: 'Packed snow', mu: 0.36, soft: 0.04, uneven: 0.25, roll: 0.028, band: 0.34 },
  { id: 'deep', name: 'Deep snow', mu: 0.33, soft: 0.45, uneven: 0.55, roll: 0.040, band: 0.62 },
  { id: 'ice', name: 'Ice', mu: 0.10, soft: 0.0, uneven: 0.15, roll: 0.012, band: 0.30 },
  { id: 'gravel', name: 'Gravel', mu: 0.55, soft: 0.03, uneven: 0.30, roll: 0.020, band: 0.26 },
  { id: 'ruts', name: 'Frozen ruts', mu: 0.46, soft: 0.10, uneven: 0.75, roll: 0.032, band: 0.32 },
  { id: 'rock', name: 'Rock', mu: 0.62, soft: 0.0, uneven: 0.50, roll: 0.018, band: 0.22 },
  { id: 'wood', name: 'Timber', mu: 0.42, soft: 0.0, uneven: 0.10, roll: 0.014, band: 0.26 },
  { id: 'slabs', name: 'Concrete slabs', mu: 0.60, soft: 0.0, uneven: 0.10, roll: 0.012, band: 0.24 },
  { id: 'mud', name: 'Mud', mu: 0.27, soft: 0.34, uneven: 0.62, roll: 0.058, band: 0.34 },
];
// Tire loads compact or shear only materials that can actually yield. Densities are bulk kg/m³:
// digging moves native mass into a looser surface layer instead of deleting it from the heightfield.
const SOIL_BEHAVIOR = [
  { deformable: true, minSoft: 0.012, softRange: 0.28, maxRut: 0.65, density: 360, looseDensity: 190, compaction: 1.0, cutRate: 0.78, excavateLoose: 0.26, excavateCompacted: 0.78, spread: 3.8, gripLoss: 0.08 }, // packed snow
  { deformable: true, minSoft: 0.045, softRange: 0.42, maxRut: 2.7, density: 180, looseDensity: 82, compaction: 1.25, cutRate: 1.12, excavateLoose: 0.16, excavateCompacted: 0.75, spread: 4.8, gripLoss: 0.07 }, // deep snow
  { deformable: false, minSoft: 1, softRange: 1, maxRut: 0, density: 917, looseDensity: 917, compaction: 0, cutRate: 0, excavateLoose: 0, excavateCompacted: 0, spread: 0, gripLoss: 0 }, // load-bearing ice
  { deformable: true, minSoft: 0.005, softRange: 0.12, maxRut: 0.9, density: 1780, looseDensity: 1320, compaction: 0.58, cutRate: 0.52, excavateLoose: 0.65, excavateCompacted: 0.9, spread: 2.4, gripLoss: 0.16 }, // loose gravel
  { deformable: true, minSoft: 0.018, softRange: 0.22, maxRut: 1.55, density: 680, looseDensity: 390, compaction: 0.86, cutRate: 0.66, excavateLoose: 0.48, excavateCompacted: 0.86, spread: 4.5, gripLoss: 0.12 }, // broken frozen ruts
  { deformable: false, minSoft: 1, softRange: 1, maxRut: 0, density: 2600, looseDensity: 2600, compaction: 0, cutRate: 0, excavateLoose: 0, excavateCompacted: 0, spread: 0, gripLoss: 0 }, // rock
  { deformable: false, minSoft: 1, softRange: 1, maxRut: 0, density: 600, looseDensity: 600, compaction: 0, cutRate: 0, excavateLoose: 0, excavateCompacted: 0, spread: 0, gripLoss: 0 }, // timber
  { deformable: false, minSoft: 1, softRange: 1, maxRut: 0, density: 2400, looseDensity: 2400, compaction: 0, cutRate: 0, excavateLoose: 0, excavateCompacted: 0, spread: 0, gripLoss: 0 }, // concrete
  { deformable: true, minSoft: 0.022, softRange: 0.42, maxRut: 3.5, density: 1650, looseDensity: 1450, compaction: 0.76, cutRate: 0.9, excavateLoose: 0.4, excavateCompacted: 0.85, spread: 5.0, gripLoss: 0.14 }, // wet mud
];
const SOIL_TRACK_WIDTH = 0.32; // effective tyre-tread width used to keep the excavated mass ledger in kg
function soilSoftness(surface, base, state) {
  const env = state || {}, wet = clamp(env.wet || 0, 0, 1), extra = Math.max(0, env.extraSnow || 0);
  let soft = Math.max(0, base || 0);
  if (surface === S_MUD) soft += wet * 0.18;
  else if (surface === S_GRAVEL) soft += wet * 0.015;
  else if (surface === S_RUTS) soft += wet * 0.07;
  if (surface !== S_ICE && extra > 0) soft += extra * (surface === S_WOOD || surface === S_SLABS || surface === S_ROCK ? 0.25 : 1);
  if (surface === S_SNOW || surface === S_DEEP) soft += clamp(((env.temp === undefined ? -15 : env.temp) + 3) / 8, 0, 1) * 0.04;
  return clamp(soft, 0, 1);
}
const DB = 32; // decor bucket width (m)
const TERRAIN_CHUNK = 24, TERRAIN_PAD = 1.5; // terrain cache width and its sample/height margin

function trap(u, a) { // trapezoid-slope easing: 0..1, max slope = 1/(1-a)
  const s = 1 / (1 - a);
  if (u < a) return s * u * u / (2 * a);
  if (u > 1 - a) return 1 - s * (1 - u) * (1 - u) / (2 * a);
  return s * (a / 2 + (u - a));
}
function stepsFn(t, n, r) {
  const k = Math.min(n - 1, Math.floor(t * n)); const f = t * n - k;
  return (k + trap(Math.min(1, f / r), 0.2)) / n;
}

class Course {
  constructor(seed) {
    this.seed = seed; this.X0 = 0;
    this.y = []; this.s = []; this.soft = []; this.under = []; this.vis = []; this.bot = []; this.rut = []; this.compaction = []; this.spoil = [];
    this.excavatedMass = 0;
    this.decor = []; this.buckets = new Map(); this.dn = 0; this.drm = 0;
    this.marks = {}; this.cur = 0;
    this.solids = []; this.bgZones = []; this.zones = []; this.legs = [];
    this.vers = []; this.ver = 0; this.dirtyFrom = 0;
    this.localVers = new Map(); this.localStamp = null; this.localVersion = 0; this.localDirty = [];
  }
  get n() { return this.y.length; }
  get x() { return this.X0 + (this.y.length - 1) * DX; }
  get xEnd() { return this.x; }
  start(y) { this.y = [y]; this.s = [S_RUTS]; this.soft = [0.06]; this.under = [0]; this.vis = [NaN]; this.bot = [0]; this.rut = [0]; this.compaction = [0]; this.spoil = [null]; this.excavatedMass = 0; this.localVers.clear(); this.localStamp = null; this.localVersion = 0; this.localDirty = []; this.cur = y; }
  // bot: 1 where deep snow has no firm base within a tyre's reach (only on the most hidden roads)
  push(y, s, soft, under, vis, bot) { this.y.push(y); this.s.push(s); this.soft.push(soft); this.under.push(under || 0); this.vis.push(vis === undefined ? NaN : vis); this.bot.push(bot || 0); this.rut.push(0); this.compaction.push(0); this.spoil.push(null); this.cur = y; }
  sec(len, dy, surf, o) {
    o = o || {};
    const steps = Math.round(len / DX), y0 = this.cur, x0 = this.x;
    const amp = o.amp === undefined ? 0.5 : o.amp, wl = o.wl || 40, rough = o.rough || 0;
    const seed = (this.seed * 7919 + Math.round(x0) * 13) | 0;
    const edge = Math.min(0.35, (o.edge || 14) / len);
    for (let k = 1; k <= steps; k++) {
      const t = k / steps, x = x0 + k * DX;
      let f;
      if (o.shape === 'l') f = t;
      else if (o.shape === 'ramp') f = trap(t, 0.2);
      else if (o.shape === 'steps') f = stepsFn(t, o.n || 2, o.r || 0.85);
      else f = smooth(t);
      const env = sstep(0, edge, t) * sstep(1, 1 - edge, t);
      let y = y0 + dy * f + fbm1(x / wl, seed, 3) * amp * env;
      if (rough) y += (noise1(x / 1.9, seed + 17) * 0.6 + noise1(x / 1.1, seed + 29) * 0.28 + noise1(x / 0.55, seed + 43) * 0.12) * rough * 2.2 * env;
      if (o.bumps) for (const b of o.bumps) { const d = (x - b[0]) / b[2]; if (Math.abs(d) < 1) y += b[1] * 0.5 * (1 + Math.cos(Math.PI * d)); }
      const sf = o.surfFn ? o.surfFn(t, x) : surf;
      const sd = o.softFn ? o.softFn(t, x, sf) : SURF[sf].soft;
      this.push(y, sf, sd, o.under || 0, o.visFn ? o.visFn(t, x, y) : NaN, o.bot || 0);
    }
    return this;
  }
  mark(name) { this.marks[name] = this.x; return this; }
  // queries
  idx(x) { return (x - this.X0) / DX; }
  hAt(x) {
    const f = this.idx(x), i = Math.floor(f);
    if (i < 0) return this.y[0]; if (i >= this.n - 1) return this.y[this.n - 1];
    const t = f - i; return this.y[i] + (this.y[i + 1] - this.y[i]) * t;
  }
  slopeAt(x) { return (this.hAt(x + 1) - this.hAt(x - 1)) / 2; }
  ii(x) { return clamp(Math.round(this.idx(x)), 0, this.n - 1); }
  spoilDensity(mat, layer) {
    const soil = SOIL_BEHAVIOR[mat];
    return soil && layer ? Math.max(1, lerp(soil.looseDensity, soil.density, clamp(layer.compaction || 0, 0, 1))) : 1;
  }
  spoilLayerHeight(mat, layer) {
    if (!SOIL_BEHAVIOR[mat] || !layer || layer.mass <= 0) return 0;
    return layer.mass / this.spoilDensity(mat, layer);
  }
  spoilHeightAtIndex(i) {
    const stack = this.spoil[i]; if (!stack) return 0;
    let h = 0; for (const layer of stack) h += this.spoilLayerHeight(layer.mat, layer);
    return h;
  }
  // Deposited materials are kept bottom-to-top. The top layer controls tire grip and excavation order.
  spoilMatAtIndex(i) {
    const stack = this.spoil[i];
    if (!stack) return -1;
    for (let k = stack.length - 1; k >= 0; k--) if (stack[k].mass > 1e-8) return stack[k].mat;
    return -1;
  }
  spoilCompactionAtIndex(i, mat) {
    const stack = this.spoil[i]; if (!stack) return 0;
    for (let k = stack.length - 1; k >= 0; k--) if (stack[k].mat === mat) return stack[k].compaction || 0;
    return 0;
  }
  surfaceAtIndex(i) { const h = this.spoilHeightAtIndex(i); return h > 0.025 ? this.spoilMatAtIndex(i) : this.s[i]; }
  surfAt(x) { return this.surfaceAtIndex(this.ii(x)); }
  softAt(x) {
    const i = this.ii(x), mat = this.spoilMatAtIndex(i), height = this.spoilHeightAtIndex(i);
    return mat >= 0 && height > 0.025 ? SURF[mat].soft * lerp(1, 0.48, this.spoilCompactionAtIndex(i, mat)) : this.soft[i] * lerp(1, 0.48, this.compaction[i] || 0);
  }
  botAt(x) { return this.bot[this.ii(x)] || 0; }
  visAt(x) { return this.vis[this.ii(x)]; }
  rutDepthAtIndex(i) { return Math.max(0, (this.rut[i] || 0) - this.spoilHeightAtIndex(i)); }
  rutAt(x) {
    if (!this.rut || !this.rut.length) return 0;
    const f = this.idx(x), i = Math.floor(f);
    if (i < 0) return this.rutDepthAtIndex(0);
    if (i >= this.n - 1) return this.rutDepthAtIndex(this.n - 1);
    return lerp(this.rutDepthAtIndex(i), this.rutDepthAtIndex(i + 1), f - i);
  }
  materialMass() {
    let kg = 0;
    for (let i = 0; i < this.spoil.length; i++) {
      const stack = this.spoil[i]; if (stack) for (const layer of stack) kg += layer.mass * DX * SOIL_TRACK_WIDTH;
    }
    return kg;
  }
  markLocalEdit(i0, i1, stamp) {
    if (stamp === undefined || stamp !== this.localStamp || this.localVersion !== this.ver) {
      this.localStamp = stamp; this.localVersion = ++this.ver;
    }
    this.localDirty.push([i0, i1]);
    const x0 = this.X0 + i0 * DX, x1 = this.X0 + i1 * DX;
    for (let k = Math.floor((x0 - TERRAIN_PAD) / TERRAIN_CHUNK); k <= Math.floor((x1 + TERRAIN_PAD) / TERRAIN_CHUNK); k++) this.localVers.set(k, this.localVersion);
  }
  _compactSpoilAt(i, blend, loadFactor) {
    const stack = this.spoil[i]; if (!stack) return 0;
    const before = this.spoilHeightAtIndex(i);
    for (const layer of stack) {
      const soil = SOIL_BEHAVIOR[layer.mat];
      if (!soil || !soil.deformable || !layer.mass) continue;
      const squeeze = clamp(blend * soil.compaction * loadFactor, 0, 0.28);
      layer.compaction = clamp((layer.compaction || 0) + (1 - (layer.compaction || 0)) * squeeze, 0, 1);
    }
    const settled = before - this.spoilHeightAtIndex(i);
    if (settled > 0) this.y[i] -= settled;
    return settled;
  }
  _takeSpoilAt(i, depth, movedMass) {
    const stack = this.spoil[i]; if (!stack || depth <= 0) return 0;
    let remaining = depth, removed = 0;
    while (remaining > 1e-8 && stack.length) {
      const layer = stack[stack.length - 1], mat = layer.mat, h = this.spoilLayerHeight(mat, layer);
      if (h <= 1e-8) { stack.pop(); continue; }
      const density = this.spoilDensity(mat, layer), take = Math.min(remaining, h), massPerArea = take * density;
      layer.mass = Math.max(0, layer.mass - massPerArea);
      movedMass.set(mat, (movedMass.get(mat) || 0) + massPerArea * DX * SOIL_TRACK_WIDTH);
      removed += take; remaining -= take;
      if (layer.mass <= 1e-8) stack.pop();
    }
    if (removed > 0) this.y[i] -= removed;
    if (!stack.length) this.spoil[i] = null;
    return removed;
  }
  _addSpoilMassAt(i, mat, massPerArea) {
    if (massPerArea <= 0) return 0;
    let stack = this.spoil[i]; if (!stack) this.spoil[i] = stack = [];
    const soil = SOIL_BEHAVIOR[mat], loose = Math.max(1, soil.looseDensity);
    let layer = stack[stack.length - 1];
    if (!layer || layer.mat !== mat) { layer = { mat, mass: 0, compaction: 0 }; stack.push(layer); }
    const before = this.spoilLayerHeight(mat, layer), oldDensity = this.spoilDensity(mat, layer);
    const totalMass = layer.mass + massPerArea, addVolume = massPerArea / loose;
    const totalVolume = layer.mass / oldDensity + addVolume, effectiveDensity = totalMass / Math.max(1e-9, totalVolume);
    const range = soil.density - loose;
    layer.mass = totalMass; layer.compaction = range > 1 ? clamp((effectiveDensity - loose) / range, 0, 1) : 0;
    const rise = this.spoilLayerHeight(mat, layer) - before;
    this.y[i] += rise;
    return rise;
  }
  _depositSpoil(x, reach, movedMass) {
    let first = this.n, last = -1;
    if (!movedMass || !movedMass.size) return [first, last];
    for (const [mat, mass] of movedMass) {
      const soil = SOIL_BEHAVIOR[mat]; if (!soil || !soil.deformable || mass <= 0) continue;
      const inner = reach + 0.25, spread = Math.max(DX, soil.spread), outer = inner + spread;
      const candidates = sign => {
        const lo = sign < 0 ? x - outer : x + inner, hi = sign < 0 ? x - inner : x + outer;
        const a = clamp(Math.floor(this.idx(lo)), 0, this.n - 1), b = clamp(Math.ceil(this.idx(hi)), 0, this.n - 1), out = [];
        for (let i = a; i <= b; i++) {
          const distance = Math.abs(this.X0 + i * DX - x);
          if (distance < inner - DX * 0.55 || distance > outer + DX * 0.55) continue;
          const t = clamp((distance - inner) / spread, 0, 1), taper = Math.sin(Math.PI * t);
          // A squared sine has a zero slope and zero height at both toes: loose spoil fades into the native profile
          // instead of leaving a raised shelf at the edge of its spread.
          const weight = taper * taper;
          if (weight > 1e-8) out.push({ i, weight });
        }
        return out;
      };
      let sides = [candidates(-1), candidates(1)].filter(a => a.length);
      if (!sides.length) {
        const center = this.ii(x), fallback = [];
        for (let d = 1; d <= 12 && !fallback.length; d++) for (const i of [center - d, center + d]) if (i >= 0 && i < this.n) fallback.push({ i, weight: 1 });
        sides = fallback.length ? [fallback] : [];
      }
      const width = SOIL_TRACK_WIDTH, strip = DX * width;
      for (const side of sides) {
        let sum = 0; for (const q of side) sum += q.weight;
        if (!sum) continue;
        const share = mass / sides.length;
        for (const q of side) {
          const rise = this._addSpoilMassAt(q.i, mat, share * q.weight / sum / strip);
          if (rise > 1e-8) { first = Math.min(first, q.i); last = Math.max(last, q.i); }
        }
      }
    }
    return [first, last];
  }
  // Compaction changes density; actual excavation is transferred to loose, material-specific berms beside
  // the rut. The berms are part of y[] so the renderer, wheel contacts and Planck ground all see the same mass.
  deformAt(x, target, blend, radius, stamp, digIncrement, state) {
    const cut = Math.max(0, digIncrement || 0), env = state || {};
    if ((target <= 0 && cut <= 0) || blend <= 0 || this.n < 2) return 0;
    const reach = Math.max(DX, radius || 0.55), i0 = clamp(Math.floor(this.idx(x - reach)), 0, this.n - 1), i1 = clamp(Math.ceil(this.idx(x + reach)), 0, this.n - 1);
    const wet = clamp(env.wet || 0, 0, 1), thaw = clamp(((env.temp === undefined ? -15 : env.temp) + 3) / 8, 0, 1);
    const loadFactor = clamp((env.loadF === undefined ? 1 : env.loadF) * (env.pressureF === undefined ? 1 : env.pressureF), 0.5, 1.8);
    const movedMass = new Map(); let changed = 0, first = this.n, last = -1;
    const touch = i => { first = Math.min(first, i); last = Math.max(last, i); };
    for (let i = i0; i <= i1; i++) {
      const d = Math.abs(this.X0 + i * DX - x) / reach; if (d >= 1) continue;
      const shape = 0.5 + 0.5 * Math.cos(Math.PI * d), baseMat = this.s[i], baseSoil = SOIL_BEHAVIOR[baseMat];
      const pileBefore = this.spoilHeightAtIndex(i), pileMat = this.spoilMatAtIndex(i);
      const topMat = pileBefore > 0.005 ? pileMat : baseMat, topSoil = SOIL_BEHAVIOR[topMat];
      const baseSoft = soilSoftness(baseMat, (this.soft[i] || 0) * lerp(1, 0.48, this.compaction[i] || 0), env);
      const pileBaseSoft = pileMat >= 0 ? SURF[pileMat].soft * lerp(1, 0.48, this.spoilCompactionAtIndex(i, pileMat)) : 0;
      const topSoft = soilSoftness(topMat, pileBefore > 0.005 ? pileBaseSoft : this.soft[i] || 0, env);
      const native = !!(baseSoil && baseSoil.deformable && !this.under[i] && baseSoft > baseSoil.minSoft);
      const loose = !!(pileBefore > 0.002 && topSoil && topSoil.deformable && topSoft > topSoil.minSoft);
      if (!native && !loose) continue;

      const settle = this._compactSpoilAt(i, clamp(blend * loadFactor, 0, 0.18), loadFactor);
      if (settle > 0.00002) { changed = Math.max(changed, settle); touch(i); }
      const pileHeight = this.spoilHeightAtIndex(i), oldRut = this.rut[i] || 0;
      if (native && (pileHeight < 0.06 || oldRut > pileHeight + 0.05)) {
        const softScale = 0.72 + 0.28 * clamp(baseSoft / 0.38, 0, 1);
        const maxRut = (baseMat === S_DEEP && this.bot[i] ? 3.8 : baseSoil.maxRut) * softScale;
        const wanted = Math.min(maxRut, Math.max(0, target) * shape);
        const squeeze = clamp(blend * baseSoil.compaction * loadFactor, 0, 0.22);
        const compacted = Math.min(Math.max(0, maxRut - oldRut), Math.max(0, wanted - oldRut) * squeeze);
        if (compacted > 0.00002) {
          this.rut[i] = oldRut + compacted; this.y[i] -= compacted;
          this.compaction[i] = clamp((this.compaction[i] || 0) + compacted / Math.max(0.1, maxRut) * 0.9, 0, 1);
          changed = Math.max(changed, compacted); touch(i);
        }
      }
      if (cut <= 0) continue;

      const rawCut = cut * shape, activePile = this.spoilHeightAtIndex(i) > 0.005;
      let removedPile = 0;
      if (activePile) {
        const currentMat = this.spoilMatAtIndex(i), soil = SOIL_BEHAVIOR[currentMat];
        const compact = this.spoilCompactionAtIndex(i, currentMat), soft = soilSoftness(currentMat, SURF[currentMat].soft * lerp(1, 0.48, compact), env);
        const softF = clamp((soft - soil.minSoft) / soil.softRange, 0, 1);
        let mobility = currentMat === S_MUD ? 0.55 + 0.75 * wet : currentMat === S_GRAVEL ? 1 - 0.22 * wet : currentMat === S_RUTS ? 1 + 0.18 * wet : 1 + ((currentMat === S_SNOW || currentMat === S_DEEP) ? thaw * 0.18 : 0);
        removedPile = this._takeSpoilAt(i, rawCut * soil.cutRate * softF * mobility, movedMass);
        if (removedPile > 0.00002) { changed = Math.max(changed, removedPile); touch(i); }
      }
      const pileAfter = this.spoilHeightAtIndex(i);
      if (native && pileAfter < 0.02) {
        const softF = clamp((baseSoft - baseSoil.minSoft) / baseSoil.softRange, 0, 1);
        let mobility = baseMat === S_MUD ? 0.55 + 0.75 * wet : baseMat === S_GRAVEL ? 1 - 0.22 * wet : baseMat === S_RUTS ? 1 + 0.18 * wet : 1 + ((baseMat === S_SNOW || baseMat === S_DEEP) ? thaw * 0.18 : 0);
        const budget = Math.max(0, rawCut - removedPile) * baseSoil.cutRate * softF * mobility;
        const softScale = 0.72 + 0.28 * clamp(baseSoft / 0.38, 0, 1);
        const maxRut = (baseMat === S_DEEP && this.bot[i] ? 3.8 : baseSoil.maxRut) * softScale;
        const progressed = Math.min(Math.max(0, maxRut - (this.rut[i] || 0)), budget);
        if (progressed > 0.00002) {
          const dense = this.compaction[i] || 0;
          const excavation = progressed * lerp(baseSoil.excavateLoose, baseSoil.excavateCompacted, dense);
          const compactedPart = progressed - excavation;
          this.rut[i] = (this.rut[i] || 0) + progressed; this.y[i] -= progressed;
          this.compaction[i] = clamp(dense + compactedPart / Math.max(0.1, maxRut) * 0.9, 0, 1);
          if (excavation > 0) {
            const kg = excavation * baseSoil.density * DX * SOIL_TRACK_WIDTH;
            movedMass.set(baseMat, (movedMass.get(baseMat) || 0) + kg); this.excavatedMass += kg;
          }
          changed = Math.max(changed, progressed); touch(i);
        }
      }
    }
    const deposited = this._depositSpoil(x, reach, movedMass);
    if (deposited[1] >= 0) { first = Math.min(first, deposited[0]); last = Math.max(last, deposited[1]); changed = Math.max(changed, 0.00003); }
    if (changed > 0 && last >= first) {
      this.markLocalEdit(first, last, stamp);
      if (last === this.n - 1) this.cur = this.y[this.n - 1];
    }
    return changed;
  }
  // ---------- decor, bucketed by x so a long drive only touches what is near the camera ----------
  add(t, x, o) { const d = Object.assign({ t, x, z: 0, seed: (hashf(Math.round(x * 10), 77) * 1e6) | 0 }, o || {}); this.addDecor(d); return d; }
  addDecor(d) {
    d.o = this.dn++; this.decor.push(d);
    const k0 = Math.floor(Math.min(d.x, d.x1 === undefined ? d.x : d.x1) / DB), k1 = Math.floor(Math.max(d.x, d.x1 === undefined ? d.x : d.x1) / DB);
    for (let k = k0; k <= k1; k++) { let b = this.buckets.get(k); if (!b) this.buckets.set(k, b = []); b.push(d); }
    this._dq = null;
  }
  removeDecor(d) {
    const i = this.decor.indexOf(d); if (i < 0) return; this.decor.splice(i, 1);
    for (const b of this.buckets.values()) { const j = b.indexOf(d); if (j >= 0) b.splice(j, 1); }
    this.drm++; this._dq = null;
  }
  // decor overlapping [x0, x1], far layers first (z descending), then in the order it was added
  decorIn(x0, x1) {
    const k0 = Math.floor(x0 / DB), k1 = Math.floor(x1 / DB), key = k0 + ':' + k1 + ':' + this.dn + ':' + this.drm;
    if (this._dq && this._dq.key === key) return this._dq.list;
    const out = [], seen = new Set();
    for (let k = k0; k <= k1; k++) { const b = this.buckets.get(k); if (b) for (const d of b) if (!seen.has(d)) { seen.add(d); out.push(d); } }
    out.sort((a, b) => ((b.z || 0) - (a.z || 0)) || (a.o - b.o));
    this._dq = { key, list: out }; return out;
  }
  // ---------- editing ----------
  edit(x) { this.vers.push([x, ++this.ver]); this.dirtyFrom = Math.min(this.dirtyFrom, Math.max(0, Math.floor(this.idx(x)) - 1)); }
  // version of whatever lies in [x0, x1]: changes when that stretch is cut or extended
  verAt(x0, x1) {
    let v = 0; for (const e of this.vers) if (e[0] <= x1 + TERRAIN_PAD && e[1] > v) v = e[1];
    const k0 = Math.floor(x0 / TERRAIN_CHUNK), k1 = Math.floor((x1 - 1e-9) / TERRAIN_CHUNK);
    for (let k = k0; k <= k1; k++) v = Math.max(v, this.localVers.get(k) || 0);
    return v;
  }
  truncate(x) {
    const n = Math.max(2, Math.floor(this.idx(x)) + 1);
    if (n >= this.n) return;
    for (const a of [this.y, this.s, this.soft, this.under, this.vis, this.bot, this.rut, this.compaction, this.spoil]) if (a.length > n) a.length = n;
    this.cur = this.y[n - 1];
    const xe = this.x;
    for (const d of this.decor.slice()) if (Math.max(d.x, d.x1 === undefined ? d.x : d.x1) > xe) this.removeDecor(d);
    this.solids = this.solids.filter(s => s.x1 <= xe); this.bgZones = this.bgZones.filter(z => z.wx <= xe); this.zones = this.zones.filter(z => z.x1 <= xe);
    this.legs = this.legs.filter(l => l.x0 < xe); const last = this.legs[this.legs.length - 1]; if (last && last.x1 > xe) last.x1 = xe;
    this.edit(xe);
  }
  // append a piece (see buildPiece); rev runs it backwards. Returns the course x where it starts and ends.
  appendPiece(P, rev, leg) {
    const x0 = this.x, y0 = this.cur, n = P.y.length, L = (n - 1) * DX, yEnd = P.y[n - 1];
    for (let k = 1; k < n; k++) {
      const i = rev ? n - 1 - k : k, yr = rev ? P.y[i] - yEnd : P.y[i], v = P.vis[i];
      this.push(y0 + yr, P.s[i], P.soft[i], P.under[i], isNaN(v) ? NaN : y0 + (rev ? v - yEnd : v), P.bot ? P.bot[i] : 0);
    }
    const X = u => x0 + (rev ? L - u : u);
    for (const d of P.decor) {
      const q = Object.assign({}, d); q.x = X(d.x);
      if (d.x1 !== undefined) { q.x1 = X(d.x1); if (rev) { const a = q.x; q.x = q.x1; q.x1 = a; } }
      if (rev && q.lean) q.lean = -q.lean;
      if (rev && q.dir) q.dir = -q.dir;
      this.addDecor(q);
    }
    for (const s of P.solids || []) { const a = X(s.x0), b = X(s.x1); this.solids.push({ x0: Math.min(a, b), x1: Math.max(a, b), y0: y0 + (rev ? s.y0 - yEnd : s.y0), y1: y0 + (rev ? s.y1 - yEnd : s.y1), k: s.k }); }
    for (const z of P.bgZones || []) this.bgZones.push(Object.assign({}, z, { wx: X(z.wx) }));
    const x1 = this.x;
    if (leg) { leg.x0 = x0; leg.x1 = x1; leg.rev = !!rev; leg.L = L; this.legs.push(leg); }
    this.edit(x0); this.fixWater(Math.floor(this.idx(x0)) - 1);
    return { x0, x1, X };
  }
  // water under ice or logs, one stretch at a time: the bed deepens away from the banks
  fixWater(i0) {
    let i = clamp(i0, 0, this.n - 1), first = -1;
    while (i > 0 && this.under[i] === 1 && this.under[i - 1] === 1) i--;
    for (; i < this.n; i++) {
      if (this.under[i] !== 1) continue;
      let j = i; while (j + 1 < this.n && this.under[j + 1] === 1) j++;
      for (let k = i; k <= j; k++) { const e = Math.min(k - i, j - k) * DX, dep = Math.min(2.8, 0.2 + e * 0.045) * (0.85 + 0.15 * noise1(k * DX / 40, 7)); this.vis[k] = this.y[k] - 1.05 - dep; }
      if (first < 0) first = i;
      i = j;
    }
    if (first >= 0 && first < i0) this.edit(this.X0 + first * DX);
  }
}

function rockMix(t, x) { return fbm1(x / 22, 5, 2) > 0.18 ? S_ROCK : S_SNOW; }
function screeMix(t, x) { const v = fbm1(x / 18, 9, 2); return v > 0.2 ? S_ROCK : v < -0.35 ? S_SNOW : S_GRAVEL; }
function deepSoft(t, x, sf) { return sf === S_DEEP ? 0.42 + 0.16 * fbm1(x / 20, 3, 2) : SURF[sf].soft; }
// ice on a river (water under it, see fixWater) with patches of snow and pressure ridges
function iceSec(c, len, o) {
  o = o || {}; const x0 = c.x, patches = o.patches || [];
  return c.sec(len, o.dy || 0, S_ICE, {
    amp: 0.04, wl: 30, rough: 0.012, under: o.under || 1, bumps: (o.bumps || []).map(b => [x0 + b[0], b[1], b[2]]),
    surfFn: (t, x) => { const u = x - x0; for (const p of patches) if (u > p[0] && u < p[1]) return S_SNOW; return S_ICE; },
  });
}

// a flat test strip for the workshop floor
function buildFlatCourse() {
  const c = new Course(5); c.X0 = -30; c.start(0); c.s[0] = S_SLABS; c.soft[0] = 0;
  c.sec(60, 0, S_SLABS, { amp: 0, rough: 0, shape: 'l' });
  c.branch = 'garage';
  return c;
}
