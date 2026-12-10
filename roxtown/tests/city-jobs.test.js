'use strict';

const assert = require('node:assert/strict');
const S = require('../shared/game.js');

const SEED = 20261207;
const OPTIONS = { seed: SEED, mapSize: 0, islands: 0, bots: 0, peds: 0, traffic: 0, police: false };

function makeGame(options = {}) {
  return S.createGame({ ...OPTIONS, ...options });
}
function connect(game, name) {
  const received = [];
  const connection = game.connect((message) => received.push(JSON.parse(message)));
  connection.message({ t: 'j', n: name });
  return { connection, player: connection.player, received };
}
function joinFreeRoam(game, name) {
  const peer = connect(game, name);
  step(game, 24);
  peer.connection.message({ t: 'a', a: 'I' });
  step(game, 2);
  assert.ok(peer.player.alive && peer.player.ped, `${name} should spawn`);
  assert.equal(peer.player.story.phase, 'free-roam', `${name} should be able to work in free roam`);
  return peer;
}
function step(game, count = 2) {
  for (let i = 0; i < count; i++) game.step();
}
function events(peer) {
  return peer.received.filter((message) => message.t === 's').flatMap((message) => message.ev || []);
}
function lastSnapshot(peer) {
  return peer.received.filter((message) => message.t === 's').at(-1);
}
function putOnFoot(player, x, y) {
  player.passengerCar = 0;
  Object.assign(player.ped, { x, y, z: 0, car: 0, kx: 0, ky: 0, vz: 0, fire: 0 });
}
function passengerCar(game) {
  const car = [...game.cars.values()].find((candidate) => candidate.t === 2 && !candidate.dead && !candidate.driver);
  assert.ok(car, 'the deterministic test city should have a sedan suitable for rides');
  return car;
}
function seatDriver(driver, car, x, y) {
  Object.assign(car, { x, y, a: 0, vx: 0, vy: 0, driver: driver.id, dead: false, burn: 0, ai: null, fadeAt: 0 });
  driver.passengerCar = 0;
  Object.assign(driver.ped, { x, y, z: 0, car: car.id, kx: 0, ky: 0, vz: 0, fire: 0 });
}

// A courier shift is authoritative: a destination is chosen, included in personal snapshots, and pays wallet + score once.
{
  const game = makeGame();
  const courier = joinFreeRoam(game, 'Courier');
  const player = courier.player;
  const startingCash = player.cash, startingScore = player.score;
  courier.connection.message({ t: 'a', a: 'job:1' });
  step(game);

  assert.ok(player.job && player.job.type === 1, 'starting a courier shift assigns a job');
  assert.ok(Number.isFinite(player.job.x) && Number.isFinite(player.job.y), 'courier shifts have a map destination');
  assert.equal(player.job.reward, 350, 'courier shifts advertise the configured reward');
  assert.equal(lastSnapshot(courier).me.job.type, 1, 'personal snapshots include the active job');
  assert.ok(events(courier).some((event) => event[0] === 'jw' && event[1] === player.id && event[3] === 0), 'the server broadcasts the started-shift status');

  const target = { x: player.job.x, y: player.job.y };
  putOnFoot(player, target.x, target.y);
  step(game);
  assert.equal(player.job, null, 'reaching the courier destination completes the shift');
  assert.equal(player.cash, startingCash + 350, 'courier pay is credited to the spendable wallet');
  assert.equal(player.score, startingScore + 350, 'job pay also contributes to score');
  assert.ok(events(courier).some((event) => event[0] === 'jw' && event[1] === player.id && event[3] === 1 && event[4] === 350), 'completion broadcasts the exact payout');
}

