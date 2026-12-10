'use strict';

const fs = require('node:fs');
const path = require('node:path');

const FORMAT = 1;
const CHUNK_TILES = 32;
const MAX_WALL_DAMAGE = 28;
const MAX_CHUNK_INDEX = 4095;
const MAX_VEHICLES = 3000;
const MAX_PROFILES = 5000;
const MAX_FILE_BYTES = 8 * 1024 * 1024;
const PLAYER_KEY = /^[a-f0-9]{32}$/;

function finiteInt(value, min, max) {
  return Number.isInteger(value) && value >= min && value <= max;
}

function boundedInt(value, min, max, fallback = min) {
  return Number.isSafeInteger(value) && value >= min && value <= max ? value : fallback;
}

function boundedNumber(value, min, max, fallback = min) {
  return Number.isFinite(value) && value >= min && value <= max ? value : fallback;
}

function cleanProfile(id, raw) {
  if (typeof id !== 'string' || !PLAYER_KEY.test(id) || !raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const inv = Array.isArray(raw.inv) ? raw.inv : [];
  const profile = {
    cash: boundedInt(raw.cash, 0, 999999, 1800),
    frags: boundedInt(raw.frags, 0, 0x7fffffff),
    deaths: boundedInt(raw.deaths, 0, 0x7fffffff),
    score: boundedInt(raw.score, 0, 0x7fffffff),
    home: boundedInt(raw.home, -1, 100000, -1),
    w: boundedInt(raw.w, 0, 9),
    inv: Array.from({ length: 9 }, (_, i) => boundedInt(inv[i], 0, 999)),
  };
  if (raw.position && typeof raw.position === 'object' && !Array.isArray(raw.position)) {
    const { x, y, a } = raw.position;
    if (Number.isFinite(x) && x >= 0 && x <= 1e7 && Number.isFinite(y) && y >= 0 && y <= 1e7
      && Number.isFinite(a) && Math.abs(a) <= 1000) profile.position = { x, y, a };
  }
  if (raw.jail && typeof raw.jail === 'object' && !Array.isArray(raw.jail)) {
    const remaining = boundedNumber(raw.jail.remaining, 0, 3600, 0);
    if (remaining > 0) profile.jail = { remaining, bail: boundedInt(raw.jail.bail, 0, 999999) };
  }
  return { id, ...profile };
}

function cleanVehicle(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)
    || !finiteInt(raw.id, 1, 0x7fffffff) || !finiteInt(raw.t, 0, 64)
    || !finiteInt(raw.col, 0, 64) || !Number.isFinite(raw.x) || !Number.isFinite(raw.y)
    || Math.abs(raw.x) > 1e7 || Math.abs(raw.y) > 1e7 || !Number.isFinite(raw.a) || Math.abs(raw.a) > 1e6) return null;
  const out = {
    id: raw.id, t: raw.t, col: raw.col, x: raw.x, y: raw.y, a: raw.a,
    vx: boundedNumber(raw.vx, -1e5, 1e5, 0), vy: boundedNumber(raw.vy, -1e5, 1e5, 0),
    z: boundedNumber(raw.z, -1e5, 1e5, 0), vz: boundedNumber(raw.vz, -1e5, 1e5, 0),
    hp: boundedNumber(raw.hp, -1e6, 1e6, 100), fuel: boundedNumber(raw.fuel, 0, 1e6, 200),
    up: boundedInt(raw.up, 0, 255), cwk: boundedInt(raw.cwk, 0, 4),
    cws: Array.from({ length: 4 }, (_, i) => boundedInt(Array.isArray(raw.cws) ? raw.cws[i] : 0, 0, 1e6)),
    dmgParts: Array.from({ length: 12 }, (_, i) => boundedInt(Array.isArray(raw.dmgParts) ? raw.dmgParts[i] : 0, 0, 10)),
    dead: !!raw.dead, flat: !!raw.flat, burn: boundedNumber(raw.burn, 0, 60), burnT: boundedNumber(raw.burnT, 0, 120),
    removeIn: boundedNumber(raw.removeIn, 0, 600), oil: boundedNumber(raw.oil, 0, 1e6),
    hm: boundedInt(raw.hm, 0, 4), pad: boundedInt(raw.pad, 0, 100), homeI: boundedInt(raw.homeI, 0, 100),
    tur: boundedNumber(raw.tur, -1000, 1000, 0), steer: boundedNumber(raw.steer, -1, 1, 0),
    stolen: !!raw.stolen, theftCount: boundedInt(raw.theftCount, 0, 0x7fffffff),
    cop: !!raw.cop, siren: !!raw.siren, wasTraffic: !!raw.wasTraffic,
  };
  if (typeof raw.owner === 'string' && /^[a-zA-Z0-9:_-]{1,128}$/.test(raw.owner)) out.owner = raw.owner;
  if (typeof raw.home === 'string' && /^[a-zA-Z]{1,24}$/.test(raw.home)) out.home = raw.home;
  return out;
}

