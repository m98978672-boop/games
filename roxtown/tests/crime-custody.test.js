'use strict';

const assert = require('node:assert/strict');
const S = require('../shared/game.js');

function makeGame(seed, options = {}) {
  const messages = [];
  const game = S.createGame({
    seed,
    mapSize: 0,
    islands: 0,
    bots: 0,
    peds: 0,
    traffic: 0,
    police: true,
    ...options,
    onSnap: (snapshot) => messages.push(snapshot),
  });
  return { game, messages };
}
function connect(game, name) {
  const received = [];
  const connection = game.connect((message) => received.push(JSON.parse(message)));
  connection.message({ t: 'j', n: name });
  return { connection, received, player: connection.player };
}
function step(game, count) { for (let i = 0; i < count; i++) game.step(); }

// A close-range, explicit action transfers wallet money only once, marks the mugger wanted, and respects target cooldowns.
{
  const { game, messages } = makeGame(20261208);
  const robber = connect(game, 'Robber');
  step(game, 24);
  robber.connection.message({ t: 'a', a: 'I' });
  const victim = connect(game, 'Victim');
  step(game, 24);
  const r = robber.player, v = victim.player;
  const spot = game.map.spawns[0];
  Object.assign(r.ped, { x: spot.x, y: spot.y, z: 0, car: 0 });
  Object.assign(v.ped, { x: spot.x + 20, y: spot.y, z: 0, car: 0 });
  r.cash = 1000; v.cash = 800; r.heat = 0; r.robAt = 0;
  const score = r.score;

  robber.connection.message({ t: 'a', a: 'v' });
  assert.equal(r.cash, 1200, 'a successful hold-up transfers one quarter of the victim wallet');
  assert.equal(v.cash, 600, 'the victim loses the exact amount the robber receives');
  assert.equal(r.heat, 25, 'a robbery immediately triggers one wanted star');
  assert.equal(r.score, score, 'robbery proceeds stay in the spendable wallet, not the match score');
  assert.equal(r.deaths, 0, 'robbery does not alter death stats');

  r.robAt = game.time; // bypass the robber cooldown to isolate the per-victim protection
  robber.connection.message({ t: 'a', a: 'v' });
  assert.equal(r.cash, 1200, 'a victim cannot be robbed again during the protection window');
  assert.equal(v.cash, 600, 'repeat attempts do not debit the protected victim');
  step(game, 2);
  const robberyEvent = messages.flatMap((snapshot) => snapshot.ev || []).find((event) => event[0] === 'rb');
  assert.deepEqual(robberyEvent, ['rb', r.id, v.id, 200], 'the authoritative robbery event names both players and the transfer amount');

  v.robbedAt = -99; r.robAt = game.time; r.cash = 999999; v.cash = 1000;
  robber.connection.message({ t: 'a', a: 'v' });
  assert.equal(v.cash, 1000, 'a full wallet does not destroy money that cannot be received');
  assert.equal(r.cash, 999999, 'the wallet cap is respected during a hold-up');
  step(game, 2);
  const fullWalletEvent = messages.flatMap((snapshot) => snapshot.ev || []).find((event) => event[0] === 'rb' && event[1] === r.id && event[2] === v.id && event[3] === 0);
  assert.deepEqual(fullWalletEvent, ['rb', r.id, v.id, 0, 1], 'a blocked transfer is identified as the robber wallet being full');

  v.robbedAt = -99; r.robAt = game.time; r.cash = 0; v.cash = 800;
  Object.assign(v.ped, { x: spot.x + 200, y: spot.y });
  robber.connection.message({ t: 'a', a: 'v' });
  assert.equal(r.cash, 0, 'a player outside the interaction radius cannot be robbed');
  assert.equal(v.cash, 800, 'out-of-range attempts never change the target wallet');
}

