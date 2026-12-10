// Browser regression: the sinking meter and fork cards stay readable above the driving controls on mobile.
const assert = require('node:assert/strict');
const path = require('node:path');
const puppeteer = require('puppeteer-core');
const settle = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));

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
    await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true, isLandscape: true });
    await page.goto('file://' + path.join(__dirname, '..', 'dist', 'index.html'));
    await page.waitForFunction(() => window.__game && window.__game.hud && window.__z);
    await page.evaluate(() => {
      __game.setOption('language', 'ru');
      __z.start({ truck: 'cc', job: 'pulp', to: 'mill', manualForks: true });
    });
    const generatedDistances = await page.evaluate(() => __game.trip.pending ? __game.junctionCard(__game.trip.pending).opts.map(o => o.km) : []);
    assert.ok(generatedDistances.length > 0, 'the test trip exposes its first junction');
    assert.ok(generatedDistances.every(label => !/\bto\b/i.test(label) && label.includes(' km · ')), 'generated Russian-route source labels separate distance from the destination');
    const soil = await page.evaluate(() => {
      const status = document.getElementById('soilStatus'), initiallyHidden = status.hidden;
      __game.truck.soilDig = 0.68;
      __game.hud.update(performance.now() / 1000 + 3);
      const r = status.getBoundingClientRect(), controls = document.getElementById('bottom').getBoundingClientRect();
      const result = {
        initiallyHidden, visible: !status.hidden, display: getComputedStyle(status).display,
        fill: document.getElementById('soilFill').style.width,
        label: document.getElementById('soilStatusText').textContent.trim(),
        bottom: r.bottom, controlsTop: controls.top,
      };
      __game.truck.soilDig = 0;
      __game.hud.update(performance.now() / 1000 + 4);
      return result;
    });
    assert.equal(soil.initiallyHidden, true, 'the soil warning starts hidden during ordinary driving');
    assert.equal(soil.visible, true, 'the sinking warning appears when soilDig rises');
    assert.equal(soil.display, 'flex', 'the warning is visible despite its hidden attribute toggling');
    assert.equal(soil.fill, '68%', 'the meter reflects the truck soil stress');
    assert.equal(soil.label, 'ЗАРЫВАЕТСЯ', 'the warning label follows the selected language');
    assert.ok(soil.bottom < soil.controlsTop, 'the warning stays above the mobile driving controls');

    await page.evaluate(() => {
      __game.hud.showFork({
        title: 'Leaving Lespromkhoz No 7: pick your road',
        sub: 'сначала короткие · оценки топлива и обслуживания',
        opts: Array.from({ length: 5 }, (_, i) => ({
          id: 'test' + i,
          name: i === 4 ? 'Сверхдлинноеназвание'.repeat(8) : ['Дорога к комбинату', 'Дорога к базе', 'Дорога через холмы', 'Дорога к шахте'][i],
          km: ['3.7 km · Zarechny pulp mill', '5.1 km · Zarechny pulp mill', '5.2 km · Zarechny pulp mill', '5.8 km · Zarechny pulp mill', '12.4 km · Zarechny pulp mill'][i],
          toward: 'to Zarechny pulp mill',
          traits: 'целлюлозный комбинат · замёрзшая колея · узкий мост',
          fuel: 'Расход топлива: 50 л · 35 л в баке',
          service: 'Мастерская в Леспромхозе → заправка в Заречье',
          warn: i === 1 ? 'глубокий снег и скользкий подъём ' + 'СЛИШКОМДЛИННОЕСЛОВО'.repeat(5) : '',
          target: i === 2,
          targetText: 'застрявшийгрузовик'.repeat(7),
          best: i === 0,
          secret: i === 4,
        })),
      });
    });

    const layout = await page.evaluate(() => {
      const fork = document.getElementById('fork'), bottom = document.getElementById('bottom');
      const r = fork.getBoundingClientRect(), b = bottom.getBoundingClientRect();
      const spans = [...fork.querySelectorAll('.fo span')].map(el => ({
        text: el.textContent.trim(),
        height: el.clientHeight,
        contentHeight: el.scrollHeight,
        lineClamp: getComputedStyle(el).webkitLineClamp,
      }));
      const cards = [...fork.querySelectorAll('.fo')].map(el => ({
        width: el.clientWidth,
        scrollWidth: el.scrollWidth,
        height: el.clientHeight,
      }));
      return {
        lang: document.documentElement.lang,
        titleText: document.getElementById('forkTtl').textContent.trim(),
        fork: { top: r.top, bottom: r.bottom, height: r.height, scrollHeight: fork.scrollHeight, clientHeight: fork.clientHeight, scrollWidth: fork.scrollWidth, clientWidth: fork.clientWidth, overflowY: getComputedStyle(fork).overflowY },
        controls: { top: b.top, bottom: b.bottom, visible: getComputedStyle(bottom).display !== 'none' },
        distances: [...fork.querySelectorAll('.fo em')].map(el => el.textContent.trim()),
        directions: [...fork.querySelectorAll('.fo-dir')].map(el => el.textContent.trim()),
        toastDisplay: getComputedStyle(document.getElementById('toasts')).display,
        scrollHintVisible: getComputedStyle(document.getElementById('forkHint')).display !== 'none',
        spans, cards,
      };
    });
    assert.equal(layout.lang, 'ru', 'the route-choice UI is exercised with Russian copy');
    assert.equal(layout.titleText, 'Выбор дороги · Леспромхоз № 7', 'yard titles avoid an incorrect Russian grammatical case');
    assert.match(layout.distances[1], /^5,1 км · Заречный целлюлозный комбинат$/, 'destination and distance are localized without a stray English “to”');
    assert.doesNotMatch(layout.distances.join(' '), /\bto\b/i, 'route distances contain no untranslated English direction');
    assert.ok(layout.directions.every(text => text.startsWith('МАРШРУТ: ')), 'the next-road direction is translated as a separate phrase');
    assert.equal(layout.toastDisplay, 'none', 'stale toast banners do not overlap an open junction picker');
    assert.equal(layout.scrollHintVisible, true, 'a visible cue tells the player when the route list can be scrolled');
    assert.ok(layout.fork.bottom < layout.controls.top, `route cards stay above the pedal panel (${layout.fork.bottom.toFixed(1)} < ${layout.controls.top.toFixed(1)})`);
    assert.equal(layout.controls.visible, true, 'the controls remain available until the truck stops at the junction');
    assert.equal(layout.fork.overflowY, 'auto', 'the route panel can scroll when many complete cards do not fit');
    assert.ok(layout.fork.scrollHeight > layout.fork.clientHeight, 'the full route list scrolls instead of extending under the controls');
    assert.ok(layout.fork.scrollWidth <= layout.fork.clientWidth + 1, 'the title and subtitle wrap inside the route panel');
    assert.ok(layout.spans.length >= 15, 'every route detail is present in the cards');
    for (const span of layout.spans) {
      assert.ok(span.contentHeight <= span.height + 1, `route detail is not clipped: ${span.text}`);
      assert.ok(!span.lineClamp || span.lineClamp === 'none', `route detail has no line clamp: ${span.text}`);
    }
    for (const card of layout.cards) assert.ok(card.scrollWidth <= card.width + 1, 'long names wrap inside their route card');

    await page.evaluate(() => __game.hud.setForkWaiting(true));
    const waiting = await page.evaluate(() => ({
      panelHeight: document.getElementById('fork').clientHeight,
      controlsVisibility: getComputedStyle(document.getElementById('bottom')).visibility,
      actionVisibility: getComputedStyle(document.getElementById('act')).visibility,
    }));
    assert.ok(waiting.panelHeight > layout.fork.clientHeight + 40, 'when stopped at the junction, the picker expands into the unused control area');
    assert.equal(waiting.controlsVisibility, 'hidden', 'driving controls disappear while the game waits for a road choice');
    assert.equal(waiting.actionVisibility, 'hidden', 'the action button does not obscure the expanded road picker');
    await page.evaluate(() => __game.hud.setForkWaiting(false));

    await page.setViewport({ width: 667, height: 375, deviceScaleFactor: 2, isMobile: true, hasTouch: true, isLandscape: true });
    await new Promise(resolve => setTimeout(resolve, 60));
    const compact = await page.evaluate(() => {
      const fork = document.getElementById('fork'), bottom = document.getElementById('bottom'), r = fork.getBoundingClientRect(), b = bottom.getBoundingClientRect();
      const spans = [...fork.querySelectorAll('.fo span')].map(el => [el.scrollHeight, el.clientHeight]);
      return { forkBottom: r.bottom, controlsTop: b.top, scrollable: getComputedStyle(fork).overflowY === 'auto', touchAction: getComputedStyle(fork).touchAction, spans };
    });
    assert.ok(compact.forkBottom < compact.controlsTop, 'the smaller landscape viewport still keeps the cards clear of the controls');
    assert.equal(compact.scrollable, true, 'the compact fork stays vertically scrollable');
    assert.equal(compact.touchAction, 'pan-y', 'mobile vertical swipes are allowed inside the route panel');
    for (const [content, height] of compact.spans) assert.ok(content <= height + 1, 'compact-layout route text remains unclipped');

    await page.setViewport({ width: 1568, height: 704, deviceScaleFactor: 1, isMobile: true, hasTouch: true, isLandscape: true });
    await new Promise(resolve => setTimeout(resolve, 60));
    const handset = await page.evaluate(() => {
      const root = getComputedStyle(document.documentElement), top = document.getElementById('top').getBoundingClientRect(), bottom = document.getElementById('bottom').getBoundingClientRect();
      return {
        width: window.innerWidth,
        safeTop: top.top - 2 * parseFloat(root.getPropertyValue('--u')),
        safeRight: window.innerWidth - top.right - 2.5 * parseFloat(root.getPropertyValue('--u')),
        topTop: top.top,
        topRight: top.right,
        bottomRight: bottom.right,
        cardWidth: document.querySelector('#fork .fo').getBoundingClientRect().width,
      };
    });
    assert.ok(handset.safeTop >= 23.9, 'landscape Android reserves space for the overlaid status bar');
    assert.ok(handset.safeRight >= 47.9, 'landscape Android reserves space for the vertical navigation bar');
    assert.ok(handset.topTop >= handset.safeTop, 'top HUD controls begin below the system status area');
    assert.ok(handset.topRight <= handset.width - handset.safeRight + 1, 'the top HUD avoids the Android navigation strip');
    assert.ok(handset.bottomRight <= handset.width - handset.safeRight + 1, 'the pedals avoid the Android navigation strip');
    assert.ok(handset.cardWidth > 280, 'junction cards use the wider landscape space to reduce needless wrapping');

    await page.setViewport({ width: 667, height: 375, deviceScaleFactor: 2, isMobile: true, hasTouch: true, isLandscape: true });
    await new Promise(resolve => setTimeout(resolve, 60));
    await page.evaluate(() => {
      document.getElementById('fork').scrollTop = 0;
      window.__chosenRoadCount = 0;
      __game.chooseRoad = () => { window.__chosenRoadCount++; };
    });
    const touchPoint = await page.$eval('#fork .fo', el => {
      const r = el.getBoundingClientRect();
      return { x: r.left + Math.min(r.width / 2, 40), y: r.top + Math.min(r.height / 2, 20) };
    });
    const cdp = await page.createCDPSession();
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [touchPoint] });
    for (const dy of [12, 32, 58, 86]) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...touchPoint, y: touchPoint.y - dy }] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await new Promise(resolve => setTimeout(resolve, 80));
    const swipe = await page.evaluate(() => ({ scrollTop: document.getElementById('fork').scrollTop, chosen: window.__chosenRoadCount }));
    assert.ok(swipe.scrollTop > 0, 'swiping over a route card scrolls the overflow list');
    assert.equal(swipe.chosen, 0, 'a scroll gesture does not accidentally choose the road');

    await page.evaluate(() => __game.hud.hideFork());
    const testedSizes = [[568, 320], [667, 375], [844, 390], [1024, 768], [1568, 704], [1920, 1080]];
    for (const [width, height] of testedSizes) {
      await page.setViewport({ width, height, deviceScaleFactor: 2, isMobile: true, hasTouch: true, isLandscape: true });
      await settle(page);
      const fit = await page.evaluate(() => {
        const rect = id => {
          const box = document.getElementById(id).getBoundingClientRect();
          return { left: box.left, top: box.top, right: box.right, bottom: box.bottom, width: box.width, height: box.height };
        };
        __game.updateCamera(20);
        const renderer = __game.R, truck = __game.truck, app = rect('app');
        const cameraTarget = app.height / 12.5 * (truck.semi ? 0.7 : __game.sim.tow ? 0.82 : 1) * (1 - Math.min(Math.abs(__game.vSm) / 50, 0.16));
        return {
          app, top: rect('top'), bottom: rect('bottom'), canvas: rect('game'),
          unit: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--u')),
          view: [renderer.cssW, renderer.cssH], backing: [renderer.W, renderer.H],
          camera: __game.cam.ppm, cameraTarget,
        };
      });
      const expectedUnit = Math.min(height / 100, width / 190);
      assert.ok(Math.abs(fit.unit - expectedUnit) < 0.01, `${width}×${height}: UI unit fits the viewport`);
      assert.equal(fit.app.width, width, `${width}×${height}: app width tracks viewport`);
      assert.equal(fit.app.height, height, `${width}×${height}: app height tracks viewport`);
      assert.deepEqual(fit.view, [width, height], `${width}×${height}: game renderer uses the current CSS viewport`);
      assert.equal(fit.canvas.width, width, `${width}×${height}: game canvas fills the app width`);
      assert.equal(fit.canvas.height, height, `${width}×${height}: game canvas fills the app height`);
      assert.ok(fit.bottom.left >= -0.5 && fit.bottom.right <= width + 0.5, `${width}×${height}: control bar stays on screen`);
      assert.ok(fit.bottom.bottom <= height + 0.5, `${width}×${height}: control bar stays above the viewport edge`);
      assert.ok(fit.top.top >= -0.5 && fit.top.right <= width + 0.5, `${width}×${height}: top HUD stays on screen`);
      assert.ok(fit.top.bottom < fit.bottom.top, `${width}×${height}: top HUD and controls do not overlap`);
      assert.ok(Math.abs(fit.camera - fit.cameraTarget) < 0.01, `${width}×${height}: world camera scale follows viewport height`);
      assert.ok(fit.backing[0] * fit.backing[1] <= 2_405_000, `${width}×${height}: high-DPI canvas stays within the pixel budget`);
    }
    assert.deepEqual(errors, [], 'no browser exceptions occur while laying out, scrolling, or resizing');
    console.log(`Responsive HUD/canvas fit: ${testedSizes.map(([w, h]) => `${w}×${h}`).join(', ')}; fork detail text remains readable and touch-scrollable.`);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
