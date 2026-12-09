// Browser regression for the impact flash on image-rendered trucks (Polaris pickup).
// Build first, then run: node test/impact_visual.js
const assert = require('node:assert/strict');
const puppeteer = require('puppeteer-core');
const path = require('node:path');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

(async () => {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_BIN || '/usr/bin/google-chrome',
    headless: 'new',
    args: ['--no-sandbox', '--use-gl=swiftshader'],
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 960, height: 540, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('file://' + path.join(__dirname, '..', 'dist', 'index.html'));
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await sleep(700);

    const impact = await page.evaluate(() => {
      __z.start({ truck: 'cc', job: 'travel', to: 'mill', roads: ['e1'], weather: 'clear', time: 'noon' });
      __z.teleport(__z.roadX('e1', 120));
      const truck = __game.truck, art = __game.R.art;
      window.__impactDraws = 0;
      const drawMark = art.impactMark;
      art.impactMark = function (ctx, tr, L) {
        if (tr === truck && tr.hitT > 0 && tr.hitPoint) window.__impactDraws++;
        return drawMark.call(this, ctx, tr, L);
      };
      const point = truck.chassis.getWorldPoint(planck.Vec2(0.8, 0.85));
      const contact = { getWorldManifold() { return { points: [point] }; } };
      truck.impact({ p: 'cab' }, contact, { normalImpulses: [truck.mass * 2] });
      return { damage: truck.damage, hitT: truck.hitT, hitPoint: truck.hitPoint };
    });
    await sleep(100);
    const draws = await page.evaluate(() => window.__impactDraws);
    assert.ok(impact.damage > 0, 'a hard impact damages the pickup body');
    assert.ok(impact.hitT > 0 && impact.hitPoint, 'the impact records a transient point on the body');
    assert.ok(draws > 0, 'the image-rendered pickup draws its impact flash');
    assert.deepEqual(errors, [], 'the browser reports no runtime errors');
    console.log(`Pickup impact flash rendered ${draws} frame(s); damage ${impact.damage.toFixed(2)}%`);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
