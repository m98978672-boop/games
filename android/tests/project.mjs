#!/usr/bin/env node
// ============================================================
// Проверки Android-проекта Pocket One без Android SDK.
// Запуск: node android/tests/project.mjs
//
// 1. Все обязательные файлы проекта на месте.
// 2. Кода с WebView нет вообще (требование владельца: «без веб в приложухе»).
// 3. Манифест содержит нужные разрешения и FileProvider.
// 4. Версия и имя пакета согласованы, автообновление смотрит на этот репозиторий.
// 5. CI собирает APK и выкладывает его в Release (без этого автообновление мертво).
// ============================================================
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const A = 'android';
let failed = 0;

function ok(cond, msg) {
  if (cond) console.log('  ✓ ' + msg);
  else {
    console.error('  ✗ ' + msg);
    failed++;
  }
}

const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const requires = [
  'settings.gradle',
  'build.gradle',
  'gradle.properties',
  'app/build.gradle',
  'app/src/main/AndroidManifest.xml',
  'app/src/main/java/com/pocketone/app/MainActivity.java',
  'app/src/main/java/com/pocketone/app/ui/XmbView.java',
  'app/src/main/java/com/pocketone/app/ui/GuideView.java',
  'app/src/main/java/com/pocketone/app/ui/BootView.java',
  'app/src/main/java/com/pocketone/app/data/Catalog.java',
  'app/src/main/java/com/pocketone/app/data/GameLibrary.java',
  'app/src/main/java/com/pocketone/app/data/Storage.java',
  'app/src/main/java/com/pocketone/app/ui/Icons.java',
  'app/src/main/java/com/pocketone/app/update/Updater.java',
  'app/src/main/res/values/styles.xml',
  'app/src/main/assets/servers.json',
  'app/src/main/java/com/pocketone/app/data/EmulatorInstaller.java',
  'app/src/main/java/com/pocketone/app/data/LanLobby.java',
  'app/src/main/java/com/pocketone/app/ui/PongView.java',
  'app/src/main/java/com/pocketone/app/data/GitHubGames.java',
  'app/src/main/java/com/pocketone/app/data/Apps.java',
  'app/src/main/java/com/pocketone/app/data/Installed.java',
  'app/src/main/java/com/pocketone/app/data/GameArt.java',
  'app/src/main/java/com/pocketone/app/ui/GameCardView.java',
  'app/src/main/res/xml/file_paths.xml',
  'app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml',
  'README.md'
];

console.log('POCKET ONE — проверка Android-проекта');

for (const file of requires) {
  ok(existsSync(join(ROOT, A, file)), 'есть ' + file);
}

// --- нет веба -------------------------------------------------
const javaFiles = [
  'MainActivity.java',
  'ui/XmbView.java',
  'ui/GuideView.java',
  'ui/BootView.java',
  'ui/Icons.java',
  'data/Catalog.java',
  'data/GitHubGames.java',
  'data/Apps.java',
  'data/Installed.java',
  'data/GameArt.java',
  'ui/GameCardView.java',
  'data/EmulatorInstaller.java',
  'data/EmulatorInstaller.java',
  'data/LanLobby.java',
  'ui/PongView.java',
  'data/GameLibrary.java',
  'update/Updater.java'
].map((p) => `${A}/app/src/main/java/com/pocketone/app/${p}`);

const javaSources = javaFiles.map(read).join('\n');
ok(javaFiles.includes(`${A}/app/src/main/java/com/pocketone/app/ui/Icons.java`),
  'иконки вынесены в Icons.java');