// The mechanic job repairs the car at its destination, and taxi requests only work when a driver has a vehicle.
{
  const game = makeGame();
  const driver = joinFreeRoam(game, 'Driver');
  const rider = joinFreeRoam(game, 'Rider');
  const worker = driver.player, passenger = rider.player, spot = game.map.spawns[0];

  driver.connection.message({ t: 'a', a: 'job:2' });
  step(game);
  assert.equal(worker.job, null, 'a taxi shift cannot start on foot');
  assert.ok(events(driver).some((event) => event[0] === 'jw' && event[1] === worker.id && event[2] === 2 && event[3] === 3), 'failed job requirements are reported to the client');

  const car = passengerCar(game), maxHp = S.carStats(car).hp;
  seatDriver(worker, car, spot.x, spot.y);
  const startingCash = worker.cash, startingScore = worker.score;
  car.hp = maxHp * 0.2;
  driver.connection.message({ t: 'a', a: 'job:3' });
  step(game);
  assert.equal(worker.job.type, 3, 'a driver with a non-boat vehicle can start a roadside repair shift');
  assert.ok(worker.job.x || worker.job.y, 'the repair shift has a destination');
  const servicePoint = { x: worker.job.x, y: worker.job.y };
  car.x = servicePoint.x; car.y = servicePoint.y; car.vx = car.vy = 0;
  step(game);
  assert.equal(worker.job, null, 'reaching the service point finishes the repair shift');
  assert.ok(car.hp > maxHp * 0.2, 'the mechanic shift restores vehicle health');
  assert.equal(worker.cash, startingCash + 600, 'the roadside mechanic reward is paid');
  assert.equal(worker.score, startingScore + 600, 'the roadside mechanic reward is included in score');

  // Taxi pickup uses a request/answer handshake, boards the rider, and completes both players\' payouts together.
  seatDriver(worker, car, spot.x, spot.y);
  putOnFoot(passenger, car.x + 30, car.y);
  const driverCash = worker.cash, riderCash = passenger.cash;
  driver.connection.message({ t: 'a', a: 'job:2' });
  step(game);
  assert.equal(worker.job.type, 2, 'a driver with an available seat can start a taxi shift');
  assert.equal(worker.job.waiting, true, 'taxi shifts wait for a passenger before choosing a destination');
  rider.connection.message({ t: 'a', a: `ride:${worker.id}` });
  step(game);
  assert.equal(worker.rideRequest.from, passenger.id, 'the ride request is stored on the intended driver');
  assert.ok(events(driver).some((event) => event[0] === 'ri' && event[1] === passenger.id && event[2] === worker.id && event[3] === 0), 'the driver receives a pending ride request');
  driver.connection.message({ t: 'a', a: `ride-answer:${passenger.id}:0` });
  step(game);
  assert.equal(worker.rideRequest, null, 'declining a request clears the pending offer');
  assert.ok(events(rider).some((event) => event[0] === 'ri' && event[1] === passenger.id && event[2] === worker.id && event[3] === 2), 'a declined ride uses the documented status');

  rider.connection.message({ t: 'a', a: `ride:${worker.id}` });
  step(game);
  driver.connection.message({ t: 'a', a: `ride-answer:${passenger.id}:1` });
  step(game);

  assert.equal(passenger.passengerCar, car.id, 'accepting a ride boards the requester');
  assert.equal(passenger.ped.car, car.id, 'the passenger ped remains attached to the vehicle');
  assert.equal(worker.job.partner, passenger.id, 'the driver job is paired to the passenger');
  assert.equal(passenger.job.partner, worker.id, 'the passenger receives the paired taxi objective');
  assert.equal(worker.job.waiting, false, 'boarding starts the taxi destination');
  assert.equal(lastSnapshot(driver).me.job.partner, passenger.id, 'the room-facing driver snapshot includes the taxi partner');
  assert.equal(lastSnapshot(rider).me.job.reward, 150, 'the rider snapshot carries the passenger share');
  const riderRow = lastSnapshot(driver).P.find((row) => row[0] === passenger.id);
  assert.ok(riderRow && (riderRow[5] & 64) && riderRow[6] === car.id, 'passenger occupancy is marked in player snapshots');
  assert.ok(events(rider).some((event) => event[0] === 'ri' && event[1] === passenger.id && event[2] === worker.id && event[3] === 1), 'both clients receive the accepted status');
  assert.ok(events(driver).some((event) => event[0] === 'jw' && event[1] === worker.id && event[3] === 4 && event[7] === passenger.id), 'boarding updates the driver shift with the passenger and destination');
  assert.ok(events(rider).some((event) => event[0] === 'jw' && event[1] === passenger.id && event[3] === 4 && event[7] === worker.id), 'boarding sends the passenger a paired objective');

  const destination = { x: worker.job.x, y: worker.job.y };
  car.x = destination.x; car.y = destination.y; car.vx = car.vy = 0;
  step(game);
  assert.equal(worker.job, null, 'the driver taxi objective completes at a safe, slow drop-off');
  assert.equal(passenger.job, null, 'the passenger objective completes with the driver');
  assert.equal(worker.cash, driverCash + 500, 'the taxi driver receives the larger fare');
  assert.equal(passenger.cash, riderCash + 150, 'the passenger receives the shared-ride fare');
  assert.equal(worker.score, startingScore + 600 + 500, 'the driver fare is reflected in score');
  assert.equal(passenger.score, 150, 'the passenger fare is reflected in score');
  assert.ok(events(driver).some((event) => event[0] === 'jw' && event[1] === worker.id && event[3] === 1 && event[4] === 500), 'driver completion reports the driver payout');
  assert.ok(events(rider).some((event) => event[0] === 'jw' && event[1] === passenger.id && event[3] === 1 && event[4] === 150), 'passenger completion reports the passenger payout');

  // Exiting from either seat must detach the passenger and cancel a shared taxi shift for both players.
  driver.connection.message({ t: 'a', a: 'job:2' });
  step(game);
  assert.ok(worker.job && passenger.job, 'an existing passenger can be paired for another shift');
  driver.connection.message({ t: 'a', a: 'e' });
  step(game);
  assert.equal(worker.ped.car, 0, 'the driver can exit normally');
  assert.equal(passenger.passengerCar, 0, 'a driver exit releases all player passengers');
  assert.equal(passenger.ped.car, 0, 'a released passenger is no longer linked to the car');
  assert.equal(worker.job, null, 'driver exit cancels the active taxi shift');
  assert.equal(passenger.job, null, 'driver exit also cancels the passenger objective');
  assert.ok(events(driver).some((event) => event[0] === 'jw' && event[1] === worker.id && event[3] === 2), 'driver exit broadcasts a cancelled shift');
  assert.ok(events(rider).some((event) => event[0] === 'jw' && event[1] === passenger.id && event[3] === 2), 'driver exit also broadcasts passenger cancellation');

  seatDriver(worker, car, spot.x, spot.y);
  putOnFoot(passenger, car.x + 30, car.y);
  driver.connection.message({ t: 'a', a: 'job:2' });
  step(game);
  rider.connection.message({ t: 'a', a: `ride:${worker.id}` });
  step(game);
  driver.connection.message({ t: 'a', a: `ride-answer:${passenger.id}:1` });
  step(game);
  const passengerExitEventsBefore = events(rider).filter((event) => event[0] === 'e' && event[1] === passenger.id).length;
  rider.connection.message({ t: 'a', a: 'e' });
  step(game);
  const passengerExitEventsAfter = events(rider).filter((event) => event[0] === 'e' && event[1] === passenger.id).length;
  assert.equal(passengerExitEventsAfter - passengerExitEventsBefore, 1, 'voluntary passenger exit emits one exit event, not a duplicate animation');
  assert.equal(passenger.passengerCar, 0, 'a passenger can leave the car independently');
  assert.equal(passenger.ped.car, 0, 'passenger exit clears the ped vehicle reference');
  assert.equal(worker.job, null, 'a passenger leaving cancels the driver job');
  assert.equal(passenger.job, null, 'a passenger leaving clears their own job');
}

