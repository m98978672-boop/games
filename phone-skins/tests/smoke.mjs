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

// --- Android: настоящий лаунчер, моды, автообновление, откат к заводской
const androidFiles = [
  'android/settings.gradle', 'android/build.gradle', 'android/app/build.gradle',
  'android/app/src/main/AndroidManifest.xml',
  'android/app/src/main/java/com/games/phoneskins/LauncherActivity.java',
  'android/app/src/main/java/com/games/phoneskins/ModsActivity.java',
  'android/app/src/main/java/com/games/phoneskins/Theme.java',
  'android/app/src/main/java/com/games/phoneskins/ThemeStore.java',
  'android/app/src/main/java/com/games/phoneskins/Presets.java',
  'android/app/src/main/java/com/games/phoneskins/AppRepository.java',
  'android/app/src/main/java/com/games/phoneskins/ThemeRenderer.java',
  'android/app/src/main/java/com/games/phoneskins/SkinFiles.java',
  'android/app/src/main/java/com/games/phoneskins/UpdateChecker.java',
  'android/app/src/main/res/anim/ps_pop_in.xml',
  'android/app/src/main/res/anim/ps_slide_in.xml',
  'android/app/src/main/res/anim/ps_bounce_in.xml',
  'android/app/src/main/res/xml/file_paths.xml',
  'packs/android-catalog.json',
  '../.github/workflows/phone-skins-apk.yml'
];
for (const f of androidFiles) ok(existsSync(join(root, f)), 'есть файл: ' + f);

const manifest = readFileSync(join(root, androidFiles[3]), 'utf8');
ok(manifest.includes('android.intent.category.HOME'), 'манифест: лаунчер можно сделать домашним (CATEGORY_HOME)');
ok(manifest.includes('android.intent.category.LAUNCHER'), 'манифест: значок в ящике приложений (CATEGORY_LAUNCHER)');
ok(manifest.includes('<queries>'), 'манифест: <queries> для списка настоящих приложений');
ok(manifest.includes('REQUEST_INSTALL_PACKAGES'), 'манифест: разрешение установки обновы');
ok(manifest.includes('FileProvider'), 'манифест: FileProvider для установщика APK');
ok(manifest.includes('.LauncherActivity') && manifest.includes('.ModsActivity'), 'манифест: активности лаунчера и модов');

const launcher = readFileSync(join(root, androidFiles[4]), 'utf8');
for (const [needle, label] of [
  ['makeHomeCell(', 'настоящая сетка приложений на рабочем экране'],
  ['openFolder(', 'папки поверх настоящего экрана'],
  ['openDrawer(', 'ящик всех приложений'],
  ['startDragAndDrop(', 'перетаскивание значков/в папки/в док'],
  ['buildPages(', 'страницы рабочего экрана']
]) ok(launcher.includes(needle), 'LauncherActivity: ' + label);
ok(!launcher.includes('WebView'), 'LauncherActivity: нативный экран без WebView (не фейковый телефон)');
ok(!launcher.includes('ensureBootCopy'), 'LauncherActivity: без ручной распаковки файлов при старте');

