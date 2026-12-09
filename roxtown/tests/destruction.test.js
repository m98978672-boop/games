'use strict';

const assert = require('node:assert/strict');
const S = require('../shared/game.js');

assert.equal(S.TOW, 13, 'the tow truck should be a distinct service vehicle');
assert.equal(S.REPAIR, 14, 'the repair minivan should be a distinct service vehicle');
assert.equal(S.CARS[S.TOW].kind, 'towtruck');
assert.equal(S.CARS[S.REPAIR].kind, 'repairvan');

const snapshots = [];
const game = S.createGame({ seed: 456, mapSize: 0, bots: 0, peds: 0, traffic: 0, police: false, onSnap: (s) => snapshots.push(s) });
const target = [...game.cars.values()].find((c) => c.t < S.HELI && !c.dead);
assert.ok(target, 'the test city should contain a regular vehicle');
const carSpec = S.CARS[target.t], front = { x: target.x + Math.cos(target.a) * carSpec.len * 0.42, y: target.y + Math.sin(target.a) * carSpec.len * 0.42 };
game._damageCar(target.id, 3, 0, { ...front, kind: 'shot', strength: 3 });
assert.equal(target.dmgParts[0] & 3, 1, 'a front impact should persist on the front damage zone');
assert.ok(target.dmgParts.every((part) => part < 36), 'damage variants should fit the room snapshot’s existing one-character base-36 packing');
game.step(); game.step();
const hitSnap = snapshots.at(-1), hitRow = hitSnap.C.find((r) => r[0] === target.id);
assert.deepEqual(hitRow[14], target.dmgParts, 'full snapshots should synchronize persistent per-part damage');
assert.ok(hitSnap.ev.some((e) => e[0] === 'ci' && e[1] === target.id && e[5] === 0 && e[6] === 1), 'part impacts should emit a client-renderable damage event');

game._damageCar(target.id, target.hp * 4, 0);
assert.equal(target.dead, true, 'a severe hit should leave a recoverable wreck');
let tow = [...game.cars.values()].find((c) => c.t === S.TOW && c.repairAI);
assert.ok(tow, 'a tow truck should be dispatched to a wreck');
assert.equal(tow.repairAI.kind, 'tow');
assert.equal(tow.repairAI.target, target.id);

// Put the crew alongside the wreck and complete its repair action deterministically.
tow.x = target.x - 70; tow.y = target.y; tow.vx = tow.vy = 0;
tow.repairAI.state = 'work'; tow.repairAI.workT = 3.39;
game.step();
assert.equal(target.dead, false, 'the tow crew should recover an exploded vehicle');
assert.ok(target.hp >= S.carStats(target).hp * 0.85, 'the recovered vehicle should be roadworthy again');
assert.ok(target.dmgParts.every((part) => part === 0), 'repairs should clear the persistent per-zone damage state');

const building = game.map.buildings[0];
const mark = game._damageBuilding(building.id, 0, 0.5, 0, 100);
assert.ok(mark, 'a wall impact should create a persistent damage record');
assert.equal(mark.stage, 3, 'a heavy blast should leave a visibly breached wall panel');
let van = [...game.cars.values()].find((c) => c.t === S.REPAIR && c.repairAI);
assert.ok(van, 'a repair van should be dispatched to damaged masonry');
assert.equal(van.repairAI.kind, 'wall');
assert.equal(van.repairAI.target, mark.id);

// Online-room hosts receive the authoritative wall table as well as transient hit events.
game.step(); game.step();
assert.ok(snapshots.some((s) => s.wd && s.wd.some((r) => r[0] === mark.id)), 'host snapshots should include wall state for room synchronization');
assert.ok(snapshots.some((s) => s.ev.some((e) => e[0] === 'wd' && e[1] === mark.id)), 'wall hits should emit a room-forwardable debris event');

// Confirm the wall job is authoritative and eventually clears the visual damage state.
van.x = van.repairAI.gx; van.y = van.repairAI.gy; van.vx = van.vy = 0;
van.repairAI.state = 'work'; van.repairAI.workT = 3.19;
game.step();
assert.equal(game.wallDamage.has(mark.id), false, 'the repair crew should remove the repaired wall mark');

for (let i = 0; i < 2; i++) game.step();
assert.ok(snapshots.some((s) => s.wd && s.wd.some((r) => r[0] === mark.id) || s.ev.some((e) => e[0] === 'wd' && e[1] === mark.id)), 'snapshots should carry wall repair state or its damage event');
assert.ok(snapshots.some((s) => s.ev.some((e) => e[0] === 'cd' && e[1] === target.id && e[7] === target.t && e[8] === target.col)), 'vehicle damage events should include the damaged vehicle type and color');
assert.ok(snapshots.some((s) => s.ev.some((e) => e[0] === 'wr' && e[1] === mark.id && e[6] != null && e[7] != null)), 'wall repair events should include precise world coordinates for the repair flash');

console.log('RoxTown destruction/repair test passed (wreck recovery, wall damage, and service dispatch).');
