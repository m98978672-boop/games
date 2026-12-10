'use strict';

const assert = require('node:assert/strict');
const S = require('../shared/game.js');

const map = S.genMap(20261207, { size: 0, islands: 0 });
const spot = map.carSpots[0];
const car = {
  t: 0, x: spot.x, y: spot.y, a: spot.a,
  vx: 120 * Math.cos(spot.a), vy: 120 * Math.sin(spot.a),
  z: 0, vz: 0, fuel: S.CAR_FUEL_MAX, drv: true, dead: false, steer: 0,
};
const angle0 = car.a;
S.stepCar(map, car, S.K.RIGHT, S.DT);
assert.ok(car.steer > 0 && car.steer < 1, 'digital steering should ramp in instead of snapping to full lock');
assert.ok(Math.abs(S.angDiff(car.a, angle0)) < 0.02, 'the first steering tick should produce a restrained turn');
const firstLock = car.steer;
for (let i = 0; i < 12; i++) S.stepCar(map, car, S.K.RIGHT, S.DT);
assert.ok(car.steer > firstLock && car.steer <= 1, 'holding a direction should smoothly increase steering to full lock');
const releasedLock = car.steer;
S.stepCar(map, car, 0, S.DT);
assert.ok(car.steer >= 0 && car.steer < releasedLock, 'letting go should smoothly return the steering to centre');

const airborne = { ...car, z: 40, vz: 0, steer: 0.75 };
S.stepCar(map, airborne, S.K.RIGHT, S.DT);
assert.ok(airborne.steer < 0.75, 'steering input should decay while airborne instead of rotating the car in mid-air');

assert.deepEqual(S.CARS.slice(15).map(({ name, kind }) => [name, kind]), [
  ['RALLY', 'rally'], ['GT COUPE', 'hyper'], ['ROADSTER', 'classic'], ['OFF-ROADER', 'offroad'],
], 'the new civilian models should stay appended in the same order as their dedicated sprites');
assert.deepEqual(S.STORE_CATALOG.dealer.filter((item) => item.car >= 15).map((item) => item.car), [15, 16, 17, 18],
  'all four appended models should remain purchasable from the dealer');
const savedRandom = Math.random;
const rolls = [0.85, 0.5, 0.9, 0.89, 0.5, 0.9, 0.93, 0.5, 0.9, 0.97, 0.5, 0.9];
let rollIndex = 0, spawnedCars;
Math.random = () => rolls[rollIndex++ % rolls.length];
try { spawnedCars = S.createGame({ seed: 17, mapSize: 0, islands: 0, bots: 0, peds: 0, traffic: 0, police: false }); }
finally { Math.random = savedRandom; }
for (const type of [15, 16, 17, 18]) assert.ok([...spawnedCars.cars.values()].some((car) => car.t === type),
  `parked traffic should include civilian car type ${type}`);
assert.deepEqual([15, 16, 17, 18].map((t) => S.canDriveAssist({ t })), [true, true, true, true],
  'the appended rally, GT coupe, roadster, and off-roader should all support the road assist');
assert.deepEqual([S.HELI, S.TANK, S.BOAT, S.FIRE, S.TOW, S.REPAIR].map((t) => S.canDriveAssist({ t })),
  [false, false, false, false, false, false], 'aircraft and specialist service vehicles must not use lane assist');
const pairStart = (set, n) => set.has(n) && set.has(n - 1) ? n - 1 : set.has(n) && set.has(n + 1) ? n : null;
let assistRoad = null;
for (const col of [...map.roadCols].sort((a, b) => a - b)) {
  if (!map.roadCols.has(col + 1)) continue;
  for (let y = map.cityBounds.y0; y < map.cityBounds.y1; y++) {
    if (S.tile(map, col, y) === S.T.ROAD && pairStart(map.roadRows, y) === null) { assistRoad = { col, y }; break; }
  }
  if (assistRoad) break;
}
assert.ok(assistRoad, 'the deterministic city should have a straight vertical lane for the assist check');
for (const t of [0, 15, 16, 17, 18]) {
  const assisted = { t, x: (assistRoad.col + 0.5) * S.TILE - S.KERB + 22, y: (assistRoad.y + 0.5) * S.TILE,
    a: Math.PI / 2, vx: 0, vy: 180, z: 0, up: 0, drv: true, dead: false, fuel: S.CAR_FUEL_MAX, steer: 0 };
  assert.notEqual(S.driveAssist(map, assisted, 180), 0, `car type ${t} should receive a lane correction on a straight road`);
  S.stepCar(map, assisted, S.K.ASSIST, S.DT);
  assert.ok(assisted.steer > 0, `car type ${t} should apply the Shift assist steering bit`);
}

const snapshots = [];
const game = S.createGame({
  seed: 20261207, mapSize: 0, islands: 0, bots: 0, peds: 0, traffic: 0, police: false,
  onSnap: (snapshot) => snapshots.push(snapshot),
});
const connection = game.connect(() => {});
connection.message({ t: 'j', n: 'SteeringTester', c: S.PLAYER_COLORS[0] });
for (let i = 0; i < 24; i++) game.step();
const player = connection.player;
const drivenCar = [...game.cars.values()].find((vehicle) => vehicle.t < S.HELI && !vehicle.driver && !vehicle.dead);
assert.ok(player.alive && drivenCar, 'the snapshot check needs a live player and a road car');
player.ped.car = drivenCar.id;
drivenCar.driver = player.id;
drivenCar.drv = true;
drivenCar.steer = 0.42;
drivenCar.dmgParts[6] = 2;
drivenCar.hp = S.carStats(drivenCar).hp * 0.73;
for (let i = 0; i < 5; i++) game.step();
const snapshot = snapshots.at(-1);
assert.ok(snapshot, 'the simulation should publish snapshots');
const carRow = snapshot.C.find((row) => row[0] === drivenCar.id);
const personal = snapshot.mes.find((row) => row.p.id === player.id).me;
assert.ok(carRow && Number.isFinite(carRow[16]), 'world car snapshots should append normalized steering after fuel');
assert.ok(carRow[16] >= -1 && carRow[16] <= 1, 'the shared vehicle snapshot should carry normalized steering');
assert.equal(personal.car[14], carRow[16], 'the driver snapshot should carry the same steering as the shared car for client-side prediction');
assert.equal(personal.car[15], Math.round(drivenCar.hp * 1000) / 1000, 'the driver snapshot should retain actual health for damage-aware prediction');
assert.equal(personal.car[16][6], 2, 'the driver snapshot should retain wheel damage for damage-aware prediction');

console.log('RoxTown vehicle-control tests passed (steering, damage-aware lane assist, and prediction snapshots).');