// Player social actions are server-validated, award one high-five bonus, and enforce a pair cooldown.
{
  const game = makeGame();
  const a = joinFreeRoam(game, 'PalA');
  const b = joinFreeRoam(game, 'PalB');
  const c = joinFreeRoam(game, 'PalC');
  const spot = game.map.spawns[0];
  putOnFoot(a.player, spot.x, spot.y);
  putOnFoot(b.player, spot.x + 12, spot.y);
  putOnFoot(c.player, spot.x + 24, spot.y);
  const cashA = a.player.cash, cashC = c.player.cash;

  a.connection.message({ t: 'a', a: `highfive:${c.player.id}` });
  step(game);
  assert.equal(a.player.cash, cashA + 25, 'the first player receives the high-five reward');
  assert.equal(c.player.cash, cashC + 25, 'the target receives the high-five reward too');
  assert.ok(events(a).some((event) => event[0] === 'hi' && event[1] === a.player.id && event[2] === c.player.id && event[3] === 1 && event[4] === 1), 'high-five success identifies both players and the interaction kind');

  a.connection.message({ t: 'a', a: `highfive:${c.player.id}` });
  step(game);
  assert.equal(a.player.cash, cashA + 25, 'a repeated high-five inside the cooldown cannot mint extra cash');
  assert.ok(events(a).some((event) => event[0] === 'hi' && event[1] === a.player.id && event[2] === c.player.id && event[3] === 1 && event[4] === 0), 'cooldown rejection uses the documented failed status');

  a.connection.message({ t: 'a', a: `wave:${b.player.id}` });
  step(game);
  assert.ok(events(a).some((event) => event[0] === 'hi' && event[1] === a.player.id && event[2] === b.player.id && event[3] === 0 && event[4] === 1), 'wave success uses the same event shape with a distinct action code');
}

