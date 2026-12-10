// Browser regression for accumulated snow on trucks rendered from picture sprites (the drawImg path).
const assert = require('node:assert/strict');
const puppeteer = require('puppeteer-core');
const path = require('node:path');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

(async () => {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_BIN || '/usr/bin/google-chrome',
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader'],
  });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setViewport({ width: 960, height: 540, deviceScaleFactor: 1 });
    await page.goto('file://' + path.join(__dirname, '..', 'dist', 'index.html'));
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.waitForFunction(() => window.__game && window.__game.R && window.__z);
    await page.evaluate(() => {
      __z.start({ truck: 'cc', job: 'travel', to: 'mill', roads: ['e1'], weather: 'clear', time: 'noon' });
      __z.teleport(__z.roadX('e1', 120));
      const truck = __game.truck, art = __game.R.art;
      truck.snowBuild = 0; truck.cfg.dirt = 0.8; truck.snowSplash = 0.65;
      window.__artDraws = 0; window.__snowCalls = 0; window.__snowCaps = 0; window.__snowAmounts = []; window.__truckCoatings = 0;
      const drawImg = art.drawImg, snowOnArt = art.snowOnArt, snowCap = art.snowCap, coating = art.coating;
      art.drawImg = function (...args) {
        if (args[3] === truck) window.__artDraws++;
        return drawImg.apply(this, args);
      };
      art.snowOnArt = function (ctx, P, tr, amount) {
        if (tr === truck) { window.__snowCalls++; window.__snowAmounts.push(amount); }
        return snowOnArt.call(this, ctx, P, tr, amount);
      };
      art.snowCap = function (ctx, P, ...args) {
        if (window.__game.truck === truck) window.__snowCaps++;
        return snowCap.call(this, ctx, P, ...args);
      };
      art.coating = function (ctx, R, P, tr) {
        if (tr === truck) window.__truckCoatings++;
        return coating.call(this, ctx, R, P, tr);
      };
      truck.snowBuild = 0.9;
    });
    await page.waitForFunction(() => window.__snowCalls > 0 && window.__snowCaps >= 2, { timeout: 5000 });
    await sleep(120);
    const result = await page.evaluate(() => ({
      truck: __game.truck.id,
      snowBuild: __game.truck.snowBuild,
      artDraws: window.__artDraws,
      snowCalls: window.__snowCalls,
      snowCaps: window.__snowCaps,
      coatingCalls: window.__truckCoatings,
      amounts: window.__snowAmounts,
    }));
    assert.equal(result.truck, 'cc', 'the art-rendered pickup was used for the test');
    assert.ok(result.snowBuild >= 0.89, 'the accumulated snow level remains active');
    assert.ok(result.artDraws > 0, 'the truck uses the cached picture-sprite draw path');
    assert.ok(result.snowCalls > 0, 'drawImg overlays snow on the art-rendered body');
    assert.ok(result.snowCaps >= 2, 'snow caps are drawn on the cab and hood');
    assert.ok(result.coatingCalls > 0, 'the picture-rendered truck receives its own grime and wheel-snow coating');
    assert.ok(result.amounts.every(amount => amount >= 0.89), 'the snow overlay uses the truck accumulation amount');
    await page.evaluate(() => {
      __z.start({ truck: 'skt', job: 'logs', to: 'mill', roads: ['e1'], weather: 'clear', time: 'noon' });
      const trailer = __game.truck.semi, art = __game.R.art, coating = art.coating, snowCap = art.snowCap;
      trailer.cfg.dirt = 0.8; trailer.snowBuild = 0.75; trailer.snowSplash = 0.65;
      window.__coatedTrailer = trailer; window.__trailerCoatings = 0; window.__trailerSnowCaps = 0; window.__drawingCoatedTrailerFront = false;
      art.coating = function (ctx, R, P, tr) {
        if (tr === window.__coatedTrailer) window.__trailerCoatings++;
        return coating.call(this, ctx, R, P, tr);
      };
      for (const name of ['trfFront', 'trlFront', 'trtFront', 'trpFront']) {
        const front = art[name];
        art[name] = function (ctx, R, P, tr, ...args) {
          const wasDrawing = window.__drawingCoatedTrailerFront;
          if (tr === window.__coatedTrailer) window.__drawingCoatedTrailerFront = true;
          try { return front.call(this, ctx, R, P, tr, ...args); }
          finally { window.__drawingCoatedTrailerFront = wasDrawing; }
        };
      }
      art.snowCap = function (ctx, P, ...args) {
        if (window.__drawingCoatedTrailerFront && args[3] > 0) window.__trailerSnowCaps++;
        return snowCap.call(this, ctx, P, ...args);
      };
    });
    await page.waitForFunction(() => window.__trailerCoatings > 0 && window.__trailerSnowCaps > 0, { timeout: 5000 });
    const trailerCoating = await page.evaluate(() => ({
      id: window.__coatedTrailer.id, dirt: window.__coatedTrailer.cfg.dirt,
      snowBuild: window.__coatedTrailer.snowBuild, snowSplash: window.__coatedTrailer.snowSplash,
      coatings: window.__trailerCoatings, snowCaps: window.__trailerSnowCaps,
    }));
    assert.equal(trailerCoating.id, 'tr_logs', 'the tractor test actually has an attached log trailer');
    assert.ok(trailerCoating.coatings > 0, 'the renderer paints accumulated grime and wheel-thrown snow on the trailer');
    assert.ok(trailerCoating.snowCaps > 0, 'fresh snow is drawn on exposed log-trailer rails');
    assert.ok(trailerCoating.snowBuild >= 0.74 && trailerCoating.snowSplash >= 0.64, 'the log trailer retains independent dirt and snow buildup');
    await page.evaluate(() => {
      __z.start({ truck: 'skt', job: 'pulp', to: 'mill', roads: ['e1'], weather: 'clear', time: 'noon' });
      const trailer = __game.truck.semi;
      trailer.cfg.dirt = 0.8; trailer.snowBuild = 0.75; trailer.snowSplash = 0.65;
      window.__coatedTrailer = trailer; window.__trailerCoatings = 0; window.__trailerSnowCaps = 0;
    });
    await page.waitForFunction(() => window.__trailerCoatings > 0 && window.__trailerSnowCaps > 0, { timeout: 5000 });
    const flatbedCoating = await page.evaluate(() => ({
      id: window.__coatedTrailer.id, items: window.__coatedTrailer.itemsOn(),
      dirt: window.__coatedTrailer.cfg.dirt, snowBuild: window.__coatedTrailer.snowBuild,
      snowSplash: window.__coatedTrailer.snowSplash, coatings: window.__trailerCoatings,
      snowCaps: window.__trailerSnowCaps,
    }));
    assert.equal(flatbedCoating.id, 'tr_flat', 'the second test uses the flatbed trailer');
    assert.ok(flatbedCoating.items > 0, 'the flatbed is loaded, so its exposed deck coating is exercised');
    assert.ok(flatbedCoating.coatings > 0 && flatbedCoating.snowCaps > 0, 'grime and fresh snow render on the exposed flatbed behind its cargo');
    assert.ok(flatbedCoating.snowBuild >= 0.74 && flatbedCoating.snowSplash >= 0.64, 'the loaded flatbed retains independent dirt and snow buildup');
    const trackMaterials = await page.evaluate(() => {
      const wr = __game.R.wr;
      const makeTruck = surf => ({
        engineOn: false, inGarage: true, r: 0.575,
        chassis: { getLinearVelocity: () => ({ x: 3, y: 0 }) },
        wheels: [{ touch: true, surf, slip: 0, body: {
          getAngularVelocity: () => 0,
          getPosition: () => ({ x: 0, y: 0 }),
          getLinearVelocity: () => ({ x: 0, y: 0 }),
        } }],
      });
      const env = { wind: 0, temp: -8, wet: 0.8 };
      const course = { hAt: () => 0 };
      // Surface indices mirror the module-private enum in src/10_course.js.
      wr.parts.length = 0;
      wr.updateParticles(0.3, [makeTruck(0)], env, course);
      const snowTracks = wr.parts.filter(p => p.k === 'track' && p.mat === 'snow').length;
      wr.parts.length = 0;
      wr.updateParticles(0.3, [makeTruck(8)], env, course);
      const mudTracks = wr.parts.filter(p => p.k === 'track' && p.mat === 'mud').length;
      wr.parts.length = 0;
      wr.updateParticles(0.3, [makeTruck(7)], env, course);
      return { snowTracks, mudTracks, hardTracks: wr.parts.filter(p => p.k === 'track').length };
    });
    assert.ok(trackMaterials.snowTracks > 0, 'soft snow leaves visible wheel marks');
    assert.ok(trackMaterials.mudTracks > 0, 'mud leaves visible wheel marks');
    assert.equal(trackMaterials.hardTracks, 0, 'hard slabs are not churned into wheel marks');
    const pool = await page.evaluate(() => {
      const wr = __game.R.wr; wr.parts.length = 0;
      for (let i = 0; i < 240; i++) wr.spawn({ k: 'track', t: i, life: 24 });
      wr.spawn({ k: 'smoke', t: 0, life: 1 });
      return { tracks: wr.parts.filter(p => p.k === 'track').length, smoke: wr.parts.some(p => p.k === 'smoke'), total: wr.parts.length };
    });
    assert.equal(pool.tracks, 160, 'the rolling wheel-mark trail stays within its own particle budget');
    assert.equal(pool.smoke, true, 'wheel tracks leave capacity for smoke and other world effects');
    assert.ok(pool.total < 320, 'track particles do not fill the shared effects pool');
    assert.deepEqual(errors, [], 'the browser reports no runtime errors');
    console.log(`Art-rendered pickup snow overlay: ${result.snowCalls} frames, ${result.snowCaps} visible cap draws; track pool capped at ${pool.tracks}.`);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
