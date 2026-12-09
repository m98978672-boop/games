'use strict';

const assert = require('node:assert/strict');
const S = require('../shared/game.js');
const originalRandom = Math.random;
const ROAD_CLEARANCE_LIMIT = 16.5; // about half the width of the widest traffic vehicle; tolerates tight turns at the curb
const DIRECTIONS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const scenarios = [
  { seed: 1, size: 0, islands: 0, randomSeed: 123456, ticks: 900, name: 'small-grid passing', expectPassing: true, expectSuccessfulPass: true },
  { seed: 456, size: 0, islands: 2, randomSeed: 123456, ticks: 1200, name: 'the existing two-river route' },
  { seed: 42, size: 2, islands: 2, randomSeed: 314159, ticks: 1200, name: 'the existing large-city route' },
  { seed: 713, size: 0, islands: 0, randomSeed: 919191, ticks: 1200, name: 'small-grid waypoint control' },
  { seed: 730, size: 0, islands: 1, randomSeed: 919192, ticks: 1200, name: 'the one-river bridge and waterfront-map regression', expectPassing: true, expectWaypoint: true, expectBridge: true, expectWaterfrontCaps: true },
  { seed: 747, size: 0, islands: 2, randomSeed: 919193, ticks: 1200, name: 'the two-river waterfront regression' },
  { seed: 814, size: 1, islands: 0, randomSeed: 919228, ticks: 1200, name: 'medium bridged-grid routing' },
  { seed: 831, size: 1, islands: 1, randomSeed: 919229, ticks: 1200, name: 'the medium one-river regression' },
  { seed: 848, size: 1, islands: 2, randomSeed: 919230, ticks: 1200, name: 'medium two-river routing' },
  { seed: 915, size: 2, islands: 0, randomSeed: 919265, ticks: 1200, name: 'large bridged-grid routing' },
  { seed: 932, size: 2, islands: 1, randomSeed: 919266, ticks: 1200, name: 'large one-river routing' },
  { seed: 949, size: 2, islands: 2, randomSeed: 919267, ticks: 1200, name: 'large two-river routing' },
];

function roadClearance(map, x, y) {
  const tx = Math.floor(x / S.TILE), ty = Math.floor(y / S.TILE);
  let best = Infinity;
  for (let gy = ty - 2; gy <= ty + 2; gy++) for (let gx = tx - 2; gx <= tx + 2; gx++) {
    if (S.tile(map, gx, gy) !== S.T.ROAD) continue;
    const dx = Math.max(gx * S.TILE - x, 0, x - (gx + 1) * S.TILE);
    const dy = Math.max(gy * S.TILE - y, 0, y - (gy + 1) * S.TILE);
    best = Math.min(best, Math.hypot(dx, dy));
  }
  return best;
}

function onBridge(map, x, y) {
  const tx = Math.floor(x / S.TILE), ty = Math.floor(y / S.TILE);
  return (map.bridges || []).some((bridge) =>
    tx >= bridge.x && tx < bridge.x + 2 && ty >= bridge.y && ty < bridge.y + 2);
}

try {
  for (const scenario of scenarios) {
    Math.random = S.rng(scenario.randomSeed);
    const game = S.createGame({
      seed: scenario.seed,
      mapSize: scenario.size,
      islands: scenario.islands,
      bots: 0,
      peds: 0,
      traffic: 8,
      police: false,
    });
    const connection = game.connect(() => {});
    connection.message({ t: 'j', n: 'TrafficTest', c: S.PLAYER_COLORS[0] });
    let trafficFrames = 0, peakTraffic = 0;
    let sawPassing = false, sawSuccessfulPass = false, sawWaypoint = false, sawBridge = false;
    const previousWaypoint = new Map(), passByCar = new Map();

    for (let tick = 0; tick < scenario.ticks; tick++) {
      game.step();
      let traffic = 0;
      for (const car of game.cars.values()) {
        if (!car.ai) continue;
        traffic++;
        trafficFrames++;
        assert.ok(!car.ai.lost, `traffic lost its road route while ${scenario.name} (tick ${tick})`);
        const clearance = roadClearance(game.map, car.x, car.y);
        assert.ok(
          clearance <= ROAD_CLEARANCE_LIMIT,
          `traffic car ${car.id} strayed ${clearance.toFixed(1)} units from asphalt while ${scenario.name} (tick ${tick})`,
        );

        if (car.ai.pass) {
          sawPassing = true;
          const obstacle = game.cars.get(car.ai.pass);
          if (obstacle) {
            let pass = passByCar.get(car.id);
            if (!pass || pass.obstacle !== obstacle.id) {
              const [dx, dy] = DIRECTIONS[car.ai.d];
              pass = { obstacle: obstacle.id, dx, dy };
              passByCar.set(car.id, pass);
            }
            const dx = car.x - obstacle.x, dy = car.y - obstacle.y;
            const ahead = dx * pass.dx + dy * pass.dy;
            const side = Math.abs(dx * pass.dy - dy * pass.dx);
            const C = S.CARS[car.t], O = S.CARS[obstacle.t];
            if (ahead > (C.len + O.len) / 2 && side > (C.wid + O.wid) / 2) sawSuccessfulPass = true;
          }
        } else passByCar.delete(car.id);
        if (onBridge(game.map, car.x, car.y)) sawBridge = true;
        const oldWaypoint = previousWaypoint.get(car.id);
        if (oldWaypoint && (oldWaypoint[0] !== car.ai.tx || oldWaypoint[1] !== car.ai.ty)) sawWaypoint = true;
        previousWaypoint.set(car.id, [car.ai.tx, car.ai.ty]);

        for (const [x, y] of car.ai.path || []) {
          assert.equal(
            S.tile(game.map, x, y),
            S.T.ROAD,
            `traffic car ${car.id} planned a non-road waypoint [${x},${y}] while ${scenario.name} (tick ${tick})`,
          );
        }
      }
      peakTraffic = Math.max(peakTraffic, traffic);
      if (tick % 500 === 0) connection.message({ t: 'pi', r: 0 });
    }

    assert.ok(peakTraffic > 0, `the simulation should create traffic while ${scenario.name}`);
    assert.ok(trafficFrames > 100, `traffic should remain active while ${scenario.name}`);
    if (scenario.expectPassing) assert.ok(sawPassing, `traffic should attempt to pass parked cars while ${scenario.name}`);
    if (scenario.expectSuccessfulPass) assert.ok(sawSuccessfulPass, `traffic should clear a parked car while ${scenario.name}`);
    if (scenario.expectWaypoint) assert.ok(sawWaypoint, `traffic should advance its route waypoints while ${scenario.name}`);
    if (scenario.expectBridge) assert.ok(sawBridge, `traffic should cross a bridge while ${scenario.name}`);
    if (scenario.expectWaterfrontCaps) {
      const ends = game.map.riverEnds || [];
      assert.ok(ends.length > 0, `the one-river map should retain explicit waterfront road caps while ${scenario.name}`);
      for (const end of ends) {
        assert.equal(S.tile(game.map, end.x, end.y), S.T.ROAD, 'each waterfront marker remains on its drivable road tile');
        const [dx, dy] = DIRECTIONS[end.d];
        assert.equal(S.tile(game.map, end.x + dx, end.y + dy), S.T.WATER, 'each waterfront cap faces an actual water tile');
      }
    }
  }
} finally {
  Math.random = originalRandom;
}

console.log('RoxTown traffic tests passed (12 seeded routes, passing, waypoint progression, bridges, and waterfront caps).');