// Vehicle destruction and either player's disconnect must not leave a stale passenger reference behind.
{
  const game = makeGame();
  const driver = joinFreeRoam(game, 'RideDriver');
  const firstRider = joinFreeRoam(game, 'FirstRider');
  const spot = game.map.spawns[0], car = passengerCar(game);
  seatDriver(driver.player, car, spot.x, spot.y);
  putOnFoot(firstRider.player, car.x + 25, car.y);
  firstRider.connection.message({ t: 'a', a: `ride:${driver.player.id}` });
  step(game);
  driver.connection.message({ t: 'a', a: `ride-answer:${firstRider.player.id}:1` });
  step(game);
  assert.equal(firstRider.player.passengerCar, car.id, 'the ride is active before the rider disconnects');

  firstRider.connection.message({ t: 'q' });
  assert.equal(game.players.has(firstRider.player.id), false, 'quitting removes the passenger from the simulation');
  assert.equal(firstRider.player.passengerCar, 0, 'a passenger disconnect clears their seat');
  assert.equal(driver.player.ped.car, car.id, 'a passenger disconnect leaves the driver in the car');

  const secondRider = joinFreeRoam(game, 'SecondRider');
  putOnFoot(secondRider.player, car.x + 25, car.y);
  secondRider.connection.message({ t: 'a', a: `ride:${driver.player.id}` });
  step(game);
  driver.connection.message({ t: 'a', a: `ride-answer:${secondRider.player.id}:1` });
  step(game);
  assert.equal(secondRider.player.passengerCar, car.id, 'a new rider can use the freed seat');
  game._damageCar(car.id, 10000, 0);
  assert.equal(secondRider.player.passengerCar, 0, 'destroying a vehicle ejects every player passenger');
  assert.equal(secondRider.player.ped.car, 0, 'a passenger survives destruction without a dangling car ID');
  assert.equal(driver.player.alive, false, 'the driver is killed by the destroyed vehicle');

  const exitDriver = joinFreeRoam(game, 'ExitDriver');
  const exitRider = joinFreeRoam(game, 'ExitRider');
  const car2 = passengerCar(game);
  seatDriver(exitDriver.player, car2, spot.x + 220, spot.y);
  putOnFoot(exitRider.player, car2.x + 25, car2.y);
  exitRider.connection.message({ t: 'a', a: `ride:${exitDriver.player.id}` });
  step(game);
  exitDriver.connection.message({ t: 'a', a: `ride-answer:${exitRider.player.id}:1` });
  step(game);
  assert.equal(exitRider.player.passengerCar, car2.id, 'the second ride is active before the driver disconnects');
  exitDriver.connection.close();
  assert.equal(game.players.has(exitDriver.player.id), false, 'disconnect removes the driver from the simulation');
  assert.equal(exitRider.player.passengerCar, 0, 'a departing driver releases passengers immediately');
  assert.equal(exitRider.player.ped.car, 0, 'a departing driver does not leave a dangling passenger vehicle reference');
  assert.equal(car2.driver, 0, 'the departed driver is released from the vehicle');
}

console.log('RoxTown city-job tests passed (courier and repair payouts, shared taxi rides, social actions, and passenger exit paths).');
