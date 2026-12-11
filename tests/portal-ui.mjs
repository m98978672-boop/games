import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const [html, source, css, app] = await Promise.all([
  readFile(new URL('../index.html', import.meta.url), 'utf8'),
  readFile(new URL('../i18n.js', import.meta.url), 'utf8'),
  readFile(new URL('../styles.css', import.meta.url), 'utf8'),
  readFile(new URL('../app.js', import.meta.url), 'utf8'),
]);
const translated = [...html.matchAll(/data-i18n="([^"]+)"/g)].map(([, key]) => ({ dataset: { i18n: key }, textContent: '' }));
const placeholders = [...html.matchAll(/data-i18n-placeholder="([^"]+)"/g)].map(([, key]) => ({ dataset: { i18nPlaceholder: key }, placeholder: '' }));
const ariaLabels = [...html.matchAll(/data-i18n-aria="([^"]+)"/g)].map(([, key]) => ({ dataset: { i18nAria: key }, attrs: {}, setAttribute(name, value) { this.attrs[name] = value; } }));
const titles = [...html.matchAll(/data-i18n-title="([^"]+)"/g)].map(([, key]) => ({ dataset: { i18nTitle: key }, title: '' }));
const languageSelect = { value: '', addEventListener(name, fn) { this.listener = fn; } };
const nodes = { '[data-i18n]': translated, '[data-i18n-placeholder]': placeholders, '[data-i18n-aria]': ariaLabels, '[data-i18n-title]': titles };
const storage = new Map();
const events = [];
const document = {
  documentElement: { lang: '' }, title: '',
  querySelector(selector) { return selector === '#languageSelect' ? languageSelect : null; },
  querySelectorAll(selector) { return nodes[selector] || []; },
  addEventListener() {},
};
const window = { dispatchEvent(event) { events.push(event); } };
class CustomEvent { constructor(type, init) { this.type = type; this.detail = init.detail; } }
vm.runInNewContext(source, { document, window, localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) }, CustomEvent });

for (const node of translated) assert.notEqual(node.textContent, node.dataset.i18n, `Russian translation missing for ${node.dataset.i18n}`);
assert.equal(document.documentElement.lang, 'ru');
assert.equal(languageSelect.value, 'ru');
window.MiniForgeLocale.setLanguage('en');
for (const node of translated) {
  if (node.dataset.i18n === 'online') assert.equal(node.textContent, 'online');
  else assert.notEqual(node.textContent, node.dataset.i18n, `English translation missing for ${node.dataset.i18n}`);
}
assert.equal(document.documentElement.lang, 'en');
assert.equal(languageSelect.value, 'en');
assert.equal(storage.get('miniforge:language'), 'en');
assert.equal(window.MiniForgeLocale.t('launch_success', { game: 'Worlds' }), 'Opened “Worlds” in a new tab. History updated; close the game tab to return.');
assert.equal(events.at(-1).type, 'miniforge:localechange');
assert.match(html, /<option value="light"/);
assert.match(html, /<option value="dark"/);
assert.match(html, /<option value="forest"/);
assert.match(html, /<option value="ocean"/);
assert.match(css, /\.friend-tile\{[^}]*min-height:76px/);
assert.match(css, /\.friend-tile\{flex-basis:96px;min-height:69px;max-height:69px/);
assert.match(css, /body\[data-theme="forest"\]/);
assert.match(css, /body\[data-theme="ocean"\]/);
assert.match(app, /import\('\.\/presence\.js'\)/, 'community module should be loaded on demand');
assert.match(app, /new IntersectionObserver/);
assert.match(app, /decoding="async" fetchpriority="low"/);
assert.doesNotMatch(html, /type="module" src="presence\.js"/, 'do not load the presence module before it is needed');
assert.match(css, /content-visibility:auto/);
console.log('MiniForge portal UI: RU/EN localization, theme preferences, compact friends strip, and deferred community assets passed.');
