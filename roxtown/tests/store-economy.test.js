'use strict';

const assert = require('node:assert/strict');
const S = require('../shared/game.js');

const expectedTypes = Object.keys(S.STORE_TYPES).sort();
for (const seed of [17, 468201, 20261207]) {
  for (let size = 0; size <= 2; size++) {
    for (let islands = 0; islands <= 2; islands++) {
      const map = S.genMap(seed, { size, islands });
      const mainlandStores = map.stores.filter((store) => store.district !== 'PORT MERIDIAN');
      const portStores = map.stores.filter((store) => store.district === 'PORT MERIDIAN');
      const message = `seed ${seed}, size ${size}, islands ${islands}`;
      assert.deepEqual(mainlandStores.map((store) => store.type).sort(), expectedTypes,
        `${message}: the mainland should contain all five store types`);
      assert.deepEqual(portStores.map((store) => store.type).sort(), expectedTypes,
        `${message}: Port Meridian should contain all five store types`);
      assert.equal(map.stores.length, expectedTypes.length * 2, `${message}: both cities should have five walk-in stores`);
      assert.deepEqual(map.stores.map((store) => store.id), map.stores.map((_, index) => index), 'store IDs should match the shared compact array');
      assert.equal(new Set(map.stores.map((store) => store.b)).size, map.stores.length, 'stores should use distinct low-rise buildings in both cities');
      assert.ok(map.shops.length > 0, 'every city should generate marked chop-shop businesses');
      assert.equal(new Set(map.shops.map((shop) => shop.b)).size, map.shops.length, 'chop shops should each occupy a different building');
      for (const shop of map.shops) {
        assert.ok(map.buildings[shop.b], 'each chop shop should point to a real business building');
        assert.equal(S.tileW(map, shop.x, shop.y), S.T.PAVE, 'each chop-shop marker should sit at its drive-in entrance');
      }
      for (const store of map.stores) {
        assert.ok(map.buildings[store.b], `${store.type} should reference a real building`);
        assert.equal(S.tileW(map, store.x, store.y), S.T.PAVE, `${store.type} entrance should stand on reachable pavement`);
        assert.ok(!map.shops.some((shop) => shop.b === store.b), `${store.type} should not overlap a chop-shop building`);
      }
    }
  }
}
const repeatA = S.genMap(20261207, { size: 0, islands: 0 }).stores;
const repeatB = S.genMap(20261207, { size: 0, islands: 0 }).stores;
assert.deepEqual(repeatA, repeatB, 'store locations and IDs should be deterministic for a shared map seed');

const seed = 20261207;
const game = S.createGame({ seed, mapSize: 0, islands: 0, bots: 0, peds: 0, traffic: 0, police: false });
for (const car of game.cars.values()) if (car.t <= 7) {
  assert.equal(car.cws.some((ammo) => ammo > 0), false, 'ordinary street cars must not spawn with random vehicle weapons');
  assert.equal(car.up & S.UP.ARMED, 0, 'ordinary street cars must not spawn with a mounted-weapon upgrade');
}
const received = [];
const connection = game.connect((message) => received.push(JSON.parse(message)));
connection.message({ t: 'j', n: 'StoreTester' });
for (let i = 0; i < 24; i++) game.step();
const player = connection.player;
assert.ok(player.alive && player.ped, 'a joined player should spawn before using stores');
assert.ok(player.inv.every((amount) => amount === 0), 'free-roam players must buy their first firearm instead of spawning with a free pistol');
assert.equal(player.w, S.FISTS, 'a new free-roam player starts unarmed with fists');
assert.equal(player.cash, 1800, 'new players receive a spendable wallet separate from score');
assert.equal(player.score, 0, 'initial cash must not be folded into match score');

connection.message({ t: 'a', a: 'I' });
for (let i = 0; i < 2; i++) game.step();
assert.equal(player.story.phase, 'free-roam', 'stores become available in free roam');

const snapshots = () => received.filter((message) => message.t === 's');
const buyEvents = () => snapshots().flatMap((message) => message.ev || []).filter((event) => event[0] === 'bu');
const step = (count = 2) => { for (let i = 0; i < count; i++) game.step(); };
function moveTo(store) {
  player.ped.car = 0; player.ped.z = 0;
  player.ped.x = store.x; player.ped.y = store.y;
}
function enter(store) {
  if (player.interior != null) connection.message({ t: 'a', a: 'e' });
  moveTo(store);
  connection.message({ t: 'a', a: 'e' });
  assert.equal(player.interior, store.id, `Enter should open the ${store.type} interior when close to its doorway`);
}
function latestPurchase() { return buyEvents().at(-1); }

