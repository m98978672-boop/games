// Compact, validated wall-state handoff codec shared by Node tests and browser artifact rooms.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WorldTransfer = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MAX_WALL_DAMAGE = 28;

  function encodeFields(values) {
    return values.map((value) => Math.round(value).toString(36)).join('.');
  }

  function encodeWallDamage(rows) {
    if (!Array.isArray(rows)) return [];
    return rows.slice(-MAX_WALL_DAMAGE).flatMap((row) => {
      const mark = Array.isArray(row)
        ? { id: row[0], bId: row[1], face: row[2], u: row[3], floor: row[4], stage: row[5], damage: row[6] || 0 }
        : row;
      if (!mark || !Number.isInteger(mark.id) || mark.id < 1 || !Number.isInteger(mark.bId) || mark.bId < 0
        || !Number.isInteger(mark.face) || mark.face < 0 || mark.face > 3 || !Number.isFinite(mark.u) || mark.u < 0 || mark.u > 1
        || !Number.isInteger(mark.floor) || mark.floor < 0 || mark.floor > 16 || !Number.isInteger(mark.stage) || mark.stage < 1 || mark.stage > 3
        || !Number.isFinite(mark.damage == null ? 0 : mark.damage) || (mark.damage || 0) < 0 || (mark.damage || 0) > 100) return [];
      return [encodeFields([mark.id, mark.bId, mark.face, mark.u * 1000, mark.floor, mark.stage, mark.damage || 0])];
    });
  }

  function decodeWallDamage(rows) {
    if (!Array.isArray(rows)) return [];
    const output = [], seen = new Set();
    for (const encoded of rows.slice(-MAX_WALL_DAMAGE)) {
      if (typeof encoded !== 'string' || encoded.length > 96) continue;
      const fields = encoded.split('.');
      if (fields.length !== 6 && fields.length !== 7) continue; // accept six-field snapshots from older hosts
      if (!fields.every((field) => /^[0-9a-z]+$/i.test(field))) continue;
      const values = fields.map((field) => Number.parseInt(field, 36));
      if (!values.every(Number.isSafeInteger)) continue;
      const [id, bId, face, u, floor, stage, damage = 0] = values;
      if (id < 1 || bId < 0 || face < 0 || face > 3 || u < 0 || u > 1000 || floor < 0 || floor > 16
        || stage < 1 || stage > 3 || damage < 0 || damage > 100 || seen.has(id)) continue;
      seen.add(id);
      output.push({ id, bId, face, u: u / 1000, floor, stage, damage });
    }
    return output;
  }

  return { MAX_WALL_DAMAGE, encodeWallDamage, decodeWallDamage };
});
