// Headless route-planner regression checks. No browser binary is required.
// Run with: node test/route_planner.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const planck = require('planck');

const root = path.join(__dirname, '..', 'src');
class FakePath2D {
  moveTo() {} lineTo() {} quadraticCurveTo() {} bezierCurveTo() {} closePath() {} arc() {} rect() {}
}
const ctx = {
  console, Math, process, planck, Path2D: FakePath2D,
  performance: { now: () => 0 },
  localStorage: { getItem() { return null; }, setItem() {} },
};
vm.createContext(ctx);
for (const file of ['00_util.js', '05_data.js', '10_course.js', '11_world.js', '12_economy.js', '15_geom.js', '20_physics.js', '30_palette.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), ctx, { filename: file });
}
// The Game constructor is not used here; these tiny stubs satisfy its production test hooks.
vm.runInContext('var SPR = {}; var ART_BOUNDS = {}; function artImg() {} var window = { __w: {}, addEventListener() {} };', ctx);
for (const file of ['70_game.js', '71_road.js']) vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), ctx, { filename: file });
const run = (source, input) => {
  ctx.__testInput = input;
  return JSON.parse(JSON.stringify(vm.runInContext(source, ctx)));
};

const graph = run(`(() => {
  const found = () => true;
  return {
    shortest: route('camp', 'mill', null, found),
    routes: routeAlternatives('camp', 'mill', found, 3),
    hiddenRoutes: routeAlternatives('camp', 'mill', () => false, 3),
    avoidedRoutes: routeAlternatives('camp', 'mill', found, 3, new Set(['e1'])),
    rescueRoutes: routeAlternativesViaEdge('camp', 'mill', 'e3', found, 3),
    rescueAtDestinationRoutes: routeAlternativesViaEdge('camp', 'port', 'e18', found, 3),
    invalidRescueRoutes: routeAlternativesViaEdge('camp', 'mill', 'missing-edge', found, 3),
    edges: EDGES,
  };
})()`, null);
assert.equal(graph.routes.length, 3, 'the camp-to-mill board offers three distinct alternatives');
assert.ok(graph.routes.every(r => r.path[0] === 'camp' && r.path.at(-1) === 'mill'), 'every alternative connects the requested endpoints');
assert.deepEqual(graph.routes.map(r => r.edges.join(',')), [...new Set(graph.routes.map(r => r.edges.join(',')))], 'alternatives are unique');
assert.equal(graph.routes[0].d, graph.shortest.d, 'the first route is the shortest route');
for (let i = 1; i < graph.routes.length; i++) assert.ok(graph.routes[i].d >= graph.routes[i - 1].d, 'alternatives are ordered by distance');
for (const r of graph.routes.concat(graph.hiddenRoutes, graph.avoidedRoutes, graph.rescueRoutes, graph.rescueAtDestinationRoutes)) {
  assert.equal(r.path.length, r.edges.length + 1, 'each route has one more node than road');
  assert.equal(new Set(r.path).size, r.path.length, 'route alternatives are loopless');
  for (let i = 0; i < r.edges.length; i++) {
    const edge = graph.edges[r.edges[i]], a = r.path[i], b = r.path[i + 1];
    assert.ok(edge && ((edge.a === a && edge.b === b) || (edge.a === b && edge.b === a)), 'each road connects adjacent path nodes');
  }
}
assert.ok(graph.hiddenRoutes.every(r => !r.edges.includes('e7')), 'undiscovered secret roads are not exposed');
assert.ok(graph.avoidedRoutes.length && graph.avoidedRoutes.every(r => !r.edges.includes('e1')), 'closed or avoided roads are excluded');
assert.ok(graph.rescueRoutes.length && graph.rescueRoutes.every(r => r.edges.includes('e3')), 'rescue alternatives include the required road');
assert.ok(graph.rescueAtDestinationRoutes.length && graph.rescueAtDestinationRoutes.every(r => r.edges.includes('e18') && r.path.at(-1) === 'port' && new Set(r.path).size === r.path.length), 'a required road ending at the destination does not create a loop through the destination');
assert.deepEqual(graph.invalidRescueRoutes, [], 'unknown required roads do not produce routes');