const market = game.map.stores.find((store) => store.type === 'market');
enter(market);
step();
let snap = snapshots().at(-1);
assert.equal(snap.me.interior, market.id, 'the local snapshot should identify the open interior');
assert.ok(!snap.P.some((row) => row[0] === player.id), 'players inside stores should be protected and hidden from street combat');
player.ped.hp = 50;
connection.message({ t: 'a', a: '0' });
assert.equal(player.ped.hp, 75, 'a market snack restores the configured amount of health');
assert.equal(player.cash, 1725, 'successful purchases charge cash without changing score');
assert.equal(player.score, 0, 'purchases and wallet amounts do not alter match score');
step();
assert.equal(latestPurchase()[2], 0, 'the server should report a completed purchase');
assert.equal(snapshots().at(-1).me.cash, 1725, 'the authoritative wallet is present in each player snapshot');

connection.message({ t: 'a', a: '9' });
assert.equal(player.cash, 1725, 'an invalid catalog index cannot charge the wallet');
step();
assert.equal(latestPurchase()[2], 2, 'the server should reject a missing catalog item');
player.ped.hp = 100;
connection.message({ t: 'a', a: '1' });
assert.equal(player.cash, 1725, 'a full-health player cannot spend cash on a redundant medkit');
step();
assert.equal(latestPurchase()[2], 2, 'the server reports full-health items as unavailable');
connection.message({ t: 'a', a: '2' });
assert.equal(player.ped.ar, 40, 'a market armour plate applies its protection');
assert.equal(player.cash, 1505, 'armour purchases debit the listed price');
connection.message({ t: 'a', a: 'e' });
assert.equal(player.interior, null, 'Enter exits a store interior');
const cashOutside = player.cash;
connection.message({ t: 'a', a: '0' });
assert.equal(player.cash, cashOutside, 'numeric weapon shortcuts outside an interior never spend cash');

const armory = game.map.stores.find((store) => store.type === 'armory');
enter(armory);
const pistolAmmo = player.inv[0];
connection.message({ t: 'a', a: '0' });
assert.equal(player.inv[0], pistolAmmo + 80, 'buying the pistol supplies its weapon and the listed rounds');
assert.equal(player.w, 0, 'buying a weapon equips it immediately');
assert.equal(player.cash, 1325, 'the pistol purchase is charged to the separate cash balance');
const armoryItems = S.STORE_CATALOG.armory;
assert.equal(armoryItems.length, 9, 'the armory should sell all nine on-foot weapons');
assert.ok(armoryItems.every((item) => item.kind === 'weapon'), 'armory entries must be weapon purchases, not ammo-only items');
assert.deepEqual(armoryItems.map((item) => item.name === 'DUAL PISTOLS' ? 'DUAL PISTOL' : item.name), S.WEAPONS.map((weapon) => weapon.name), 'armory entries should name every weapon in slots 0 through 8');
assert.deepEqual(armoryItems.map((item) => item.weapon), S.WEAPONS.map((_, index) => index), 'armory entries should cover weapon slots 0 through 8 in order');
player.cash = 12000;
for (let index = 1; index < armoryItems.length; index++) {
  const item = armoryItems[index], before = player.inv[item.weapon] || 0;
  connection.message({ t: 'a', a: String(index) });
  assert.equal(player.inv[item.weapon], Math.min(999, before + item.amount), `${item.name} ammunition should reach weapon slot ${item.weapon}`);
  assert.equal(player.w, item.weapon, 'buying ammunition equips the weapon it belongs to');
}
connection.message({ t: 'a', a: 'e' });

const dealer = game.map.stores.find((store) => store.type === 'dealer');
const nearbyClearSpots = game.map.carSpots.filter((spot) => Math.hypot(spot.x - dealer.x, spot.y - dealer.y) < 1500
  && !S.carHits(game.map, { t: 0, x: spot.x, y: spot.y, a: spot.a }));
