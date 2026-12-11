// RoxTown Carnage — code shared by server and browser (map generation, physics, tables).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.S = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const S = {};
  const TILE = (S.TILE = 64);
  S.DT = 1 / 60;
  S.LEVEL = 30; // world units per storey
  // The 64-unit tile and 46-unit coupe imply roughly 12.8 world units per metre (a 3.6 m car).
  // This gives shoreline lots a 2.5 m minimum natural buffer; tile placement rounds the clearance up.
  S.WORLD_UNITS_PER_METER = 12.8;
  S.SHORE_BUFFER_METERS = 2.5;
  S.SHORE_BUFFER_UNITS = Math.round(S.WORLD_UNITS_PER_METER * S.SHORE_BUFFER_METERS);
  S.CHUNK_TILES = 32;
  const T = (S.T = { ROAD: 0, PAVE: 1, GRASS: 2, BUILD: 3, WATER: 4, FOREST: 5, MARSH: 6, FIELD: 7, FENCE: 8 });
  // HAND is the Space key: handbrake in a car, jump on foot (as in GTA2)
  const K = (S.K = { UP: 1, DOWN: 2, LEFT: 4, RIGHT: 8, FIRE: 16, HAND: 32, ABS: 64, TUR: 128, BLOCK: 256, GRAB: 512, ASSIST: 1024 }); // BLOCK/GRAB: street brawl // TUR: turret // ASSIST: road-centering + collision braking
  S.TUR_SPEED = 2.4; // how fast a turret turns, radians a second

  S.rng = function (a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  S.hash = function (x, y, s) {
    let h = (x * 374761393 + y * 668265263 + (s | 0) * 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  S.wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  S.angDiff = (a, b) => S.wrapA(a - b);

  // ---------------------------------------------------------------- tables
  // rate = seconds between shots, pick = ammo per crate
  S.WEAPONS = [
    { id: 'pistol', name: 'PISTOL', rate: 0.3, dmg: 24, range: 620, spread: 0.03, pick: 40 },
    { id: 'dual', name: 'DUAL PISTOL', rate: 0.16, dmg: 22, range: 620, spread: 0.05, pick: 60 },
    { id: 'mg', name: 'MACHINE GUN', rate: 0.075, dmg: 13, range: 660, spread: 0.075, pick: 120 },
    { id: 'shotgun', name: 'SHOTGUN', rate: 0.8, dmg: 12, pellets: 8, range: 340, spread: 0.3, pick: 16 },
    { id: 'electro', name: 'ELECTRO GUN', rate: 0.05, dmg: 9, range: 260, pick: 160 },
    { id: 'flamer', name: 'FLAMETHROWER', rate: 0.05, dmg: 3, range: 190, pick: 200 },
    { id: 'rocket', name: 'ROCKET LAUNCHER', rate: 1.0, pick: 8 },
    { id: 'grenade', name: 'GRENADES', rate: 0.8, pick: 8 },
    { id: 'molotov', name: 'MOLOTOVS', rate: 0.8, pick: 8 },
  ];
  S.FISTS = 9; // weapon slot 9: bare fists, always available
  S.CARWEAPONS = [
    { id: 'cmg', name: 'VEHICLE GUN', rate: 0.09, dmg: 14, range: 620, pick: 160 },
    { id: 'oil', name: 'OIL SLICK', rate: 0.1, pick: 6 }, // drop them as fast as you like
    { id: 'mines', name: 'CAR MINES', rate: 0.1, pick: 6 },
    { id: 'jump', name: 'CAR JUMP', rate: 0.35, pick: 5 },
    { id: 'missile', name: 'MISSILES', rate: 0.45, pick: 10 }, // helicopters only
  ];
  // pickup kinds: 0..8 handheld weapons (reserved for special drops, not street spawns), 20 health, 21 armour, 22 double damage, 23 invisibility, 30..32 car weapons (special drops only)
  S.PK_NAMES = { 20: 'HEALTH', 21: 'ARMOUR', 22: 'DOUBLE DAMAGE', 23: 'INVISIBILITY' };
  S.pickupName = (k) => (k < 20 ? S.WEAPONS[k].name : k >= 30 ? S.CARWEAPONS[k - 30].name : S.PK_NAMES[k]);

  S.CARS = [
    { name: 'COUPE', h: 16, kind: 'car', len: 46, wid: 22, max: 430, acc: 330, rev: 150, turn: 2.7, grip: 7.5, brake: 720, hp: 255, mass: 1 },
    { name: 'SPEEDSTER', h: 13, kind: 'sports', len: 47, wid: 22, max: 560, acc: 430, rev: 160, turn: 2.9, grip: 8, brake: 900, hp: 215, mass: 0.9 },
    { name: 'SEDAN', h: 17, kind: 'car', len: 50, wid: 24, max: 400, acc: 290, rev: 140, turn: 2.5, grip: 7, brake: 650, hp: 295, mass: 1.1 },
    { name: 'CAB', h: 17, kind: 'taxi', len: 50, wid: 24, max: 410, acc: 300, rev: 140, turn: 2.5, grip: 7, brake: 660, hp: 295, mass: 1.1 },
    { name: 'PICKUP', h: 18, kind: 'pickup', len: 54, wid: 25, max: 380, acc: 270, rev: 140, turn: 2.3, grip: 6.5, brake: 620, hp: 365, mass: 1.3 },
    { name: 'BOX VAN', h: 27, kind: 'van', len: 58, wid: 27, max: 330, acc: 230, rev: 120, turn: 2.1, grip: 6, brake: 590, hp: 445, mass: 1.6 },
    { name: 'CITY BUS', h: 32, kind: 'bus', len: 100, wid: 31, max: 270, acc: 170, rev: 100, turn: 1.45, grip: 5.5, brake: 520, hp: 700, mass: 3 },
    { name: 'BRUISER', h: 15, kind: 'muscle', len: 50, wid: 24, max: 500, acc: 400, rev: 150, turn: 2.6, grip: 6.8, brake: 780, hp: 325, mass: 1.25 },
    { name: 'POLICE CAR', h: 17, kind: 'police', len: 50, wid: 24, max: 470, acc: 360, rev: 150, turn: 2.6, grip: 7.6, brake: 790, hp: 350, mass: 1.2 },
    { name: 'HELICOPTER', h: 20, kind: 'heli', len: 56, wid: 22, max: 380, acc: 280, rev: 160, turn: 2.3, grip: 3, brake: 620, hp: 999, mass: 2 },
    { name: 'TANK', h: 22, kind: 'tank', len: 64, wid: 36, max: 220, acc: 220, rev: 110, turn: 1.7, grip: 10, brake: 440, hp: 2400, mass: 7 },
    { name: 'SPEEDBOAT', h: 12, kind: 'boat', len: 54, wid: 22, max: 440, acc: 300, rev: 120, turn: 2.1, grip: 2.4, brake: 580, hp: 420, mass: 1.2 },
    { name: 'FIRE TRUCK', h: 30, kind: 'firetruck', len: 80, wid: 30, max: 360, acc: 240, rev: 110, turn: 1.8, grip: 6.5, brake: 560, hp: 900, mass: 3 },
    { name: 'TOW TRUCK', h: 22, kind: 'towtruck', len: 70, wid: 28, max: 285, acc: 190, rev: 95, turn: 2, grip: 6, brake: 500, hp: 620, mass: 2.2 },
    { name: 'REPAIR VAN', h: 25, kind: 'repairvan', len: 58, wid: 27, max: 320, acc: 215, rev: 110, turn: 2.1, grip: 6.2, brake: 560, hp: 520, mass: 1.8 },
    // New civilian cars append after all established vehicle IDs: multiplayer saves, AI, and special vehicles stay aligned.
    { name: 'RALLY', h: 15, kind: 'rally', len: 49, wid: 23, max: 505, acc: 385, rev: 170, turn: 2.85, grip: 9.1, brake: 820, hp: 320, mass: 1.08 },
    { name: 'GT COUPE', h: 13, kind: 'hyper', len: 51, wid: 23, max: 610, acc: 455, rev: 180, turn: 3.05, grip: 8.6, brake: 940, hp: 255, mass: 1.02 },
    { name: 'ROADSTER', h: 17, kind: 'classic', len: 48, wid: 22, max: 455, acc: 330, rev: 150, turn: 2.55, grip: 7.1, brake: 735, hp: 290, mass: 1.08 },
    { name: 'OFF-ROADER', h: 20, kind: 'offroad', len: 56, wid: 27, max: 415, acc: 345, rev: 165, turn: 2.4, grip: 8, brake: 770, hp: 455, mass: 1.58 },
  ];
  S.HELI = 9; // index of the helicopter in S.CARS
  S.TANK = 10; // the army tank: one per city
  S.BOAT = 11; // speedboats with a minigun, on the water (and under the bridges)
  S.FIRE = 12; // fire trucks: they come when a car's burning
  S.TOW = 13; // the tow truck: recovers wrecks and badly damaged cars
  S.REPAIR = 14; // repair vans: crews patch damaged exterior walls
  S.CAR_FUEL_MAX = 100; // percentage gauge shared by every drivable vehicle
  // car upgrades, found on some cars around the city
  S.UP = { TURBO: 1, ARMOR: 2, GRIP: 4, ARMED: 8 };
  S.UP_NAMES = [[1, 'TURBO'], [2, 'ARMOUR'], [4, 'SPORT GRIP'], [8, 'MOUNTED WEAPON']];
  const statCache = {};
  S.carStats = function (c) {
    const up = (c.up || 0) & 7;
    if (!up) return S.CARS[c.t];
    const key = c.t * 8 + up;
    if (statCache[key]) return statCache[key];
    const C = Object.assign({}, S.CARS[c.t]);
    if (up & 1) { C.max *= 1.25; C.acc *= 1.45; }
    if (up & 4) { C.grip *= 1.45; C.turn *= 1.15; }
    if (up & 2) { C.hp *= 1.8; C.mass *= 1.35; C.max *= 0.95; C.acc *= 0.9; C.brake *= 0.96; }
    return (statCache[key] = C);
  };
  // Persistent wheel and chassis damage now has handling consequences as well as dents, smoke, and missing parts.
  S.carDriveStats = function (c) {
    const base = S.carStats(c), parts = Array.isArray(c && c.dmgParts) ? c.dmgParts : [];
    const health = Math.max(0, Math.min(1, Number.isFinite(c && c.hp) ? c.hp / base.hp : 1));
    let wheelDamage = 0, frontDamage = 0;
    for (let i = 6; i < 10; i++) wheelDamage += parts[i] & 3;
    frontDamage = (parts[0] & 3) + (parts[4] & 3);
    const engine = health < 0.2 ? 0.62 : health < 0.4 ? 0.78 : health < 0.65 ? 0.9 : 1;
    const tire = Math.max(0.52, 1 - wheelDamage * 0.075);
    return Object.assign({}, base, {
      max: base.max * engine,
      acc: base.acc * engine,
      brake: base.brake * Math.max(0.68, 1 - frontDamage * 0.035 - wheelDamage * 0.018),
      turn: base.turn * Math.max(0.76, 1 - wheelDamage * 0.025),
      grip: base.grip * tire,
    });
  };
  S.CAR_COLORS = ['#c4302b', '#2f5fb3', '#e8e6df', '#26282b', '#3d8b45', '#e2b021', '#7b3fa0', '#e07126', '#9aa3ab', '#1f9a96', '#8a2d2d', '#5f7f3a'];
  S.PLAYER_COLORS = ['#e53935', '#1e88e5', '#43a047', '#fdd835', '#8e24aa', '#fb8c00', '#00acc1', '#f06292', '#eeeeee', '#6d4c41'];
  S.DISTRICTS = ['RUST QUARTER', 'LOW HOLLOW', 'NEON ROW', 'CANAL HEIGHTS', 'OLD DOCKS', 'BRICKWORKS', 'SAINT VALE', 'GLASS MILE', 'PALM CROSS', 'IRON YARDS', 'MIDTOWN', 'SOUTH BEND'];
  // The same restrained, flat-shaded material palette is used by the city signs and the matching shop interiors.
  S.STORE_TYPES = Object.freeze({
    market: Object.freeze({ label: 'MARKET', color: '#e2b84e', symbol: 'M' }),
    clinic: Object.freeze({ label: 'CLINIC', color: '#5fd0c2', symbol: '+' }),
    armory: Object.freeze({ label: 'GUN SHOP', color: '#ef775d', symbol: 'A' }),
    dealer: Object.freeze({ label: 'CAR DEALER', color: '#68aef2', symbol: 'V' }),
    home: Object.freeze({ label: 'SAFEHOUSE', color: '#bc91e8', symbol: 'H' }),
  });
  S.STORE_CATALOG = Object.freeze({
    market: Object.freeze([
      Object.freeze({ name: 'SNACK', detail: 'RESTORE 25 HEALTH', price: 75, kind: 'heal', amount: 25, icon: '+' }),
      Object.freeze({ name: 'MEDKIT', detail: 'RESTORE 70 HEALTH', price: 260, kind: 'heal', amount: 70, icon: '+' }),
      Object.freeze({ name: 'ARMOUR PLATE', detail: 'ADD 40 ARMOUR', price: 220, kind: 'armour', amount: 40, icon: 'A' }),
    ]),
    clinic: Object.freeze([
      Object.freeze({ name: 'FIRST AID KIT', detail: 'RESTORE FULL HEALTH', price: 360, kind: 'heal', amount: 100, icon: '+' }),
      Object.freeze({ name: 'ARMOUR PLATE', detail: 'ADD 40 ARMOUR', price: 260, kind: 'armour', amount: 40, icon: 'A' }),
    ]),
    armory: Object.freeze([
      Object.freeze({ name: 'PISTOL', detail: '80 ROUNDS', price: 180, kind: 'weapon', weapon: 0, amount: 80, icon: 'P' }),
      Object.freeze({ name: 'DUAL PISTOLS', detail: '60 ROUNDS', price: 550, kind: 'weapon', weapon: 1, amount: 60, icon: '2' }),
      Object.freeze({ name: 'MACHINE GUN', detail: '120 ROUNDS', price: 1000, kind: 'weapon', weapon: 2, amount: 120, icon: 'G' }),
      Object.freeze({ name: 'SHOTGUN', detail: '32 SHELLS', price: 850, kind: 'weapon', weapon: 3, amount: 32, icon: 'S' }),
      Object.freeze({ name: 'ELECTRO GUN', detail: '160 CHARGES', price: 950, kind: 'weapon', weapon: 4, amount: 160, icon: 'E' }),
      Object.freeze({ name: 'FLAMETHROWER', detail: '200 FUEL', price: 900, kind: 'weapon', weapon: 5, amount: 200, icon: 'F' }),
      Object.freeze({ name: 'ROCKET LAUNCHER', detail: '8 ROCKETS', price: 1400, kind: 'weapon', weapon: 6, amount: 8, icon: 'R' }),
      Object.freeze({ name: 'GRENADES', detail: '8 GRENADES', price: 650, kind: 'weapon', weapon: 7, amount: 8, icon: 'G' }),
      Object.freeze({ name: 'MOLOTOVS', detail: '8 MOLOTOVS', price: 450, kind: 'weapon', weapon: 8, amount: 8, icon: 'M' }),
    ]),
    dealer: Object.freeze([
      Object.freeze({ name: 'COUPE', detail: 'READY TO DRIVE', price: 1500, kind: 'car', car: 0, icon: 'C' }),
      Object.freeze({ name: 'SPEEDSTER', detail: 'FAST CITY CAR', price: 3200, kind: 'car', car: 1, icon: 'S' }),
      Object.freeze({ name: 'PICKUP', detail: 'UTILITY VEHICLE', price: 2500, kind: 'car', car: 4, icon: 'P' }),
      Object.freeze({ name: 'RALLY', detail: 'GRIP AND BRAKES', price: 4200, kind: 'car', car: 15, icon: 'R' }),
      Object.freeze({ name: 'GT COUPE', detail: 'HIGH SPEED · SHARP BRAKES', price: 6200, kind: 'car', car: 16, icon: 'G' }),
      Object.freeze({ name: 'ROADSTER', detail: 'LIGHT CLASSIC', price: 2300, kind: 'car', car: 17, icon: 'O' }),
      Object.freeze({ name: 'OFF-ROADER', detail: 'TOUGH · HEAVY', price: 3900, kind: 'car', car: 18, icon: '4' }),
    ]),
    home: Object.freeze([
      Object.freeze({ name: 'APARTMENT', detail: 'OWN A SAFEHOUSE · RESPAWN HERE', price: 4500, kind: 'home', icon: 'H' }),
    ]),
  });

  // ---------------------------------------------------------------- map
  // o.size: 0 small, 1 medium, 2 large. o.islands: 0-2 areas cut off by rivers, reachable only over bridges
  S.MAP_SIZES = ['SMALL', 'MEDIUM', 'LARGE'];
  S.BOT_SKILLS = ['', 'ROOKIE', 'EASY', 'STREETWISE', 'HARD', 'PSYCHO'];
  S.PAD_LV = 7; // helipad buildings: taller than any other (5 storeys at most), out of reach of roof jumps
  S.TRAMP = 760; // a trampoline bounce: high enough to get up there
  S.TRAMP_R = 21;
  S.KERB = 17; // how far parked cars sit from the middle of their lane
  // shuffle in place with the city's own random numbers. Never sort(() => R() - 0.5): how that comes out depends on
  // the JavaScript engine, so a server and a browser would build different cities from the same seed.
  S.shuffle = (a, R) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
  // Game code version warns clients when a server is running old logic; map version changes only when generation/layout changes.
  S.VERSION = '2026.12.11a';
  S.MAP_VERSION = '2026.12.10b';
  S.SEA = 15; // open sea plus the wooded/wetland fringe around the original city
  S.genMap = function (seed, o) {
    o = o || {};
    const size = Math.max(0, Math.min(2, o.size == null ? 1 : o.size | 0));
    const islands = Math.max(0, Math.min(2, o.islands | 0));
    const R = S.rng(seed);
    // Keep the original city footprint and its coordinates stable; the eastern annex remains, with a new city island beyond it.
    const SEA = S.SEA, CW = [64, 88, 116][size], CITY_W = CW + SEA * 2, CITY_H = CITY_W;
    const L = 4 + SEA, Hi = CITY_W - 5 - SEA;
    const MAINLAND_X = Hi + 20, MAINLAND_W = 128 + size * 24, MAINLAND_H = 160 + size * 24;
    const CITY_ISLAND_GAP = 24, CITY_ISLAND_X = MAINLAND_X + MAINLAND_W + CITY_ISLAND_GAP;
    const CITY_ISLAND_W = 124 + size * 20, CITY_ISLAND_H = 124 + size * 20;
    const W = CITY_ISLAND_X + CITY_ISLAND_W + 3, H = Math.max(CITY_H, MAINLAND_H + 8, CITY_ISLAND_H + 8);
    const NB = [4, 6, 8][size], SC = (a) => a[size];
    const tiles = new Uint8Array(W * H).fill(T.WATER);
    const heights = new Float32Array(W * H); // roof height of each building tile
    const set = (x, y, v) => { if (x >= 0 && y >= 0 && x < W && y < H) tiles[y * W + x] = v; };
    const get = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? T.WATER : tiles[y * W + x]);
    for (let y = L - 1; y <= Hi + 1; y++) for (let x = L - 1; x <= Hi + 1; x++) set(x, y, T.PAVE);
    function cuts() {
      const N = Hi - L + 1, n = NB, total = N - (n + 1) * 2;
      const ws = []; for (let i = 0; i < n; i++) ws.push(0.7 + R() * 0.6);
      const s = ws.reduce((a, b) => a + b, 0);
      const sizes = ws.map((w) => Math.max(7, Math.round((w / s) * total)));
      let diff = total - sizes.reduce((a, b) => a + b, 0), i = 0;
      while (diff !== 0 && i < 1000) { const j = i % n; if (diff > 0) { sizes[j]++; diff--; } else if (sizes[j] > 7) { sizes[j]--; diff++; } i++; }
      const roads = [], blocks = []; let p = L;
      for (let k = 0; k < n; k++) { roads.push(p); p += 2; blocks.push([p, sizes[k]]); p += sizes[k]; }
      roads.push(p);
      return { roads, blocks };
    }
    const cx = cuts(), cy = cuts();
    const roadCols = new Set(), roadRows = new Set();
    for (const r of cx.roads) { roadCols.add(r); roadCols.add(r + 1); }
    for (const r of cy.roads) { roadRows.add(r); roadRows.add(r + 1); }
    for (const x of roadCols) for (let y = L; y <= Hi; y++) set(x, y, T.ROAD);
    for (const y of roadRows) for (let x = L; x <= Hi; x++) set(x, y, T.ROAD);

    // A canal gives every map a waterfront landmark. With no isolated islands, every crossing is bridged;
    // island settings retain the older limited-crossing layout. Own RNG keeps bridge picks reproducible.
    const bridges = [], rail = new Uint8Array(W * H), bridgeRail = new Uint8Array(W * H), bridgeWater = new Uint8Array(W * H), ramps = [], riverEnds = [];
    const layBridgeDeck = (b) => {
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
        const x = b.x + i, y = b.y + j, idx = y * W + x;
        if (get(x, y) === T.WATER) bridgeWater[idx] = 1;
        set(x, y, T.ROAD);
      }
    };
    let mainlandGateY = cy.roads[Math.floor(cy.roads.length / 2)] || L;
    {
      const RR = S.rng((seed ^ 0x5bd1e995) >>> 0);
      const pickIdx = (roads, lo, hi) => {
        const c = []; for (let k = 1; k < roads.length - 1; k++) { const f = (roads[k] - L) / (Hi - L); if (f >= lo && f <= hi) c.push(k); }
        if (!c.length) for (let k = 1; k < roads.length - 1; k++) c.push(k);
        return c[Math.floor(RR() * c.length)];
      };
      const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(RR() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
      const kx = pickIdx(cx.roads, 0.55, 0.8), rx = cx.roads[kx];
      let ky = -1, ry = -1;
      if (islands > 1) {
        ky = pickIdx(cy.roads, 0.45, 0.75);
        const [blockY, blockH] = cy.blocks[ky];
        // Put the side channel through the middle of a block, not on top of a street.
        // That leaves a nearby cross-street available for a real bridge over the main river.
        ry = blockY + Math.floor((blockH - 2) / 2);
      }
      for (let y = L - 1; y <= Hi + 1; y++) { set(rx, y, T.WATER); set(rx + 1, y, T.WATER); }
      roadCols.delete(rx); roadCols.delete(rx + 1);
      if (islands > 1) for (let x = L - 1; x < rx; x++) { set(x, ry, T.WATER); set(x, ry + 1, T.WATER); }
      // Bridges are sparse when islands are requested so the river still shapes the city, but the crossing
      // network always includes the main gate and has links on both sides of the secondary channel.
      const rows = []; for (let k = 1; k < cy.roads.length - 1; k++) if (k !== ky) rows.push(k);
      const vb = islands === 0 ? cy.roads.map((_, k) => k) : shuffle(rows.slice()).slice(0, size === 2 ? 3 : 2);
      if (islands > 1) {
        if (!vb.includes(ky)) vb.push(ky);
        if (!vb.some((k) => k < ky)) { const a = rows.filter((k) => k < ky); if (a.length) vb.push(a[Math.floor(RR() * a.length)]); }
        if (!vb.some((k) => k > ky)) { const a = rows.filter((k) => k > ky); if (a.length) vb.push(a[Math.floor(RR() * a.length)]); }
      }
      for (const k of new Set(vb)) bridges.push({ x: rx, y: cy.roads[k], v: 0 });
      if (islands > 1) {
        const cols = []; for (let k = 1; k < kx; k++) cols.push(k);
        for (const k of shuffle(cols).slice(0, size === 0 ? 1 : 2)) bridges.push({ x: cx.roads[k], y: ry, v: 1 });
      }
      // A street that reaches a canal on both banks is a through route, not a waterfront dead end.
      // Keep every such two-lane crossing connected with a proper deck; the sparse bridges above still
      // preserve the river's shape where no road continues through it.
      const bridgeKeys = new Set(bridges.map((b) => `${b.x},${b.y},${b.v ? 1 : 0}`));
      const addCrossing = (b) => {
        const key = `${b.x},${b.y},${b.v ? 1 : 0}`;
        if (!bridgeKeys.has(key)) { bridges.push(b); bridgeKeys.add(key); }
      };
      for (const r of cy.roads) {
        if (get(rx, r) === T.WATER && get(rx + 1, r) === T.WATER
          && get(rx - 1, r) === T.ROAD && get(rx - 1, r + 1) === T.ROAD
          && get(rx + 2, r) === T.ROAD && get(rx + 2, r + 1) === T.ROAD) addCrossing({ x: rx, y: r, v: 0 });
      }
      if (islands > 1) for (const c of cx.roads) {
        if (get(c, ry) === T.WATER && get(c + 1, ry) === T.WATER
          && get(c, ry - 1) === T.ROAD && get(c + 1, ry - 1) === T.ROAD
          && get(c, ry + 2) === T.ROAD && get(c + 1, ry + 2) === T.ROAD) addCrossing({ x: c, y: ry, v: 1 });
      }
      const gateRows = bridges.filter((b) => !b.v).map((b) => b.y);
      if (gateRows.length) mainlandGateY = gateRows.slice().sort((a, b) => Math.abs(a - (L + Hi) / 2) - Math.abs(b - (L + Hi) / 2))[0];
      for (const b of bridges) layBridgeDeck(b);
      // railings along bridge decks and barriers where a road ends at the river: water next to road is a wall
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        if (get(x, y) !== T.WATER) continue;
        if (get(x + 1, y) === T.ROAD || get(x - 1, y) === T.ROAD || get(x, y + 1) === T.ROAD || get(x, y - 1) === T.ROAD) rail[y * W + x] = 1;
      }
      // river jumps: on a road or two that dead-ends at the river, a ramp in each lane that heads for the water.
      // Hit it fast enough and you fly across; too slow and you're swimming.
      const nJ = size === 2 ? 2 : 1;
      const bRows = new Set(bridges.filter((b) => !b.v).map((b) => b.y)), bCols = new Set(bridges.filter((b) => b.v).map((b) => b.x));
      const rowsX = shuffle(cy.roads.filter((r, k) => k > 0 && k < cy.roads.length - 1 && r !== ry && !bRows.has(r) && get(rx - 1, r) === T.ROAD && get(rx + 2, r) === T.ROAD)).slice(0, nJ);
      for (const r of rowsX) { ramps.push({ x: rx - 1, y: r + 1, d: 0 }); ramps.push({ x: rx + 2, y: r, d: 2 }); }
      if (islands > 1) {
        const colsX = shuffle(cx.roads.filter((c2, k) => k > 0 && k < kx && !bCols.has(c2) && get(c2, ry - 1) === T.ROAD && get(c2, ry + 2) === T.ROAD)).slice(0, nJ);
        for (const c2 of colsX) { ramps.push({ x: c2, y: ry - 1, d: 1 }); ramps.push({ x: c2 + 1, y: ry + 2, d: 3 }); }
      }
      // Mark both lanes at each waterfront end; a jump ramp replaces only the lane it occupies.
      const rampKeys = new Set(ramps.map((r) => r.y * W + r.x));
      const addRiverEnd = (x, y, d) => {
        if (get(x, y) === T.ROAD && !rampKeys.has(y * W + x)) riverEnds.push({ x, y, d });
      };
      for (const r of cy.roads) {
        if (bRows.has(r)) continue;
        // At the river confluence, the western bank is water rather than road, but the eastern
        // approach still ends at the main channel and needs the same visible stop treatment.
        for (const y of [r, r + 1]) { addRiverEnd(rx - 1, y, 0); addRiverEnd(rx + 2, y, 2); }
      }
      if (islands > 1) for (const c2 of cx.roads) {
        if (c2 + 1 >= rx || bCols.has(c2)) continue;
        for (const x of [c2, c2 + 1]) { addRiverEnd(x, ry - 1, 1); addRiverEnd(x, ry + 2, 3); }
      }
    }

    const buildings = [], trees = [], lots = [], lotSpotCandidates = [], shoreLotPaveCells = [];
    const rectHasWater = (x, y, w, h) => {
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (get(i, j) === T.WATER) return true;
      return false;
    };
    // A continuous outer greenbelt keeps the city from ending abruptly at pavement. Open sea remains beyond it.
    // The belt mixes clearings, stands of trees and wet ground, using its own RNG so street layouts stay stable.
    {
      const RN = S.rng((seed ^ 0x71f00d31) >>> 0), lo = L - 7, hi = Hi + 7;
      for (let y = Math.max(2, lo); y <= Math.min(H - 3, hi); y++) for (let x = Math.max(2, lo); x <= Math.min(W - 3, hi); x++) {
        if (x >= L - 1 && x <= Hi + 1 && y >= L - 1 && y <= Hi + 1) continue;
        const roll = RN(), biome = roll < 0.67 ? T.FOREST : roll < 0.88 ? T.MARSH : T.GRASS;
        set(x, y, biome);
        if (biome === T.FOREST && RN() < 0.16) trees.push({ x: (x + 0.2 + RN() * 0.6) * TILE, y: (y + 0.2 + RN() * 0.6) * TILE, r: 10 + RN() * 11 });
      }
    }

    // The eastern mainland has a deterministic, scalloped coastline rather than a rectangular cutout.
    // Its biome remains seed/chunk reproducible; only the shoreline mask is new.
    const mainland = { x: MAINLAND_X, y: 4, w: MAINLAND_W, h: MAINLAND_H, chunkTiles: S.CHUNK_TILES };
    const mainlandRoadCols = [], mainlandRoadRows = [];
    const coastSalt = (seed ^ 0x1f123bb5) | 0;
    const mainlandLandAt = (x, y) => {
      const nx = (x - (MAINLAND_X + MAINLAND_W * 0.5)) / (MAINLAND_W * 0.49);
      const ny = (y - (4 + MAINLAND_H * 0.5)) / (MAINLAND_H * 0.49);
      const angle = Math.atan2(ny, nx), sector = Math.floor((angle + Math.PI) * 32);
      const scallop = (S.hash(sector, 0, coastSalt) - 0.5) * 0.22;
      const cove = (S.hash(sector, 9, coastSalt ^ 0x45d9f3b) - 0.5) * 0.08;
      return Math.hypot(nx, ny) <= 0.92 + scallop + cove;
    };
    {
      const chunk = S.CHUNK_TILES, terrainSalt = (seed ^ 0x2f6e2b1) | 0, treeSalt = (seed ^ 0x13579bdf) | 0;
      const mainlandBiomeAt = (x, y) => {
        const coarse = S.hash(Math.floor((x - MAINLAND_X) / 8), Math.floor((y - 4) / 8), terrainSalt);
        const detail = S.hash(x, y, terrainSalt ^ 0x45d9f3b), moisture = coarse * 0.72 + detail * 0.28;
        return moisture < 0.19 ? T.MARSH : moisture < 0.46 ? T.FOREST : moisture < 0.74 ? T.FIELD : T.GRASS;
      };
      for (let cy0 = 0; cy0 < Math.ceil(MAINLAND_H / chunk); cy0++) for (let cx0 = 0; cx0 < Math.ceil(MAINLAND_W / chunk); cx0++) {
        const x0 = MAINLAND_X + cx0 * chunk, y0 = 4 + cy0 * chunk;
        const x1 = Math.min(MAINLAND_X + MAINLAND_W, x0 + chunk), y1 = Math.min(4 + MAINLAND_H, y0 + chunk);
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
          if (!mainlandLandAt(x, y)) continue;
          const biome = mainlandBiomeAt(x, y);
          set(x, y, biome);
          if (biome === T.FOREST && S.hash(x, y, treeSalt) < 0.042) {
            trees.push({ x: (x + 0.22 + S.hash(x, y, treeSalt ^ 7) * 0.56) * TILE, y: (y + 0.22 + S.hash(x, y, treeSalt ^ 11) * 0.56) * TILE, r: 12 + S.hash(x, y, treeSalt ^ 17) * 12 });
          }
        }
      }
      const roadY = mainlandGateY;
      const roadLand = (x) => mainlandLandAt(x, roadY) && mainlandLandAt(x, roadY + 1);
      let roadEndX = MAINLAND_X + MAINLAND_W - 1;
      while (roadEndX > MAINLAND_X + 4 && !roadLand(roadEndX)) roadEndX--;
      mainland.roadEndX = roadEndX;
      // The two-lane highway crosses the ocean on bridge decks, follows the island's terrain, and ends
      // at a protected coastal turnout instead of continuing into the world boundary.
      for (let x = Hi + 1; x <= roadEndX; x++) for (const y of [roadY, roadY + 1]) {
        const idx = y * W + x;
        if (get(x, y) === T.WATER) bridgeWater[idx] = 1;
        set(x, y, T.ROAD);
      }
      for (let x = Hi + 2; x < MAINLAND_X; x += 2) {
        bridges.push({ x, y: roadY, v: 0, mainland: 1 });
        for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) set(x + i, roadY + j, T.ROAD);
      }
      // Any water inlet along the mainland approach is bridged too (a segment may overlap one dry tile
      // so the two-lane deck remains continuous on the 2x2 bridge grid).
      let waterRun = -1;
      for (let x = MAINLAND_X; x <= roadEndX + 1; x++) {
        const wet = x <= roadEndX && !roadLand(x);
        if (wet && waterRun < 0) waterRun = x;
        if (!wet && waterRun >= 0) {
          for (let bx = waterRun; bx <= x - 1; bx += 2) bridges.push({ x: bx, y: roadY, v: 0, mainland: 1, coast: 1 });
          waterRun = -1;
        }
      }
      // Long country roads follow the island mask and stop at the coast; none are painted over water.
      for (let x = MAINLAND_X + 24; x + 2 < roadEndX - 2; x += 28) {
        mainlandRoadCols.push(x); roadCols.add(x); roadCols.add(x + 1);
        for (let y = 4; y < 4 + MAINLAND_H; y++) if (mainlandLandAt(x, y) && mainlandLandAt(x + 1, y)) {
          set(x, y, T.ROAD); set(x + 1, y, T.ROAD);
        }
      }
      for (let y = Hi + 16; y + 2 < 4 + MAINLAND_H - 2; y += 26) {
        if (Math.abs(y - roadY) < 3) continue;
        mainlandRoadRows.push(y); roadRows.add(y); roadRows.add(y + 1);
        for (let x = MAINLAND_X; x < MAINLAND_X + MAINLAND_W; x++) if (mainlandLandAt(x, y) && mainlandLandAt(x, y + 1)) {
          set(x, y, T.ROAD); set(x, y + 1, T.ROAD);
        }
      }
      // A jagged shoreline can cut a one- or two-tile notch into a country road. Keep roads
      // continuous only where land resumes on the far side, and deck every such water crossing.
      const bridgeInlandGaps = (lines, horizontal, lo, hi) => {
        for (const line of lines) {
          const roadPair = (p) => horizontal
            ? get(p, line) === T.ROAD && get(p, line + 1) === T.ROAD
            : get(line, p) === T.ROAD && get(line + 1, p) === T.ROAD;
          for (let p = lo; p <= hi;) {
            if (roadPair(p)) { p++; continue; }
            const start = p;
            while (p <= hi && !roadPair(p)) p++;
            if (start <= lo || p > hi || !roadPair(start - 1) || !roadPair(p)) continue;
            for (let q = start; q < p; q++) for (let lane = 0; lane < 2; lane++) {
              const x = horizontal ? q : line + lane, y = horizontal ? line + lane : q, idx = y * W + x;
              if (get(x, y) === T.WATER) bridgeWater[idx] = 1;
              set(x, y, T.ROAD);
            }
            for (let q = start; q < p; q += 2) bridges.push(horizontal
              ? { x: q, y: line, v: 0, mainland: 1, coast: 1 }
              : { x: line, y: q, v: 1, mainland: 1, coast: 1 });
          }
        }
      };
      bridgeInlandGaps([roadY, ...mainlandRoadRows], true, MAINLAND_X, roadEndX);
      bridgeInlandGaps(mainlandRoadCols, false, 4, 4 + MAINLAND_H - 1);
      // Remove isolated coastal road stubs that don't meet the mainland grid. The terrain below is
      // restored from its deterministic biome stream, while true water-deck cells return to water.
      const roadReach = new Uint8Array(W * H), roadQueue = new Int32Array(W * H), roadStart = roadY * W + Hi + 1;
      if (get(Hi + 1, roadY) === T.ROAD) {
        let head = 0, tail = 0; roadReach[roadStart] = 1; roadQueue[tail++] = roadStart;
        while (head < tail) {
          const idx = roadQueue[head++], x = idx % W, y = (idx / W) | 0;
          for (const n of [x > 0 ? idx - 1 : -1, x + 1 < W ? idx + 1 : -1, y > 0 ? idx - W : -1, y + 1 < H ? idx + W : -1]) {
            if (n >= 0 && !roadReach[n] && tiles[n] === T.ROAD) { roadReach[n] = 1; roadQueue[tail++] = n; }
          }
        }
      }
      for (let y = 4; y < 4 + MAINLAND_H; y++) for (let x = MAINLAND_X; x < MAINLAND_X + MAINLAND_W; x++) {
        const idx = y * W + x;
        if (tiles[idx] !== T.ROAD || roadReach[idx]) continue;
        set(x, y, bridgeWater[idx] ? T.WATER : mainlandBiomeAt(x, y));
        heights[idx] = 0; bridgeWater[idx] = 0; bridgeRail[idx] = 0; rail[idx] = 0;
      }
      for (let i = bridges.length - 1; i >= 0; i--) {
        const b = bridges[i]; let active = false;
        for (let j = 0; j < 2; j++) for (let k = 0; k < 2; k++) if (get(b.x + k, b.y + j) === T.ROAD) active = true;
        if (!active) bridges.splice(i, 1);
      }
      // Guard rails protect every water-facing edge, including roads created after the city/canal pass above.
      for (const b of bridges) layBridgeDeck(b);
      for (const b of bridges) for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
        const x = b.x + i, y = b.y + j;
        for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
          const nx = x + dx, ny = y + dy, idx = ny * W + nx;
          if (get(nx, ny) === T.WATER) { bridgeRail[idx] = 1; rail[idx] = 1; }
        }
      }
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (get(x, y) === T.WATER) {
        if (get(x + 1, y) === T.ROAD || get(x - 1, y) === T.ROAD || get(x, y + 1) === T.ROAD || get(x, y - 1) === T.ROAD) rail[y * W + x] = 1;
      }
      // Road ends on the island get a visible stop cap when both lanes meet the water together.
      const endDirs = new Map(riverEnds.map((r) => [r.y * W + r.x, r.d]));
      const addCoastPair = (x0, y0, d, vertical) => {
        const cells = vertical ? [[x0, y0], [x0 + 1, y0]] : [[x0, y0], [x0, y0 + 1]];
        const keys = cells.map(([x, y]) => y * W + x);
        if (keys.some((key) => endDirs.has(key) && endDirs.get(key) !== d)) return;
        for (let i = 0; i < cells.length; i++) {
          const [x, y] = cells[i], key = keys[i];
          if (get(x, y) === T.ROAD && !endDirs.has(key)) { riverEnds.push({ x, y, d }); endDirs.set(key, d); }
        }
      };
      for (const y0 of [roadY, ...mainlandRoadRows]) for (let x = MAINLAND_X; x <= roadEndX; x++) {
        if (get(x, y0) !== T.ROAD || get(x, y0 + 1) !== T.ROAD) continue;
        if (get(x + 1, y0) === T.WATER && get(x + 1, y0 + 1) === T.WATER && get(x - 1, y0) === T.ROAD && get(x - 1, y0 + 1) === T.ROAD) addCoastPair(x, y0, 0, false);
        if (get(x - 1, y0) === T.WATER && get(x - 1, y0 + 1) === T.WATER && get(x + 1, y0) === T.ROAD && get(x + 1, y0 + 1) === T.ROAD) addCoastPair(x, y0, 2, false);
      }
      for (const x0 of mainlandRoadCols) for (let y = 4; y < 4 + MAINLAND_H; y++) {
        if (get(x0, y) !== T.ROAD || get(x0 + 1, y) !== T.ROAD) continue;
        if (get(x0, y + 1) === T.WATER && get(x0 + 1, y + 1) === T.WATER && get(x0, y - 1) === T.ROAD && get(x0 + 1, y - 1) === T.ROAD) addCoastPair(x0, y, 1, true);
        if (get(x0, y - 1) === T.WATER && get(x0 + 1, y - 1) === T.WATER && get(x0, y + 1) === T.ROAD && get(x0 + 1, y + 1) === T.ROAD) addCoastPair(x0, y, 3, true);
      }
    }
    function building(x, y, w, h) {
      // A side channel can cut through a block. Split any footprint at its water rows so
      // neither a building nor a parking lot is placed on top of the river.
      const segments = []; let segmentY = y, cutByWater = false;
      for (let j = y; j < y + h; j++) {
        let wet = false;
        for (let i = x; i < x + w; i++) if (get(i, j) === T.WATER) { wet = true; break; }
        if (!wet) continue;
        cutByWater = true;
        if (j > segmentY) segments.push([segmentY, j - segmentY]);
        segmentY = j + 1;
      }
      if (cutByWater) {
        if (segmentY < y + h) segments.push([segmentY, y + h - segmentY]);
        for (const [top, height] of segments) if (height >= 2) building(x, top, w, height);
        return;
      }
      // Keep at least the requested 2.5 m as non-urban shoreline. The 64-unit tile grid rounds that
      // clearance up to one natural tile; this uses the explicit world-units/metre scale above.
      const shoreTiles = Math.ceil(S.SHORE_BUFFER_UNITS / TILE);
      let nearWater = false;
      for (let j = y - shoreTiles; j < y + h + shoreTiles && !nearWater; j++) for (let i = x - shoreTiles; i < x + w + shoreTiles; i++) {
        if (get(i, j) === T.WATER) { nearWater = true; break; }
      }
      const lotRoll = R(); // preserve the original city's RNG stream even when a shoreline lot is replaced by nature
      if (nearWater) {
        // A regular building consumed four more random values after the lot roll. Keep that stream stable so the
        // shoreline edit does not reshuffle unrelated cars, pickups or landmarks later in the original city.
        if (lotRoll < 0.08) lotSpotCandidates.push({ x, y, w, h, shoreline: true });
        else { R(); R(); R(); R(); }
        for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (get(i, j) === T.PAVE) {
          const v = S.hash(i, j, (seed ^ 0x73a91d27) | 0);
          set(i, j, v < 0.42 ? T.GRASS : v < 0.72 ? T.FOREST : T.MARSH);
          if (lotRoll < 0.08) shoreLotPaveCells.push(j * W + i);
        }
        return;
      }
      if (lotRoll < 0.08) { const lot = { x, y, w, h }; lots.push(lot); lotSpotCandidates.push(lot); return; }
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) set(i, j, T.BUILD);
      const lv = 1 + Math.floor(Math.pow(R(), 1.6) * 5);
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) heights[j * W + i] = lv * S.LEVEL;
      const useRoll = R(), use = useRoll < 0.58 ? 'home' : useRoll < 0.82 ? 'work' : 'leisure';
      buildings.push({ id: buildings.length, x, y, w, h, lv, st: Math.floor(R() * 8), sd: Math.floor(R() * 1e6), use });
    }
    function split(x, y, w, h, d) {
      if (w <= 0 || h <= 0) return;
      if ((w <= 5 && h <= 5) || (d > 1 && R() < 0.25 && w <= 8 && h <= 8)) return building(x, y, w, h);
      const alley = R() < 0.35 ? 1 : 0;
      if (w >= h) {
        const c = 2 + Math.floor(R() * (w - 4 - alley + 1));
        split(x, y, c, h, d + 1); split(x + c + alley, y, w - c - alley, h, d + 1);
      } else {
        const c = 2 + Math.floor(R() * (h - 4 - alley + 1));
        split(x, y, w, c, d + 1); split(x, y + c + alley, w, h - c - alley, d + 1);
      }
    }
    const edgeBlocks = [];
    for (let i = 0; i < cx.blocks.length; i++) for (let j = 0; j < cy.blocks.length; j++) {
      if (i === 0 || j === 0 || i === cx.blocks.length - 1 || j === cy.blocks.length - 1) edgeBlocks.push([i, j]);
    }
    S.shuffle(edgeBlocks, S.rng((seed ^ 0x3f4a91d7) >>> 0));
    const forestBlocks = new Set(edgeBlocks.slice(0, [2, 4, 6][size]).map(([i, j]) => `${i}:${j}`));
    const marshBlocks = new Set(edgeBlocks.slice(forestBlocks.size, forestBlocks.size + [1, 2, 3][size]).map(([i, j]) => `${i}:${j}`));
    for (let bi = 0; bi < cx.blocks.length; bi++) for (let bj = 0; bj < cy.blocks.length; bj++) {
      const [bx, bw] = cx.blocks[bi], [by, bh] = cy.blocks[bj], ix = bx + 1, iy = by + 1, iw = bw - 2, ih = bh - 2;
      const kind = forestBlocks.has(`${bi}:${bj}`) ? T.FOREST : marshBlocks.has(`${bi}:${bj}`) ? T.MARSH : 0;
      if (kind) {
        for (let j = iy; j < iy + ih; j++) for (let i = ix; i < ix + iw; i++) if (get(i, j) !== T.WATER) set(i, j, kind);
        if (kind === T.FOREST) {
          const n = Math.max(2, Math.floor(iw * ih * 0.3));
          for (let k = 0; k < n; k++) trees.push({ x: (ix + 0.4 + R() * Math.max(0.2, iw - 0.8)) * TILE, y: (iy + 0.4 + R() * Math.max(0.2, ih - 0.8)) * TILE, r: 11 + R() * 12 });
        }
        continue;
      }
      const r = R();
      if (r < 0.13) {
        for (let j = iy; j < iy + ih; j++) for (let i = ix; i < ix + iw; i++) if (get(i, j) !== T.WATER) set(i, j, T.GRASS);
        const n = Math.floor(iw * ih * 0.12);
        for (let k = 0; k < n; k++) trees.push({ x: (ix + 0.5 + R() * (iw - 1)) * TILE, y: (iy + 0.5 + R() * (ih - 1)) * TILE, r: 16 + R() * 10 });
      } else if (r < 0.19 && !rectHasWater(ix, iy, iw, ih)) {
        lots.push({ x: ix, y: iy, w: iw, h: ih });
      } else split(ix, iy, iw, ih, 0);
    }
    const treeGrid = new Map();
    for (const tr of trees) {
      const tx = Math.floor(tr.x / TILE), ty = Math.floor(tr.y / TILE), idx = ty * W + tx;
      if (get(tx, ty) !== T.FOREST) continue;
      if (!treeGrid.has(idx)) treeGrid.set(idx, []);
      treeGrid.get(idx).push(tr);
    }

    // hidden helicopters: on top of a few buildings taller than anything else in town (7 storeys: no chain of roof
    // jumps gets you up there). The only way up is a trampoline tucked away at the foot of the building, off the
    // main road where possible. Own RNG, so nothing else about the city changes.
    const helipads = [], tramps = [];
    {
      const RH = S.rng((seed ^ 0x2545f491) >>> 0);
      const want = [2, 2, 3][size]; // at least two in every city
      const cands = buildings.filter((b) => b.w >= 2 && b.h >= 2);
      S.shuffle(cands, RH);
      const isRoadT = (x, y) => get(x, y) === T.ROAD;
      for (const gap of [12, 6]) for (const T0 of cands) { // second pass: allow them closer together (a small city)
        if (helipads.length >= want) break;
        if (T0.pad) continue;
        if (helipads.some((h) => Math.hypot(h.x / TILE - (T0.x + T0.w / 2), h.y / TILE - (T0.y + T0.h / 2)) < gap)) continue;
        // a spot right against its wall, on pavement or grass; out of the way beats next to the road
        const spots = [];
        for (let i = T0.x; i < T0.x + T0.w; i++) { spots.push([i, T0.y - 1, 0, 1]); spots.push([i, T0.y + T0.h, 0, -1]); }
        for (let j = T0.y; j < T0.y + T0.h; j++) { spots.push([T0.x - 1, j, 1, 0]); spots.push([T0.x + T0.w, j, -1, 0]); }
        const ok = spots.filter(([x, y]) => get(x, y) === T.PAVE || get(x, y) === T.GRASS)
          .map((sp) => [sp, (isRoadT(sp[0] + 1, sp[1]) || isRoadT(sp[0] - 1, sp[1]) || isRoadT(sp[0], sp[1] + 1) || isRoadT(sp[0], sp[1] - 1) ? 2 : 0) + RH()])
          .sort((a, b) => a[1] - b[1]);
        if (!ok.length) continue;
        const [tx, ty, wx, wy] = ok[0][0];
        T0.lv = S.PAD_LV; T0.pad = 1;
        for (let j = T0.y; j < T0.y + T0.h; j++) for (let i = T0.x; i < T0.x + T0.w; i++) heights[j * W + i] = S.PAD_LV * S.LEVEL;
        helipads.push({ x: (T0.x + T0.w / 2) * TILE, y: (T0.y + T0.h / 2) * TILE, z: S.PAD_LV * S.LEVEL, a: RH() * Math.PI * 2 });
        tramps.push({ x: (tx + 0.5) * TILE + wx * 6, y: (ty + 0.5) * TILE + wy * 6 }); // nudged towards the wall
      }
    }

    // secret chop shops: a roller door in the wall of a low building, opening onto the pavement with a road just
    // beyond, so you can drive straight in. Unmarked on the map. Own RNG, so nothing else about the city changes.
    const shops = [];
    {
      const RS = S.rng((seed ^ 0x6c0ffee5) >>> 0);
      const want = [2, 2, 3][size];
      const cands = buildings.map((b, i) => [b, i]).filter(([b]) => !b.pad && b.lv <= 3 && b.w >= 2 && b.h >= 2);
      S.shuffle(cands, RS);
      for (const [b, bi] of cands) {
        if (shops.length >= want) break;
        const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
        if (shops.some((o) => Math.hypot(o.x / TILE - cx, o.y / TILE - cy) < 14)) continue;
        if (helipads.some((h) => Math.hypot(h.x / TILE - cx, h.y / TILE - cy) < 6)) continue;
        // a door spot: pavement against the wall (wx, wy points into the building), road right behind it
        const spots = [];
        for (let i = b.x; i < b.x + b.w; i++) { spots.push([i, b.y - 1, 0, 1]); spots.push([i, b.y + b.h, 0, -1]); }
        for (let j = b.y; j < b.y + b.h; j++) { spots.push([b.x - 1, j, 1, 0]); spots.push([b.x + b.w, j, -1, 0]); }
        const ok = spots.filter(([x, y, wx, wy]) => get(x, y) === T.PAVE && get(x - wx, y - wy) === T.ROAD && get(x - wy, y + wx) !== T.BUILD && get(x + wy, y - wx) !== T.BUILD
          && !tramps.some((t) => Math.hypot(t.x / TILE - x - 0.5, t.y / TILE - y - 0.5) < 2));
        if (!ok.length) continue;
        const [tx, ty, wx, wy] = ok[Math.floor(RS() * ok.length)];
        // x, y: where you park to drive in, tucked against the door
        shops.push({ b: bi, x: (tx + 0.5) * TILE + wx * 14, y: (ty + 0.5) * TILE + wy * 14, dx: (tx + 0.5) * TILE + wx * 32, dy: (ty + 0.5) * TILE + wy * 32, wx, wy });
      }
    }

    // A few small villages grow along the mainland road grid. They share the city building renderer but use an
    // independent seed so the existing city, bridge choices, landmarks and special vehicles remain stable.
    const towns = [];
    const TOWN_NAMES = ['PINEWATCH', 'REED CROSSING', 'MILLFORD', 'NORTH MILE', 'FOXBRIDGE', 'MOSSY BANK', 'EASTHAVEN', 'OLD QUARRY', 'WINDMILL POINT', 'GREEN HOLLOW', 'FARPOINT', 'RIVERGLASS'];
    {
      const RN = S.rng((seed ^ 0x62b38f51) >>> 0);
      const xs = [MAINLAND_X, ...mainlandRoadCols, MAINLAND_X + MAINLAND_W].sort((a, b) => a - b);
      const ys = [4, mainlandGateY, ...mainlandRoadRows, 4 + MAINLAND_H].sort((a, b) => a - b);
      const addTownBuilding = (x, y, w, h, salt) => {
        if (x < MAINLAND_X + 2 || y < 2 || x + w >= MAINLAND_X + MAINLAND_W - 1 || y + h >= H - 2) return false;
        for (let j = y - 1; j <= y + h; j++) for (let i = x - 1; i <= x + w; i++) if (get(i, j) === T.WATER) return false;
        for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
          const t = get(i, j);
          if (t !== T.GRASS && t !== T.FIELD) return false;
          if (treeGrid.has(j * W + i)) return false;
        }
        const lv = 1 + Math.floor(S.hash(x, y, salt ^ 0x25a9) * 3);
        for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) { set(i, j, T.BUILD); heights[j * W + i] = lv * S.LEVEL; }
        buildings.push({ id: buildings.length, x, y, w, h, lv, st: Math.floor(S.hash(x, y, salt ^ 0x913) * 8), sd: Math.floor(S.hash(x, y, salt ^ 0x33d) * 1e6), use: S.hash(x, y, salt ^ 0x4ac) < 0.58 ? 'home' : 'work' });
        return true;
      };
      for (let yi = 0; yi + 1 < ys.length; yi++) for (let xi = 0; xi + 1 < xs.length; xi++) {
        const x0 = xs[xi] + 2, x1 = xs[xi + 1] - 1, y0 = ys[yi] + 2, y1 = ys[yi + 1] - 1;
        const salt = (xi * 4099 + yi * 65537 + seed) | 0;
        if (x1 - x0 < 8 || y1 - y0 < 7 || S.hash(xi, yi, (seed ^ 0x5591b3) | 0) > 0.38) continue;
        const tx = x0 + Math.floor(RN() * Math.max(1, x1 - x0 - 5)), ty = y0 + Math.floor(RN() * Math.max(1, y1 - y0 - 5));
        const count = 1 + Math.floor(RN() * 3);
        let made = 0;
        for (let n = 0; n < count; n++) {
          const bx = tx + n * 5, by = ty + (n % 2) * 4, bw = 2 + Math.floor(RN() * 3), bh = 2 + Math.floor(RN() * 3);
          if (bx + bw < x1 && by + bh < y1 && addTownBuilding(bx, by, bw, bh, salt + n)) made++;
        }
        if (made) towns.push({ x: (tx + 2.5) * TILE, y: (ty + 2.5) * TILE, name: TOWN_NAMES[towns.length % TOWN_NAMES.length] });
      }
    }

      // A deterministic mainland army compound. Its search uses an isolated random stream so adding the base never
      // reshuffles the city's roads, pickups, shops or settlements. The two-tile gate lines up with a nearby road.
      const baseAccessCells = new Set();
      const mainlandBase = (() => {
      const natural = (t) => t === T.GRASS || t === T.FIELD || t === T.FOREST || t === T.MARSH;
      const layouts = [[24, 20], [22, 18], [20, 16]];
      let chosen = null;
      for (const [bw, bh] of layouts) {
        let bestDistance = Infinity;
        const candidates = [];
        for (let y = mainland.y + 2; y + bh <= mainland.y + mainland.h - 2; y++) {
          for (let x = mainland.x + 2; x + bw <= mainland.x + mainland.w - 2; x++) {
            let clear = true;
            for (let yy = y; yy < y + bh && clear; yy++) for (let xx = x; xx < x + bw; xx++) {
              if (!natural(get(xx, yy))) { clear = false; break; }
            }
            if (!clear) continue;
            let siteGate = null, siteOffsetBias = Infinity;
            for (let side = 0; side < 4; side++) {
              const span = side === 0 || side === 2 ? bw : bh;
              for (let offset = 2; offset <= span - 4; offset++) {
                for (let distance = 1; distance <= 10; distance++) {
                  const lane = (n) => side === 0 ? [x + offset + n, y - distance]
                    : side === 1 ? [x + bw - 1 + distance, y + offset + n]
                      : side === 2 ? [x + offset + n, y + bh - 1 + distance]
                        : [x - distance, y + offset + n];
                  const a = lane(0), b = lane(1), ta = get(a[0], a[1]), tb = get(b[0], b[1]);
                  if (ta === T.ROAD && tb === T.ROAD) {
                    const bias = Math.abs(offset + 1 - span / 2);
                    if (distance < (siteGate ? siteGate.distance : Infinity)
                      || (distance === siteGate.distance && bias < siteOffsetBias)) {
                      siteGate = { side, offset, distance, road: [a, b] };
                      siteOffsetBias = bias;
                    }
                    break;
                  }
                  if (!natural(ta) || !natural(tb)) break;
                }
              }
            }
            if (!siteGate) continue;
            const plan = { x, y, w: bw, h: bh, gate: siteGate, tie: S.hash(x, y, seed ^ 0x4d494c49) };
            if (siteGate.distance < bestDistance) { bestDistance = siteGate.distance; candidates.length = 0; }
            if (siteGate.distance === bestDistance) candidates.push(plan);
          }
        }
        if (candidates.length) {
          const pick = S.rng((seed ^ 0x7a1b3c5d ^ (bw << 8) ^ bh) >>> 0);
          candidates.sort((a, b) => a.tie - b.tie);
          chosen = candidates[Math.floor(pick() * candidates.length)];
          break;
        }
      }
      if (!chosen) return null;
      const { x, y, w: bw, h: bh, gate: g } = chosen;
      const gateX = g.side === 1 ? x + bw - 1 : g.side === 3 ? x : x + g.offset;
      const gateY = g.side === 0 ? y : g.side === 2 ? y + bh - 1 : y + g.offset;
      const gate = { x: gateX, y: gateY, w: g.side === 0 || g.side === 2 ? 2 : 1, h: g.side === 1 || g.side === 3 ? 2 : 1,
        side: g.side, offset: g.offset, roadDistance: g.distance, road: g.road.map(([tx, ty]) => ({ x: tx, y: ty })) };
      const isGate = (tx, ty) => tx >= gate.x && tx < gate.x + gate.w && ty >= gate.y && ty < gate.y + gate.h;
      for (let yy = y; yy < y + bh; yy++) for (let xx = x; xx < x + bw; xx++) {
        const boundary = xx === x || xx === x + bw - 1 || yy === y || yy === y + bh - 1;
        if (boundary && !isGate(xx, yy)) set(xx, yy, T.FENCE);
        else { set(xx, yy, T.PAVE); baseAccessCells.add(yy * W + xx); }
      }
      const approachTiles = [];
      for (let distance = 1; distance < g.distance; distance++) for (let lane = 0; lane < 2; lane++) {
        const tx = g.side === 0 ? x + g.offset + lane : g.side === 1 ? x + bw - 1 + distance : g.side === 2 ? x + g.offset + lane : x - distance;
        const ty = g.side === 0 ? y - distance : g.side === 1 ? y + g.offset + lane : g.side === 2 ? y + bh - 1 + distance : y + g.offset + lane;
        approachTiles.push({ x: tx, y: ty });
        set(tx, ty, T.PAVE); baseAccessCells.add(ty * W + tx);
      }
      // Two low, angular aircraft/vehicle hangars sit on the side opposite the gate. They use the same
      // BUILD tiles and projected building pipeline as the city, not a separate painted texture.
      const horizontalGate = g.side === 0 || g.side === 2;
      const hangarW = horizontalGate ? Math.max(6, Math.min(7, Math.floor((bw - 8) / 2))) : Math.min(5, Math.floor((bw - 8) / 2));
      const hangarH = horizontalGate ? Math.min(5, Math.floor((bh - 8) / 2)) : Math.max(5, Math.min(6, Math.floor((bh - 8) / 2)));
      const hangarPlans = horizontalGate
        ? [x + 2, x + bw - 2 - hangarW].map((hx) => ({ x: hx, y: g.side === 0 ? y + bh - 2 - hangarH : y + 2, w: hangarW, h: hangarH }))
        : [y + 2, y + bh - 2 - hangarH].map((hy) => ({ x: g.side === 1 ? x + 2 : x + bw - 2 - hangarW, y: hy, w: hangarW, h: hangarH }));
      const hangars = [];
      for (const plan of hangarPlans) {
        for (let hy = plan.y; hy < plan.y + plan.h; hy++) for (let hx = plan.x; hx < plan.x + plan.w; hx++) {
          set(hx, hy, T.BUILD);
          heights[hy * W + hx] = 2 * S.LEVEL;
        }
        const hangar = {
          id: buildings.length, ...plan, lv: 2, st: 7,
          sd: Math.floor(S.hash(plan.x, plan.y, seed ^ 0x48414e47) * 1e6),
          use: 'hangar', ridgeAxis: horizontalGate ? 'x' : 'y', doorSide: ['north', 'east', 'south', 'west'][g.side],
        };
        buildings.push(hangar);
        hangars.push(hangar);
      }
      const vehicleTx = horizontalGate ? x + Math.floor(bw / 2) : g.side === 1 ? x + 2 + hangarW + 1 : x + bw - 2 - hangarW - 1;
      const vehicleTy = horizontalGate ? g.side === 0 ? hangarPlans[0].y - 1 : hangarPlans[0].y + hangarH : y + Math.floor(bh / 2);
      const vehicleSpot = { x: (vehicleTx + 0.5) * TILE, y: (vehicleTy + 0.5) * TILE, a: [-Math.PI / 2, 0, Math.PI / 2, Math.PI][g.side] };
      // Clear trees from the yard and the short tank-width approach, then rebuild the collision grid.
      const clearTreeCells = new Set();
      for (let yy = y; yy < y + bh; yy++) for (let xx = x; xx < x + bw; xx++) clearTreeCells.add(yy * W + xx);
      for (const tile of approachTiles) for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        const tx = tile.x + ox, ty = tile.y + oy;
        if (tx >= 0 && ty >= 0 && tx < W && ty < H) clearTreeCells.add(ty * W + tx);
      }
      for (let i = trees.length - 1; i >= 0; i--) {
        const tx = Math.floor(trees[i].x / TILE), ty = Math.floor(trees[i].y / TILE);
        if (clearTreeCells.has(ty * W + tx)) trees.splice(i, 1);
      }
      treeGrid.clear();
      for (const tr of trees) {
        const tx = Math.floor(tr.x / TILE), ty = Math.floor(tr.y / TILE), idx = ty * W + tx;
        if (get(tx, ty) !== T.FOREST) continue;
        if (!treeGrid.has(idx)) treeGrid.set(idx, []);
        treeGrid.get(idx).push(tr);
      }
      const tankTx = x + Math.floor(bw / 2), tankTy = y + Math.floor(bh / 2);
      const center = (tx, ty) => ({ x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE });
      const gateCenter = { x: (gate.x + gate.w / 2) * TILE, y: (gate.y + gate.h / 2) * TILE };
      const tankCenter = center(tankTx, tankTy);
      const tankSpot = { ...tankCenter, a: Math.atan2(gateCenter.y - tankCenter.y, gateCenter.x - tankCenter.x) };
      let gateGuard, gateAxis;
      if (g.side === 0) { gateGuard = { tx: x + g.offset + 1, ty: y + 3 }; gateAxis = [1, 0]; }
      else if (g.side === 1) { gateGuard = { tx: x + bw - 4, ty: y + g.offset + 1 }; gateAxis = [0, 1]; }
      else if (g.side === 2) { gateGuard = { tx: x + g.offset + 1, ty: y + bh - 4 }; gateAxis = [1, 0]; }
      else { gateGuard = { tx: x + 3, ty: y + g.offset + 1 }; gateAxis = [0, 1]; }
      const guardSeeds = [
        { ...gateGuard, axis: gateAxis },
        { tx: tankTx - 3, ty: tankTy + 2, axis: [1, 0] },
        { tx: x + 3, ty: y + 3, axis: [0, 1] },
        { tx: x + bw - 4, ty: y + bh - 4, axis: [0, 1] },
      ];
      const guardSpots = [], usedGuards = new Set();
      const nearestYardTile = (targetX, targetY, excluded = usedGuards) => {
        let best = null, bestDistance = Infinity;
        for (let ty = y + 2; ty <= y + bh - 3; ty++) for (let tx = x + 2; tx <= x + bw - 3; tx++) {
          const key = tx + ':' + ty;
          if (get(tx, ty) !== T.PAVE || excluded.has(key)) continue;
          const dx = tx - targetX, dy = ty - targetY, distance = dx * dx + dy * dy;
          if (distance < bestDistance) { best = { tx, ty }; bestDistance = distance; }
        }
        return best;
      };
      for (const spec of guardSeeds) {
        const targetX = Math.max(x + 2, Math.min(x + bw - 3, spec.tx));
        const targetY = Math.max(y + 2, Math.min(y + bh - 3, spec.ty));
        const post = nearestYardTile(targetX, targetY);
        if (!post) continue;
        const { tx, ty } = post;
        usedGuards.add(tx + ':' + ty);
        const [ax, ay] = spec.axis || [1, 0];
        const patrol = [-2, 2].map((delta) => {
          const px = Math.max(x + 2, Math.min(x + bw - 3, tx + ax * delta));
          const py = Math.max(y + 2, Math.min(y + bh - 3, ty + ay * delta));
          const waypoint = nearestYardTile(px, py, new Set());
          return center(waypoint ? waypoint.tx : tx, waypoint ? waypoint.ty : ty);
        });
        guardSpots.push({ ...center(tx, ty), a: Math.atan2(tankCenter.y - (ty + 0.5) * TILE, tankCenter.x - (tx + 0.5) * TILE), patrol });
      }
      return { x, y, w: bw, h: bh, gate, approachTiles, tankSpot, guardSpots, hangars, vehicleSpot, label: 'ARMY BASE' };
    })();

    // spawn & item spots
    const isRoad = (x, y) => get(x, y) === T.ROAD;
    const pave = [], legacyPave = [], shoreLotSet = new Set(shoreLotPaveCells);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const idx = y * W + x, shoreLot = shoreLotSet.has(idx);
      // Newly paved compound tiles were natural terrain before the base existed; do not consume the city RNG for them.
      if (baseAccessCells.has(idx) || (get(x, y) !== T.PAVE && !shoreLot)) continue;
      const besideRoad = isRoad(x + 1, y) || isRoad(x - 1, y) || isRoad(x, y + 1) || isRoad(x, y - 1);
      if (besideRoad || R() < 0.15) { legacyPave.push([x, y]); if (!shoreLot) pave.push([x, y]); }
    }
    // Keep spawns, pickups and the story safehouse on the walkable landmass reached from the central street grid.
    // This also avoids selecting an isolated sliver of waterfront pavement beyond a river dead end.
    const walkable = (idx) => tiles[idx] !== T.WATER && tiles[idx] !== T.BUILD && tiles[idx] !== T.FENCE;
    let anchor = -1, anchorD = 1e9;
    for (const [x, y] of pave) {
      if (!(isRoad(x + 1, y) || isRoad(x - 1, y) || isRoad(x, y + 1) || isRoad(x, y - 1))) continue;
      const d = Math.abs(x - CITY_W / 2) + Math.abs(y - CITY_H / 2);
      if (d < anchorD) { anchorD = d; anchor = y * W + x; }
    }
    if (anchor < 0 && pave.length) anchor = pave[0][1] * W + pave[0][0];
    const walkReach = new Uint8Array(W * H), walkQueue = new Int32Array(W * H);
    if (anchor >= 0) {
      let head = 0, tail = 0;
      walkReach[anchor] = 1; walkQueue[tail++] = anchor;
      const addWalk = (idx) => { if (idx >= 0 && !walkReach[idx] && walkable(idx)) { walkReach[idx] = 1; walkQueue[tail++] = idx; } };
      while (head < tail) {
        const idx = walkQueue[head++], x = idx % W, y = (idx / W) | 0;
        if (x > 0) addWalk(idx - 1); if (x + 1 < W) addWalk(idx + 1);
        if (y > 0) addWalk(idx - W); if (y + 1 < H) addWalk(idx + W);
      }
      const reachablePave = pave.filter(([x, y]) => walkReach[y * W + x]);
      const reachableLegacyPave = legacyPave.filter(([x, y]) => walkReach[y * W + x]);
      pave.length = 0; pave.push(...reachablePave);
      legacyPave.length = 0; legacyPave.push(...reachableLegacyPave);
    }
    const paveShuffleSkips = Math.max(0, legacyPave.length - pave.length);
    // A deterministic, per-city safehouse on the pavement outside a small residential building.
    const safeCandidates = new Set();
    for (const b of buildings) {
      if (b.x > Hi || b.use !== 'home' || b.lv > 3) continue;
      for (let x = b.x - 1; x <= b.x + b.w; x++) {
        if (get(x, b.y - 1) === T.PAVE) safeCandidates.add((b.y - 1) * W + x);
        if (get(x, b.y + b.h) === T.PAVE) safeCandidates.add((b.y + b.h) * W + x);
      }
      for (let y = b.y; y < b.y + b.h; y++) {
        if (get(b.x - 1, y) === T.PAVE) safeCandidates.add(y * W + b.x - 1);
        if (get(b.x + b.w, y) === T.PAVE) safeCandidates.add(y * W + b.x + b.w);
      }
    }
    const safePool = [...safeCandidates].filter((idx) => walkReach[idx]);
    S.shuffle(safePool, S.rng((seed ^ 0x6f4a7c15) >>> 0));
    const safeIndex = safePool[0] ?? pave[0][1] * W + pave[0][0];
    const storySafehouse = { x: ((safeIndex % W) + 0.5) * TILE, y: (Math.floor(safeIndex / W) + 0.5) * TILE };
    // A handful of low-rise storefronts and one home are reachable from their pavement doors. This uses its own
    // random stream so adding interiors cannot reshuffle the existing city, traffic, pickups, or landmarks.
    const storeEntrances = [], usedStoreBuildings = new Set((shops || []).map((shop) => shop.b));
    for (let bi = 0; bi < buildings.length; bi++) {
      const b = buildings[bi];
      if (b.x > Hi || b.pad || b.lv > 3 || usedStoreBuildings.has(bi)) continue;
      const spots = [];
      for (let x = b.x; x < b.x + b.w; x++) { spots.push([x, b.y - 1, 0, 1]); spots.push([x, b.y + b.h, 0, -1]); }
      for (let y = b.y; y < b.y + b.h; y++) { spots.push([b.x - 1, y, 1, 0]); spots.push([b.x + b.w, y, -1, 0]); }
      for (const [x, y, wx, wy] of spots) {
        if (get(x, y) !== T.PAVE || !walkReach[y * W + x] || get(x - wx, y - wy) !== T.ROAD
          || get(x - wy, y + wx) === T.BUILD || get(x + wy, y - wx) === T.BUILD) continue;
        storeEntrances.push({ b: bi, use: b.use, x, y, wx, wy });
      }
    }
    const storeRng = S.rng((seed ^ 0x51f15e5d) >>> 0);
    S.shuffle(storeEntrances, storeRng);
    const stores = [];
    for (const type of ['market', 'clinic', 'armory', 'dealer', 'home']) {
      let options = storeEntrances.filter((entry) => !usedStoreBuildings.has(entry.b));
      if (type === 'home') {
        const residential = options.filter((entry) => entry.use === 'home');
        if (residential.length) options = residential;
      } else {
        const commercial = options.filter((entry) => entry.use !== 'home');
        if (commercial.length) options = commercial;
      }
      const ranked = options.map((entry, order) => {
        const x = (entry.x + 0.5) * TILE, y = (entry.y + 0.5) * TILE;
        const spacing = stores.length ? Math.min(...stores.map((store) => Math.hypot(store.x - x, store.y - y))) : Infinity;
        return { entry, order, spacing };
      }).sort((a, b) => b.spacing - a.spacing || a.order - b.order);
      const chosen = ranked.find((candidate) => candidate.spacing >= 10 * TILE) || ranked[0];
      if (!chosen) continue;
      const entry = chosen.entry;
      const store = {
        id: stores.length, type, b: entry.b,
        x: (entry.x + 0.5) * TILE + entry.wx * 14, y: (entry.y + 0.5) * TILE + entry.wy * 14,
        dx: (entry.x + 0.5) * TILE + entry.wx * 32, dy: (entry.y + 0.5) * TILE + entry.wy * 32,
        wx: entry.wx, wy: entry.wy,
      };
      stores.push(store); usedStoreBuildings.add(entry.b);
    }
    function pickSpots(list, n, minD, random = R) {
      const out = [], pool = list.slice();
      for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
      for (const s of pool) {
        if (out.length >= n) break;
        if (out.every((o) => Math.abs(o[0] - s[0]) + Math.abs(o[1] - s[1]) >= minD)) out.push(s);
      }
      return out;
    }
    const spawns = pickSpots(pave, SC([36, 48, 64]), 4).map(([x, y]) => ({ x: (x + 0.5) * TILE, y: (y + 0.5) * TILE }));
    for (let i = 0; i < paveShuffleSkips; i++) R(); // keep the pre-buffer city RNG position despite removed shore lots
    const pickupSpots = pickSpots(pave, SC([30, 44, 64]), 6).map(([x, y]) => ({ x: (x + 0.5) * TILE, y: (y + 0.5) * TILE }));
    for (let i = 0; i < paveShuffleSkips; i++) R();
    const roadT = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!isRoad(x, y)) continue;
      const v = roadCols.has(x), h = roadRows.has(y);
      if (v && h) continue;
      // keep away from intersections
      let near = false;
      for (let d = -2; d <= 2; d++) { if (v && roadRows.has(y + d)) near = true; if (h && roadCols.has(x + d)) near = true; }
      if (!near) roadT.push([x, y]);
    }
    const cityRoadT = roadT.filter(([x]) => x <= Hi); // exactly the original city network; the causeway has no parked-car spawns
    const mainlandRoadT = roadT.filter(([x]) => x >= MAINLAND_X);
    const mainlandR = S.rng((seed ^ 0x3c6ef372) >>> 0);
    const carSpotTiles = [...pickSpots(cityRoadT, SC([45, 70, 100]), 4), ...pickSpots(mainlandRoadT, SC([5, 7, 9]), 14, mainlandR)];
    const carSpots = carSpotTiles.map(([x, y]) => {
      let a;
      // parked against the kerb, leaving the lane free for traffic
      let ox = 0, oy = 0;
      if (roadCols.has(x)) { a = roadCols.has(x + 1) ? Math.PI / 2 : -Math.PI / 2; ox = roadCols.has(x + 1) ? -S.KERB : S.KERB; }
      else { a = roadRows.has(y + 1) ? Math.PI : 0; oy = roadRows.has(y + 1) ? -S.KERB : S.KERB; }
      return { x: (x + 0.5) * TILE + ox, y: (y + 0.5) * TILE + oy, a };
    });
    for (const l of lotSpotCandidates) {
      for (let i = 0; i < l.w - 1; i += 2) if (l.h >= 2 && R() < 0.5 && !l.shoreline) carSpots.push({ x: (l.x + i + 1) * TILE, y: (l.y + 0.9) * TILE, a: Math.PI / 2 });
    }
    const cwSpots = pickSpots(cityRoadT, SC([7, 10, 14]), 14).map(([x, y]) => ({ x: (x + 0.5) * TILE, y: (y + 0.5) * TILE }));
    // race mode: a loop of checkpoints around the city (the first one is the start/finish line, across the road) and
    // one race-start pickup on a road somewhere. Own RNG, so nothing else about the city changes.
    const race = { cps: [], start: null };
    {
      const RR = S.rng((seed ^ 0x51ed270b) >>> 0);
      const at = (x, y) => {
        // the middle of the two-lane road at this tile, and which way the road runs
        if (roadCols.has(x)) { const c0 = roadCols.has(x + 1) ? x : x - 1; return { x: (c0 + 1) * TILE, y: (y + 0.5) * TILE, v: 1 }; }
        const r0 = roadRows.has(y + 1) ? y : y - 1;
        return { x: (x + 0.5) * TILE, y: (r0 + 1) * TILE, v: 0 };
      };
      const n = [8, 10, 12][size], off = RR() * Math.PI * 2, cx = CITY_W / 2, cy = CITY_H / 2;
      for (let i = 0; i < n; i++) {
        const a = off + (i / n) * Math.PI * 2, rr = 0.3 + RR() * 0.08;
        const tx = cx + Math.cos(a) * CW * rr, ty = cy + Math.sin(a) * CW * rr;
        let best = null, bd = 1e9;
        for (const t of cityRoadT) { const d = Math.hypot(t[0] - tx, t[1] - ty); if (d < bd) { bd = d; best = t; } }
        if (!best) continue;
        const cp = at(best[0], best[1]);
        if (race.cps.some((o) => Math.hypot(o.x - cp.x, o.y - cp.y) < 6 * TILE)) continue;
        race.cps.push(cp);
      }
      let sb = null, sd = -1;
      for (let k = 0; k < 40; k++) {
        const t = cityRoadT[Math.floor(RR() * cityRoadT.length)];
        if (!t) break;
        const p0 = at(t[0], t[1]);
        const d = Math.min(...race.cps.map((c) => Math.hypot(c.x - p0.x, c.y - p0.y)), 1e9);
        if (d > 8 * TILE) { sb = p0; break; }
        if (d > sd) { sd = d; sb = p0; }
      }
      race.start = sb;
      // two checkpoints out at sea, between two street ones, where the course passes closest to the shore: only a boat
      // counts there. A row of race boats is moored at the nearest bit of shore (the pit), next to a landing where you
      // leave your car and pick it up again on the way back.
      race.pit = []; race.land = null;
      if (race.cps.length >= 3) {
        const lo = L - 1, hi = Hi + 1, N = race.cps.length; // the pavement along the outer shore
        let best = null;
        for (let i = 1; i < N; i++) {
          const a = race.cps[i], b = race.cps[(i + 1) % N], mx = (a.x + b.x) / 2 / TILE, my = (a.y + b.y) / 2 / TILE;
          for (const [d, s] of [[my - lo, 0], [hi - my, 1], [mx - lo, 2], [hi - mx, 3]]) if (!best || d < best.d) best = { d, s, i, mx, my };
        }
        const s = best.s, nx = [0, 0, -1, 1][s], ny = [-1, 1, 0, 0][s], ax = ny ? 1 : 0, ay = ny ? 0 : 1; // out to sea, along the shore
        const row = s === 0 || s === 2 ? lo : hi, land = (t) => get(ny ? t : row, ny ? row : t) !== T.WATER;
        let along = Math.max(L + 3, Math.min(Hi - 3, Math.round(ny ? best.mx : best.my)));
        // clear of river mouths: dry shore for a few tiles either way
        const clear = (t) => { for (let k = -3; k <= 3; k++) if (!land(t + k)) return false; return t >= L + 3 && t <= Hi - 3; };
        for (let k = 0; k < 12 && !clear(along); k++) { if (clear(along + k)) { along += k; break; } if (clear(along - k)) { along -= k; break; } }
        const C = { x: ((ny ? along : row) + 0.5) * TILE, y: ((ny ? row : along) + 0.5) * TILE }; // the landing, on the shore
        // the buoys: spread out round the whole city. Out from the landing, then all the way round the island
        // clockwise (the middle of each of the other three shores), and back to the landing for a car
        {
          const ORDER = [0, 3, 1, 2]; // top, right, bottom, left: clockwise
          const mid = (L + Hi) / 2, OUT = 5;
          const shoreAt = (side, t) => { // a point out at sea off one shore, t tiles along it
            const sx = [0, 0, -1, 1][side], sy = [-1, 1, 0, 0][side], r = side === 0 || side === 2 ? lo : hi;
            let o = OUT, x, y;
            for (; o < OUT + 4; o++) { x = (sy ? t : r + sx * o) + 0.5; y = (sy ? r + sy * o : t) + 0.5; if (get(Math.floor(x), Math.floor(y)) === T.WATER) break; }
            return { x: x * TILE, y: y * TILE, v: sy ? 0 : 1, w: 1 };
          };
          const cw = [1, -1, -1, 1][s]; // which way along this shore is clockwise
          const k0 = ORDER.indexOf(s), buoys = [shoreAt(s, Math.max(L + 2, Math.min(Hi - 2, along + cw * 8)))];
          for (let n = 1; n <= 3; n++) buoys.push(shoreAt(ORDER[(k0 + n) % 4], Math.round(mid)));
          race.cps.splice(best.i + 1, 0, ...buoys);
        }
        race.land = C;
        for (const k of [0, -1, 1, -2, 2, -3, 3, -4]) {
          const x = C.x + nx * (TILE - 6) + ax * k * 66, y = C.y + ny * (TILE - 6) + ay * k * 66;
          if (get(Math.floor(x / TILE), Math.floor(y / TILE)) === T.WATER && land(Math.floor((ny ? x : y) / TILE))) race.pit.push({ x, y, a: Math.atan2(ay, ax) });
        }
      }
    }
    const dn = S.DISTRICTS.slice();
    for (let i = dn.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [dn[i], dn[j]] = [dn[j], dn[i]]; }
    // speedboats moored along the shore, and the army tank parked on a quiet street. Own RNG, so nothing else changes.
    const boats = [];
    let tankSpot = null;
    {
      const RB = S.rng((seed ^ 0x0b0a75ed) >>> 0);
      const wet = (x, y) => get(x, y) === T.WATER;
      const cands = [];
      for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
        if (x > Hi + 8 || !wet(x, y)) continue; // preserve the original city waterfront; the eastern annex has no boats
        // land right next to it on one side (a mooring), water along the shore both ways and out from it (a boat fits)
        const land = (dx, dy) => { const t = get(x + dx, y + dy); return t === T.PAVE || t === T.GRASS || t === T.ROAD; };
        const shore = [[0, -1], [0, 1], [-1, 0], [1, 0]].find(([dx, dy]) => land(dx, dy));
        if (!shore) continue;
        const [sx, sy] = shore;
        if (!wet(x - sx, y - sy) || !wet(x + sy, y - sx) || !wet(x - sy, y + sx) || !wet(x + sy - sx, y - sx - sy) || !wet(x - sy - sx, y + sx - sy)) continue;
        cands.push([x, y, shore]);
      }
      const want = [2, 3, 4][size];
      for (const gap of [14, 7]) for (const [x, y, [dx, dy]] of S.shuffle(cands, RB)) {
        if (boats.length >= want) break;
        if (boats.some((b) => Math.hypot(b.x / TILE - x, b.y / TILE - y) < gap)) continue;
        boats.push({ x: (x + 0.5) * TILE + dx * 6, y: (y + 0.5) * TILE + dy * 6, a: Math.atan2(dx, -dy) }); // moored against the shore, nose along it
      }
      const cityCarSpots = carSpots.filter((s) => s.x < MAINLAND_X * TILE);
      if (mainlandBase) tankSpot = { ...mainlandBase.tankSpot };
      else if (cityCarSpots.length) { const s = cityCarSpots[Math.floor(RB() * cityCarSpots.length)]; tankSpot = { x: s.x, y: s.y, a: s.a }; }
    }

    // A second, genuinely separate island grows into Port Meridian. The two-lane causeway continues from
    // the eastern annex, so every new street is reachable by road without changing the original city layout.
    const cityIsland = (() => {
      const islandY = Math.max(4, Math.min(H - CITY_ISLAND_H - 4, Math.round(mainlandGateY - CITY_ISLAND_H * 0.42)));
      const island = { x: CITY_ISLAND_X, y: islandY, w: CITY_ISLAND_W, h: CITY_ISLAND_H, chunkTiles: S.CHUNK_TILES };
      const centerX = island.x + island.w * 0.5, centerY = island.y + island.h * 0.5;
      const shoreSalt = (seed ^ 0x5a17c9e3) | 0;
      const landAt = (x, y) => {
        if (x < island.x || y < island.y || x >= island.x + island.w || y >= island.y + island.h) return false;
        const nx = (x - centerX) / (island.w * 0.49), ny = (y - centerY) / (island.h * 0.49);
        const angle = Math.atan2(ny, nx), sector = Math.floor((angle + Math.PI) * 28);
        const scallop = (S.hash(sector, 0, shoreSalt) - 0.5) * 0.16;
        const cove = (S.hash(sector, 9, shoreSalt ^ 0x45d9f3b) - 0.5) * 0.05;
        return Math.hypot(nx, ny) <= 0.91 + scallop + cove;
      };
      const terrainSalt = (seed ^ 0x3e6f2a91) | 0, treeSalt = (seed ^ 0x6a09e667) | 0;
      for (let y = island.y; y < island.y + island.h; y++) for (let x = island.x; x < island.x + island.w; x++) {
        if (!landAt(x, y)) continue;
        const nx = (x - centerX) / (island.w * 0.5), ny = (y - centerY) / (island.h * 0.5);
        const edge = Math.hypot(nx, ny), climate = S.hash(x, y, terrainSalt);
        const biome = edge > 0.68 ? climate < 0.58 ? T.FOREST : climate < 0.77 ? T.MARSH : T.GRASS
          : climate < 0.54 ? T.FIELD : T.GRASS;
        set(x, y, biome);
        if (biome === T.FOREST && S.hash(x, y, treeSalt) < 0.035) {
          const tree = { x: (x + 0.22 + S.hash(x, y, treeSalt ^ 7) * 0.56) * TILE,
            y: (y + 0.22 + S.hash(x, y, treeSalt ^ 11) * 0.56) * TILE,
            r: 12 + S.hash(x, y, treeSalt ^ 17) * 12 };
          trees.push(tree);
          const idx = y * W + x;
          if (!treeGrid.has(idx)) treeGrid.set(idx, []);
          treeGrid.get(idx).push(tree);
        }
      }

      const roadY = mainlandGateY;
      const cityWaterRows = new Set();
      for (let y = L - 1; y <= Hi + 1; y++) {
        let waterTiles = 0;
        for (let x = L - 1; x <= Hi + 1; x++) if (get(x, y) === T.WATER) waterTiles++;
        if (waterTiles >= 4) cityWaterRows.add(y);
      }
      const roadPairOnIsland = (x) => landAt(x, roadY) && landAt(x, roadY + 1);
      let roadStartX = island.x, roadEndX = island.x + island.w - 1;
      while (roadStartX <= roadEndX && !roadPairOnIsland(roadStartX)) roadStartX++;
      while (roadEndX >= roadStartX && !roadPairOnIsland(roadEndX)) roadEndX--;
      if (roadStartX > roadEndX) throw new Error('Port Meridian island does not meet its causeway');

      const islandRoadCols = [], islandRoadRows = [], reservedRoadRows = [...cy.roads, ...mainlandRoadRows];
      const addRoadColumn = (x) => {
        if (x < island.x + 8 || x + 2 >= island.x + island.w - 8 || islandRoadCols.includes(x)) return;
        islandRoadCols.push(x); roadCols.add(x); roadCols.add(x + 1);
        for (let y = island.y; y < island.y + island.h; y++) if (landAt(x, y) && landAt(x + 1, y)) { set(x, y, T.ROAD); set(x + 1, y, T.ROAD); }
      };
      const addRoadRow = (y) => {
        if (y < island.y + 8 || y + 2 >= island.y + island.h - 8 || islandRoadRows.includes(y)
          || cityWaterRows.has(y) || cityWaterRows.has(y + 1)) return;
        const overlapsStreet = [...reservedRoadRows, ...islandRoadRows].some((line) => line !== y && Math.abs(line - y) < 3);
        if (overlapsStreet) return;
        islandRoadRows.push(y); roadRows.add(y); roadRows.add(y + 1);
        for (let x = island.x; x < island.x + island.w; x++) if (landAt(x, y) && landAt(x, y + 1)) { set(x, y, T.ROAD); set(x, y + 1, T.ROAD); }
      };
      addRoadRow(roadY);
      for (let x = island.x + 24; x + 2 < island.x + island.w - 8; x += 28) addRoadColumn(x);
      addRoadColumn(island.x + Math.floor((island.w - 2) / 2)); // one continuous spine ties every cross-street to the causeway
      for (let y = island.y + 24; y + 2 < island.y + island.h - 8; y += 26) addRoadRow(y);

      // Lay a marked 2x2 bridge deck across the ocean gap and continue both highway lanes onto the island.
      const bridgeStartX = mainland.roadEndX + 1, newBridges = [];
      for (let x = bridgeStartX; x <= roadStartX; x += 2) {
        const bridge = { x, y: roadY, v: 0, mainland: 1, cityIsland: 1 };
        bridges.push(bridge); newBridges.push(bridge);
        for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
          const tx = x + i, ty = roadY + j, idx = ty * W + tx;
          if (get(tx, ty) === T.WATER) bridgeWater[idx] = 1;
          set(tx, ty, T.ROAD);
        }
      }
      for (let x = mainland.roadEndX; x <= roadEndX; x++) for (const y of [roadY, roadY + 1]) {
        const idx = y * W + x;
        if (get(x, y) === T.WATER) bridgeWater[idx] = 1;
        set(x, y, T.ROAD);
      }
      // The old eastern highway end is now the causeway approach, not a waterfront dead end.
      for (let i = riverEnds.length - 1; i >= 0; i--) {
        const end = riverEnds[i];
        if (end.x === mainland.roadEndX && end.d === 0 && (end.y === roadY || end.y === roadY + 1)) riverEnds.splice(i, 1);
      }
      // Coastline scallops can leave a short road spur detached from the grid. Keep only streets
      // reachable from RoxTown, then restore those stubs to the island's natural grass/field palette.
      const roadReach = new Uint8Array(W * H), roadQueue = new Int32Array(W * H), roadStart = roadY * W + Hi + 1;
      if (get(Hi + 1, roadY) === T.ROAD) {
        let head = 0, tail = 0; roadReach[roadStart] = 1; roadQueue[tail++] = roadStart;
        while (head < tail) {
          const idx = roadQueue[head++], x = idx % W, y = (idx / W) | 0;
          for (const next of [x > 0 ? idx - 1 : -1, x + 1 < W ? idx + 1 : -1, y > 0 ? idx - W : -1, y + 1 < H ? idx + W : -1]) {
            if (next >= 0 && !roadReach[next] && tiles[next] === T.ROAD) { roadReach[next] = 1; roadQueue[tail++] = next; }
          }
        }
      }
      for (let y = island.y; y < island.y + island.h; y++) for (let x = island.x; x < island.x + island.w; x++) {
        const idx = y * W + x;
        if (tiles[idx] !== T.ROAD || roadReach[idx]) continue;
        set(x, y, S.hash(x, y, terrainSalt ^ 0x45d9f3b) < 0.5 ? T.FIELD : T.GRASS);
        bridgeWater[idx] = 0; bridgeRail[idx] = 0; rail[idx] = 0;
      }
      for (const bridge of newBridges) for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
        const tx = bridge.x + i, ty = bridge.y + j;
        for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
          const nx = tx + dx, ny = ty + dy, idx = ny * W + nx;
          if (get(nx, ny) === T.WATER) { bridgeRail[idx] = 1; rail[idx] = 1; }
        }
      }
      // New city streets stop safely at the irregular shoreline just like the older city roads.
      for (let y = Math.max(1, island.y - 1); y < Math.min(H - 1, island.y + island.h + 1); y++) {
        for (let x = Math.max(1, bridgeStartX - 1); x < Math.min(W - 1, island.x + island.w + 1); x++) {
          if (get(x, y) !== T.WATER) continue;
          if (get(x + 1, y) === T.ROAD || get(x - 1, y) === T.ROAD || get(x, y + 1) === T.ROAD || get(x, y - 1) === T.ROAD) rail[y * W + x] = 1;
        }
      }

      const districts = ['NORTH QUAY', 'SIGNAL HILL', 'OLD HARBOR', 'FERRY WARD', 'MARKET DOCKS', 'PORT MERIDIAN', 'LIGHTHOUSE ROW', 'COPPER POINT', 'SOUTH PIER'];
      const bounds = { x0: island.x + 10, y0: island.y + 10, x1: island.x + island.w - 11, y1: island.y + island.h - 11 };
      const city = { name: 'PORT MERIDIAN', bounds, districts,
        center: { x: (bounds.x0 + bounds.x1 + 1) * 0.5 * TILE, y: (bounds.y0 + bounds.y1 + 1) * 0.5 * TILE } };
      const natural = (tile) => tile === T.GRASS || tile === T.FIELD || tile === T.FOREST || tile === T.MARSH;
      const buildingsBefore = buildings.length;
      const addCityBuilding = (x, y, w, h, salt, forcedUse = null) => {
        if (x < bounds.x0 + 1 || y < bounds.y0 + 1 || x + w >= bounds.x1 || y + h >= bounds.y1) return false;
        for (let yy = y - 1; yy <= y + h; yy++) for (let xx = x - 1; xx <= x + w; xx++) {
          if (!landAt(xx, yy) || !natural(get(xx, yy)) || treeGrid.has(yy * W + xx)) return false;
        }
        for (let yy = y - 1; yy <= y + h; yy++) for (let xx = x - 1; xx <= x + w; xx++) {
          if (xx < x || xx >= x + w || yy < y || yy >= y + h) set(xx, yy, T.PAVE);
          else set(xx, yy, T.BUILD);
        }
        const lv = 1 + Math.floor(Math.pow(S.hash(x, y, salt ^ 0x11f3), 1.35) * 5);
        for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) heights[yy * W + xx] = lv * S.LEVEL;
        buildings.push({ id: buildings.length, x, y, w, h, lv, st: Math.floor(S.hash(x, y, salt ^ 0x913) * 8),
          sd: Math.floor(S.hash(x, y, salt ^ 0x33d) * 1e6), use: forcedUse || (S.hash(x, y, salt ^ 0x4ac) < 0.58 ? 'home' : 'work') });
        return true;
      };
      const cuts = (start, end, lines) => {
        const values = new Set([start, end + 1]);
        for (const line of lines) if (line > start && line + 2 <= end) { values.add(line); values.add(line + 2); }
        return [...values].sort((a, b) => a - b);
      };
      const xCuts = cuts(bounds.x0, bounds.x1, islandRoadCols), yCuts = cuts(bounds.y0, bounds.y1, islandRoadRows);
      for (let yi = 0; yi + 1 < yCuts.length; yi++) for (let xi = 0; xi + 1 < xCuts.length; xi++) {
        const x0 = xCuts[xi] + 1, x1 = xCuts[xi + 1] - 1, y0 = yCuts[yi] + 1, y1 = yCuts[yi + 1] - 1;
        if (x1 - x0 < 10 || y1 - y0 < 10) continue;
        const cols = Math.max(1, Math.floor((x1 - x0) / 3)), rows = Math.max(1, Math.floor((y1 - y0) / 3));
        let slot = 0;
        for (let gy = 0; gy < 3; gy++) for (let gx = 0; gx < 3; gx++, slot++) {
          const x = x0 + 1 + gx * cols, y = y0 + 1 + gy * rows;
          const salt = (seed ^ 0x4d455249 ^ (xi * 4099) ^ (yi * 65537) ^ (slot * 0x1f123bb5)) | 0;
          if (S.hash(x, y, salt ^ 0x7074) < 0.09) continue;
          const w = 3 + Math.floor(S.hash(x, y, salt ^ 0x2c1b) * 3), h = 3 + Math.floor(S.hash(x, y, salt ^ 0x4b31) * 3);
          addCityBuilding(x, y, w, h, salt);
        }
      }

      // Port Meridian has its own walk-in market, clinic, armory, dealer, and safehouse. The island uses
      // deterministic placement so every service is present for every player sharing this generated map.
      const islandEntrances = [];
      for (let bi = buildingsBefore; bi < buildings.length; bi++) {
        const b = buildings[bi];
        if (b.x < bounds.x0 || b.x > bounds.x1 || b.pad || usedStoreBuildings.has(bi)) continue;
        const spots = [];
        for (let x = b.x; x < b.x + b.w; x++) { spots.push([x, b.y - 1, 0, 1]); spots.push([x, b.y + b.h, 0, -1]); }
        for (let y = b.y; y < b.y + b.h; y++) { spots.push([b.x - 1, y, 1, 0]); spots.push([b.x + b.w, y, -1, 0]); }
        for (const [x, y, wx, wy] of spots) {
          if (get(x, y) !== T.PAVE || get(x - wx, y - wy) !== T.ROAD
            || get(x - wy, y + wx) === T.BUILD || get(x + wy, y - wx) === T.BUILD) continue;
          islandEntrances.push({ b: bi, use: b.use, x, y, wx, wy });
        }
      }
      const islandStoreRng = S.rng((seed ^ 0x504d5354) >>> 0);
      S.shuffle(islandEntrances, islandStoreRng);
      const storeTypes = ['market', 'clinic', 'armory', 'dealer', 'home'];
      const plotW = 4, plotH = 4, islandStorePlots = [];
      const plotFits = (x, y) => {
        if (x < bounds.x0 + 1 || y < bounds.y0 + 1 || x + plotW >= bounds.x1 || y + plotH >= bounds.y1) return false;
        for (let yy = y - 1; yy <= y + plotH; yy++) for (let xx = x - 1; xx <= x + plotW; xx++) {
          if (!landAt(xx, yy) || !natural(get(xx, yy)) || treeGrid.has(yy * W + xx)) return false;
        }
        return true;
      };
      // A few generated blocks can leave no building with a front door directly on a street. Reserve a small
      // roadside lot for any missing service rather than silently shipping a city without a dealer or safehouse.
      for (let y = bounds.y0 + 2; y + plotH < bounds.y1; y++) for (let x = bounds.x0 + 2; x + plotW < bounds.x1; x++) {
        if (!plotFits(x, y)) continue;
        const fronts = [
          { x: x + 1, y: y - 1, wx: 0, wy: 1, rx: x + 1, ry: y - 2 },
          { x: x + 1, y: y + plotH, wx: 0, wy: -1, rx: x + 1, ry: y + plotH + 1 },
          { x: x - 1, y: y + 1, wx: 1, wy: 0, rx: x - 2, ry: y + 1 },
          { x: x + plotW, y: y + 1, wx: -1, wy: 0, rx: x + plotW + 1, ry: y + 1 },
        ];
        for (const front of fronts) if (get(front.rx, front.ry) === T.ROAD) {
          const { rx, ry, ...entry } = front;
          islandStorePlots.push({ x, y, w: plotW, h: plotH, entry });
        }
      }
      const islandStores = () => stores.filter((store) => store.district === 'PORT MERIDIAN');
      for (let typeIndex = 0; typeIndex < storeTypes.length; typeIndex++) {
        const type = storeTypes[typeIndex];
        let options = islandEntrances.filter((entry) => !usedStoreBuildings.has(entry.b));
        if (type === 'home') {
          const residential = options.filter((entry) => entry.use === 'home');
          if (residential.length) options = residential;
        } else {
          const commercial = options.filter((entry) => entry.use !== 'home');
          if (commercial.length) options = commercial;
        }
        const rank = (entry, order) => {
          const x = (entry.x + 0.5) * TILE, y = (entry.y + 0.5) * TILE, occupied = islandStores();
          const spacing = occupied.length ? Math.min(...occupied.map((store) => Math.hypot(store.x - x, store.y - y))) : Infinity;
          return { entry, order, spacing };
        };
        const ranked = options.map(rank).sort((a, b) => b.spacing - a.spacing || a.order - b.order);
        let entry = (ranked.find((candidate) => candidate.spacing >= 8 * TILE) || ranked[0] || {}).entry;
        if (!entry) {
          const rankedPlots = islandStorePlots.map((plot, order) => ({ plot, order, spacing: rank(plot.entry, order).spacing }))
            .sort((a, b) => b.spacing - a.spacing || a.order - b.order);
          const candidates = rankedPlots.filter((candidate) => candidate.spacing >= 8 * TILE);
          for (const candidate of candidates.length ? candidates : rankedPlots) {
            const plot = candidate.plot, use = type === 'home' ? 'home' : 'work';
            const salt = (seed ^ 0x50535452 ^ ((typeIndex + 1) * 0x1f123bb5) ^ (plot.x * 4099) ^ (plot.y * 65537)) | 0;
            if (!addCityBuilding(plot.x, plot.y, plot.w, plot.h, salt, use)) continue;
            entry = { ...plot.entry, b: buildings.length - 1, use };
            break;
          }
        }
        if (!entry) continue;
        const px = (entry.x + 0.5) * TILE, py = (entry.y + 0.5) * TILE;
        stores.push({ id: stores.length, type, b: entry.b,
          x: px + entry.wx * 14, y: py + entry.wy * 14, dx: px + entry.wx * 32, dy: py + entry.wy * 32,
          wx: entry.wx, wy: entry.wy, district: 'PORT MERIDIAN' });
        usedStoreBuildings.add(entry.b);
      }

      const roadTiles = [];
      for (let y = island.y + 2; y < island.y + island.h - 2; y++) for (let x = island.x + 2; x < island.x + island.w - 2; x++) {
        if (get(x, y) !== T.ROAD) continue;
        const vertical = roadCols.has(x), horizontal = roadRows.has(y);
        if (vertical === horizontal) continue;
        let nearIntersection = false;
        for (let d = -2; d <= 2; d++) if ((vertical && roadRows.has(y + d)) || (horizontal && roadCols.has(x + d))) nearIntersection = true;
        if (!nearIntersection) roadTiles.push([x, y]);
      }
      const cityCarRng = S.rng((seed ^ 0x4d435350) >>> 0);
      const cityCarTiles = pickSpots(roadTiles, [4, 6, 8][size], 14, cityCarRng);
      for (const [x, y] of cityCarTiles) {
        let a, ox = 0, oy = 0;
        if (roadCols.has(x)) { a = roadCols.has(x + 1) ? Math.PI / 2 : -Math.PI / 2; ox = roadCols.has(x + 1) ? -S.KERB : S.KERB; }
        else { a = roadRows.has(y + 1) ? Math.PI : 0; oy = roadRows.has(y + 1) ? -S.KERB : S.KERB; }
        carSpots.push({ x: (x + 0.5) * TILE + ox, y: (y + 0.5) * TILE + oy, a });
      }
      return { ...island, name: city.name, city, roadY, roadStartX, roadEndX,
        bridgeStartX, bridgeTiles: Math.max(0, roadStartX - bridgeStartX), roadCols: islandRoadCols, roadRows: islandRoadRows,
        buildingCount: buildings.length - buildingsBefore };
    })();
    return {
      seed, size, islands, bridges, rail, bridgeRail, bridgeWater, ramps, riverEnds, riverEndAt: new Map(riverEnds.map((r) => [r.y * W + r.x, r.d])),
      helipads, tramps, shops, stores, race, boats, tankSpot, base: mainlandBase, storySafehouse, treeGrid, rampAt: new Map(ramps.map((r) => [r.y * W + r.x, r.d])),
      w: W, h: H, tiles, heights, buildings, trees, lots, spawns, pickupSpots, carSpots, cwSpots,
      roadCols, roadRows, districts: dn.slice(0, 9), cityBounds: { x0: L - 1, y0: L - 1, x1: Hi + 1, y1: Hi + 1 },
      mainland: { ...mainland, towns, gateY: mainlandGateY, bridgeTiles: MAINLAND_X - (Hi + 2), chunkSize: S.CHUNK_TILES }, cityIsland,
    };
  };
  S.district = (m, x, y) => {
    const islandCity = m.cityIsland && m.cityIsland.city;
    if (islandCity && S.tileW(m, x, y) !== T.WATER) {
      const b = islandCity.bounds, x0 = b.x0 * TILE, y0 = b.y0 * TILE;
      const w = (b.x1 - b.x0 + 1) * TILE, h = (b.y1 - b.y0 + 1) * TILE;
      if (x >= x0 && y >= y0 && x < x0 + w && y < y0 + h) {
        const dx = Math.max(0, Math.min(2, Math.floor((x - x0) / (w / 3))));
        const dy = Math.max(0, Math.min(2, Math.floor((y - y0) / (h / 3))));
        return islandCity.districts[dy * 3 + dx] || islandCity.name;
      }
    }
    if (m.mainland && x >= m.mainland.x * TILE && S.tileW(m, x, y) !== T.WATER) return 'THE MAINLAND';
    const b = m.cityBounds;
    if (b) {
      const x0 = b.x0 * TILE, y0 = b.y0 * TILE, w = (b.x1 - b.x0 + 1) * TILE, h = (b.y1 - b.y0 + 1) * TILE;
      if (x < x0 || y < y0 || x >= x0 + w || y >= y0 + h) return 'THE SHORE';
      const dx = Math.max(0, Math.min(2, Math.floor((x - x0) / (w / 3))));
      const dy = Math.max(0, Math.min(2, Math.floor((y - y0) / (h / 3))));
      return m.districts[dy * 3 + dx];
    }
    const dx = Math.max(0, Math.min(2, Math.floor(x / ((m.w * TILE) / 3))));
    const dy = Math.max(0, Math.min(2, Math.floor(y / ((m.h * TILE) / 3))));
    return m.districts[dy * 3 + dx];
  };

  // ---------------------------------------------------------------- collision and deterministic street surface dressing
  S.tile = (m, tx, ty) => (tx < 0 || ty < 0 || tx >= m.w || ty >= m.h ? T.WATER : m.tiles[ty * m.w + tx]);
  S.tileW = (m, x, y) => S.tile(m, Math.floor(x / TILE), Math.floor(y / TILE));
  // Surface variants are cosmetic and stable per two-tile street corridor. The map stays one ROAD tile type,
  // so route finding, traffic rules, saves, and collisions are unchanged.
  S.roadSurfaceAt = (m, tx, ty) => {
    if (!m || S.tile(m, tx, ty) !== T.ROAD) return null;
    const idx = ty * m.w + tx;
    if (m.bridgeWater && m.bridgeWater[idx]) return 'bridge';
    const vertical = !!(m.roadCols && m.roadCols.has(tx)) && !(m.roadRows && m.roadRows.has(ty));
    const horizontal = !!(m.roadRows && m.roadRows.has(ty)) && !(m.roadCols && m.roadCols.has(tx));
    if (!vertical && !horizontal) return 'asphalt';
    const set = vertical ? m.roadCols : m.roadRows, coord = vertical ? tx : ty;
    const start = set.has(coord - 1) ? coord - 1 : coord;
    const roll = S.hash(start, vertical ? 0 : 1, ((m.seed | 0) ^ 0x6d2b79f5) | 0);
    return roll < 0.56 ? 'asphalt' : roll < 0.82 ? 'worn' : 'concrete';
  };
  // Visual details use tile hashes rather than the map RNG, so street dressing cannot reshuffle the city.
  S.roadDetailAt = (m, tx, ty) => {
    if (!m || S.tile(m, tx, ty) !== T.ROAD) return null;
    const vertical = !!(m.roadCols && m.roadCols.has(tx)) && !(m.roadRows && m.roadRows.has(ty));
    const horizontal = !!(m.roadRows && m.roadRows.has(ty)) && !(m.roadCols && m.roadCols.has(tx));
    if (!vertical && !horizontal) return null; // keep markings off intersections
    const idx = ty * m.w + tx;
    if ((m.bridgeWater && m.bridgeWater[idx]) || (m.bridgeRail && m.bridgeRail[idx])
      || (m.rampAt && m.rampAt.has(idx)) || (m.riverEndAt && m.riverEndAt.has(idx))) return null;
    const salt = ((m.seed | 0) ^ 0x4d3c2b1a) | 0;
    const kind = S.hash(tx, ty, salt);
    const a = S.hash(tx, ty, salt ^ 0x2f6e2b1);
    const b = S.hash(tx, ty, salt ^ 0x13579bdf);
    if (kind < 0.028) return { kind: 'manhole', x: 25 + a * 14, y: 25 + b * 14, angle: S.hash(tx, ty, salt ^ 0x6c8e9cf5) * Math.PI };
    if (kind < 0.088) {
      const side = vertical ? (m.roadCols.has(tx + 1) ? 1 : -1) : (m.roadRows.has(ty + 1) ? 1 : -1);
      return vertical
        ? { kind: 'drain', x: side > 0 ? 12 : 52, y: 10 + a * 44, angle: Math.PI / 2 }
        : { kind: 'drain', x: 10 + a * 44, y: side > 0 ? 12 : 52, angle: 0 };
    }
    if (kind < 0.218) return {
      kind: 'patch', x: 17 + a * 30, y: 17 + b * 30,
      rx: 5 + S.hash(tx, ty, salt ^ 0x9e3779b9) * 5,
      ry: 2.5 + S.hash(tx, ty, salt ^ 0x7f4a7c15) * 3.5,
      angle: S.hash(tx, ty, salt ^ 0x3c6ef372) * Math.PI,
    };
    return null;
  };
  S.pavementDetailAt = (m, tx, ty) => {
    if (!m || S.tile(m, tx, ty) !== T.PAVE) return null;
    const salt = ((m.seed | 0) ^ 0x165667b1) | 0;
    const kind = S.hash(tx, ty, salt);
    if (kind >= 0.1) return null;
    const a = S.hash(tx, ty, salt ^ 0x27d4eb2d), b = S.hash(tx, ty, salt ^ 0x9e3779b9);
    const detail = { kind: kind < 0.04 ? 'paper' : kind < 0.07 ? 'can' : 'flyer', x: 11 + a * 42, y: 11 + b * 42, angle: S.hash(tx, ty, salt ^ 0x85ebca6b) * Math.PI, scale: 0.8 + S.hash(tx, ty, salt ^ 0xc2b2ae35) * 0.45 };
    if (detail.kind === 'can') detail.color = ['#b64d3e', '#397791', '#9b8334'][Math.floor(S.hash(tx, ty, salt ^ 0x165667b1) * 3)];
    if (detail.kind === 'flyer') detail.color = ['#bd4540', '#315e83', '#b18d2a'][Math.floor(S.hash(tx, ty, salt ^ 0xd3a2646c) * 3)];
    return detail;
  };
  S.terrainFactor = (m, x, y) => { const t = S.tileW(m, x, y); return t === T.MARSH ? 0.55 : t === T.FOREST ? 0.76 : t === T.FIELD ? 0.88 : 1; };
  // drowning has a grace band along the shore: you only go under once you are this far out (about a car's width)
  S.SHORE = 24;
  S.deepWater = (m, x, y, g = S.SHORE) => {
    if (S.tileW(m, x, y) !== T.WATER) return false;
    for (const [dx, dy] of [[-g, 0], [g, 0], [0, -g], [0, g], [-g * 0.7, -g * 0.7], [g * 0.7, -g * 0.7], [-g * 0.7, g * 0.7], [g * 0.7, g * 0.7]])
      if (S.tileW(m, x + dx, y + dy) !== T.WATER) return false;
    return true;
  };
  S.solid = (m, x, y) => { const t = S.tileW(m, x, y); return t === T.BUILD || t === T.FENCE; };
  // A compound fence blocks bullets and sight at street level; buildings still respect roof height.
  S.blocksShot = (m, x, y, z = 0) => S.tileW(m, x, y) === T.FENCE || S.heightAt(m, x, y) > z + 10;
  // walls for cars: buildings, compound fences, plus bridge railings
  S.wall = (m, x, y, z = 0) => {
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE), t = S.tile(m, tx, ty), idx = ty * m.w + tx;
    if (t === T.FENCE) return true;
    if (t === T.BUILD) return m.heights[idx] > z + 6; // a low roof is no wall once a jumping car is up level with it
    if (t !== T.WATER) return false;
    if (m.bridgeRail && m.bridgeRail[idx]) return true; // bridge parapets stop cars even when they are airborne
    return !(z > 0) && m.rail !== undefined && m.rail[idx] === 1; // waterfront ramps still let a jumping car clear non-bridge barriers
  };
  // what a car stands on: the roof under its middle once it's up there, otherwise the street
  S.carGround = (m, c) => { const h = S.heightAt(m, c.x, c.y), z = c.z || 0; return h > 0 && h <= z + 6 ? h : 0; };
  S.carAir = (m, c) => (c.vz || 0) > 0 || (c.z || 0) > S.carGround(m, c) + 0.5;
  // roof height under a point (0 off buildings); low roofs can be jumped onto
  S.heightAt = (m, x, y) => {
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    return tx < 0 || ty < 0 || tx >= m.w || ty >= m.h ? 0 : m.heights[ty * m.w + tx];
  };
  S.los = function (m, x0, y0, x1, y1) {
    const dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy), n = Math.ceil(d / 12);
    for (let i = 1; i < n; i++) if (S.solid(m, x0 + (dx * i) / n, y0 + (dy * i) / n)) return false;
    return true;
  };
  // z: height of whatever is colliding; buildings lower than z + 6 can be walked over (you're on their roof)
  S.collideCircle = function (m, o, r, z = 0) {
    for (let it = 0; it < 2; it++) {
      const x0 = Math.floor((o.x - r) / TILE), x1 = Math.floor((o.x + r) / TILE);
      const y0 = Math.floor((o.y - r) / TILE), y1 = Math.floor((o.y + r) / TILE);
      for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
        const tt = S.tile(m, tx, ty), idx = ty * m.w + tx;
        const treeList = tt === T.FOREST && m.treeGrid && m.treeGrid.get(idx);
        const bridgeEdge = !!(m.bridgeRail && m.bridgeRail[idx]);
        const wall = tt === T.FENCE || tt === T.BUILD && m.heights[idx] > z + 6 || tt === T.WATER && (bridgeEdge || !(m.rail && m.rail[idx] && z < 40));
        if (wall) {
          const nx = Math.max(tx * TILE, Math.min(o.x, (tx + 1) * TILE));
          const ny = Math.max(ty * TILE, Math.min(o.y, (ty + 1) * TILE));
          const dx = o.x - nx, dy = o.y - ny, d2 = dx * dx + dy * dy;
          if (d2 < r * r) {
            if (d2 > 1e-6) { const d = Math.sqrt(d2); o.x += (dx / d) * (r - d); o.y += (dy / d) * (r - d); }
            else {
              const cx = tx * TILE + TILE / 2, cy = ty * TILE + TILE / 2;
              if (Math.abs(o.x - cx) > Math.abs(o.y - cy)) o.x = o.x > cx ? (tx + 1) * TILE + r : tx * TILE - r;
              else o.y = o.y > cy ? (ty + 1) * TILE + r : ty * TILE - r;
            }
          }
        }
        if (treeList && z < 20) for (const tr of treeList) {
          const dx = o.x - tr.x, dy = o.y - tr.y, d = Math.hypot(dx, dy), min = r + 5;
          if (d >= min) continue;
          const nx = d > 1e-5 ? dx / d : (o.x >= tr.x ? 1 : -1), ny = d > 1e-5 ? dy / d : 0;
          o.x = tr.x + nx * min; o.y = tr.y + ny * min;
        }
      }
    }
  };

  // ---------------------------------------------------------------- ped physics
  S.PED = { r: 9, run: 140, back: 70, turn: 4.2, jump: 285, grav: 950 }; // snappy jump: clears a car's bonnet in a few hundredths of a second
  S.CHUTE_FALL = 75; S.CHUTE_GLIDE = 110; // parachute: sink speed, and gliding speed with Up held
  S.stepPed = function (m, p, k, dt) {
    let vx = 0, vy = 0;
    if (k & K.ABS) {
      const dx = (k & K.RIGHT ? 1 : 0) - (k & K.LEFT ? 1 : 0), dy = (k & K.DOWN ? 1 : 0) - (k & K.UP ? 1 : 0);
      if (dx || dy) {
        const l = Math.hypot(dx, dy);
        p.a = Math.atan2(dy, dx); vx = (dx / l) * S.PED.run; vy = (dy / l) * S.PED.run; p.mv = 1;
      } else p.mv = 0;
    } else {
      const t = (k & K.RIGHT ? 1 : 0) - (k & K.LEFT ? 1 : 0);
      p.a = S.wrapA(p.a + t * S.PED.turn * dt);
      const sp = k & K.UP ? S.PED.run : k & K.DOWN ? -S.PED.back : 0;
      vx = Math.cos(p.a) * sp; vy = Math.sin(p.a) * sp; p.mv = sp ? 1 : 0;
    }
    // jumping: Space on foot. Like GTA2 a jump is always one hop forward in the direction you face.
    // In the air (and when you land on a car and slide across its roof) the arrows steer the hop.
    if (p.z === undefined) { p.z = 0; p.vz = 0; p.jvx = 0; p.jvy = 0; p.sl = 0; }
    if (p.nj > 0) p.nj -= dt; // just took a hit: no jumping for a moment
    const hb = S.heightAt(m, p.x, p.y);
    const gz = Math.max(p.gz || 0, p.z >= hb - 6 ? hb : 0); // car roof (from the server) or building roof
    let air = p.z > gz + 0.5 || p.vz > 0;
    let slide = !air && gz > 0 && p.sl && Math.hypot(p.jvx, p.jvy) > 25;
    if (!air) {
      if (!slide) { p.sl = 0; p.jvx = vx; p.jvy = vy; }
      // a trampoline: on it at street level, you're thrown way up, hopping forward the way you face
      if (gz === 0 && m.tramps && m.tramps.some((t) => Math.abs(t.x - p.x) < S.TRAMP_R && Math.abs(t.y - p.y) < S.TRAMP_R && Math.hypot(t.x - p.x, t.y - p.y) < S.TRAMP_R)) {
        p.vz = S.TRAMP; air = true; slide = false; p.sl = 0; p.tr = 1;
        p.jvx = Math.cos(p.a) * 70; p.jvy = Math.sin(p.a) * 70; // a gentle hop: you come down on a two-tile roof, not past it
      } else if (k & K.HAND && !(p.nj > 0)) { p.vz = S.PED.jump; air = true; slide = false; p.sl = 0; p.jvx = Math.cos(p.a) * S.PED.run; p.jvy = Math.sin(p.a) * S.PED.run; }
    }
    // under a parachute (bailed out of a helicopter): a slow, steerable float down; Up glides forward
    if (p.ch) {
      if (!air) p.ch = 0;
      else {
        const want = k & K.UP ? S.CHUTE_GLIDE : 22, f2 = 1 - Math.exp(-1.6 * dt);
        p.jvx += (Math.cos(p.a) * want - p.jvx) * f2; p.jvy += (Math.sin(p.a) * want - p.jvy) * f2;
        p.z += p.vz * dt; p.vz = Math.max(-S.CHUTE_FALL, p.vz - S.PED.grav * dt);
        if (p.z <= gz) { p.z = gz; p.vz = 0; p.ch = 0; }
        p.mv = 0;
        p.x += (p.jvx + p.kx) * dt; p.y += (p.jvy + p.ky) * dt;
        const f3 = Math.exp(-6 * dt); p.kx *= f3; p.ky *= f3;
        S.collideCircle(m, p, S.PED.r, p.z);
        return;
      }
    }
    if (air || slide) {
      const sp = Math.hypot(p.jvx, p.jvy);
      if (sp > 1) {
        const cur = Math.atan2(p.jvy, p.jvx), lim = 5 * dt;
        const nd = cur + Math.max(-lim, Math.min(lim, S.angDiff(p.a, cur)));
        const f = slide ? Math.exp(-2.2 * dt) : 1; // roof slides wear off
        p.jvx = Math.cos(nd) * sp * f; p.jvy = Math.sin(nd) * sp * f;
      }
      vx = p.jvx; vy = p.jvy; p.mv = 0;
    }
    if (!air && !slide) { const terrain = S.terrainFactor(m, p.x, p.y); vx *= terrain; vy *= terrain; }
    p.z += p.vz * dt; p.vz -= S.PED.grav * dt;
    if (p.z <= gz) { if (air && gz > 0) p.sl = 1; p.z = gz; if (p.vz < 0) p.vz = 0; }
    vx += p.kx; vy += p.ky;
    const f = Math.exp(-6 * dt); p.kx *= f; p.ky *= f;
    if (Math.abs(p.kx) < 1) p.kx = 0; if (Math.abs(p.ky) < 1) p.ky = 0;
    p.x += vx * dt; p.y += vy * dt;
    S.collideCircle(m, p, S.PED.r, p.z);
  };

  // ---------------------------------------------------------------- car physics
  const CP = [[0.5, 0.5], [0.5, -0.5], [-0.5, 0.5], [-0.5, -0.5], [0, 0.5], [0, -0.5], [0.5, 0], [-0.5, 0], [0.25, 0.5], [0.25, -0.5], [-0.25, 0.5], [-0.25, -0.5]];
  // a boat floats on water, and passes under the bridges; anything else is a wall to it (and so is the edge of the map)
  S.boatWall = (m, x, y) => {
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    if (tx < 0 || ty < 0 || tx >= m.w || ty >= m.h) return true;
    if (m.tiles[ty * m.w + tx] === T.WATER) return false;
    return !(m.bridges || []).some((b) => tx >= b.x && tx < b.x + 2 && ty >= b.y && ty < b.y + 2);
  };
  S.carHits = function (m, c) {
    const C = S.CARS[c.t], ca = Math.cos(c.a), sa = Math.sin(c.a), boat = c.t === S.BOAT, z = c.z || 0;
    for (const [u, v] of CP) {
      const lx = u * C.len, ly = v * C.wid, px = c.x + lx * ca - ly * sa, py = c.y + lx * sa + ly * ca;
      if (boat ? S.boatWall(m, px, py) : S.wall(m, px, py, z)) return true;
      if (!boat && z < 20 && m.treeGrid) {
        const tx = Math.floor(px / TILE), ty = Math.floor(py / TILE);
        for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
          const list = m.treeGrid.get((ty + oy) * m.w + tx + ox);
          if (list && list.some((tr) => Math.hypot(px - tr.x, py - tr.y) < 14)) return true;
        }
      }
    }
    return false;
  };
  // a car jump goes exactly as high as a jump on foot (up onto a one-storey roof), but floats longer (lighter
  // gravity), so at speed it carries a car clean over another car or across the river
  S.CAR_GRAV = 425;
  S.CAR_JUMP = Math.sqrt(2 * S.CAR_GRAV * (S.PED.jump * S.PED.jump) / (2 * S.PED.grav));
  // helicopters: modes 0 parked, 1 flying, 2 landing, 3 crashing (towards c.crashTo), 4 crashed
  S.HELI_ALT = 250; // cruising height: above every roof
  S.stepHeli = function (m, c, k, dt) {
    const C = S.CARS[c.t], ground = S.heightAt(m, c.x, c.y);
    let mode = c.hm || 0;
    if (mode === 1 && c.fuel <= 0) { c.hm = 2; c.exitOnLand = false; mode = 2; } // out of fuel: autorotate down and land
    if (mode === 0 || mode === 4) { c.vx = 0; c.vy = 0; c.vz = 0; return 0; }
    let ca = Math.cos(c.a), sa = Math.sin(c.a), vf = c.vx * ca + c.vy * sa, vr = -c.vx * sa + c.vy * ca;
    if (mode === 1) {
      const free = c.z > ground + 18; // clear of the roof before it moves off
      const st = (k & K.RIGHT ? 1 : 0) - (k & K.LEFT ? 1 : 0);
      c.a = S.wrapA(c.a + st * C.turn * dt);
      ca = Math.cos(c.a); sa = Math.sin(c.a); vf = c.vx * ca + c.vy * sa; vr = -c.vx * sa + c.vy * ca;
      if (free && k & K.UP) vf = Math.min(C.max, vf + C.acc * dt);
      else if (free && k & K.DOWN) vf = Math.max(-C.rev, vf - C.acc * dt);
      else vf -= vf * Math.min(1, 0.9 * dt);
      vr -= vr * Math.min(1, C.grip * dt);
      c.z += Math.max(-90 * dt, Math.min(110 * dt, S.HELI_ALT - c.z));
    } else if (mode === 2) {
      vf -= vf * Math.min(1, 2.5 * dt); vr -= vr * Math.min(1, 3 * dt);
      c.z = Math.max(ground, c.z - 85 * dt);
      if (c.z <= ground + 0.01) { c.z = ground; c.hm = 0; vf = 0; vr = 0; }
    } else if (mode === 3) {
      // going down in a spin, aiming for a spot of open street
      c.a = S.wrapA(c.a + 5.5 * dt);
      let near = true;
      if (c.crashTo) {
        const dx = c.crashTo[0] - c.x, dy = c.crashTo[1] - c.y, d = Math.hypot(dx, dy), sp = Math.min(240, d * 2.5);
        near = d < 26;
        c.vx = d > 1 ? (dx / d) * sp : 0; c.vy = d > 1 ? (dy / d) * sp : 0;
      } else { c.vx *= Math.exp(-2 * dt); c.vy *= Math.exp(-2 * dt); }
      c.z = Math.max(near ? 0 : ground + 14, c.z - 120 * dt);
      if (near && c.z <= 0.01) { c.z = 0; c.hm = 4; }
      c.x += c.vx * dt; c.y += c.vy * dt;
      return 0;
    }
    c.vx = vf * ca - vr * sa; c.vy = vf * sa + vr * ca;
    c.x = Math.max(TILE, Math.min(m.w * TILE - TILE, c.x + c.vx * dt));
    c.y = Math.max(TILE, Math.min(m.h * TILE - TILE, c.y + c.vy * dt));
    return 0;
  };
  S.canDriveAssist = function (c) {
    const kind = c && S.CARS[c.t] && S.CARS[c.t].kind;
    return !!kind && !['heli', 'tank', 'boat', 'firetruck', 'towtruck', 'repairvan'].includes(kind);
  };
  // A gentle lane-keeping helper for player cars. It only acts on straight, two-lane streets and yields at junctions.
  // The signed result is a steering-wheel correction, not a turn-rate shortcut, so prediction and server replay match.
  S.driveAssist = function (m, c, vf) {
    if (!m || !S.canDriveAssist(c) || S.carAir(m, c) || S.tileW(m, c.x, c.y) !== T.ROAD) return 0;
    const tx = Math.floor(c.x / TILE), ty = Math.floor(c.y / TILE), cols = m.roadCols, rows = m.roadRows;
    const pairStart = (set, n) => set && set.has(n) && set.has(n - 1) ? n - 1 : set && set.has(n) && set.has(n + 1) ? n : null;
    const col = pairStart(cols, tx), row = pairStart(rows, ty);
    if (col !== null && row !== null) return 0; // don't fight a driver's choice at an intersection
    if (col === null && row === null) return 0;
    const heading = Math.abs(vf || 0) > 20 ? c.a + (vf < 0 ? Math.PI : 0) : c.a;
    const forward = col !== null ? Math.sin(heading) : Math.cos(heading);
    if (Math.abs(forward) < 0.25) return 0; // don't yank a car sideways if it is crossing the street
    const positive = forward >= 0;
    const reverse = vf < -20 ? -1 : 1;
    let targetA, targetX = c.x, targetY = c.y;
    if (col !== null) {
      targetA = positive ? Math.PI / 2 : -Math.PI / 2;
      targetX = (col + (positive ? 0.5 : 1.5)) * TILE + (positive ? -S.KERB : S.KERB);
    } else {
      targetA = positive ? 0 : Math.PI;
      targetY = (row + (positive ? 1.5 : 0.5)) * TILE + (positive ? S.KERB : -S.KERB);
    }
    const rightX = -Math.sin(c.a), rightY = Math.cos(c.a);
    const lateral = (targetX - c.x) * rightX + (targetY - c.y) * rightY;
    const align = S.angDiff(targetA + (reverse < 0 ? Math.PI : 0), c.a);
    return Math.max(-0.72, Math.min(0.72, reverse * (align * 0.9 + lateral / 105)));
  };
  S.stepCar = function (m, c, k, dt) {
    if (!Number.isFinite(c.fuel)) c.fuel = S.CAR_FUEL_MAX;
    else c.fuel = Math.max(0, Math.min(S.CAR_FUEL_MAX, c.fuel));
    const fuelStats = S.CARS[c.t], heliEngine = c.t !== S.HELI || c.hm === 1 || c.hm === 2;
    if (c.drv && !c.dead && fuelStats && heliEngine && c.fuel > 0 && dt > 0) {
      const speed = Math.hypot(c.vx || 0, c.vy || 0), speedRatio = Math.max(0, Math.min(1, speed / Math.max(1, fuelStats.max)));
      const throttle = c.t === S.HELI && c.hm !== 1 ? 0 : k & K.UP ? 1 : k & K.DOWN ? (speed < 16 ? 0.7 : 0.2) : 0;
      let rate = 0.012 + speedRatio * 0.022 + throttle * (0.045 + speedRatio * 0.035);
      if (c.t === S.HELI) rate += c.hm === 1 ? 0.025 : 0.01;
      if (c.t === S.TANK) rate *= 1.4;
      else if (c.t === S.BOAT || c.t === S.FIRE || c.t === S.TOW || c.t === S.REPAIR) rate *= 1.15;
      c.fuel = Math.max(0, c.fuel - rate * dt);
    }
    if (c.t === S.HELI) return S.stepHeli(m, c, k, dt);
    // tank, boat, and fire truck: holding Tab, Left and Right turn the turret instead of steering
    if ((k & K.TUR) && (c.t === S.TANK || c.t === S.BOAT || c.t === S.FIRE)) k &= ~(K.LEFT | K.RIGHT);
    const C = S.carDriveStats(c), terrain = S.terrainFactor(m, c.x, c.y), maxSpeed = C.max * terrain, accel = C.acc * terrain, brake = C.brake * terrain;
    // in the air (car jump): no grip and no steering, gravity like a person's jump
    if (S.carAir(m, c)) {
      c.steer = (Number.isFinite(c.steer) ? c.steer : 0) * Math.exp(-12 * dt);
      c.vz -= S.CAR_GRAV * dt; c.z += c.vz * dt;
      const g = S.carGround(m, c);
      if (c.z <= g) { c.z = g; c.vz = 0; } // landed: on the street, or on a low roof
      c.a = S.wrapA(c.a + (c.spin || 0) * dt);
      let impact = 0;
      c.x += c.vx * dt;
      if (S.carHits(m, c)) { c.x -= c.vx * dt; impact = Math.abs(c.vx); c.vx *= -0.3; }
      c.y += c.vy * dt;
      if (S.carHits(m, c)) { c.y -= c.vy * dt; impact = Math.max(impact, Math.abs(c.vy)); c.vy *= -0.3; }
      return impact;
    }
    const drive = !c.dead && c.drv, engine = drive && c.fuel > 0;
    const assist = drive && !!(k & K.ASSIST) && S.canDriveAssist(c);
    const stuck = S.carHits(m, c);
    let ca = Math.cos(c.a), sa = Math.sin(c.a);
    let vf = c.vx * ca + c.vy * sa;
    if (assist && !stuck && Math.abs(vf) > 100) {
      const travel = c.a + (vf < 0 ? Math.PI : 0), look = C.len / 2 + Math.max(48, Math.min(200, Math.abs(vf) * 0.38));
      const probe = { ...c, x: c.x + Math.cos(travel) * look, y: c.y + Math.sin(travel) * look };
      if (S.carHits(m, probe)) k = (k & ~K.UP) | K.DOWN; // brake before a building, tree, or dead end
    }
    const driverSteer = drive ? (k & K.RIGHT ? 1 : 0) - (k & K.LEFT ? 1 : 0) : 0;
    const assistSteer = assist ? S.driveAssist(m, c, vf) : 0;
    const st = Math.max(-1, Math.min(1, driverSteer + assistSteer * (driverSteer ? 0.28 : 1)));
    const hb = drive && k & K.HAND;
    // Smooth digital steering into a short, predictable wheel ramp. Handbrake turns react faster; at speed
    // the yaw rate eases down slightly so lane changes do not snap the car sideways.
    const oldSteer = Number.isFinite(c.steer) ? Math.max(-1, Math.min(1, c.steer)) : 0;
    c.steer = oldSteer + (st - oldSteer) * (1 - Math.exp(-(hb ? 18 : 12) * dt));
    const sf = Math.max(-1, Math.min(1, vf / 160));
    const speedTurn = 1 - 0.22 * Math.max(0, Math.min(1, Math.abs(vf) / Math.max(1, maxSpeed)));
    const oa = c.a;
    c.a = S.wrapA(c.a + (c.steer * C.turn * terrain * speedTurn * (hb ? 1.4 : 1) * sf + (c.spin || 0)) * dt);
    if (c.spin) { c.spin *= Math.exp(-3 * dt); if (Math.abs(c.spin) < 0.05) c.spin = 0; }
    if (!stuck && S.carHits(m, c)) c.a = oa;
    ca = Math.cos(c.a); sa = Math.sin(c.a);
    vf = c.vx * ca + c.vy * sa;
    let vr = -c.vx * sa + c.vy * ca;
    if (engine && k & K.UP) {
      if (vf < -6) vf = Math.min(0, vf + brake * dt);
      else {
        vf = Math.max(0, vf);
        if (vf < maxSpeed) vf = Math.min(maxSpeed, vf + accel * dt * Math.max(0.3, 1 - vf / maxSpeed));
      }
    } else if (drive && k & K.DOWN) {
      if (vf > 6) vf = Math.max(0, vf - brake * dt);
      else if (engine) vf = Math.max(-C.rev * terrain, Math.min(0, vf) - accel * 0.8 * dt);
      else vf -= vf * Math.min(1, (c.dead ? 2.5 : 0.6) * dt);
    } else {
      vf -= vf * Math.min(1, (c.dead ? 2.5 : 0.6) * dt);
      if (Math.abs(vf) < 4) vf = 0;
    }
    if (hb) vf -= vf * Math.min(1, 1.1 * dt);
    const grip = (c.oil > 0 ? 0.35 : hb ? 1.5 : c.dead ? 5 : C.grip) * terrain;
    vr -= vr * Math.min(1, grip * dt);
    if (c.oil > 0) c.oil = Math.max(0, c.oil - dt);
    c.vx = vf * ca - vr * sa; c.vy = vf * sa + vr * ca;
    let impact = 0;
    c.x += c.vx * dt;
    if (!stuck && S.carHits(m, c)) { c.x -= c.vx * dt; impact = Math.max(impact, Math.abs(c.vx)); c.vx *= -0.3; c.vy *= 0.85; }
    c.y += c.vy * dt;
    if (!stuck && S.carHits(m, c)) { c.y -= c.vy * dt; impact = Math.max(impact, Math.abs(c.vy)); c.vy *= -0.3; c.vx *= 0.85; }
    if (m.rampAt && m.rampAt.size) {
      // the car's nose reaching the top of the ramp launches it
      const L = S.CARS[c.t].len / 2, fx = c.x + Math.cos(c.a) * L, fy = c.y + Math.sin(c.a) * L;
      const tx = Math.floor(fx / TILE), ty = Math.floor(fy / TILE), d = m.rampAt.get(ty * m.w + tx);
      if (d !== undefined) {
        const [ux, uy] = S.DIR4[d], v = c.vx * ux + c.vy * uy;
        const along = ((fx - (tx + 0.5) * TILE) * ux + (fy - (ty + 0.5) * TILE) * uy) / TILE + 0.5; // 0..1 up the ramp
        if (v > 150 && along > 0.72 && !c.ai) { c.vz = Math.min(330, v * 0.75); c.z = (c.z || 0) + 0.01; } // traffic just stops at the barrier
      }
    }
    return impact;
  };
  S.DIR4 = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  // cars as oriented boxes: exact overlap test (separating axes) with the push-out direction from a to b
  S.carBox = (c) => { const C = S.CARS[c.t]; return { x: c.x, y: c.y, ca: Math.cos(c.a), sa: Math.sin(c.a), hl: C.len / 2, hw: C.wid / 2 }; };
  S.boxOverlap = function (A, B) {
    const dx = B.x - A.x, dy = B.y - A.y;
    let best = 1e9, nx = 0, ny = 0;
    const axes = [[A.ca, A.sa], [-A.sa, A.ca], [B.ca, B.sa], [-B.sa, B.ca]];
    for (const [ux, uy] of axes) {
      const rA = A.hl * Math.abs(A.ca * ux + A.sa * uy) + A.hw * Math.abs(-A.sa * ux + A.ca * uy);
      const rB = B.hl * Math.abs(B.ca * ux + B.sa * uy) + B.hw * Math.abs(-B.sa * ux + B.ca * uy);
      const d = dx * ux + dy * uy, o = rA + rB - Math.abs(d);
      if (o <= 0) return null;
      if (o < best) { best = o; const sg = d < 0 ? -1 : 1; nx = ux * sg; ny = uy * sg; }
    }
    return { nx, ny, depth: best };
  };
  S.carCircles = function (c) {
    const C = S.CARS[c.t], n = Math.max(2, Math.ceil(C.len / C.wid)), r = C.wid / 2 + 1;
    const sp = (C.len - 2 * r) / (n - 1), ca = Math.cos(c.a), sa = Math.sin(c.a), out = [];
    for (let i = 0; i < n; i++) { const l = -C.len / 2 + r + i * sp; out.push([c.x + ca * l, c.y + sa * l, r]); }
    return out;
  };
  return S;
});
