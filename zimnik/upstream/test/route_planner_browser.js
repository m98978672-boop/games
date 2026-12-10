// Route-planning map, automatic fork decisions, route alternatives and weather-risk regression checks.
// Run with: node test/route_planner_browser.js (requires Chrome and the latest dist/ build)
const assert = require('node:assert/strict');
const puppeteer = require('puppeteer-core');
const path = require('node:path');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

(async () => {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_BIN || '/usr/bin/google-chrome',
    headless: 'new', args: ['--no-sandbox', '--use-gl=swiftshader'],
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1024, height: 600, deviceScaleFactor: 1, isMobile: true, hasTouch: true, isLandscape: true });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('file://' + path.join(__dirname, '..', 'dist', 'index.html'));
    await page.evaluate(() => localStorage.clear()); await page.reload();
    await page.waitForFunction(() => !!window.__game, { timeout: 10000 });

    const graph = await page.evaluate(() => {
      const paths = __w.routeAlternatives('camp', 'mill', () => true, 3);
      const rescue = __w.routeAlternativesViaEdge('camp', 'mill', 'e3', () => true, 3);
      return {
        paths: paths.map(r => ({ d: r.d, path: r.path, edges: r.edges })),
        rescue: rescue.map(r => ({ d: r.d, path: r.path, edges: r.edges })),
      };
    });
    assert.ok(graph.paths.length >= 2, 'camp-to-mill should expose more than one viable route');
    assert.ok(graph.paths.length <= 3, 'planner caps the choice at three routes');
    assert.deepEqual(graph.paths.map(r => r.edges.join(',')), [...new Set(graph.paths.map(r => r.edges.join(',')))], 'route options are unique');
    for (let i = 1; i < graph.paths.length; i++) assert.ok(graph.paths[i].d >= graph.paths[i - 1].d, 'alternatives are ordered by distance');
    for (const r of graph.paths) {
      assert.equal(r.path.length, r.edges.length + 1, 'each route has one more node than road');
      for (let i = 0; i < r.edges.length; i++) {
        const e = await page.evaluate(id => __w.EDGES[id], r.edges[i]);
        const a = r.path[i], b = r.path[i + 1];
        assert.ok((e.a === a && e.b === b) || (e.a === b && e.b === a), 'path edges connect their adjacent nodes');
      }
    }
    assert.ok(graph.rescue.length && graph.rescue.every(r => r.edges.includes('e3')), 'rescue routes pass over the required road');

    const forecasts = await page.evaluate(() => {
      const G = __game;
      G.settings.weatherMode = 'fixed'; G.weather = 'hot'; G.W = WEATHER.hot;
      const hot = G.forecastWeather(3600);
      G.weather = 'snow'; G.W = WEATHER.snow;
      const snow = G.forecastWeather(3600);
      G.weather = 'rain'; G.W = WEATHER.rain;
      const rain = G.forecastWeather(3600);
      G.settings.weatherMode = 'random'; G.weather = 'hot'; G.W = WEATHER.hot;
      G.data.wx = { cur: 'hot', next: 'clear', at: G.clock + 180 };
      const short = G.forecastWeather(1200), long = G.forecastWeather(7200), again = G.forecastWeather(7200);
      return { hot, snow, rain, short, long, again };
    });
    assert.deepEqual([forecasts.hot.cold, forecasts.hot.rain], [0, 0], 'fixed hot weather has no below-zero or rain risk');
    assert.deepEqual([forecasts.snow.cold, forecasts.snow.rain], [100, 0], 'fixed snowfall has below-zero risk only');
    assert.deepEqual([forecasts.rain.cold, forecasts.rain.rain], [0, 100], 'fixed rain has rain risk only');
    assert.deepEqual(forecasts.long, forecasts.again, 'forecast percentages are stable for the same current weather state');
    assert.ok(forecasts.long.cold >= forecasts.short.cold && forecasts.long.rain >= forecasts.short.rain, 'risk does not decrease when the estimated trip gets longer');

    await page.evaluate(() => {
      const G = __game;
      Math.random = () => 0.99; // avoid a surprise closed-road event in this deterministic UI check
      G.weather = 'clear'; G.W = WEATHER.clear; G.data.wx = { cur: 'clear', next: 'overcast', at: G.clock + 120 };
      G.settings.weatherMode = 'random'; G.state = 'hub'; G.openJobs(); G.jobSel = 'go:mill'; G.hud.showJobs();
    });
    assert.match(await page.$eval('#oStart', e => e.textContent), /Plan route/, 'destination jobs explicitly invite route planning');
    await page.click('#oStart');
    await page.waitForSelector('#mPlanStart', { timeout: 15000 });
    await page.waitForFunction(() => __game.hud.mapView && __game.hud.mapView.planHits.length >= 2, { timeout: 15000 });
    const panel = await page.evaluate(() => ({
      count: document.querySelectorAll('.mroute').length,
      cards: [...document.querySelectorAll('.mroute')].map(e => ({ text: e.textContent, risks: [...e.querySelectorAll('.mrisk b')].map(q => q.textContent) })),
      routes: __game.routePlan.routes.map(r => r.edges),
      pin: (() => {
        const m = __game.hud.mapView, h = m.planHits.find(p => p.route === 1), b = m.cv.getBoundingClientRect();
        return h && [b.left + h.x / m.dpr, b.top + h.y / m.dpr];
      })(),
    }));
    assert.ok(panel.count >= 2, 'map presents multiple route choices');
    assert.ok(panel.cards.every(card => card.risks.length === 2 && card.risks.every(value => /^\d+%$/.test(value))), 'each route card shows cold and rain probabilities');
    assert.ok(panel.pin, 'route alternatives receive automatically placed map pins');
    await page.mouse.click(panel.pin[0], panel.pin[1]);
    await page.waitForFunction(() => __game.routePlan.selected === 1, { timeout: 3000 });
    const chosen = await page.evaluate(() => __game.routePlan.routes[1].edges);
    await page.click('#mPlanStart');
    await page.waitForFunction(() => __game.state === 'drive', { timeout: 10000 });
    const drive = await page.evaluate(() => ({
      edges: __game.trip.c.legs.filter(l => l.kind === 'edge').map(l => l.edge),
      pending: !!__game.trip.pending,
      card: !document.getElementById('fork').hidden,
    }));
    assert.deepEqual(drive.edges, chosen, 'the drive starts on the map-selected route');
    assert.equal(drive.pending, false, 'all destination forks were settled before departure');
    assert.equal(drive.card, false, 'no unexpected fork card appears at departure');
    assert.deepEqual(errors, [], 'route planner has no browser exceptions');
    console.log('route planner passed:', graph.paths.length, 'routes; fixed and Markov weather forecasts; map-pin selection; no fork card');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
