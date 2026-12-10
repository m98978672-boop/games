// Browser regression: accumulated snow fades into every ground material instead of ending at a hard layer seam.
const assert = require('node:assert/strict');
const path = require('node:path');
const puppeteer = require('puppeteer-core');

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
    await page.goto('file://' + path.join(__dirname, '..', 'dist', 'index.html'));
    await page.waitForFunction(() => window.__game && __game.R && __game.R.wr);
    const samples = await page.evaluate(() => {
      const snow = [242, 246, 248], renderer = __game.R.wr;
      const paint = (surface, ground, amount = 0.2) => {
        const canvas = document.createElement('canvas'); canvas.width = 110; canvas.height = 100;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.setTransform(100, 0, 0, -100, 10, 30);
        ctx.fillStyle = `rgb(${ground.join(',')})`; ctx.fillRect(-0.2, -0.7, 1.1, 0.7);
        const course = { y: new Float64Array([0, 0, 0]), s: new Uint8Array([surface, surface, surface]) };
        const palette = { snow, fogc: [200, 210, 220], fogL: { world: 0 } };
        renderer.drawSnowCover(ctx, course, palette, 0, 2, i => i * 0.5, amount);
        return [31, 34, 38, 42, 46, 49].map(y => Array.from(ctx.getImageData(35, y, 1, 1).data).slice(0, 3));
      };
      // Representative day-palette surface band colours from WorldRenderer.band.
      const bandColors = [
        snow, snow, [196, 227, 238], [138, 129, 119], snow,
        [123, 118, 113], [122, 87, 57], [161, 158, 150], [114, 80, 57],
      ];
      const materials = Array.from({ length: 9 }, (_, surface) => ({
        surface,
        ground: bandColors[surface],
        amount: surface === 2 ? 0.25 : 0.2,
        alreadySnow: surface === 0 || surface === 1 || surface === 4,
      }));
      return materials.map(material => ({ ...material, pixels: paint(material.surface, material.ground, material.amount) }));
    });
    const luminance = rgb => 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2];
    for (const material of samples) {
      const light = material.pixels.map(luminance);
      if (material.alreadySnow) {
        assert.ok(material.pixels.every(rgb => Math.max(...rgb.map((channel, i) => Math.abs(channel - [242, 246, 248][i]))) <= 2), `fresh snow merges with underlying snow material ${material.surface}`);
      } else if (material.surface === 2) {
        assert.ok(light[0] > light[2] && light[2] > light[5], 'snow fades across the thinner ice cover without a hard edge');
        assert.ok(light[5] - luminance(material.ground) < 8, 'the ice-cover edge reveals its original surface');
      } else {
        assert.ok(light[0] > light[1] && light[1] > light[2] && light[2] > light[3] && light[3] > light[4] && light[4] > light[5], `snow tint fades smoothly into material ${material.surface}`);
        assert.ok(light[5] - luminance(material.ground) < 8, `material ${material.surface} is visible at the buried edge rather than under a snow-colored stripe`);
      }
    }
    assert.deepEqual(errors, [], 'the browser reports no runtime errors while blending the ground cover');
    console.log('Accumulated snow blends continuously into all nine ground materials.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
