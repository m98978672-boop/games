// Browser regression for the explicit language preference taking precedence over an older save
// and surviving a reload. Run with: CHROME_BIN=/path/to/chromium node test/language_persistence.js
const assert = require('node:assert/strict');
const puppeteer = require('puppeteer-core');
const path = require('node:path');

(async () => {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_BIN || '/usr/bin/google-chrome',
    headless: 'new',
    args: ['--no-sandbox', '--use-gl=swiftshader'],
  });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('file://' + path.join(__dirname, '../dist/index.html'));
    await page.evaluate(() => {
      localStorage.clear();
      localStorage.setItem('zimnik.v2', JSON.stringify({ v: 2, cash: 3000, settings: { language: 'en' } }));
      localStorage.setItem('zimnik.language', 'ru');
    });
    await page.reload();
    await page.waitForFunction(() => window.__game && window.__game.settings.language === 'ru');
    let state = await page.evaluate(() => ({
      setting: window.__game.settings.language,
      preference: localStorage.getItem('zimnik.language'),
    }));
    assert.deepEqual(state, { setting: 'ru', preference: 'ru' }, 'explicit Russian preference wins over the old English save');

    await page.evaluate(() => window.__game.setOption('language', 'uk'));
    state = await page.evaluate(() => ({
      setting: window.__game.settings.language,
      preference: localStorage.getItem('zimnik.language'),
      save: JSON.parse(localStorage.getItem('zimnik.v2')).settings.language,
    }));
    assert.deepEqual(state, { setting: 'uk', preference: 'uk', save: 'uk' }, 'changing language updates both persisted settings');

    await page.reload();
    await page.waitForFunction(() => window.__game && window.__game.settings.language === 'uk');
    state = await page.evaluate(() => ({
      setting: window.__game.settings.language,
      preference: localStorage.getItem('zimnik.language'),
      save: JSON.parse(localStorage.getItem('zimnik.v2')).settings.language,
    }));
    assert.deepEqual(state, { setting: 'uk', preference: 'uk', save: 'uk' }, 'the Ukrainian choice survives a full reload');
    assert.deepEqual(errors, [], 'the page reports no runtime errors');
    console.log('Language preference overrides a stale save and persists across reloads');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
