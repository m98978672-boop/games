// Browser regression: portrait stays upright, offers landscape entry, and restores the drive safely.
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
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await page.evaluateOnNewDocument(() => {
      window.__orientationCalls = [];
      let fullscreenElement = null;
      Object.defineProperty(document, 'fullscreenElement', {
        configurable: true,
        get: () => fullscreenElement,
      });
      Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', {
        configurable: true,
        value: async function () {
          fullscreenElement = this;
          window.__orientationCalls.push('fullscreen');
        },
      });
      Object.defineProperty(window, 'screen', {
        configurable: true,
        value: {
          orientation: {
            lock: async orientation => window.__orientationCalls.push('lock:' + orientation),
          },
        },
      });
    });

    await page.goto('file://' + path.join(__dirname, '..', 'dist', 'index.html'));
    await page.waitForFunction(() => window.__game && window.__game.hud && window.__z);

    const portrait = await page.evaluate(() => {
      const app = document.getElementById('app'), r = app.getBoundingClientRect();
      const notice = document.getElementById('orientationNotice');
      return {
        width: r.width,
        height: r.height,
        transform: getComputedStyle(app).transform,
        rot: app.classList.contains('rot'),
        portrait: app.classList.contains('portrait'),
        noticeHidden: notice.hidden,
        title: document.getElementById('orientationTitle').textContent.trim(),
        actionVisible: !!document.getElementById('orientationAction').getClientRects().length,
      };
    });
    assert.deepEqual(portrait, {
      width: 390,
      height: 844,
      transform: 'none',
      rot: false,
      portrait: true,
      noticeHidden: false,
      title: 'Zimnik is built for landscape',
      actionVisible: true,
    }, 'portrait phone shows a readable upright orientation prompt, not a rotated app');

    await page.click('#orientationAction');
    await page.waitForFunction(() => window.__orientationCalls.length === 2);
    assert.deepEqual(await page.evaluate(() => window.__orientationCalls), ['fullscreen', 'lock:landscape'], 'the action tries fullscreen and the native landscape lock');
    assert.equal(await page.$eval('#orientationNotice', el => el.hidden), false, 'the prompt stays up until the viewport actually turns');

    await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true, isLandscape: true });
    await page.waitForFunction(() => document.getElementById('orientationNotice').hidden);
    const landscape = await page.evaluate(() => {
      const app = document.getElementById('app'), r = app.getBoundingClientRect();
      return { width: r.width, height: r.height, transform: getComputedStyle(app).transform, rotated: app.classList.contains('rot'), portrait: app.classList.contains('portrait') };
    });
    assert.deepEqual(landscape, { width: 844, height: 390, transform: 'none', rotated: false, portrait: false }, 'landscape resumes at native dimensions with no transform');

    await page.evaluate(() => __z.start({ truck: 'cc', job: 'pulp', to: 'mill', auto: true }));
    assert.equal(await page.evaluate(() => __game.state), 'drive', 'gameplay still starts in landscape');
    const cdp = await page.target().createCDPSession();
    const pedal = await page.$eval('#pGas', el => {
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + 6 };
    });
    const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map((point, index) => ({ x: point[0], y: point[1], id: point[2] === undefined ? index : point[2] })),
    });
    await touch('touchStart', [[pedal.x, pedal.y, 7]]);
    await page.waitForFunction(() => window.__game.hud.touchIn.throttle > 0.75);
    await touch('touchEnd', []);
    await page.waitForFunction(() => window.__game.hud.touchIn.throttle === 0);

    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await page.waitForFunction(() => !document.getElementById('orientationNotice').hidden && window.__game.state === 'pause');
    assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('app')).transform), 'none', 'turning portrait pauses the drive without rotating the UI');
    await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true, isLandscape: true });
    await page.waitForFunction(() => document.getElementById('orientationNotice').hidden);
    assert.equal(await page.evaluate(() => __game.state), 'pause', 'returning to landscape keeps the drive safely paused');
    await page.click('#oResume');
    assert.equal(await page.evaluate(() => __game.state), 'drive', 'the player can resume after rotating back');
    assert.deepEqual(errors, [], 'no browser exceptions occur through orientation changes');

    console.log('upright portrait prompt, landscape recovery, and drive controls pass');
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
