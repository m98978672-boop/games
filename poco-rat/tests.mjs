#!/usr/bin/env node
// Проверки «Пискли» без Android SDK.
// Запуск: node poco-rat/tests.mjs
// Главное: крыска живёт ОВЕРЛЕЕМ поверх рабочего стола (не в окне приложения),
// а выключить её можно красной кнопкой в уведомлении и плиткой в шторке.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const A = 'poco-rat/android';
const JAVA = `${A}/app/src/main/java/com/pocorat/app`;
let failed = 0;
function ok(cond, msg) {
  if (cond) console.log('  ✓ ' + msg);
  else { console.error('  ✗ ' + msg); failed++; }
}
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const has = (p, s) => existsSync(join(ROOT, p)) && read(p).includes(s);

console.log('ПОКО-КРЫСКА — проверка APK-проекта');

for (const f of [
  `${A}/settings.gradle`, `${A}/build.gradle`, `${A}/gradle.properties`,
  `${A}/app/build.gradle`, `${A}/app/src/main/AndroidManifest.xml`,
  `${JAVA}/MainActivity.java`, `${JAVA}/RatService.java`, `${JAVA}/RatView.java`,
  `${JAVA}/RatTileService.java`, `${JAVA}/Updater.java`, `${JAVA}/BootReceiver.java`,
  `${A}/app/src/main/res/xml/file_paths.xml`,
  `${A}/signing/poco-rat-dev.p12`,
  `${A}/app/src/main/res/values/strings.xml`,
  `${A}/app/src/main/res/values/styles.xml`,
  `${A}/app/src/main/res/drawable/ic_launcher.xml`,
  `${A}/app/src/main/res/drawable/ic_rat_notification.xml`,
  '.github/workflows/poco-rat-apk.yml',
  'poco-rat/index.html', 'poco-rat/app.js', 'poco-rat/vendor/three.min.js',
  'poco-rat/README.md'
]) ok(existsSync(join(ROOT, f)), 'есть ' + f);

// --- манифест: оверлей + foreground + плитка -------------------
const manifest = read(`${A}/app/src/main/AndroidManifest.xml`);
for (const perm of [
  'android.permission.SYSTEM_ALERT_WINDOW',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_SPECIAL_USE',
  'android.permission.VIBRATE',
  'android.permission.INTERNET',
  'android.permission.ACCESS_NETWORK_STATE',
  'android.permission.REQUEST_INSTALL_PACKAGES',
  'android.permission.RECEIVE_BOOT_COMPLETED',
  'android.permission.PACKAGE_USAGE_STATS'
]) ok(manifest.includes(`android:name="${perm}"`), 'разрешение ' + perm.split('.').pop());
ok(manifest.includes('android:foregroundServiceType="specialUse"'), 'foreground-тип specialUse (Android 14+)');
ok(manifest.includes('.RatTileService'), 'плитка в шторке есть в манифесте');
ok(manifest.includes('android.permission.BIND_QUICK_SETTINGS_TILE'), 'плитка: BIND_QUICK_SETTINGS_TILE');
ok(manifest.includes('androidx.core.content.FileProvider'), 'FileProvider для установки автообновления');
ok(manifest.includes('.BootReceiver'), 'BootReceiver: автономный подъём после перезагрузки');
ok(manifest.includes('android:screenOrientation="portrait"'), 'экран настроек — портретный (Poco)');

// --- служба: оверлей поверх рабочего стола + кнопка выключения -
const svc = read(`${JAVA}/RatService.java`);
ok(svc.includes('TYPE_APPLICATION_OVERLAY'), 'крыска — оверлей поверх рабочего стола/приложений');
ok(svc.includes('FLAG_NOT_TOUCHABLE'), 'по умолчанию касания проходят сквозь крыску');
ok(svc.includes('pass_touch'), 'pass_touch читается из настроек');
ok(svc.includes('ACTION_STOP'), 'есть команда STOP');
ok(svc.includes('Выключить крыску'), 'красная кнопка в уведомлении');
ok(svc.includes('STOP_FOREGROUND_REMOVE'), 'STOP гасит уведомление полностью');
ok(svc.includes('removeView'), 'STOP снимает окно крыски с экрана');
ok(svc.includes('startForeground'), 'служба — foreground (HyperOS не убьёт сразу)');
ok(svc.includes('FOREGROUND_SERVICE_TYPE_SPECIAL_USE'), 'тип сервиса для Android 14+');
ok(svc.includes('UsageStatsManager'), 'служба понимает, где рабочий стол (UsageStats)');
ok(svc.includes('home_only'), 'режим «только на рабочем столе» в службе');
ok(svc.includes('setOnHomeScreen'), 'служба сообщает крыске про главный экран');
ok(svc.includes('Updater.checkAsync'), 'автообновление проверяется автономно из службы');

