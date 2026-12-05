// Explicit live diagnostic; downloads external content and requires Playwright Core and Chrome.
const {chromium} = require(process.env.PLAYWRIGHT_CORE);
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROME_PATH, headless: true, args: ['--no-sandbox','--enable-webgl','--enable-unsafe-swiftshader']});
  try {
    for (const mobile of [false, true]) {
      const page = await browser.newPage({viewport: mobile ? {width:390,height:844} : {width:1100,height:760}, isMobile:mobile, hasTouch:mobile});
      const errors=[];page.on('pageerror', error => errors.push(error.message));
      // Send the real request to the final URL directly; no response is mocked.
      await page.route('https://gtastuff.com/api/file?*', route => route.continue({url: route.request().url().replace('/api/file?', '/api/file/?')}));
      page.on('requestfailed', request => { if (request.url().includes('gtastuff.com')) console.log('::warning::GTA Stuff request failed: '+request.failure()?.errorText); });
      page.on('console', message => { if (message.type()==='error') console.log('::warning::Browser console: '+message.text().slice(0,500)); });
      await page.goto('https://m98978672-boop.github.io/games/polycity/one-click.html?live-diagnostic=1', {waitUntil:'domcontentloaded', timeout:60000});
      await page.getByRole('link',{name:'Скачать и установить Banshee'}).click();
      await page.waitForFunction(() => {
        const status=document.querySelector('#import-status')?.textContent || '';
        return document.querySelector('#view')?.classList.contains('playing') || status.startsWith('Автозагрузка не удалась');
      }, null, {timeout:180000});
      const status = await page.locator('#import-status').textContent();
      assert.match(status, /Готово: banshee\.dff/, `Install failed: ${status}`);
      assert.equal(await page.locator('#view').evaluate(el=>el.classList.contains('playing')), true);
      await page.reload({waitUntil:'domcontentloaded',timeout:60000});
      await page.waitForFunction(()=>!document.querySelector('#start')?.disabled, null, {timeout:180000});
      assert.match(await page.locator('#import-status').textContent(), /Восстановлено/);
      assert.deepEqual(errors, []);
      console.log(mobile ? 'mobile' : 'desktop', 'real download, conversion and persistence verified');
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(error => {console.error(error); console.log('::error::' + String(error.message).replaceAll('%','%25').replaceAll('\r','%0D').replaceAll('\n','%0A').slice(0,1500)); process.exitCode=1;});