function cleanStory(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const phases = ['intro', 'briefing', 'free-roam'], statuses = ['available', 'active', 'complete'];
  const mission = boundedInt(raw.mission, 1, 3, 1);
  return {
    run: boundedInt(raw.run, 0, 0xffffffff, 0), mission,
    phase: phases.includes(raw.phase) ? raw.phase : 'intro',
    status: statuses.includes(raw.status) ? raw.status : 'available',
    revision: boundedInt(raw.revision, 0, 0x7fffffff),
    // Game time restarts at zero on a process restart, so phase timers start from the saved phase again.
    phaseAt: 0,
  };
}

function load(filePath, version) {
  let raw;
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile() || stat.size > MAX_FILE_BYTES) return null;
    raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
  if (!raw || raw.format !== FORMAT || raw.version !== version || !finiteInt(raw.seed, 1, 0x7fffffff)
    || !finiteInt(raw.size, 0, 2) || !finiteInt(raw.islands, 0, 2) || raw.chunkTiles !== CHUNK_TILES
    || !Array.isArray(raw.chunks) || raw.chunks.length > MAX_WALL_DAMAGE) return null;

  const wallDamage = [], seenIds = new Set(), seenChunks = new Set();
  for (const chunk of raw.chunks) {
    if (!chunk || !finiteInt(chunk.cx, 0, MAX_CHUNK_INDEX) || !finiteInt(chunk.cy, 0, MAX_CHUNK_INDEX)
      || !Array.isArray(chunk.walls) || chunk.walls.length > MAX_WALL_DAMAGE) continue;
    const chunkKey = `${chunk.cx},${chunk.cy}`;
    if (seenChunks.has(chunkKey)) continue;
    seenChunks.add(chunkKey);
    for (const mark of chunk.walls) {
      if (!Array.isArray(mark) || mark.length !== 7) continue;
      const [id, bId, face, u, floor, stage, damage] = mark;
      if (!finiteInt(id, 1, 0x7fffffff) || seenIds.has(id) || !finiteInt(bId, 0, 100000) || !finiteInt(face, 0, 3)
        || !Number.isFinite(u) || u < 0 || u > 1 || !finiteInt(floor, 0, 16)
        || !finiteInt(stage, 1, 3) || !Number.isFinite(damage) || damage < 0 || damage > 100) continue;
      seenIds.add(id);
      wallDamage.push({ id, bId, face, u, floor, stage, damage });
      if (wallDamage.length >= MAX_WALL_DAMAGE) break;
    }
    if (wallDamage.length >= MAX_WALL_DAMAGE) break;
  }

  const vehicles = raw.vehicles === undefined ? null : [];
  if (Array.isArray(raw.vehicles)) {
    const seenVehicleIds = new Set();
    for (const value of raw.vehicles.slice(-MAX_VEHICLES)) {
      const vehicle = cleanVehicle(value);
      if (!vehicle || seenVehicleIds.has(vehicle.id)) continue;
      seenVehicleIds.add(vehicle.id);
      vehicles.push(vehicle);
    }
  }
  const profiles = [], seenProfiles = new Set();
  if (Array.isArray(raw.profiles)) for (const value of raw.profiles.slice(-MAX_PROFILES)) {
    const profile = cleanProfile(value && value.id, value);
    if (!profile || seenProfiles.has(profile.id)) continue;
    seenProfiles.add(profile.id);
    profiles.push(profile);
  }

  return {
    format: FORMAT, version, seed: raw.seed, size: raw.size, islands: raw.islands,
    wallDamage, vehicles, profiles, story: cleanStory(raw.story),
  };
}

