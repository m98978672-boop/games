// Browser regression: the sinking meter and fork cards stay readable above the driving controls on mobile.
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
    await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true, isLandscape: true });
    await page.goto('file://' + path.join(__dirname, '..', 'dist', 'index.html'));
    await page.waitForFunction(() => window.__game && window.__game.hud && window.__z);
    await page.evaluate(() => {
      __game.setOption('language', 'ru');
      __z.start({ truck: 'cc', job: 'pulp', to: 'mill', roads: ['e1'] });
    });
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
        title: 'Выезд из Леспромхоза № 7: выберите дорогу',
        sub: 'сначала короткие · оценки топлива и обслуживания',
        opts: Array.from({ length: 5 }, (_, i) => ({
          id: 'test' + i,
          name: ['Дорога к комбинату', 'Дорога к базе', 'Дорога через холмы', 'Дорога к шахте', 'Северный обход'][i],
          km: ['3,7 км до Заречного целлюлозного комбината', '5,1 км до Заречного целлюлозного комбината', '5,2 км до Заречного целлюлозного комбината', '5,8 км до Заречного целлюлозного комбината', '12,4 км до Заречного целлюлозного комбината'][i],
          toward: 'маршрут через длинное название места назначения',
          traits: 'целлюлозный комбинат · замёрзшая колея · узкий мост',
          fuel: 'Расход топлива: 50 л · 35 л в баке',
          service: 'Мастерская в Леспромхозе → заправка в Заречье',
          warn: i === 1 ? 'глубокий снег и скользкий подъём на дороге' : '',
          target: i === 2,
          targetText: 'застрявший грузовик находится в этом направлении',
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
        fork: { top: r.top, bottom: r.bottom, height: r.height, scrollHeight: fork.scrollHeight, clientHeight: fork.clientHeight, overflowY: getComputedStyle(fork).overflowY },
        controls: { top: b.top, bottom: b.bottom, visible: getComputedStyle(bottom).display !== 'none' },
        spans, cards,
      };
    });
    assert.equal(layout.lang, 'ru', 'the route-choice UI is exercised with Russian copy');
    assert.ok(layout.fork.bottom < layout.controls.top, `route cards stay above the pedal panel (${layout.fork.bottom.toFixed(1)} < ${layout.controls.top.toFixed(1)})`);
    assert.equal(layout.controls.visible, true, 'the controls remain available until the truck stops at the junction');
    assert.equal(layout.fork.overflowY, 'auto', 'the route panel can scroll when many complete cards do not fit');
    assert.ok(layout.fork.scrollHeight > layout.fork.clientHeight, 'the full route list scrolls instead of extending under the controls');
    assert.ok(layout.spans.length >= 15, 'every route detail is present in the cards');
    for (const span of layout.spans) {
      assert.ok(span.contentHeight <= span.height + 1, `route detail is not clipped: ${span.text}`);
      assert.ok(!span.lineClamp || span.lineClamp === 'none', `route detail has no line clamp: ${span.text}`);
    }
    for (const card of layout.cards) assert.ok(card.scrollWidth <= card.width + 1, 'long names wrap inside their route card');

    await page.setViewport({ width: 667, height: 375, deviceScaleFactor: 2, isMobile: true, hasTouch: true, isLandscape: true });
    await new Promise(resolve => setTimeout(resolve, 60));
    const compact = await page.evaluate(() => {
      const fork = document.getElementById('fork'), bottom = document.getElementById('bottom'), r = fork.getBoundingClientRect(), b = bottom.getBoundingClientRect();
      const spans = [...fork.querySelectorAll('.fo span')].map(el => [el.scrollHeight, el.clientHeight]);
      return { forkBottom: r.bottom, controlsTop: b.top, scrollable: getComputedStyle(fork).overflowY === 'auto', spans };
    });
    assert.ok(compact.forkBottom < compact.controlsTop, 'the smaller landscape viewport still keeps the cards clear of the controls');
    assert.equal(compact.scrollable, true, 'the compact fork stays vertically scrollable');
    for (const [content, height] of compact.spans) assert.ok(content <= height + 1, 'compact-layout route text remains unclipped');
    assert.deepEqual(errors, [], 'no browser exceptions occur while laying out route cards');
    console.log(`Mobile fork panels: ${layout.fork.clientHeight}px at 844×390 and ${Math.round(compact.controlsTop - compact.forkBottom)}px clearance at 667×375; all ${layout.spans.length} detail lines readable.`);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