const planned = run(`(() => {
  const G = Object.create(Game.prototype);
  G.gid = 'cc'; G.data = { clock: 0, wx: null, trucks: { cc: { loc: 'camp', road: null, job: null } } };
  G.settings = { weatherMode: 'fixed' }; G.weather = 'hot'; G.W = WEATHER.hot; G.secret = () => true;
  G.ownsTruck = () => true; G.onItsSide = () => false; G.hud = { toast() {} }; G.openMap = from => { G.openedFrom = from; };
  G.openRoutePlanner({ kind: 'travel', to: 'mill', from: 'camp', mult: 1 });
  const yardPlan = G.routePlan;
  G.data.trucks.cc.road = { edge: 'e1', s: 200, dir: 1 };
  const roadRoutes = G.routePlanCandidates({ kind: 'travel', to: 'mill' });
  G.data.trucks.cc.road = { edge: 'e3', s: 900, dir: 1 };
  G.data.trucks.cc.loc = 'camp';
  const reverseRoutes = G.routePlanCandidates({ kind: 'travel', to: 'camp' });
  const rescueRoutes = G.routePlanCandidates({ kind: 'rescue', to: 'mill', edge: 'e3' });
  return {
    mapFrom: G.openedFrom,
    yard: { from: yardPlan.from, to: yardPlan.to, selected: yardPlan.selected, routes: yardPlan.routes },
    roadRoutes, reverseRoutes, rescueRoutes,
  };
})()`, null);
assert.equal(planned.mapFrom, 'plan', 'opening a destination plan opens the plan map');
assert.equal(planned.yard.from, 'camp'); assert.equal(planned.yard.to, 'mill'); assert.equal(planned.yard.selected, 0);
assert.equal(planned.yard.routes.length, 3, 'planner caps the choices at three viable alternatives');
assert.ok(planned.yard.routes.every(r => r.etaSeconds >= 60 && r.weather.cold === 0 && r.weather.rain === 0), 'estimated times and fixed-weather risks are attached to every option');
assert.ok(planned.roadRoutes.length && planned.roadRoutes.every(r => r.edges[0] === 'e1'), 'a truck left on a road starts each plan with its current road');
assert.ok(planned.roadRoutes.concat(planned.reverseRoutes).every(r => new Set(r.path).size === r.path.length), 'road-start route alternatives do not loop back through the starting junction');
assert.ok(planned.reverseRoutes.length && planned.reverseRoutes.every(r => r.edges[0] === 'e3'), 'a truck can plan in the reverse direction from its current road');
assert.ok(planned.reverseRoutes.every(r => r.path[0] === 'sjct' && r.path[1] === 'fork'), 'reverse road plans orient the path in the direction of travel');
assert.ok(planned.rescueRoutes.length && planned.rescueRoutes.every(r => r.edges.includes('e3')), 'rescue plans include the stranded truck road');

const weather = run(`(() => {
  const G = Object.create(Game.prototype);
  G.data = { clock: 1000, wx: { cur: 'hot', next: 'clear', at: 1180 } };
  G.settings = { weatherMode: 'random' }; G.weather = 'hot'; G.W = WEATHER.hot;
  const before = JSON.stringify(G.data.wx), short = G.forecastWeather(1200), long = G.forecastWeather(7200), again = G.forecastWeather(7200);
  G.settings.weatherMode = 'fixed'; G.weather = 'snow'; G.W = WEATHER.snow; const snow = G.forecastWeather(3600);
  G.weather = 'rain'; G.W = WEATHER.rain; const rain = G.forecastWeather(3600);
  return { short, long, again, snow, rain, wxUnchanged: before === JSON.stringify(G.data.wx) };
})()`, null);
assert.equal(weather.short.samples, 512, 'random-weather risk uses deterministic Monte Carlo samples');
assert.deepEqual(weather.long, weather.again, 'identical weather state and horizon give identical estimates');
assert.ok(weather.long.cold >= weather.short.cold && weather.long.rain >= weather.short.rain, 'longer exposure cannot reduce risk in the same forecast samples');
assert.equal(weather.snow.cold, 100); assert.equal(weather.snow.rain, 0);
assert.equal(weather.rain.cold, 0); assert.equal(weather.rain.rain, 100);
assert.equal(weather.wxUnchanged, true, 'forecasting does not mutate the live saved weather state');