function snapshot(game, version) {
  const chunks = new Map();
  for (const mark of game.wallDamage.values()) {
    const building = game.map.buildings[mark.bId];
    if (!building || !finiteInt(mark.id, 1, 0x7fffffff) || !finiteInt(mark.bId, 0, 100000)
      || !finiteInt(mark.face, 0, 3) || !Number.isFinite(mark.u) || mark.u < 0 || mark.u > 1
      || !finiteInt(mark.floor, 0, 16) || !finiteInt(mark.stage, 1, 3)) continue;
    const cx = Math.floor(building.x / CHUNK_TILES), cy = Math.floor(building.y / CHUNK_TILES);
    if (!finiteInt(cx, 0, MAX_CHUNK_INDEX) || !finiteInt(cy, 0, MAX_CHUNK_INDEX)) continue;
    const key = `${cx},${cy}`;
    let chunk = chunks.get(key);
    if (!chunk) chunks.set(key, chunk = { cx, cy, walls: [] });
    chunk.walls.push([mark.id, mark.bId, mark.face, mark.u, mark.floor, mark.stage, Math.max(0, Math.min(100, Number(mark.damage) || 0))]);
  }

  const vehicles = [];
  const seenVehicleIds = new Set();
  for (const car of game.cars.values()) {
    // Civilian traffic and service vehicles have transient AI targets. Parked cars (including cars a player
    // left while driving) and purchased vehicles have no AI and retain their exact world position here.
    if (car.ai || car.fireAI || car.copAI || car.repairAI) continue;
    const vehicle = cleanVehicle({
      ...car,
      driver: 0,
      removeIn: car.dead ? Math.max(0, (car.removeAt || 0) - (game.time || 0)) : 0,
      owner: typeof car.owner === 'string' ? car.owner : undefined,
    });
    if (!vehicle || seenVehicleIds.has(vehicle.id)) continue;
    seenVehicleIds.add(vehicle.id);
    vehicles.push(vehicle);
    if (vehicles.length >= MAX_VEHICLES) break;
  }

  const profileMap = new Map();
  if (game.profiles instanceof Map) for (const [id, profile] of game.profiles) profileMap.set(id, profile);
  if (game.players && typeof game.profileSnapshot === 'function') {
    for (const player of game.players.values()) {
      if (!player.bot && player.identity) profileMap.set(player.identity, game.profileSnapshot(player));
    }
  }
  const profiles = [];
  for (const [id, profile] of profileMap) {
    const clean = cleanProfile(id, profile);
    if (clean) profiles.push(clean);
  }

  const story = game.story ? cleanStory({ ...game.story, phaseAt: 0 }) : null;
  return {
    format: FORMAT,
    version,
    seed: game.seed,
    size: game.map.size,
    islands: game.map.islands,
    chunkTiles: CHUNK_TILES,
    chunks: [...chunks.values()],
    vehicles,
    profiles: profiles.slice(-MAX_PROFILES),
    story,
  };
}

function save(filePath, game, version) {
  const data = snapshot(game, version);
  const directory = path.dirname(filePath);
  const tempPath = `${filePath}.tmp-${process.pid}`;
  fs.mkdirSync(directory, { recursive: true });
  try {
    fs.writeFileSync(tempPath, JSON.stringify(data), { mode: 0o600 });
    fs.renameSync(tempPath, filePath);
  } finally {
    try { fs.unlinkSync(tempPath); } catch {}
  }
  return data;
}

module.exports = {
  FORMAT, CHUNK_TILES, MAX_WALL_DAMAGE, MAX_VEHICLES, MAX_PROFILES, load, snapshot, save,
};