// A one-star arrest sends the player to custody instead of counting as a death; bail and serving time both release them.
{
  const { game, messages } = makeGame(20261209);
  const officerTarget = connect(game, 'CustodyTester');
  step(game, 24);
  officerTarget.connection.message({ t: 'a', a: 'I' });
  const player = officerTarget.player;
  player.heat = 15; player.crimeT = game.time;
  step(game, 36); // let the wanted-level system create a real police NPC
  const cop = [...game.npcs.values()].find((npc) => npc.kind === 1);
  assert.ok(cop, 'one wanted star should bring a police officer into the city');
  Object.assign(player.ped, { car: 0, z: 0, fire: 0 });
  cop.x = player.ped.x; cop.y = player.ped.y; cop.target = player.id; cop.arrest = 0; cop.breath = 0; cop.spotted = true;
  let ticks = 0;
  while (!player.jail && ticks++ < 180) game.step();
  assert.ok(player.jail, 'a close-range one-star arrest should create a jail sentence');
  assert.equal(player.alive, false, 'a jailed player is removed from live street simulation');
  assert.equal(player.deaths, 0, 'custody does not count as a death');
  assert.equal(player.heat, 0, 'arrest clears wanted heat');
  assert.equal(player.jail.bail, 600, 'one-star bail has a predictable cash price');
  assert.ok(player.jail.until > game.time, 'the jail term has a future release time');

  step(game, 2);
  const jailSnapshot = officerTarget.received.filter((message) => message.t === 's').at(-1);
  assert.ok(jailSnapshot.me.jail && jailSnapshot.me.jail.left > 0, 'the personal snapshot carries remaining jail time and bail state');
  assert.equal(jailSnapshot.P.some((row) => row[0] === player.id), false, 'jailed players are omitted from street snapshots');

  player.cash = player.jail.bail - 1;
  officerTarget.connection.message({ t: 'a', a: 'b' });
  assert.ok(player.jail, 'an unaffordable bail payment cannot release the player');
  assert.equal(player.cash, 599, 'failed bail attempts do not charge cash');
  officerTarget.connection.message({ t: 'a', a: 'b' });
  assert.ok(player.jail, 'a second unaffordable attempt still leaves the sentence intact');

  player.cash = player.jail.bail;
  officerTarget.connection.message({ t: 'a', a: 'b' });
  assert.equal(player.jail, null, 'posting bail clears the custody state');
  assert.equal(player.alive, true, 'posting bail returns the player to the city');
  assert.equal(player.cash, 0, 'bail is charged exactly once');
  assert.equal(player.deaths, 0, 'paying bail still does not add a death');

  // A room-host handoff preserves the remaining sentence and the bail amount.
  player.alive = false; player.jail = { until: game.time + 12, bail: 850 }; player.respawnAt = player.jail.until;
  const carried = makeGame(20261209);
  const migrated = carried.game.connect(() => {});
  migrated.message({ t: 'j', n: 'CustodyTester', carry: { jail: { left: 12, bail: 850 } } });
  assert.ok(migrated.player.jail && migrated.player.jail.bail === 850, 'a new room host restores the sentence and bail amount');
  assert.equal(Math.round(migrated.player.jail.until - carried.game.time), 12, 'handoff starts the carried countdown at its remaining duration');
  migrated.message({ t: 'a', a: 'b' });
  assert.equal(migrated.player.jail, null, 'a migrated player can still pay bail before their first respawn');
  assert.equal(migrated.player.alive, true, 'bailing out after a handoff creates a fresh street ped');
  assert.ok(migrated.player.ped, 'the new host initializes a position when the migrated player leaves custody');

  player.jail = { until: game.time + 0.1, bail: 850 }; player.alive = false; player.respawnAt = player.jail.until;
  step(game, 8);
  assert.equal(player.jail, null, 'serving the sentence clears custody automatically');
  assert.equal(player.alive, true, 'sentence expiry respawns the player without a bail payment');
}

console.log('RoxTown crime and custody tests passed (player hold-ups, wanted heat, jail state, bail, sentence expiry, and handoff).');