assert.ok(nearbyClearSpots.length, 'the test city has a clear car delivery space within walking distance of its dealer');
game.cars.clear(); // isolate the dealer's authoritative delivery placement from ambient city traffic
player.cash = 5000;
enter(dealer);
connection.message({ t: 'a', a: '0' });
const delivered = [...game.cars.values()].find((car) => typeof car.owner === 'string' && car.owner.startsWith('session:'));
assert.ok(delivered, 'a car purchase without a persistent identity should use an explicitly ephemeral session-scoped owner key');
assert.ok(!delivered.owner.endsWith(`:${player.id}`) || delivered.owner.split(':').length > 2, 'a transient player ID alone must not be treated as durable ownership');
assert.equal(delivered.t, 0, 'the first dealer option delivers the coupe model');
assert.equal(player.cash, 3500, 'the dealer charges the coupe price');
step();
assert.equal(latestPurchase()[2], 0, 'successful vehicle delivery is reported to the player');
connection.message({ t: 'a', a: 'e' });

const home = game.map.stores.find((store) => store.type === 'home');
player.cash = 1000;
enter(home);
connection.message({ t: 'a', a: '0' });
assert.equal(player.homeOwned, -1, 'an unaffordable safehouse is not granted');
assert.equal(player.cash, 1000, 'a failed safehouse purchase preserves cash');
step();
assert.equal(latestPurchase()[2], 1, 'the server reports insufficient cash');
player.cash = S.STORE_CATALOG.home[0].price;
connection.message({ t: 'a', a: '0' });
assert.equal(player.homeOwned, home.id, 'the apartment purchase records the safehouse ownership');
assert.equal(player.cash, 0, 'the safehouse purchase is charged exactly once');
player.ped.hp = 25; player.ped.ar = 5; player.ped.fire = 0; player.heat = 40; player.cuff = { until: game.time + 30 };
connection.message({ t: 'a', a: '0' });
assert.equal(player.ped.hp, 100, 'resting at an owned safehouse restores health');
assert.equal(player.ped.ar, 100, 'resting at an owned safehouse restores armour');
assert.equal(player.heat, 0, 'resting at home clears wanted heat');
assert.equal(player.cuff, null, 'resting at home clears an active arrest');
assert.equal(player.cash, 0, 'resting at home is free');
connection.message({ t: 'a', a: 'e' });
player.alive = false; player.respawnAt = game.time;
step(1);
assert.ok(player.alive && player.ped, 'a dead safehouse owner should respawn');
assert.equal(player.ped.x, home.x, 'the owned safehouse becomes the respawn point');
assert.equal(player.ped.y, home.y, 'safehouse respawn uses the same deterministic entrance position');
assert.equal(player.homeOwned, home.id, 'respawning keeps the safehouse ownership');

const nextGame = S.createGame({ seed, mapSize: 0, islands: 0, bots: 0, peds: 0, traffic: 0, police: false });
const transferredMessages = [];
const transferredConnection = nextGame.connect((message) => transferredMessages.push(JSON.parse(message)));
transferredConnection.message({ t: 'j', n: 'TransferredTester', carry: {
  fr: player.frags, de: player.deaths, sc: player.score, cash: player.cash, home: player.homeOwned, story: player.story,
} });
const transferred = transferredConnection.player;
assert.equal(transferred.cash, player.cash, 'cash survives a host handoff');
assert.equal(transferred.homeOwned, home.id, 'safehouse ownership survives a host handoff with the same deterministic map');
for (let i = 0; i < 24; i++) nextGame.step();
assert.ok(transferred.alive && transferred.ped, 'the transferred player should spawn in the new host simulation');
assert.equal(transferred.ped.x, home.x, 'host migration also retains safehouse respawn coordinates');
assert.equal(transferred.ped.y, home.y, 'host migration retains both coordinates of the owned safehouse');

const cappedGame = S.createGame({ seed, mapSize: 0, islands: 0, bots: 0, peds: 0, traffic: 0, police: false });
const cappedConnection = cappedGame.connect(() => {});
cappedConnection.message({ t: 'j', n: 'CappedTester', carry: { cash: Number.MAX_SAFE_INTEGER, home: 999 } });
assert.equal(cappedConnection.player.cash, 999999, 'host handoffs clamp balances to the server wallet cap');
assert.equal(cappedConnection.player.homeOwned, -1, 'invalid transferred safehouse IDs are rejected');

console.log('RoxTown store/economy test passed (deterministic map stores, protected interiors, validated purchases, cars, safehouse respawn, and host handoff).');
