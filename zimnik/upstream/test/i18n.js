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
  assert.ok(i18n.translate('DIFF').length <= 5, `${locale} keeps the differential-lock control label compact`);
  assert.ok(i18n.translate('TIRES').length <= 5, `${locale} keeps the tire-control label compact`);
  assert.ok(i18n.translate('TANK').length <= 5, `${locale} keeps the instrument-panel fuel label compact`);
  for (const label of ['Plan route', 'Start free drive', 'Fit route', 'Start drive · Route 2', 'Route 2 · shortest', 'Approx. 7 min · 2.4 km', 'Cold (<0 °C)', 'Rain / sleet']) {
    const translated = i18n.translate(label);
    if (locale === 'en') assert.equal(translated, label, 'route-planning labels retain their English source copy');
    else assert.notEqual(translated, label, `${locale} translates route-planning label: ${label}`);
  }
  if (locale === 'en') assert.equal(i18n.translate('SINKING'), 'SINKING', 'the soil warning keeps its English source label');
  else assert.notEqual(i18n.translate('SINKING'), 'SINKING', `${locale} translates the soil warning`);
  for (const copy of ['Zimnik is built for landscape', 'Turn your phone sideways to play.', 'Try landscape', 'If the screen stays upright, rotate the phone manually.']) {
    const translated = i18n.translate(copy);
    if (locale === 'en') assert.equal(translated, copy, 'English orientation prompt keeps its source copy');
    else assert.notEqual(translated, copy, `${locale} translates orientation prompt copy`);
  }
  if (locale !== 'en') {
    assert.equal(i18n.translate('No workshop here. Parts and repairs at Camp No 7 or Sawmill No 3').includes('No workshop here'), false, `${locale} translates a long warning`);
    assert.equal(i18n.translate('Tap a road or a place').includes('Tap a road'), false, `${locale} translates map guidance`);
  }
}

i18n.setLocale('ru');
assert.equal(i18n.translate('DIFF'), 'ДИФФ.', 'the differential-lock label uses a compact Russian abbreviation');
assert.equal(i18n.translate('TANK'), 'БАК', 'the fuel gauge uses a compact Russian label');
const dynamicSource = 'From QZ-17 [R]: 13.7 km by road.';
const dynamicRussian = 'QZ-17 [R]: 13,7 км по дороге.'
assert.equal(i18n.translate(dynamicSource), dynamicRussian, 'template matching preserves arbitrary placeholder values and translates the fixed text');
assert.equal(i18n.translate('Cash wired wherever you park. Interest +4% per finished drive.'), 'Деньги доступны в любом дворе. После каждой завершённой поездки начисляется 4% процентов.', 'dynamic bank copy is translated as a complete sentence');
assert.equal(i18n.translate('12 L brought out to you, at fuel-truck prices'), 'Вам привезут 12 л по цене топливозаправщика', 'short labels are not substituted into longer dynamic sentences');
assert.equal(i18n.translate('No workshop here. Parts and repairs at Camp No 7 or Sawmill No 3'), 'Здесь нет мастерской. Запчасти и ремонт — в лагере № 7 или на лесопилке № 3', 'a workshop warning is not mistaken for a fuel warning');
assert.equal(i18n.translate('Pulpwood'), 'Балансовая древесина', 'pulpwood is not confused with a financial balance');
assert.equal(i18n.translate('Pulpwood to Sawmill No 3'), 'Балансовая древесина → Лесопилка № 3', 'a cargo result note translates without an ambiguous short preposition template');
assert.equal(i18n.translate('· 4 jobs there · ≈30 L of fuel · workshop there'), '· заданий: 4 · ≈30 л топлива · есть мастерская', 'map-card details stay distinct from a place subtitle containing separators');
assert.equal(i18n.translate('· 5 jobs there · ≈35 L of fuel · no repairs there'), '· заданий: 5 · ≈35 л топлива · ремонта нет', 'map-card details translate when no workshop is available');
assert.equal(i18n.translate('10 gears · 2 reverse'), '10 передач вперёд · 2 передачи заднего хода', 'split-axle gearbox counts are translated as a complete status');
assert.equal(i18n.translate('ZIMNYAYA DISTRICT'), 'ЗИМНИЙ РАЙОН', 'the map title is idiomatic Russian');
assert.equal(i18n.translate('The tow truck took it to Camp No 7 (−$55.56, 10:30 on the clock). The job carries on from there.'), 'Эвакуатор доставил грузовик в Camp No 7 (−$55.56, 10:30 по времени). Задание продолжится оттуда.', 'compound tow results translate with their contextual follow-up');
assert.equal(i18n.translate('No pump here'), 'Здесь нет заправки', 'the no-pump state is not mistaken for a missing fuel type');
assert.equal(i18n.translate('Softer, more travel'), 'Мягче, больше ход подвески', 'garage part descriptions are translated');
assert.equal(i18n.translate('100% · Shifts 0% slower'), '100% · Переключается на 0% медленнее', 'a dynamic wear phrase is translated inside a larger status string');
assert.equal(i18n.translate('212 hp · 480 Nm · 28 kN · 3,061 kg · 34 cm · 137 km/h'), '212 л.с. · 480 Н·м · 28 кН · 3,061 кг · 34 см · 137 км/ч', 'metric units and power units are localized inside live stats');
assert.equal(i18n.translate('Snow ×1.00 · Ice ×1.0'), 'Снег ×1.00 · Лёд ×1.0', 'tire grip descriptions are fully translated');
assert.equal(i18n.translate('2550 kg · 2.5 m bed · 35" tyres'), '2550 кг · платформа 2,5 м · шины 35″', 'cab dimensions and vehicle terms are fully translated');
assert.equal(i18n.translate('Needs stage 1'), 'Требуется: этап 1', 'stage requirements translate both the label and inserted value');
assert.equal(i18n.translate('+35% force'), '+35% к тормозному усилию', 'brake upgrade stats are translated');
assert.equal(i18n.translate('Start in AUTO'), 'Старт с автоматическим переключением передач', 'settings copy is fully translated');
assert.equal(i18n.translate('A 10% fee. The load goes back to the sender and you drive on empty'), 'Комиссия — 10%. Груз вернётся отправителю, дальше вы едете порожняком', 'specific templates win over broader placeholder patterns');
assert.equal(i18n.translate('N'), 'N', 'the neutral-gear label remains unchanged');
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
  const localizedDistance = locale === 'ru' ? '13,7' : '13.7';
  assert.ok(localized.includes('QZ-17 [R]') && localized.includes(localizedDistance), `${locale} preserves arbitrary placeholder values`);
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
assert.equal(i18n.preferredLocale('en', 'ru'), 'ru', 'the explicit language preference wins over stale save settings');
assert.equal(i18n.preferredLocale('ru', null), 'ru', 'the saved language remains a fallback when no explicit preference exists');
assert.equal(i18n.preferredLocale(null, null), 'en', 'a new save defaults to English');
assert.equal(i18n.preferredLocale('ru', 'fr'), 'en', 'unsupported stored preferences safely fall back to English');
console.log('i18n locales, core labels and fallback behavior passed');