const presetsJava = readFileSync(join(root, androidFiles[8]), 'utf8');
ok((presetsJava.match(/make\("/g) || []).length >= 6, 'Presets: не меньше 6 встроенных модов внешности');

const themeJava = readFileSync(join(root, androidFiles[6]), 'utf8');
ok(themeJava.includes('validate()') && themeJava.includes('permissionsFor('), 'Theme: валидация мода и доступы по диффу');

const storeJava = readFileSync(join(root, androidFiles[7]), 'utf8');
for (const [needle, label] of [
  ['snapshotCurrent(', 'снимок темы перед установкой'],
  ['restoreSnapshot(', 'откат темы из снимка целиком'],
  ['defaults(', 'заводская раскладка рабочего экрана']
]) ok(storeJava.includes(needle), 'ThemeStore: ' + label);

const modsJava = readFileSync(join(root, androidFiles[5]), 'utf8');
for (const [needle, label] of [
  ['showPreview(', 'превью мода с диффом до установки'],
  ['installTheme(', 'установка мода со снимком'],
  ['factoryReset()', 'возврат к заводской внешности']
]) ok(modsJava.includes(needle), 'ModsActivity: ' + label);
ok(modsJava.includes('CATEGORY_HOME'), 'ModsActivity: переход на настоящий домашний экран после установки');

const updater = readFileSync(join(root, androidFiles[12]), 'utf8');
for (const [needle, label] of [
  ['api.github.com/repos/m98978672-boop/games/releases', 'проверка релизов на GitHub'],
  ['phone-skins-v', 'теги релизов phone-skins-v*'],
  ['phone-skins.apk', 'имя APK-файла обновы'],
  ['packs/android-catalog.json', 'пак Android-модов с GitHub']
]) ok(updater.includes(needle), 'UpdateChecker: ' + label);

const gradleApp = readFileSync(join(root, androidFiles[2]), 'utf8');
ok(!gradleApp.includes('androidx.webkit'), 'gradle: WebView-библиотека не нужна нативному лаунчеру');
ok(/versionCode\s+4/.test(gradleApp), 'gradle: versionCode поднят до 4 (v1.2.0 оболочка поверх v1.1)');

const workflow = readFileSync(join(root, androidFiles[18]), 'utf8');
ok(workflow.includes('assembleRelease'), 'CI собирает APK (release-подпись постоянного ключа)');
ok(workflow.includes('action-gh-release'), 'CI публикует релиз GitHub');
ok(workflow.includes('phone-skins-v'), 'CI стартует по тегу phone-skins-v*');
ok(!workflow.includes('sync-factory-assets'), 'CI больше не синхронизирует веб-ассеты (лаунчер нативный)');

try {
  const packs = JSON.parse(readFileSync(join(root, 'packs/android-catalog.json'), 'utf8'));
  ok(packs.format === 'phone-skins-android-packs/1' && Array.isArray(packs.mods) && packs.mods.length >= 6,
    'packs/android-catalog.json раздаёт не меньше 6 Android-модов');
  ok(packs.mods.every((m) => m.wallpaper && m.wallpaper.type && m.iconShape && m.folderStyle && m.windowAnim),
    'каждый Android-мод из пака задаёт обои, иконки, папки и анимацию');
} catch (err) {
  ok(false, 'packs/android-catalog.json читается — ' + err.message);
}


// --- Android: оболочка телефона целиком (блокировка, шторка, недавние, клавиатура, ассистент)
const shellFiles = {
  shells: 'android/app/src/main/java/com/games/phoneskins/Shells.java',
  accessibility: 'android/app/src/main/java/com/games/phoneskins/ShellAccessibilityService.java',
  shellService: 'android/app/src/main/java/com/games/phoneskins/ShellService.java',
  boot: 'android/app/src/main/java/com/games/phoneskins/BootReceiver.java',
  lock: 'android/app/src/main/java/com/games/phoneskins/LockActivity.java',
  shade: 'android/app/src/main/java/com/games/phoneskins/NotificationsActivity.java',
  recents: 'android/app/src/main/java/com/games/phoneskins/RecentsActivity.java',
  assistant: 'android/app/src/main/java/com/games/phoneskins/AssistantActivity.java',
  ime: 'android/app/src/main/java/com/games/phoneskins/ShellIme.java',
  notifListener: 'android/app/src/main/java/com/games/phoneskins/ShellNotificationListener.java',
  tile: 'android/app/src/main/java/com/games/phoneskins/ShellTileService.java',
  voice: 'android/app/src/main/java/com/games/phoneskins/ShellVoiceService.java',
  recognition: 'android/app/src/main/java/com/games/phoneskins/ShellRecognitionService.java',
  liveWallpaper: 'android/app/src/main/java/com/games/phoneskins/ShellWallpaperService.java',
  accessibilityXml: 'android/app/src/main/res/xml/shell_accessibility.xml',
  imeXml: 'android/app/src/main/res/xml/shell_ime.xml',
  wallpaperXml: 'android/app/src/main/res/xml/shell_wallpaper.xml',
  tileDrawable: 'android/app/src/main/res/drawable/ps_tile.xml'
};
for (const [name, f] of Object.entries(shellFiles)) ok(existsSync(join(root, f)), 'оболочка: есть файл ' + name);

const shellManifest = readFileSync(join(root, 'android/app/src/main/AndroidManifest.xml'), 'utf8');
for (const [needle, label] of [
  ['BIND_ACCESSIBILITY_SERVICE', 'ядро оболочки в спец. возможностях'],
  ['BIND_NOTIFICATION_LISTENER_SERVICE', 'слушатель настоящих уведомлений'],
  ['BIND_INPUT_METHOD', 'клавиатура оболочки во всех приложениях'],
  ['BIND_WALLPAPER', 'живые обои оболочки'],
  ['BIND_QUICK_SETTINGS_TILE', 'плитка быстрой шторки'],
  ['BIND_VOICE_INTERACTION', 'голосовая служба ассистента'],
  ['android.intent.action.BOOT_COMPLETED', 'перезапуск оболочки после перезагрузки'],
  ['android:showWhenLocked="true"', 'экран блокировки поверх системного keyguard'],
  ['PACKAGE_USAGE_STATS', 'история запусков для недавних оболочки'],
  ['SET_WALLPAPER', 'системные обои мода на дом+блокировку']
]) ok(shellManifest.includes(needle), 'манифест оболочки: ' + label);

const themeShell = readFileSync(join(root, 'android/app/src/main/java/com/games/phoneskins/Theme.java'), 'utf8');
for (const [needle, label] of [
  ['shellLock', 'мод включает экран блокировки оболочки'],
  ['shellKeyboard', 'мод включает клавиатуру оболочки'],
  ['shellShade', 'мод включает шторку оболочки'],
  ['shellRecents', 'мод включает недавние оболочки'],
  ['shellAssistant', 'мод включает ассистента оболочки'],
  ['wallpaperTarget', 'мод решает, куда ставить системные обои'],
  ['LOCK_STYLES', 'валидация вида экрана блокировки']
]) ok(themeShell.includes(needle), 'Theme оболочки: ' + label);

const shellsJava = readFileSync(join(root, shellFiles.shells), 'utf8');
for (const [needle, label] of [
  ['applySystemWallpaper(', 'ставит обои на домашний экран и блокировку телефона'],
  ['WallpaperManager.FLAG_LOCK', 'обои именно на экран блокировки тоже'],
  ['openLiveWallpaper', 'выбор живых обоев оболочки'],
  ['cmd package set-home-activity', 'ADB-команда глубокого домашнего экрана'],
  ['window_animation_scale', 'ADB меняет системные масштабы анимаций окон'],
  ['isAccessibilityOn(', 'статусы выданных доступов оболочки']
]) ok(shellsJava.includes(needle), 'Shells: ' + label);

const lockJava = readFileSync(join(root, shellFiles.lock), 'utf8');
ok(lockJava.includes('setShowWhenLocked(true)'), 'LockActivity: экран поверх системного keyguard');
ok(lockJava.includes('requestDismissKeyguard'), 'LockActivity: кнопка системной разблокировки');
ok(lockJava.includes('checkPin'), 'LockActivity: PIN оболочки');

const imeJava = readFileSync(join(root, shellFiles.ime), 'utf8');
ok(imeJava.includes('extends InputMethodService'), 'ShellIme: настоящая клавиатура во все приложения');
ok(imeJava.includes('commitText'), 'ShellIme: печать через InputConnection');

const shadeJava = readFileSync(join(root, shellFiles.shade), 'utf8');
ok(shadeJava.includes('ShellNotificationListener'), 'NotificationsActivity: настоящие уведомления телефона');

const recentsJava = readFileSync(join(root, shellFiles.recents), 'utf8');
ok(recentsJava.includes('UsageStatsManager'), 'RecentsActivity: порядок запуска из истории телефона');
ok(recentsJava.includes('ACTION_USAGE_ACCESS_SETTINGS'), 'RecentsActivity: доступ к истории выдаётся в настройках');

const modsShellJava = readFileSync(join(root, 'android/app/src/main/java/com/games/phoneskins/ModsActivity.java'), 'utf8');
for (const [needle, label] of [
  ['Оболочка телефона целиком', 'центр управления оболочкой в модах'],
  ['applySystemWallpaper(this, t)', 'откат тоже возвращает системные обои'],
  ['applySystemWallpaper(ModsActivity.this, toSave)', 'установка мода ставит системные обои'],
  ['ACTION_INPUT_METHOD_SETTINGS', 'выбор клавиатуры оболочки в настройках ввода'],
  ['ROLE_ASSISTANT', 'наш ассистент занимает роль ассистента'],
  ['requestAddTileService', 'плитка шторки добавляется в системную шторку'],
  ['showAdbCommand', 'ADB-команда глубокой оболочки показывается и копируется']
]) ok(modsShellJava.includes(needle), 'ModsActivity оболочка: ' + label);

const launcherShellJava = readFileSync(join(root, 'android/app/src/main/java/com/games/phoneskins/LauncherActivity.java'), 'utf8');
ok(launcherShellJava.includes('Шторка оболочки'), 'LauncherActivity: шторка и недавние оболочки из меню домашнего экрана');
ok(launcherShellJava.includes('UpdateChecker.checkOnStart(this)'), 'LauncherActivity: проверка обновы при входе реально вызывается');

try {
  const packs2 = JSON.parse(readFileSync(join(root, 'packs/android-catalog.json'), 'utf8'));
  ok(packs2.mods.every((m) => typeof m.shellLock === 'boolean' && typeof m.shellKeyboard === 'boolean'
      && m.wallpaperTarget && m.lockStyle),
    'паки Android-модов задают всю оболочку: блокировку, клавиатуру, обои и стиль lock');
} catch (err) {
  ok(false, 'packs/android-catalog.json оболочка читается — ' + err.message);
}

// --- движок RatCore подключён по правилам репозитория
ok(html.includes('<script src="../shared/engine.js"></script>'), 'подключён shared/engine.js');
ok(html.includes('shared/engine-bootstrap.js'), 'подключён engine-bootstrap.js');
ok(html.includes('data-engine-badge'), 'есть место под плашку движка');
ok(html.indexOf('shared/engine.js') < html.indexOf('src="app.js"'), 'движок подключён ДО своих скриптов');

if (failed) { console.error('\n✗ Провалено проверок: ' + failed); process.exit(1); }
console.log('\n✓ Все проверки пройдены');
