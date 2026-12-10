'use strict';

const assert = require('node:assert/strict');
const S = require('../shared/game.js');

assert.equal(S.CAR_FUEL_MAX, 100, 'every vehicle uses the same full-tank percentage scale');
const map = S.genMap(20261207, { size: 0, islands: 0 });
const spot = map.carSpots[0];

for (let type = 0; type < S.CARS.length; type++) {
  const heli = type === S.HELI;
  const car = {
    id: type + 1, t: type, x: spot.x, y: spot.y, a: spot.a, vx: 0, vy: 0, vz: 0,
    z: heli ? S.HELI_ALT : 0, spin: 0, oil: 0, drv: true, dead: false,
    fuel: S.CAR_FUEL_MAX, hm: heli ? 1 : 0,
  };
  S.stepCar(map, car, S.K.UP, 1);
  assert.ok(car.fuel < S.CAR_FUEL_MAX, `${S.CARS[type].name} should burn fuel while being driven`);
  assert.ok(car.fuel >= 0, `${S.CARS[type].name} fuel must never go below empty`);
}

const parked = { t: 0, x: spot.x, y: spot.y, a: spot.a, vx: 0, vy: 0, drv: false, dead: false, fuel: 42 };
S.stepCar(map, parked, S.K.UP, 1);
assert.equal(parked.fuel, 42, 'an unoccupied vehicle does not burn fuel with the engine off');

const empty = { t: 0, x: spot.x, y: spot.y, a: spot.a, vx: 0, vy: 0, drv: true, dead: false, fuel: 0 };
S.stepCar(map, empty, S.K.UP, S.DT);
assert.equal(empty.fuel, 0, 'an empty tank stays empty');
assert.equal(Math.hypot(empty.vx, empty.vy), 0, 'a vehicle with no fuel cannot accelerate');

const initialGame = S.createGame({ seed: 20261207, mapSize: 0, bots: 0, traffic: 0, peds: 0, police: false });
assert.ok([...initialGame.cars.values()].length > 0, 'the city should contain vehicles at startup');
for (const car of initialGame.cars.values()) {
  assert.equal(car.fuel, S.CAR_FUEL_MAX, `vehicle ${car.id} should spawn with a full tank`);
}

const botGame = S.createGame({ seed: 20261208, mapSize: 0, bots: 1, traffic: 0, peds: 0, police: false });
const botConnection = botGame.connect(() => {});
botConnection.message({ t: 'j', n: 'FuelBotTester', c: S.PLAYER_COLORS[0] });
for (let i = 0; i < 30; i++) botGame.step();
const bot = [...botGame.players.values()].find((player) => player.bot);
assert.ok(bot && bot.alive, 'the test city should spawn its configured bot');
const botCar = [...botGame.cars.values()].find((car) => car.t < S.HELI && !car.driver && !car.dead);
assert.ok(botCar, 'the bot should have an available road vehicle');
bot.ped.car = botCar.id; botCar.driver = bot.id; botCar.fuel = 50;
bot.holdUntil = botGame.time + 20;
const botFuelBefore = botCar.fuel;
for (let i = 0; i < 180; i++) botGame.step();
assert.ok(botCar.fuel < botFuelBefore, 'bot-driven vehicles burn fuel through the authoritative simulation');

const snapshots = [];
const snapshotGame = S.createGame({
  seed: 20261209, mapSize: 0, bots: 0, traffic: 0, peds: 0, police: false,
  onSnap: (snapshot) => snapshots.push(snapshot),
});
const snapshotConnection = snapshotGame.connect(() => {});
snapshotConnection.message({ t: 'j', n: 'FuelSnapshotTester', c: S.PLAYER_COLORS[0] });
for (let i = 0; i < 30; i++) snapshotGame.step();
const player = snapshotConnection.player;
const car = [...snapshotGame.cars.values()].find((vehicle) => vehicle.t < S.HELI && !vehicle.driver && !vehicle.dead);
assert.ok(player.alive && car, 'the snapshot test needs a live driver and a road vehicle');
player.ped.car = car.id; car.driver = player.id; car.fuel = 42.35;
snapshotGame.step(); snapshotGame.step();
const snapshot = snapshots.at(-1), carRow = snapshot.C.find((row) => row[0] === car.id), personal = snapshot.mes.find((row) => row.p.id === player.id).me;
assert.equal(carRow[15], Math.round(car.fuel * 10) / 10, 'world snapshots publish fuel after car damage data');
assert.equal(personal.car[13], Math.round(car.fuel * 10) / 10, 'the personal car state publishes fuel after the existing HP percentage');

console.log('RoxTown fuel tests passed (all vehicle types, empty-engine behavior, bot consumption, and snapshot fields).');
