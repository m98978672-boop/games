// Browser regression: translated button labels stay inside their controls on a compact phone.
const assert = require('node:assert/strict');
const path = require('node:path');
const puppeteer = require('puppeteer-core');

const locales = ['en', 'ru', 'uk', 'be', 'pl', 'cs', 'sk', 'bg', 'sr-Cyrl', 'sr-Latn', 'hr', 'bs', 'sl', 'mk'];
const tabs = ['paint', 'body', 'engine', 'gearbox', 'wheels', 'chassis', 'service', 'fuel', 'bank'];
const sleepFrame = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));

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
    await page.evaluateOnNewDocument(() => {
      const native = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (text, x, y, ...args) {
        if (this.canvas && this.canvas.id === 'gc') {
          const label = String(text);
          (window.__gcTextCalls || (window.__gcTextCalls = [])).push({ text: label, x, y, width: this.measureText(label).width, align: this.textAlign });
        }
        return native.call(this, text, x, y, ...args);
      };
    });
    await page.setViewport({ width: 667, height: 375, deviceScaleFactor: 2, isMobile: true, hasTouch: true, isLandscape: true });
    await page.goto('file://' + path.join(__dirname, '..', 'dist', 'index.html'));
    await page.waitForFunction(() => window.__game && window.__game.hud && window.__z);

    const audit = async (locale, screen) => {
      await sleepFrame(page);
      const bad = await page.evaluate(() => {
        const visible = button => {
          const r = button.getBoundingClientRect(), s = getComputedStyle(button);
          return !button.closest('[hidden]') && s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0;
        };
        return [...document.querySelectorAll('button')].filter(visible).flatMap(button => {
          const r = button.getBoundingClientRect(), walker = document.createTreeWalker(button, NodeFilter.SHOW_TEXT);
          const label = (button.innerText || button.textContent).trim().replace(/\s+/g, ' ').slice(0, 90);
          const overflow = [];
          let node;
          while ((node = walker.nextNode())) {
            if (!node.textContent.trim()) continue;
            const range = document.createRange(); range.selectNodeContents(node);
            for (const text of range.getClientRects()) {
              if (text.width && text.height && (text.left < r.left - 1 || text.right > r.right + 1 || text.top < r.top - 1 || text.bottom > r.bottom + 1)) {
                overflow.push({ text: node.textContent.trim().replace(/\s+/g, ' '), rect: [text.left, text.top, text.right, text.bottom] });
              }
            }
          }
          if (button.scrollWidth > button.clientWidth + 1 || button.scrollHeight > button.clientHeight + 1) overflow.push({ scroll: [button.scrollWidth, button.scrollHeight], client: [button.clientWidth, button.clientHeight] });
          return overflow.length ? [{ id: button.id || button.className, label, overflow }] : [];
        });
      });
      assert.deepEqual(bad, [], `${locale}/${screen}: every visible button label must stay inside its button`);
    };
    const auditCluster = async locale => {
      const layout = await page.evaluate(() => {
        window.__gcTextCalls = [];
        __game.hud.drawGauges(__game.truck);
        const canvas = __game.hud.gc;
        return { width: canvas.width, height: canvas.height, calls: window.__gcTextCalls };
      });
      const u = layout.height / 100, barLabels = layout.calls.filter(call => call.align === 'left');
      assert.equal(barLabels.length, 2, `${locale}/dashboard: both compact gauge labels are drawn`);
      for (const label of barLabels) {
        const value = layout.calls.find(call => call.align === 'right' && Math.abs(call.y - label.y) < 0.01);
        assert.ok(value, `${locale}/dashboard: gauge value shares a row with ${label.text}`);
        const gap = value.x - value.width - label.x - label.width;
        assert.ok(gap >= 3 * u - 1, `${locale}/dashboard: ${label.text} and its value do not collide`);
      }
      const lampY = layout.height * 0.875 + 0.4 * u;
      const lamps = layout.calls.filter(call => call.align === 'center' && Math.abs(call.y - lampY) < 0.01);
      assert.equal(lamps.length, 4, `${locale}/dashboard: all warning lamps are labelled`);
      const maxLampWidth = layout.width * 0.2 * 1.3 / 4 * 0.86 - 2 * u;
      for (const lamp of lamps) assert.ok(lamp.width <= maxLampWidth + 0.5, `${locale}/dashboard: ${lamp.text} stays inside its indicator`);
    };

    for (const locale of locales) {
      await page.evaluate(id => { __game.setOption('language', id); __game.hud.showTitle(); }, locale);
      await audit(locale, 'title');
      await page.evaluate(() => __game.hud.showSettings());
      await audit(locale, 'settings');
      await page.evaluate(() => __game.toHub());
      await audit(locale, 'garage');

      for (const tab of tabs) {
        await page.evaluate(id => { __game.gTab = id; __game.hud.renderGarage(); }, tab);
        await audit(locale, `garage/${tab}`);
        const state = await page.evaluate(() => {
          const bar = document.getElementById('gTabs'), active = bar.querySelector('.gtab.on');
          const box = bar.getBoundingClientRect(), item = active.getBoundingClientRect();
          return {
            visible: item.left >= box.left - 1 && item.right <= box.right + 1,
            scrollable: bar.scrollWidth > bar.clientWidth + 1,
            touchAction: getComputedStyle(bar).touchAction,
          };
        });
        assert.equal(state.visible, true, `${locale}/garage/${tab}: the selected tab remains visible`);
        if (tab === 'bank' && locale === 'ru') assert.equal(state.scrollable, true, 'Russian garage tabs remain reachable in a horizontal strip');
        if (tab === 'bank' && state.scrollable) assert.match(state.touchAction, /pan-x/, `${locale}/garage: the tab strip supports horizontal touch scrolling`);
      }

      await page.evaluate(() => __game.openJobs());
      await audit(locale, 'jobs');
      await page.evaluate(() => {
        __z.start({ truck: 'cc', job: 'pulp', to: 'mill', manualForks: true });
        if (__game.trip.pending) __game.hud.showFork(__game.junctionCard(__game.trip.pending));
      });
      await audit(locale, 'drive');
      await auditCluster(locale);
      await page.evaluate(() => __game.pause());
      await audit(locale, 'pause');
      await page.evaluate(() => __game.hud.showResults({ title: 'Delivered!', pay: [], rows: [], total: 0, ok: true }));
      await audit(locale, 'results');
      await page.evaluate(() => __game.hud.showWreck('camp'));
      await audit(locale, 'wreck');
      await page.evaluate(() => __game.hud.showMap(null));
      await audit(locale, 'map');
    }

    assert.deepEqual(errors, [], 'no browser exceptions occur while switching locales and screens');
    console.log(`Button labels and instrument text fit at 667×375 on title, settings, garage, jobs, drive, pause, results and map screens in all ${locales.length} locales.`);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