const routeTrip = (edges, closed = [], rescue = null) => run(`(() => {
  const follower = createTripRouteFollower(__testInput.edges);
  const trip = new Trip('camp', {
    dest: 'mill', mode: 'travel', found: () => true,
    closed: __testInput.closed.length ? new Set(__testInput.closed) : null,
    rescue: __testInput.rescue,
    onEdge: option => follower.onEdge(option),
  });
  let guard = 0;
  while (trip.pending && guard++ < 128) if (!follower.choose(trip)) break;
  return {
    edges: trip.c.legs.filter(leg => leg.kind === 'edge').map(leg => leg.edge),
    decisions: trip.decisions.map(decision => decision.edge),
    pending: !!trip.pending, done: trip.done, guard,
  };
})()`, { edges, closed, rescue });
const chosenRoute = planned.yard.routes[1].edges;
const built = routeTrip(chosenRoute);
assert.deepEqual(built.edges, chosenRoute, 'the selected map route is the course actually assembled');
assert.equal(built.pending, false, 'preselected destination routes settle every fork before driving');
assert.equal(built.done, true, 'the assembled route reaches its destination');
const fallback = routeTrip(chosenRoute, ['e3']);
assert.equal(fallback.pending, false, 'a closed planned road falls back without leaving a fork card pending');
assert.ok(fallback.done && !fallback.edges.includes('e3'), 'closed planned roads are replaced by an open route to the destination');
const rescueRoute = routeTrip(planned.rescueRoutes[0].edges, [], { edge: 'e3', s: 500 });
assert.equal(rescueRoute.pending, false, 'rescue route choices are settled before departure');
assert.ok(rescueRoute.done && rescueRoute.edges.includes('e3'), 'the built rescue route passes the stranded truck');

const freeDrive = run(`(() => {
  const trip = new Trip('camp', { mode: 'free', found: () => true });
  const first = defaultForkOption(trip);
  const follower = createTripRouteFollower(null);
  if (!follower.choose(trip)) throw new Error('default free-drive fork could not be resolved');
  return { first: first.edge, decision: trip.decisions[0].edge, pending: !!trip.pending };
})()`, null);
assert.equal(freeDrive.first, freeDrive.decision, 'free drives resolve a fork deterministically instead of stopping for a card');
const blockedFork = run(`(() => {
  const trip = { pending: { x: 42, opts: [] }, c: { cut: null, truncate(x) { this.cut = x; } }, deadEnd() { this.dead = true; } };
  const G = Object.create(Game.prototype); G.trip = trip; G.forkHold = true;
  G.R = { bg: { setZones(course) { this.course = course; } } }; G.hud = { hideFork() { this.hidden = true; } };
  return { resolved: G.autoChooseFork(), pending: !!trip.pending, deadEnd: !!trip.dead, cut: trip.c.cut, released: !G.forkHold, hidden: G.hud.hidden };
})()`, null);
assert.deepEqual(blockedFork, { resolved: true, pending: false, deadEnd: true, cut: 42, released: true, hidden: true }, 'a fork with no open roads becomes a visible road-end state rather than silently braking forever');

console.log('Route-planner regressions passed: unique alternatives, required rescue road, current-road starts, deterministic weather risks, selected-route assembly, closed-road fallback, and card-free defaults.');
