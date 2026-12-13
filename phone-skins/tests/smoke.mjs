#!/usr/bin/env node
/* ============================================================
   Phone Skins — смоук-тест (phone-skins/tests/smoke.mjs)

   Проверяет обещанное в README:
   - 6 пресетов уникальны, поля тем полны и легальны;
   - validateMod принимает честный мод и частичный мод
     (наследование от базовой темы), отвергает битый JSON-тему:
     чужой format, левый enum, url() в wallpaper, кривой цвет;
   - diffThemes видит различия и не видит одинаковые темы;
   - permissionsForDiff выводит доступы из диффа;
   - откат на 15 минут: snapshotCountdown в окне и после;
   - в интерфейсе нет блокирующих alert, есть кнопка «Добавить мод»,
     откат и движок RatCore подключён по правилам репозитория.

   Запуск: node phone-skins/tests/smoke.mjs
   ============================================================ */
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let failed = 0;
function ok(cond, msg) {
  if (cond) console.log('  ✓ ' + msg);
  else { console.error('  ✗ ' + msg); failed++; }
}

const html = readFileSync(join(root, 'index.html'), 'utf8');
const js = readFileSync(join(root, 'app.js'), 'utf8');
const css = readFileSync(join(root, 'style.css'), 'utf8');

// --- ядро темы вырезается и исполняется отдельно (чистая логика)
const core = js.match(/\/\* ===THEME-CORE-BEGIN=== \*\/([\s\S]*?)\/\* ===THEME-CORE-END=== \*\//);
ok(Boolean(core), 'в app.js есть блок THEME-CORE между маркерами');
const sandbox = { console };
sandbox.window = sandbox; sandbox.globalThis = sandbox;
vm.createContext(sandbox);
if (core) vm.runInContext(core[1], sandbox, { filename: 'theme-core.js' });
const C = {
  PRESETS: sandbox.PRESETS, STOCK_THEME: sandbox.STOCK_THEME, ENUMS: sandbox.ENUMS,
  validateMod: sandbox.validateMod, diffThemes: sandbox.diffThemes,
  permissionsForDiff: sandbox.permissionsForDiff, snapshotCountdown: sandbox.snapshotCountdown,
  SNAPSHOT_TTL_MS: sandbox.SNAPSHOT_TTL_MS
};
ok(Array.isArray(C.PRESETS), 'ядро отдаёт PRESETS');

// --- app.js целиком компилируется
try { new vm.Script(js); ok(true, 'app.js компилируется без ошибок'); }
catch (err) { ok(false, 'app.js компилируется без ошибок — ' + err.message); }

// --- пресеты: уникальность, полнота, механики разные
const ids = C.PRESETS.map((p) => p.id);
ok(new Set(ids).size === ids.length, 'id пресетов уникальны (' + ids.join(', ') + ')');
ok(C.PRESETS.length >= 6, 'пресетов не меньше 6 (найдено ' + C.PRESETS.length + ')');
const required = ['wallpaper', 'iconShape', 'iconStyle', 'folderStyle', 'windowAnim', 'windowStyle',
  'dockStyle', 'accent', 'onWall', 'ink', 'surface', 'font', 'gridCols', 'widget', 'radius'];
for (const p of C.PRESETS) {
  const missing = required.filter((f) => p[f] === undefined);
  ok(missing.length === 0, '«' + p.name + '»: все поля темы заданы' + (missing.length ? ' — нет: ' + missing.join(', ') : ''));
  const badEnum = Object.keys(C.ENUMS).filter((f) => !C.ENUMS[f].includes(p[f]));
  ok(badEnum.length === 0, '«' + p.name + '»: перечисления легальны' + (badEnum.length ? ' — плохо: ' + badEnum.join(', ') : ''));
}
for (const [field, label] of [['folderStyle', 'механика папок'], ['windowAnim', 'анимация окон'], ['windowStyle', 'оформление окон'], ['iconShape', 'форма иконок']]) {
  const vals = new Set(C.PRESETS.map((p) => p[field]));
  const covered = C.ENUMS[field].filter((v) => vals.has(v));
  ok(covered.length === C.ENUMS[field].length, label + ': пресеты покрывают все варианты (' + covered.join(', ') + ')');
}

// --- validateMod: честный мод, частичный мод, плохие моды
const stock = C.STOCK_THEME;
const full = C.validateMod({ format: 'phone-skins-mod/1', theme: { name: 'Мой неон', folderStyle: 'bubbles', windowAnim: 'bounce', accent: '#ff00aa' } }, stock, 'mod.json');
ok(full.ok === true, 'честный мод принимается');
if (full.ok) {
  ok(full.theme.folderStyle === 'bubbles' && full.theme.accent === '#ff00aa', 'поля мода применены');
  ok(full.theme.windowStyle === stock.windowStyle, 'неуказанные поля наследуются от базовой темы');
  ok(full.theme.builtin === false && /^[\wа-яё-]+$/i.test(full.theme.id), 'моду присвоены id и builtin=false');
}
const flat = C.validateMod({ name: 'Плоский мод', wallpaperImage: 'data:image/png;base64,iVBORw0KGgo=' }, stock, 'x.json');
ok(flat.ok === true && flat.theme.wallpaperImage.startsWith('data:image/'), 'плоский формат без обёртки и картинка-обои принимаются');

const badCases = [
  ['не объект', 42, /JSON-объектом/],
  ['чужой format', { format: 'unknown/9', name: 'X' }, /Неизвестный формат/],
  ['левый enum', { name: 'X', folderStyle: 'portal' }, /folderStyle/],
  ['url() в обоях', { name: 'X', wallpaper: 'url(javascript:alert(1))' }, /wallpaper/],
  ['кавычки в обоях', { name: 'X', wallpaper: 'red";}body{display:none' }, /wallpaper/],
  ['кривой цвет', { name: 'X', accent: 'red; background:url(x)' }, /accent/],
  ['gridCols вне диапазона', { name: 'X', gridCols: 9 }, /gridCols/],
  ['radius вне диапазона', { name: 'X', radius: -3 }, /radius/],
  ['левый доступ', { name: 'X', permissions: ['root'] }, /permissions/]
];
for (const [label, raw, pattern] of badCases) {
  const res = C.validateMod(raw, stock, 'bad.json');
  ok(res.ok === false && res.errors.some((e) => pattern.test(e)), 'отвергается: ' + label);
}

// --- дифф и доступы
const neon = C.PRESETS.find((p) => p.id === 'neon');
const diff = C.diffThemes(stock, neon);
ok(diff.length >= 8, 'stock → neon меняет много полей (нашлось ' + diff.length + ')');
ok(diff.some((d) => d.field === 'folderStyle') && diff.some((d) => d.field === 'windowAnim'), 'в диффе есть папки и анимация окон');
ok(C.diffThemes(neon, neon).length === 0, 'одинаковые темы не дают диффа');
const perms = C.permissionsForDiff(diff, neon.permissions).map((p) => p.key);
ok(perms.includes('folders') && perms.includes('windows') && perms.includes('wallpaper'), 'доступы выведены из диффа: ' + perms.join(', '));

// --- откат 15 минут
ok(C.SNAPSHOT_TTL_MS === 15 * 60 * 1000, 'окно быстрого отката — ровно 15 минут');
const t0 = 1_700_000_000_000;
ok(/быстрый откат: 14:5\d из 15:00/.test(C.snapshotCountdown(t0, t0 + 5000)), 'свежий снимок показывает обратный отсчёт');
ok(/15 минут вышло/.test(C.snapshotCountdown(t0, t0 + 16 * 60 * 1000)), 'после 15 минут — снимок уходит в историю');

// --- интерфейс: обещанные кнопки и механики на месте
for (const [needle, label] of [
  ['id="btn-upload"', 'кнопка «Добавить мод»'],
  ['id="btn-upload-img"', 'кнопка «Мод из картинки»'],
  ['id="btn-template"', 'кнопка шаблона мода'],
  ['id="btn-rollback"', 'кнопка «Откатить» под телефоном'],
  ['id="file-mod"', 'поле загрузки .json мода'],
  ['id="catalog"', 'каталог модов'],
  ['id="snapshots"', 'история снимков']
]) ok(html.includes(needle), 'в разметке есть: ' + label);

for (const [needle, label] of [
  ['function openPreview(', 'превью перед установкой'],
  ['function startDownload(', 'шаг скачивания'],
  ['function openPermissions(', 'подтверждение доступов'],
  ['function installWithOverlay(', 'установка с анимацией на телефоне'],
  ['function pushSnapshot(', 'снимок перед установкой'],
  ['function rollbackTo(', 'откат по снимку'],
  ['pointerdown', 'перетаскивание окон за заголовок']
]) ok(js.includes(needle), 'в логике есть: ' + label);

for (const style of ['grid', 'stack', 'bubbles', 'list', 'drawer']) {
  ok(css.includes(`[data-folder="${style}"]`) || css.includes(`[data-folder="${style}"] `), 'CSS папок: ' + style);
}
for (const anim of ['pop', 'slide', 'fade', 'bounce', 'flip']) {
  ok(css.includes('win-anim-' + anim), 'CSS анимация окон: ' + anim);
}
for (const ws of ['glass', 'flat', 'retro', 'paper', 'neon']) {
  ok(css.includes(`data-winstyle="${ws}"`), 'CSS оформление окон: ' + ws);
}

// --- никаких блокирующих alert в интерфейсе
const alerts = (js.match(/\balert\s*\(/g) || []).length;
ok(alerts === 0, 'нет блокирующих alert (найдено ' + alerts + ')');

// --- Android: APK-проект, заводской эталон, автообновление, откат файлами
const androidFiles = [
  'android/settings.gradle', 'android/build.gradle', 'android/app/build.gradle',
  'android/app/src/main/AndroidManifest.xml',
  'android/app/src/main/java/com/games/phoneskins/MainActivity.java',
  'android/app/src/main/java/com/games/phoneskins/SkinFiles.java',
  'android/app/src/main/java/com/games/phoneskins/SkinBridge.java',
  'android/app/src/main/java/com/games/phoneskins/UpdateChecker.java',
  'android/app/src/main/assets/factory/index.html',
  'android/app/src/main/assets/factory/style.css',
  'android/app/src/main/assets/factory/app.js',
  'android/tools/sync-factory-assets.mjs',
  'packs/catalog.json',
  '../.github/workflows/phone-skins-apk.yml'
];
for (const f of androidFiles) ok(existsSync(join(root, f)), 'есть файл: ' + f);

const manifest = readFileSync(join(root, androidFiles[3]), 'utf8');
ok(manifest.includes('android.permission.INTERNET'), 'манифест: интернет для обнов с GitHub');
ok(manifest.includes('REQUEST_INSTALL_PACKAGES'), 'манифест: разрешение установки обновы');
ok(manifest.includes('FileProvider'), 'манифест: FileProvider для установщика APK');
ok(manifest.includes('.MainActivity'), 'манифест: MainActivity как лаунчер');

// заводской эталон = веб-код байт-в-байт (app.js/style.css), index без движка
const factoryJs = readFileSync(join(root, 'android/app/src/main/assets/factory/app.js'), 'utf8');
ok(factoryJs === js, 'factory/app.js совпадает с веб app.js байт-в-байт');
const factoryCss = readFileSync(join(root, 'android/app/src/main/assets/factory/style.css'), 'utf8');
ok(factoryCss === css, 'factory/style.css совпадает с веб style.css байт-в-байт');
const factoryHtml = readFileSync(join(root, 'android/app/src/main/assets/factory/index.html'), 'utf8');
ok(!factoryHtml.includes('shared/engine'), 'factory/index.html самодостаточен (без тегов движка)');
ok(factoryHtml.includes('id="btn-factory"') && factoryHtml.includes('id="btn-upload"'), 'factory/index.html содержит все кнопки интерфейса');

// нативный слой: снимки папок, заводской откат, автообновление с GitHub
const skinFiles = readFileSync(join(root, androidFiles[5]), 'utf8');
for (const [needle, label] of [
  ['snapshotState', 'нативный снимок состояния в файлы приложения'],
  ['restoreState', 'восстановление снимка целиком'],
  ['factoryReset', 'заводская внешность из эталона APK'],
  ['MAX_SNAPSHOTS', 'хранятся последние 10 снимков состояния']
]) ok(skinFiles.includes(needle), 'SkinFiles: ' + label);
const updater = readFileSync(join(root, androidFiles[7]), 'utf8');
for (const [needle, label] of [
  ['api.github.com/repos/m98978672-boop/games/releases', 'проверка релизов на GitHub'],
  ['phone-skins-v', 'теги релизов phone-skins-v*'],
  ['phone-skins.apk', 'имя APK-файла обновы'],
  ['packs/catalog.json', 'пак модов с GitHub']
]) ok(updater.includes(needle), 'UpdateChecker: ' + label);
const bridge = readFileSync(join(root, androidFiles[6]), 'utf8');
ok(bridge.includes('snapshotDir') && bridge.includes('factoryReset'), 'SkinBridge отдаёт веб-интерфейсу снимок и заводской откат');
const mainAct = readFileSync(join(root, androidFiles[4]), 'utf8');
ok(mainAct.includes('WebViewAssetLoader') && mainAct.includes('appassets.androidplatform.net'), 'MainActivity отдаёт ассеты через WebViewAssetLoader (без ручной распаковки)');
ok(!mainAct.includes('ensureBootCopy'), 'MainActivity не распаковывает файлы вручную (рабочая папка не нужна)');
ok(readFileSync(join(root, androidFiles[2]), 'utf8').includes('androidx.webkit'), 'в gradle подключён androidx.webkit');
ok(js.includes('window.AndroidSkin') && js.includes('resetToFactory'), 'web app.js ходит в нативный мост при наличии APK');
ok(js.includes('fetchModByLink'), 'web умеет качать мод по ссылке');
ok(html.includes('id="btn-fetch-mod"') && html.includes('id="btn-factory"'), 'в разметке есть «мод по ссылке» и «к заводской»');

const workflow = readFileSync(join(root, androidFiles[13]), 'utf8');
for (const [needle, label] of [
  ['assembleRelease', 'CI собирает APK (release-подпись постоянного ключа)'],
  ['action-gh-release', 'CI публикует релиз GitHub'],
  ['sync-factory-assets', 'CI синхронизирует заводские ассеты из веба']
]) ok(workflow.includes(needle), label);
ok(workflow.includes('phone-skins-v'), 'CI стартует по тегу phone-skins-v*');

// packs/catalog.json: валидный пак для автообновления модов
try {
  const packs = JSON.parse(readFileSync(join(root, 'packs/catalog.json'), 'utf8'));
  ok(packs.format === 'phone-skins-packs/1' && Array.isArray(packs.mods) && packs.mods.length >= 6,
    'packs/catalog.json раздаёт не меньше 6 модов');
  const packCheck = C.validateMod(packs.mods.find((m) => m.id === 'neon'), C.STOCK_THEME, null);
  ok(packCheck.ok === true, 'мод из пака проходит validateMod');
} catch (err) {
  ok(false, 'packs/catalog.json читается — ' + err.message);
}
// --- движок RatCore подключён по правилам репозитория
ok(html.includes('<script src="../shared/engine.js"></script>'), 'подключён shared/engine.js');
ok(html.includes('shared/engine-bootstrap.js'), 'подключён engine-bootstrap.js');
ok(html.includes('data-engine-badge'), 'есть место под плашку движка');
ok(html.indexOf('shared/engine.js') < html.indexOf('src="app.js"'), 'движок подключён ДО своих скриптов');

if (failed) { console.error('\n✗ Провалено проверок: ' + failed); process.exit(1); }
console.log('\n✓ Все проверки пройдены');