const forbidden = [/android\.webkit\.WebView/, /\bloadUrl\s*\(/, /javascript:/i, /<iframe/i];
for (const pattern of forbidden) {
  ok(!pattern.test(javaSources), 'нет ' + pattern.source + ' в коде приложения');
}
ok(!/WebView/i.test(read(`${A}/app/src/main/AndroidManifest.xml`)), 'манифест не подключает WebView');
ok(/Canvas/.test(read(`${A}/app/src/main/java/com/pocketone/app/ui/XmbView.java`)),
  'меню рисуется на Canvas (родные View)');

// --- манифест -------------------------------------------------
const manifest = read(`${A}/app/src/main/AndroidManifest.xml`);
for (const permission of [
  'android.permission.INTERNET',
  'android.permission.REQUEST_INSTALL_PACKAGES',
  'android.permission.READ_EXTERNAL_STORAGE'
]) {
  ok(manifest.includes(`android:name="${permission}"`), 'разрешение ' + permission.split('.').pop());
}
ok(manifest.includes('androidx.core.content.FileProvider'), 'есть FileProvider для установки APK');
ok(manifest.includes('<queries>'), 'есть <queries> для поиска эмуляторов на Android 11+');
ok(manifest.includes('android:screenOrientation="sensorLandscape"'), 'интерфейс рассчитан на ландшафт');

// --- версия и обновления -------------------------------------
const appGradle = read(`${A}/app/build.gradle`);
ok(/namespace 'com\.pocketone\.app'/.test(appGradle), 'namespace com.pocketone.app');
ok(/minSdk 24/.test(appGradle), 'minSdk 24');
ok(/targetSdk 34/.test(appGradle), 'targetSdk 34');
ok(/buildConfig true/.test(appGradle), 'BuildConfig включён (нужен для VERSION_CODE)');
ok(/pocketVersionCode/.test(appGradle), 'версия подставляется из CI');

const updater = read(`${A}/app/src/main/java/com/pocketone/app/update/Updater.java`);
ok(/OWNER = "m98978672-boop"/.test(updater), 'обновления берутся из этого репозитория');
ok(/REPO = "games"/.test(updater), 'репозиторий games');
ok(/TAG_PREFIX = "pocket-one-v"/.test(updater), 'теги релиза pocket-one-v*');
ok(/api\.github\.com\/repos\//.test(updater), 'используется GitHub Releases API');
ok(/DownloadManager/.test(updater), 'скачивание через DownloadManager');
ok(/FileProvider\.getUriForFile/.test(updater), 'установка через FileProvider');
ok(/MANAGE_UNKNOWN_APP_SOURCES/.test(updater), 'запрос разрешения на установку, без обходов');
ok(/VERSION_CODE/.test(updater), 'версия сравнивается с BuildConfig.VERSION_CODE');

// --- загрузочная анимация ------------------------------------
const boot = read(`${A}/app/src/main/java/com/pocketone/app/ui/BootView.java`);
ok(/drawWaves/.test(boot) && /drawFlare/.test(boot) && /drawMark/.test(boot),
  'загрузка: волны → вспышка → знак');
ok(/onTouchEvent/.test(boot), 'анимацию можно пропустить тапом');

// --- гибрид двух стилей --------------------------------------
const xmb = read(`${A}/app/src/main/java/com/pocketone/app/ui/XmbView.java`);
ok(/drawCategories/.test(xmb) && /drawItems/.test(xmb), 'XMB: столбец категорий + ряд предметов');
ok(/PS_BLUE|2B7FFF/.test(xmb) && /XB_GREEN|10B981/.test(xmb),
  'в палитре есть и PlayStation-синий, и Xbox-зелёный');
const guide = read(`${A}/app/src/main/java/com/pocketone/app/ui/GuideView.java`);
ok(/GUIDE/.test(guide), 'панель Guide в стиле Xbox');
ok(/ValueAnimator/.test(guide), 'панель выезжает с анимацией');


// --- иконки и лимит 60 ГБ ------------------------------------
const main = read(`${A}/app/src/main/java/com/pocketone/app/MainActivity.java`);
const icons = read(`${A}/app/src/main/java/com/pocketone/app/ui/Icons.java`);
const iconIds = (icons.match(/public static final int [A-Z0-9_]+ = \d+;/g) || []).length;
ok(iconIds >= 15, 'иконок объявлено: ' + iconIds + ' (вкладки + консоли)');
for (const kind of ['CAT_GAMES', 'CAT_EMULATORS', 'CAT_UPDATES', 'CAT_SETTINGS',
  'PS1', 'PS2', 'PSP', 'GC', 'NDS', 'GBA', 'N64', 'RETRO']) {
  ok(icons.includes('int ' + kind + ' ='), 'есть иконка ' + kind);
}
ok(/forExtension\(String ext\)/.test(icons), 'иконка подбирается по расширению образа');
ok(/forEmulator\(String pkg\)/.test(icons), 'иконка подбирается по пакету эмулятора');
ok(/Icons\.draw\(canvas, category\.icon/.test(xmb), 'у каждой вкладки своя иконка');
ok(/Icons\.draw\(canvas, item\.icon/.test(xmb), 'у каждой карточки эмулятора/игры своя иконка');
ok(/item\.action == 2/.test(xmb), 'на карточке рисуется значок «Скачать»');
ok(/Хранилище игр/.test(main), 'в настройках есть место хранения игр');
ok(/Скачать/.test(main) && /Открыть/.test(main), 'карточки эмуляторов пишут «Скачать»/«Открыть»');

const storage = read(`${A}/app/src/main/java/com/pocketone/app/data/Storage.java`);
ok(/BUDGET_BYTES = 60L \* 1024L \* 1024L \* 1024L/.test(storage), 'лимит библиотеки 60 ГБ');
ok(/withinBudget/.test(storage), 'игры фильтруются по лимиту 60 ГБ');
ok(/locationLabel/.test(storage), 'показывается, где лежат игры');
ok(/freeBytes/.test(storage), 'считается свободное место на устройстве');
ok(/withinBudget\(found, Storage\.BUDGET_BYTES\)/.test(main), 'сканер учитывает лимит 60 ГБ');
ok(/Storage\.summary/.test(main), 'на вкладке «Игры» видно «X из 60 ГБ»');


// --- игры с открытым кодом из GitHub -------------------------
const ghGames = read(`${A}/app/src/main/java/com/pocketone/app/data/GitHubGames.java`);
const gameEntries = (ghGames.match(/new Game\(/g) || []).length;
ok(gameEntries >= 18, 'игр с открытым кодом из GitHub: ' + gameEntries);
const apkRepos = [...ghGames.matchAll(/new Game\(\s*"[^"]+",\s*"([^"]+)"/g)].map((m) => m[1]);
ok(apkRepos.length >= 18, 'у каждой игры указан репозиторий GitHub: ' + apkRepos.length);
for (const repo of ['00-Evan/shattered-pixel-dungeon', 'Anuken/MindustryBuilds', 'yairm210/Unciv',
  'luanti-org/luanti', 'diasurgical/devilutionX', 'supertuxkart/stk-code',
  'SecUSo/privacy-friendly-2048', 'SecUSo/privacy-friendly-sudoku',
  'SecUSo/privacy-friendly-minesweeper', 'SecUSo/privacy-friendly-memory',
  'LonamiWebs/Klooni1010', 'HarmonyHoney/ROTA', 'retrowars/retrowars',
  'simutrans/simutrans', 'cataclysmbnteam/Cataclysm-BN']) {
  ok(ghGames.includes(repo), 'есть проверенный репозиторий ' + repo);
}
ok(/Ретро и консоли/.test(ghGames), 'есть каталог «Ретро и консоли»');
ok(/переделан|с веба|веб-классика|с веба/.test(ghGames), 'отмечены игры, переделанные с веба');
ok(/public static final List<Game> ALL/.test(ghGames), 'каталог игр — готовый список');
ok(/public static List<Folder> folders/.test(ghGames), 'каталоги — папки по режимам и жанрам');
ok(/public static List<Game> search/.test(ghGames), 'поиск по играм каталога');
ok(!/http/.test(ghGames), 'в каталоге нет ссылок в браузер');
const descCount = (ghGames.match(/DESCRIPTIONS\.put\(/g) || []).length;
ok(descCount >= 18, 'у игр есть описания: ' + descCount);

const art = read(`${A}/app/src/main/java/com/pocketone/app/data/GameArt.java`);
ok(/getApplicationIcon/.test(art), 'аватарка берётся из иконки установленной игры');
ok(/github\.com\//.test(art), 'иначе качается картинка проекта с GitHub');
ok(/fallback/.test(art) && /LinearGradient/.test(art),
  'если картинки нет — текстура доводится до аватарки');
ok(/getCacheDir/.test(art), 'аватарки кэшируются, чтобы не качать дважды');

const card = read(`${A}/app/src/main/java/com/pocketone/app/ui/GameCardView.java`);
ok(/Открыть/.test(card) && /Скачать APK/.test(card) && /Удалить/.test(card),
  'в карточке есть действия: открыть, скачать, удалить');
ok(/clipPath/.test(card) && /wrap\(/.test(card),
  'аватарка вписана в круг, текст переносится по ширине');

const apps = read(`${A}/app/src/main/java/com/pocketone/app/data/Apps.java`);
ok(/getLaunchIntentForPackage/.test(apps), 'установленная игра запускается из приложения');
ok(/findPackage/.test(apps), 'пакет находится по названию, даже если он отличается');

const installer = read(`${A}/app/src/main/java/com/pocketone/app/data/EmulatorInstaller.java`);
ok(/releases\?per_page=10/.test(installer),
  'APK ищется по релизам GitHub, начиная с самого свежего');
ok(/ARMSX2\/ARMSX2/.test(installer) && /Vita3K\/Vita3K/.test(installer)
  && /skylersaleh\/SkyEmu/.test(installer) && /flyinghead\/flycast/.test(installer)
  && /azahar-emu\/azahar/.test(installer), 'эмуляторы с APK прямо в GitHub Releases');
ok(/DownloadManager/.test(installer), 'скачивание APK через DownloadManager');
ok(!/FALLBACK_PAGES|ACTION_VIEW/.test(installer), 'никаких страниц вместо скачивания');
ok(/public static void resolve\(String repo/.test(installer), 'один резолвер для игр и эмуляторов');

const lobby = read(`${A}/app/src/main/java/com/pocketone/app/data/LanLobby.java`);
ok(/DISCOVERY_PORT/.test(lobby) && /GAME_PORT/.test(lobby), 'лобби ищет друзей в Wi-Fi и держит TCP-порт');
ok(/ping\(String host, int port/.test(lobby), 'есть замер пинга до серверов');
ok(/public static ServerSocket host/.test(lobby), 'можно создать лобби');
ok(/public static Socket join/.test(lobby), 'можно подключиться к другу');

const serversJson = JSON.parse(read(`${A}/app/src/main/assets/servers.json`));
ok(Array.isArray(serversJson.servers) && serversJson.servers.length >= 3, 'в списке серверов ' + serversJson.servers.length + ' точек');
ok(serversJson.servers.some((s) => s.host === '77.88.8.8'), 'есть российская точка для низкого пинга');

const pong = read(`${A}/app/src/main/java/com/pocketone/app/ui/PongView.java`);
ok(/MODE_HOST/.test(pong) && /MODE_CLIENT/.test(pong), 'пинг-понг работает по сети (хост/клиент)');
ok(/DataInputStream/.test(pong), 'состояние игры передаётся по сокету');
ok(/onTouchEvent/.test(pong), 'управление ракеткой пальцем');

ok(/showSearch|searchBar/.test(main), 'в приложении есть экран поиска');
ok(/GitHubGames\.folders\(\)/.test(main), 'каталоги открываются как папки в разделе «Игры»');
ok(/GitHubGames\.search\(/.test(main), 'поиск идёт по играм каталога');
ok(/openGameCard/.test(main) && /Apps\.launch/.test(main),
  'у каждой игры своя карточка с запуском');
ok(/GameCardView/.test(main) && /GameArt/.test(main),
  'карточка игры показывает аватарку и описание');
ok(/setStatus|pollInstall/.test(main), 'карточка сообщает о ходе загрузки и установки');
ok(/KEY_PENDING_PKG/.test(main) && /checkPendingInstall/.test(main),
  'ожидание установки сохраняется и проверяется после возврата');
ok(/labelOf|normalize/.test(main), 'установку узнаём и по другому имени пакета');
ok(/startApkDownload/.test(main), 'нажатие карточки сразу начинает загрузку APK');
ok(/showServersHelp/.test(main), 'у серверов есть объяснение');
ok(/SCREEN_DOWNLOADS/.test(main) && /Скачанное/.test(main),
  'есть раздел «Скачанное» — установленные игры не надо искать на телефоне');
ok(/Installed\.remember/.test(main) && /Installed\.all/.test(main),
  'приложение запоминает, что скачало');
ok(/ACTION_PACKAGE_ADDED/.test(main) && /installReceiver/.test(main),
  'после установки игра открывается сама');
ok(!/CatalogData/.test(main), 'браузерного каталога в приложении нет');
ok(/SCREEN_FOLDERS/.test(main) && /SCREEN_ALL/.test(main), 'раздел «Игры» с подразделами');
ok(/ЛОББИ/.test(main), 'есть раздел лобби');
ok(/openEmulator/.test(main) && /EmulatorInstaller/.test(main), 'эмуляторы ставятся из приложения');

// --- CI -------------------------------------------------------
const workflowPath = '.github/workflows/pocket-one-apk.yml';
ok(existsSync(join(ROOT, workflowPath)), 'есть workflow сборки APK');
if (existsSync(join(ROOT, workflowPath))) {
  const workflow = read(workflowPath);
  ok(/assembleRelease/.test(workflow), 'CI собирает release APK');
  ok(/upload-artifact/.test(workflow), 'APK выгружается артефактом');
  ok(/gh release (create|upload)/.test(workflow), 'CI публикует APK в Release (источник автообновления)');
  ok(/pocket-one-v/.test(workflow), 'релиз привязан к тегу pocket-one-v*');
  ok(/node android\/tests\/project\.mjs/.test(workflow), 'CI прогоняет эти проверки');
}

// --- 1.13.0: танчики и стабильный выбор -----------------------
ok(read(`${A}/app/src/main/java/com/pocketone/app/ui/XmbView.java`)
  .includes('setCategoriesKeepingPosition'),
  'пересборка списка не сбрасывает выбор на первую игру');
ok(/applyCategories/.test(main) && /keepSelection/.test(main),
  'после закрытия карточки курсор остаётся на той же игре');
ok(/sameCard/.test(main), 'установка не закрывает чужую карточку');
ok(/openDetail\(/.test(main), 'удаление живёт в подробной карточке игры');
ok(/AppHider\.uninstall|Apps\.uninstall/.test(main) && /Installed\.forget/.test(main),
  'карточка умеет снимать игру с телефона и чистить запись');

const tanks = read(`${A}/app/src/main/java/com/pocketone/app/ui/TanksView.java`);
ok(/class TanksView/.test(tanks), 'танчики — отдельная игра внутри приложения');
ok(/BRICK/.test(tanks) && /BASE/.test(tanks) && /STEEL/.test(tanks),
  'кирпичи, сталь и орёл-база на месте');
ok(/SparseIntArray/.test(tanks), 'у каждого игрока свой палец на управлении');
ok(/playerCount/.test(tanks) && /tanks2/.test(main) && /tanks1/.test(main),
  'танчики: 2 игрока на одном телефоне и режим против ИИ');

const superTux = read(`${A}/app/src/main/java/com/pocketone/app/data/GitHubGames.java`);
ok(/SuperTux\/supertux/.test(superTux), 'в каталоге появился SuperTux с APK в релизах');

// --- 1.14.0: карточка закрывается, интерфейс не висит -------------
const cardSrc = read(`${A}/app/src/main/java/com/pocketone/app/ui/GameCardView.java`);
ok(/post\(\(\) -> \{/.test(cardSrc),
  'кнопки карточки срабатывают после касания, а не внутри него');
ok(/cornerRect/.test(cardSrc) && /✕/.test(cardSrc),
  'в углу карточки есть отдельный крестик «закрыть»');
ok(/ACTION_CANCEL/.test(cardSrc), 'отменённое касание не оставляет нажатую кнопку');
ok(/invalidateCache/.test(main) && /invalidateCache/.test(read(`${A}/app/src/main/java/com/pocketone/app/data/Apps.java`)),
  'список приложений кэшируется, а не перебирается на каждый клик');
ok(/MEMORY/.test(read(`${A}/app/src/main/java/com/pocketone/app/data/GameArt.java`)),
  'аватарки держатся в памяти, а не декодируются каждый раз');

// --- 1.15.0: танки с GitHub ----------------------------------
const ghSrc = read(`${A}/app/src/main/java/com/pocketone/app/data/GitHubGames.java`);
ok(/anevero\/tanks/.test(ghSrc), 'танки из GitHub: anevero/tanks');
ok(/CyanogenMod13\/TankzorsPro/.test(ghSrc), 'танки из GitHub: Tankzors');
ok(/Tanks \(Qt, с GitHub\)/.test(ghSrc) && /Tankzors/.test(ghSrc),
  'обе игры-танка есть в каталоге и в поиске');
ok(!/Танчики \(в приложении\)/.test(main),
  'встроенная мини-игра больше не выдаёт себя за игру из каталога');

const installerSrc = read(`${A}/app/src/main/java/com/pocketone/app/data/EmulatorInstaller.java`);
ok(/releases\?per_page=10/.test(installerSrc),
  'если в свежем релизе нет APK — поиск идёт по прошлым релизам');

// --- 1.16.0: тап запускает, запуск с фолбэком -------------------
const xmbSrc = read(`${A}/app/src/main/java/com/pocketone/app/ui/XmbView.java`);
ok(/itemIndex = i;\s*\n\s*invalidate\(\);\s*\n\s*activate\(\);/m.test(xmbSrc),
  'одно касание по игре сразу открывает её, а не просто выделяет');
ok(/firstLauncherIntent/.test(read(`${A}/app/src/main/java/com/pocketone/app/data/Apps.java`)),
  'запуск ищет активность вручную, если обычный launch-intent пуст');
ok(/система не даёт запустить/.test(main),
  'если игра стоит, но не запускается — об этом сказано прямо');

const gh2 = read(`${A}/app/src/main/java/com/pocketone/app/data/GitHubGames.java`);
for (const repo of ['Dariasteam/TowerJumper', 'HarmonyHoney/tiny_crate', 'HurTeng/StormPlane',
  'PubDeer/astro-loop', 'Sesu8642/FeudalTactics', 'mykola-dev/Tetris',
  'sidhant947/ArrowEscape', 'meikpiep/gauguin']) {
  ok(gh2.includes(repo), 'новая игра: ' + repo);
}

// --- 1.17.0: спрятать иконки и не потерять игру --------------------
const hider = read(`${A}/app/src/main/java/com/pocketone/app/data/AppHider.java`);
ok(/isDeviceOwner/.test(hider) && /setApplicationHidden/.test(hider),
  'иконки прячутся через владельца устройства (Device Owner)');
ok(/launch\(Context/.test(hider), 'спрятанную игру запускаем из приложения');
ok(/uninstall\(Context/.test(hider), 'перед удалением иконка возвращается на место');
ok(/hide_icons/.test(main) && /toggleHiddenIcons/.test(main),
  'в меню есть переключатель «спрятать иконки»');
ok(manifest.includes('.data.PocketAdmin') && manifest.includes('BIND_DEVICE_ADMIN'),
  'админ-компонент объявлен в манифесте');
ok(existsSync(join(ROOT, 'android/app/src/main/res/xml/device_admin.xml')),
  'есть описание политик администратора');
ok(/rescan_installed/.test(main), 'в «Скачанном» есть поиск установленных игр');
ok(/syncInstalledLibrary\(\);\s*\n\s*buildCategories\(\);\s*\n\s*checkPendingInstall/.test(main),
  'при возврате в приложение список сверяется с телефоном');
ok(/'скрыта'|спрятано/.test(main), 'видно, что игра спрятана');

// --- 1.18.0: аудит багов ---------------------------------------
ok(/resolveDownloaded/.test(main) && /COLUMN_LOCAL_URI/.test(main),
  'путь скачанного APK берётся у DownloadManager, а не угадывается');
ok(/lastFile/.test(read(`${A}/app/src/main/java/com/pocketone/app/data/EmulatorInstaller.java`))
  && /lastFile/.test(read(`${A}/app/src/main/java/com/pocketone/app/update/Updater.java`)),
  'установщик помнит реальный файл загрузки');
ok(/return null;\s*\n\s*if \(!dir\.exists\(\)/.test(read(`${A}/app/src/main/java/com/pocketone/app/data/EmulatorInstaller.java`))
  || /if \(dir == null\) return null;/.test(read(`${A}/app/src/main/java/com/pocketone/app/data/EmulatorInstaller.java`)),
  'без внешней папки загрузка не падает, а отменяется');
ok(/progressGeneration/.test(main), 'старый поток прогресса не перебивает новый');
ok(/homeX/.test(read(`${A}/app/src/main/java/com/pocketone/app/ui/TanksView.java`)),
  'в танчиках каждый игрок возрождается на своей точке');
ok(/score \+= 100/.test(read(`${A}/app/src/main/java/com/pocketone/app/ui/TanksView.java`)),
  'в танчиках очки начисляются за уничтоженных врагов');
ok(/без изменений/.test(read(`${A}/app/src/main/java/com/pocketone/app/data/Installed.java`)),
  'список установленного не перезаписывается без изменений');
ok(/line2/.test(read(`${A}/app/src/main/java/com/pocketone/app/ui/XmbView.java`)),
  'длинные сообщения переносятся, а не обрезаются');
ok(/lift/.test(read(`${A}/app/src/main/java/com/pocketone/app/ui/XmbView.java`)),
  'сообщение не наезжает на плашку загрузки');

// --- 1.19.0: каталог до 55 и лимит веса ------------------------
ok(/MAX_APK_BYTES/.test(read(`${A}/app/src/main/java/com/pocketone/app/data/EmulatorInstaller.java`)),
  'APK тяжелее 100 МБ не скачивается');
const gh3 = read(`${A}/app/src/main/java/com/pocketone/app/data/GitHubGames.java`);
for (const repo of ['CrossplayGaming/megarocket', 'agateau/pixelwheels', 'ochadenas/cpudefense',
  'suve/LD25', 'SzJoakim93/Munkiki-android', 'MaximilienNaveau/trampoline',
  'LingASDJ/Magic_Ling_Pixel_Dungeon', 'all3f0r1/oubliettes']) {
  ok(gh3.includes(repo), 'старая игра с GitHub: ' + repo);
}
ok(!/com\.simon schubert/.test(gh3), 'у всех игр корректные имена пакетов');

// --- 1.20.0: игры со старых приставок --------------------------
const retro = read(`${A}/app/src/main/java/com/pocketone/app/data/RetroGames.java`);
ok(/class RetroGames/.test(retro), 'есть каталог homebrew-игр со старых приставок');
ok(/Celeste-Classic-GBA/.test(retro) && /EigenlightArts\/HEXES/.test(retro),
  'в нём Celeste Classic и HEXES для GBA');
ok(/\"gb\"/.test(retro), 'есть игры и для Game Boy');
const romInstaller = read(`${A}/app/src/main/java/com/pocketone/app/data/RomInstaller.java`);
ok(/releases\?per_page=10/.test(romInstaller), 'ROM ищется в релизах GitHub');
ok(/FileProvider/.test(romInstaller), 'ROM отдаётся эмулятору через FileProvider');
ok(/\"org\.libsdl\.app\"/.test(romInstaller), 'GBA и GB открываются в SkyEmu');
ok(/SCREEN_RETRO/.test(main) && /Со старых приставок/.test(main),
  'раздел «Со старых приставок» доступен из «Игр»');
ok(/pendingRomId/.test(main), 'завершение загрузки ROM обрабатывается');
ok(read('android/app/src/main/res/xml/file_paths.xml').includes('roms'),
  'в FileProvider разрешена папка roms');

if (failed) {
  console.error(`\n✗ Провалено проверок: ${failed}`);
  process.exit(1);
}
console.log('\n✓ Android-проект готов к сборке APK на раннере GitHub.');
