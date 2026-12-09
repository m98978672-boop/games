'use strict';

const assert = require('node:assert/strict');
const S = require('../shared/game.js');

const game = S.createGame({ seed: 20261207, mapSize: 0, islands: 0, bots: 0, peds: 0, traffic: 0, police: false });
const map = game.map, W = map.w, H = map.h, N = W * H;
const startTile = [173, 116], goalTile = [122, 142];
const start = [(startTile[0] + 0.5) * S.TILE, (startTile[1] + 0.5) * S.TILE];
const goal = [(goalTile[0] + 0.5) * S.TILE, (goalTile[1] + 0.5) * S.TILE];

function roadDistances(origin) {
  const dist = new Int32Array(N).fill(-1), queue = new Int32Array(N);
  let head = 0, tail = 0;
  dist[origin] = 0; queue[tail++] = origin;
  while (head < tail) {
    const c = queue[head++], x = c % W, y = (c / W) | 0;
    for (const n of [x > 0 ? c - 1 : -1, x + 1 < W ? c + 1 : -1, y > 0 ? c - W : -1, y + 1 < H ? c + W : -1]) {
      if (n < 0 || dist[n] >= 0 || map.tiles[n] !== S.T.ROAD) continue;
      dist[n] = dist[c] + 1; queue[tail++] = n;
    }
  }
  return dist;
}
function routeTurns(path, initialDir = -1) {
  let turns = 0, previous = initialDir;
  for (let i = 1; i < path.length; i++) {
    const dx = Math.sign(path[i][0] - path[i - 1][0]), dy = Math.sign(path[i][1] - path[i - 1][1]);
    const dir = dx > 0 ? 0 : dy > 0 ? 1 : dx < 0 ? 2 : 3;
    if (previous >= 0 && dir !== previous) turns++;
    previous = dir;
  }
  return turns;
}

const startIdx = startTile[1] * W + startTile[0], goalIdx = goalTile[1] * W + goalTile[0];
const fromStart = roadDistances(startIdx), fromGoal = roadDistances(goalIdx), shortest = fromStart[goalIdx];
assert.ok(shortest > 0, 'the seeded test endpoints should be road-connected');
const path = game._roadPath(...start, ...goal, 0, 5);
assert.ok(path && path.length, 'the vehicle route planner should find a road route');
assert.deepEqual(path, game._roadPath(...start, ...goal, 0, 5), 'route selection should stay deterministic for the same map and heading');
assert.deepEqual(path[0], start, 'the route should begin on the projected source road tile');
assert.deepEqual(path.at(-1), goal, 'the route should end on the projected destination road tile');
for (const [x, y] of path) assert.equal(S.tileW(map, x, y), S.T.ROAD, 'land vehicles must remain on the road graph');

// Among the shortest routes, calculate the minimum possible number of turns for the same east-facing approach.
// The vehicle-aware planner should choose a slightly longer but smoother street route for this known junction pattern.
const shortestLayers = Array.from({ length: shortest + 1 }, () => []);
for (let idx = 0; idx < N; idx++) if (fromStart[idx] >= 0 && fromStart[idx] <= shortest && fromStart[idx] + fromGoal[idx] === shortest) shortestLayers[fromStart[idx]].push(idx);
const INF = 0x3fffffff, turnStates = new Int32Array(N * 4).fill(INF);
turnStates[startIdx * 4] = 0;
for (let depth = 0; depth < shortest; depth++) for (const c of shortestLayers[depth]) {
  const x = c % W, y = (c / W) | 0;
  for (let oldDir = 0; oldDir < 4; oldDir++) {
    const before = turnStates[c * 4 + oldDir];
    if (before === INF) continue;
    for (const [n, dir] of [[x + 1 < W ? c + 1 : -1, 0], [y + 1 < H ? c + W : -1, 1], [x > 0 ? c - 1 : -1, 2], [y > 0 ? c - W : -1, 3]]) {
      if (n < 0 || fromStart[n] !== depth + 1 || fromStart[n] + fromGoal[n] !== shortest) continue;
      turnStates[n * 4 + dir] = Math.min(turnStates[n * 4 + dir], before + (oldDir === dir ? 0 : 1));
    }
  }
}
const fewestShortestTurns = Math.min(...Array.from({ length: 4 }, (_, dir) => turnStates[goalIdx * 4 + dir]));
assert.ok(path.length - 1 > shortest, 'route planning should not simply take the fewest road tiles');
assert.ok(routeTurns(path, 0) < fewestShortestTurns, 'longer route should reduce junction turns for smoother vehicle handling from the same east-facing approach');

console.log('RoxTown navigation test passed (road-only routes prefer smooth streets over shortest tile-count paths).');
