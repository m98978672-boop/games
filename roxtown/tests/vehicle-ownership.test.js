'use strict';

const assert = require('node:assert/strict');
const S = require('../shared/game.js');

const ownerIdentity = '73b1c80a4d9e526f0a3b7c1d8e62459f';
const thiefIdentity = '5d0f9a2c7e1b4386a9c0d2e5f713846b';
const game = S.createGame({ seed: 20261207, mapSize: 0, islands: 0, bots: 0, peds: 0, traffic: 0, police: false });
function connect(name, identity, peer) {
  const messages = [];
  const conn = game.connect((raw) => messages.push(JSON.parse(raw)));
  conn.message({ t: 'j', n: name, identity, peer });
  return { conn, messages };
}
function step(count = 1) { for (let i = 0; i < count; i++) game.step(); }

const firstOwner = connect('Original Owner', ownerIdentity, 'room-peer-before');
step(24);
const owner = firstOwner.conn.player;
assert.ok(owner.alive && owner.ped, 'the vehicle owner must spawn before testing access');

const spot = game.map.carSpots.find((candidate) => game.map.stores.every((store) => Math.hypot(store.x - candidate.x, store.y - candidate.y) > 260)
  && !S.carHits(game.map, { t: 0, x: candidate.x, y: candidate.y, a: candidate.a }));
assert.ok(spot, 'the seeded test city should contain an open road away from store entrances');
game.cars.clear();
const car = {
  id: 700001, t: 0, col: 2, x: spot.x, y: spot.y, a: spot.a, vx: 0, vy: 0, spin: 0, oil: 0,
  fuel: S.CAR_FUEL_MAX, hp: S.CARS[0].hp, driver: 0, drv: false, dead: false, burn: 0, removeAt: 0,
  lastAtk: 0, lastAtkT: -99, lastDriver: 0, lastDriverT: -99, cws: [0, 0, 0, 0], cwk: 0, up: 0,
  z: 0, vz: 0, dmgParts: new Array(12).fill(0), owner: `id:${ownerIdentity}`, stolen: false, theftCount: 0,
};
game.cars.set(car.id, car);
owner.ped.x = spot.x; owner.ped.y = spot.y; owner.ped.z = 0;

const thiefSession = connect('A Thief', thiefIdentity, 'room-peer-thief');
step(24);
const thief = thiefSession.conn.player;
assert.ok(thief.alive && thief.ped);
thief.ped.x = spot.x; thief.ped.y = spot.y; thief.ped.z = 0;

thiefSession.conn.message({ t: 'a', a: 'e' });
assert.equal(thief.ped.car, 0, 'an outsider cannot enter a purchased vehicle with one tap');
assert.equal(car.driver, 0, 'the owner retains the parked car while a hotwire attempt is incomplete');
assert.equal(car.hotwire.count, 1, 'the server tracks the outsider hotwire attempt');
for (let attempt = 2; attempt <= 4; attempt++) {
  step(45); // allow the server-side hotwire interval between deliberate Enter presses
  thief.ped.x = car.x; thief.ped.y = car.y;
  thiefSession.conn.message({ t: 'a', a: 'e' });
}
assert.equal(car.driver, thief.id, 'four deliberate hotwire attempts allow another player to steal the purchased car');
assert.equal(car.stolen, true, 'the server marks the purchased car as stolen');
assert.equal(car.theftCount, 1, 'a theft cycle is counted once');
step(2);
const ownerSnapshot = firstOwner.messages.filter((message) => message.t === 's' && message.me).at(-1);
const thiefSnapshot = thiefSession.messages.filter((message) => message.t === 's' && message.me).at(-1);
assert.ok(ownerSnapshot.me.lost.some((row) => row[0] === car.id && row[1] === car.x && row[2] === car.y), 'only the owner receives a pointer to the stolen car position');
assert.deepEqual(thiefSnapshot.me.lost, [], 'the private stolen-car pointer is not disclosed to other players');

firstOwner.conn.close();
const returningOwner = connect('Different Name', ownerIdentity, 'a-new-room-peer');
step(24);
const returnedPlayer = returningOwner.conn.player;
assert.notEqual(returnedPlayer.id, owner.id, 'a reconnect receives a new transient player ID');
assert.equal(returnedPlayer.name, 'Different Name', 'the display name is not used as the ownership key');
returnedPlayer.ped.x = car.x; returnedPlayer.ped.y = car.y; returnedPlayer.ped.z = 0;
returningOwner.conn.message({ t: 'a', a: 'e' });
assert.equal(car.driver, returnedPlayer.id, 'the same persistent identity can recover its car despite a new room peer and player ID');
assert.equal(car.stolen, false, 'the vehicle stops showing as stolen when its owner recovers it');
assert.equal(car.owner, `id:${ownerIdentity}`, 'purchased ownership is stored against the stable player key, not the session peer');

returningOwner.conn.message({ t: 'a', a: 'e' });
assert.equal(car.driver, 0, 'the owner can leave the recovered car parked');
car.usedT = -1000; car.lastDriverT = -1000; car.fadeAt = game.time - 3;
step();
assert.ok(game.cars.has(car.id), 'the abandoned-vehicle cleanup must never delete a purchased vehicle');
assert.equal(car.fadeAt, 0, 'owned cars do not keep an abandoned-cleanup timer');

console.log('RoxTown vehicle ownership test passed (persistent identity, hotwire protection, private theft pointer, and cleanup immunity).');
