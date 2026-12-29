#!/usr/bin/env node
// Проверки «Скрепыша» без Android SDK.
// Запуск: node skrepysh/tests.mjs
// Главное: только помощник Скрепыш, который сам определяет устройство
// и подсказывает автономно.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const A = 'skrepysh/android';
const JAVA = `${A}/app/src/main/java/com/skrepysh/app`;
let failed = 0;
function ok(cond, msg) {
  if (cond) console.log('  ✓ ' + msg);
  else { console.error('  ✗ ' + msg); failed++; }
}
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

console.log('СКРЕПЫШ — проверка APK-проекта');

for (const f of [
  `${A}/settings.gradle`, `${A}/build.gradle`, `${A}/gradle.properties`,
  `${A}/app/build.gradle`, `${A}/app/src/main/AndroidManifest.xml`,
  `${JAVA}/MainActivity.java`, `${JAVA}/AssistantService.java`, `${JAVA}/ClippyView.java`,
  `${JAVA}/AssistantBrain.java`, `${JAVA}/AssistantTileService.java`,
  `${JAVA}/Updater.java`, `${JAVA}/BootReceiver.java`, `${JAVA}/DeviceProfile.java`,
  `${A}/signing/skrepysh-dev.p12`,
  `${A}/app/src/main/res/values/strings.xml`,
  `${A}/app/src/main/res/values/styles.xml`,
  `${A}/app/src/main/res/drawable/ic_launcher.xml`,
  `${A}/app/src/main/res/drawable/ic_clippy_notification.xml`,
  `${A}/app/src/main/res/xml/file_paths.xml`,
  '.github/workflows/skrepysh-apk.yml',
  'skrepysh/README.md'
]) ok(existsSync(join(ROOT, f)), 'есть ' + f);

const manifest = read(`${A}/app/src/main/AndroidManifest.xml`);

// --- манифест ---------------------------------------------------------
for (const perm of [
  'android.permission.SYSTEM_ALERT_WINDOW',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_SPECIAL_USE',
  'android.permission.INTERNET',
  'android.permission.REQUEST_INSTALL_PACKAGES',
  'android.permission.RECEIVE_BOOT_COMPLETED',
  'android.permission.PACKAGE_USAGE_STATS'
]) ok(manifest.includes(`android:name="${perm}"`), 'разрешение ' + perm.split('.').pop());
ok(manifest.includes('android:foregroundServiceType="specialUse"'), 'foreground-тип specialUse (Android 14+)');
ok(manifest.includes('.AssistantTileService'), 'плитка в шторке есть');
ok(manifest.includes('androidx.core.content.FileProvider'), 'FileProvider для автообновления');
ok(manifest.includes('.BootReceiver'), 'BootReceiver: подъём после перезагрузки');
ok(manifest.includes('com.skrepysh') || manifest.includes('${applicationId}'), 'applicationId/FileProvider согласованы');

// --- служба Скрепыша ----------------------------------------------------
const svc = read(`${JAVA}/AssistantService.java`);
ok(svc.includes('TYPE_APPLICATION_OVERLAY'), 'Скрепыш — оверлей поверх экрана');
ok(svc.includes('FLAG_NOT_TOUCHABLE'), 'касания проходят сквозь Скрепыша (не мешает)');
ok(svc.includes('Выключить Скрепыша'), 'красная кнопка выключения в уведомлении');
ok(svc.includes('STOP_FOREGROUND_REMOVE'), 'STOP гасит уведомление полностью');
ok(svc.includes('UsageStatsManager'), 'служба понимает, что открыто (контекст для мозга)');
ok(svc.includes('AssistantBrain.ask'), 'мозг вызывается автономно из службы');
ok(svc.includes('Updater.checkAsync'), 'автообновление проверяется из службы');

// --- мозг: автономный помощник ------------------------------------------
const brain = read(`${JAVA}/AssistantBrain.java`);
ok(brain.includes('class AssistantBrain'), 'мозг есть');
for (const topic of ['docs', 'browser', 'messenger', 'game', 'home', 'night', 'battery', 'morning', 'setup_overlay', 'update', 'general']) {
  ok(brain.includes(`"${topic}"`), 'мозг умеет тему ' + topic);
}
ok(brain.includes('feedback'), 'мозг учится на 👍/👎');
ok(brain.includes('clippy_score_'), 'оценки тем хранятся на телефоне');
ok(brain.includes('hasUsageAccess'), 'мозг сам проверяет доступ к статистике');

// --- автовыбор устройства -------------------------------------------------
const dev = read(`${JAVA}/DeviceProfile.java`);
ok(dev.includes('detectAndSave'), 'устройство определяется автоматически');
ok(dev.includes('smallestScreenWidthDp'), 'тип экрана по smallestScreenWidthDp');
ok(dev.includes('KIND_TABLET') && dev.includes('KIND_FOLDABLE'), 'планшеты и складные поддержаны');
ok(dev.includes('device_frame_ms'), 'плавность подбирается под железо');
ok(dev.includes('device_grid_cols'), 'сетка рабочего стола под устройство');

// --- главный экран ---------------------------------------------------------
const main = read(`${JAVA}/MainActivity.java`);
ok(main.includes('Включить Скрепыша'), 'кнопка включения');
ok(main.includes('ВЫКЛЮЧИТЬ СКРЕПЫША'), 'красная кнопка на экране');
ok(main.includes('ACTION_USAGE_ACCESS_SETTINGS'), 'доступ к статистике для точных советов');
ok(main.includes('Попросить') || main.includes('Совет'), 'кнопка «Совет» в превью (кнопка 💡 есть)');
ok(main.includes('AssistantBrain.feedback'), 'обучение кнопками 👍/👎');
ok(main.includes('DeviceProfile.detectAndSave'), 'переопределение устройства в один тап');
ok(main.includes('canRequestPackageInstalls'), 'установка автообновления по правилам Android');
ok(/android\.webkit|loadUrl/.test(main + svc) === false, 'в APK нет WebView');

// --- сборка и CI -------------------------------------------------------------
const gradle = read(`${A}/app/build.gradle`);
ok(/namespace 'com\.skrepysh\.app'/.test(gradle), 'namespace com.skrepysh.app');
ok(/minSdk 24/.test(gradle), 'minSdk 24 (Android 7+)');
ok(/targetSdk 34/.test(gradle), 'targetSdk 34');
ok(/buildConfig true/.test(gradle), 'BuildConfig включён (VERSION_CODE для автообновления)');
ok(/skrepysh-dev\.p12/.test(gradle), 'подпись постоянным dev-ключом');
const wf = read('.github/workflows/skrepysh-apk.yml');
ok(wf.includes('skrepysh.apk'), 'CI собирает skrepysh.apk');
ok(wf.includes('gh release create skrepysh-latest'), 'CI выкладывает прямую ссылку для скачивания');
ok(wf.includes('assembleRelease'), 'CI: gradle assembleRelease');
ok(wf.includes('skrepyshVersionCode'), 'CI пишет машинную версию для автообновления');
const upd = read(`${JAVA}/Updater.java`);
ok(upd.includes('releases/tags/skrepysh-latest'), 'Updater смотрит skrepysh-latest релиз');


console.log(failed ? `\nПРОВАЛЕНО проверок: ${failed}` : '\nВСЕ ПРОВЕРКИ ПРОЙДЕНЫ');
process.exit(failed ? 1 : 0);
