'use strict';

const fs = require('node:fs');
const path = require('node:path');

const FORMAT = 1;
const CHUNK_TILES = 32;
const MAX_WALL_DAMAGE = 28;
const MAX_CHUNK_INDEX = 4095;
const MAX_FILE_BYTES = 1024 * 1024;

function finiteInt(value, min, max) {
  return Number.isInteger(value) && value >= min && value <= max;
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
  return { format: FORMAT, version, seed: raw.seed, size: raw.size, islands: raw.islands, wallDamage };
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
  return {
    format: FORMAT,
    version,
    seed: game.seed,
    size: game.map.size,
    islands: game.map.islands,
    chunkTiles: CHUNK_TILES,
    chunks: [...chunks.values()],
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

module.exports = { FORMAT, CHUNK_TILES, MAX_WALL_DAMAGE, load, snapshot, save };
