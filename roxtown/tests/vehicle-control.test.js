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
for (let i = 0; i < 5; i++) game.step();
const snapshot = snapshots.at(-1);
assert.ok(snapshot, 'the simulation should publish snapshots');
const carRow = snapshot.C.find((row) => row[0] === drivenCar.id);
const personal = snapshot.mes.find((row) => row.p.id === player.id).me;
assert.ok(carRow && Number.isFinite(carRow[16]), 'world car snapshots should append normalized steering after fuel');
assert.ok(carRow[16] >= -1 && carRow[16] <= 1, 'the shared vehicle snapshot should carry normalized steering');
assert.equal(personal.car[14], carRow[16], 'the driver snapshot should carry the same steering as the shared car for client-side prediction');

console.log('RoxTown vehicle-control tests passed (steering ramp, recentering, airborne decay, and snapshots).');