// --- главный экран: запуск именно на рабочий стол --------------
const main = read(`${JAVA}/MainActivity.java`);
ok(main.includes('Пустить крыску на рабочий стол'), 'кнопка запуска на рабочий стол');
ok(main.includes('CATEGORY_HOME'), 'кнопка «На рабочий стол» открывает главный экран');
ok(main.includes('ACTION_MANAGE_OVERLAY_PERMISSION'), 'запрос разрешения оверлея');
ok(main.includes('POST_NOTIFICATIONS'), 'запрос уведомлений Android 13+');
ok(main.includes('ВЫКЛЮЧИТЬ КРЫСКУ'), 'красная кнопка выключения на экране');
ok(main.includes('Автозапуск'), 'подсказка про HyperOS-автозапуск');
ok(main.includes('Только на рабочем столе'), 'тумблер домашнего режима');
ok(main.includes('ACTION_USAGE_ACCESS_SETTINGS'), 'доступ к статистике использования (где рабочий стол)');
ok(main.includes('Автообновление (само скачает новую версию)'), 'тумблер автообновления');
ok(main.includes('после перезагрузки телефона'), 'тумблер автономного запуска');
ok(main.includes('canRequestPackageInstalls'), 'установка автообновления с системным разрешением');

// --- вид крыски и плитка ---------------------------------------
const view = read(`${JAVA}/RatView.java`);
ok(view.includes('class RatView extends View'), 'крыска рисуется родным View (без WebView)');
ok(!/android\.webkit|loadUrl/.test(view + main + svc), 'в APK нет WebView');
ok(view.includes('throwToy'), 'игрушки: сыр/клубок/шарик');
ok(view.includes('setOnHomeScreen'), 'крыска знает режим рабочего стола');
ok(view.includes('outlinePaint'), 'у крыски сплошной тёмный контур (не полупрозрачная)');
ok(!view.includes('setAlpha(46)'), 'нет полупрозрачного блика на шерсти');
ok(!view.includes('0xB3FFFFFF') && !view.includes('0xE6FFFFFF'), 'усы и облачко мысли — сплошные');
const tile = read(`${JAVA}/RatTileService.java`);
ok(tile.includes('extends TileService'), 'плитка шторки — TileService');
ok(tile.includes('ACTION_STOP'), 'плитка выключает крыску');

// --- автообновление --------------------------------------------
const upd = read(`${JAVA}/Updater.java`);
ok(upd.includes('releases/tags/poco-rat-latest'), 'Updater смотрит rolling-релиз на GitHub');
ok(upd.includes('pocoRatVersionCode'), 'Updater читает версию сборки из описания релиза');
ok(upd.includes('BuildConfig.VERSION_CODE'), 'Updater сравнивает со своей версией');
ok(upd.includes('FileProvider.getUriForFile'), 'обновление ставится через FileProvider');
ok(upd.includes('CHECK_INTERVAL_MS'), 'троттлинг проверки обновлений (раз в 6 часов)');
const boot = read(`${JAVA}/BootReceiver.java`);
ok(boot.includes('ACTION_BOOT_COMPLETED'), 'BootReceiver ловит перезагрузку');
ok(boot.includes('autostart'), 'BootReceiver уважает тумблер автозапуска');

// --- сборка ------------------------------------------------------
const gradle = read(`${A}/app/build.gradle`);
ok(/namespace 'com\.pocorat\.app'/.test(gradle), 'namespace com.pocorat.app');
ok(/minSdk 24/.test(gradle), 'minSdk 24 (Poco X6 и старше)');
ok(/targetSdk 34/.test(gradle), 'targetSdk 34');
ok(/poco-rat-dev\.p12/.test(gradle), 'подпись постоянным dev-ключом');
ok(/buildConfig true/.test(gradle), 'BuildConfig включён (VERSION_CODE для автообновления)');
const wf = read('.github/workflows/poco-rat-apk.yml');
ok(wf.includes('poco-rat.apk'), 'CI собирает poco-rat.apk');
ok(wf.includes('gh release create poco-rat-latest'), 'CI выкладывает прямую ссылку для скачивания');
ok(wf.includes('assembleRelease'), 'CI: gradle assembleRelease');
ok(wf.includes('pocoRatVersionCode'), 'CI пишет машинную версию в релиз для автообновления');
ok(wf.includes('GITHUB_RUN_NUMBER'), 'CI: каждая сборка получает больший versionCode');

// --- веб-версия (превью той же крыски) -------------------------
ok(has('poco-rat/index.html', '../shared/engine.js'), 'веб-демо подключено к движку RatCore');
ok(has('poco-rat/app.js', 'killRat'), 'в веб-демо есть аварийное выключение');

console.log(failed ? `\nПРОВАЛЕНО проверок: ${failed}` : '\nВСЕ ПРОВЕРКИ ПРОЙДЕНЫ');
process.exit(failed ? 1 : 0);
