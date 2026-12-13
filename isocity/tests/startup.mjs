import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const startupScript = html.match(/<script>\s*([\s\S]*?isocityStartup[\s\S]*?)<\/script>/)?.[1];
assert.ok(startupScript, 'загрузчик доступен до внешних файлов');
const version = html.match(/style\.css\?v=([\w-]+)/)?.[1];
assert.ok(version, 'версия стилей задана');
const alert = { hidden: true };
const context = { window: {}, document: { getElementById: id => id === 'startupError' ? alert : null }, Date };
vm.runInNewContext(startupScript, context);
const startup = context.window.isocityStartup;
const link = { dataset: {}, href: '' };
for (let attempt = 1; attempt <= 3; attempt++) {
  startup.retryStyle(link);
  assert.equal(link.dataset.attempt, attempt);
  assert.ok(link.href.includes(`style.css?v=${version}&retry=`));
  assert.equal(alert.hidden, true);
}
startup.retryStyle(link);
assert.equal(startup.styleFailed, true);
assert.equal(alert.hidden, false, 'после повторных ошибок показывается сообщение');
assert.match(html, /onerror="window\.isocityStartup\.retryStyle\(this\)"/);
assert.match(html, /await loadEngine\(attempt\)/);
assert.match(html, /startup\.appFailed = true/);
assert.match(html, /attempts < 2/, 'перезагрузка модулей ограничена');
assert.match(html, /sessionStorage\.removeItem\(reloadKey\)/, 'счётчик сбрасывается после успешного запуска');
assert.match(html, /onclick="location\.reload\(\)"/);
assert.ok(!/id="startupError"[^>]*style="[^"]*display\s*:/i.test(html), 'hidden работает и без стилей');
console.log('Повторная загрузка и сообщение об ошибке запуска проверены');
