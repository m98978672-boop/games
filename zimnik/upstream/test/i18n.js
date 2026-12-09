const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../src/01_i18n.js'), 'utf8');
const canvasCalls = [];
class CanvasRenderingContext2D {
  fillText(text, ...args) { canvasCalls.push(['fill', text, ...args]); return text; }
  strokeText(text, ...args) { canvasCalls.push(['stroke', text, ...args]); return text; }
}
const i18n = vm.runInNewContext(source + '\nI18N;', { console, CanvasRenderingContext2D });
const expected = {
  en: 'Settings',
  ru: 'Настройки',
  uk: 'Налаштування',
  be: 'Налады',
  pl: 'Ustawienia',
  cs: 'Nastavení',
  sk: 'Nastavenia',
  bg: 'Настройки',
  'sr-Cyrl': 'Подешавања',
  'sr-Latn': 'Podešavanja',
  hr: 'Postavke',
  bs: 'Postavke',
  sl: 'Nastavitve',
  mk: 'Поставки',
};

assert.equal(i18n.languages.length, Object.keys(expected).length, 'English and all target Slavic language/script options are present');
for (const [locale, label] of Object.entries(expected)) {
  assert.equal(i18n.normalize(locale), locale);
  i18n.setLocale(locale);
  assert.equal(i18n.translate('Settings'), label, `${locale} translates a primary menu label`);
  if (locale !== 'en') {
    assert.equal(i18n.translate('No workshop here. Parts and repairs at Camp No 7 or Sawmill No 3').includes('No workshop here'), false, `${locale} translates a long warning`);
    assert.equal(i18n.translate('Tap a road or a place').includes('Tap a road'), false, `${locale} translates map guidance`);
  }
}

i18n.setLocale('ru');
const dynamicSource = 'From QZ-17 [R]: 13.7 km by road.';
const dynamicRussian = 'QZ-17 [R]: 13.7 км по дороге.'
assert.equal(i18n.translate(dynamicSource), dynamicRussian, 'template matching preserves arbitrary placeholder values and translates the fixed text');
assert.equal(i18n.translate(dynamicRussian), dynamicRussian, 'localized template text restores to its source template before retranslating');
const dynamicNode = { nodeType: 3, nodeValue: dynamicSource };
i18n.apply(dynamicNode);
assert.equal(dynamicNode.nodeValue, dynamicRussian, 'text-node application uses the dynamic template');
i18n.setLocale('uk');
i18n.apply(dynamicNode);
assert.equal(dynamicNode.nodeValue, 'QZ-17 [R]: 13.7 км дорогою.', 'changing locale restores and reuses the original template and placeholder values');
i18n.setLocale('en');
i18n.apply(dynamicNode);
assert.equal(dynamicNode.nodeValue, dynamicSource, 'switching back to English restores the exact original string');
for (const locale of Object.keys(expected).filter(id => id !== 'en')) {
  i18n.setLocale(locale);
  const localized = i18n.translate(dynamicSource);
  assert.notEqual(localized, dynamicSource, `${locale} matches and translates the dynamic template`);
  assert.ok(localized.includes('QZ-17 [R]') && localized.includes('13.7'), `${locale} preserves arbitrary placeholder values`);
  assert.equal(i18n.translate(localized), localized, `${locale} restores its localized template without changing values`);
  const node = { nodeType: 3, nodeValue: dynamicSource };
  i18n.apply(node);
  assert.equal(node.nodeValue, localized, `${locale} applies the dynamic template to text nodes`);
  i18n.setLocale('en');
  i18n.apply(node);
  assert.equal(node.nodeValue, dynamicSource, `${locale} restores the exact source string when switching back to English`);
}
i18n.setLocale('ru');
const canvas = new CanvasRenderingContext2D();
assert.equal(canvas.fillText('You are here', 10, 20), 'Вы здесь', 'canvas fill text is translated');
assert.equal(canvas.strokeText('You are here', 30, 40), 'Вы здесь', 'canvas stroke text is translated');
assert.deepEqual(canvasCalls, [['fill', 'Вы здесь', 10, 20], ['stroke', 'Вы здесь', 30, 40]], 'canvas coordinates and arguments are preserved');
assert.equal(i18n.translate('Настройки'), 'Настройки', 'already-localized text is stable');
assert.equal(i18n.translate('Uncatalogued source text'), 'Uncatalogued source text', 'unknown strings remain safe and readable');
assert.equal(i18n.normalize('fr'), 'en', 'unsupported locales fall back to English');
console.log('i18n locales, core labels and fallback behavior passed');
