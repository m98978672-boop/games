# Phone Skins — Android (APK)

Настоящее Android-приложение: виртуальный телефон из веб-версии
(`../index.html` + `style.css` + `app.js`) в WebView-оболочке.
Интерфейс отдаётся нормальным способом для Android — через
**WebViewAssetLoader** из ассетов APK (`https://appassets.androidplatform.net/assets/factory/...`),
никакой ручной распаковки файлов при старте не нужно.

## Скачать APK

Прямая ссылка на свежий файл (GitHub Release, собирается CI):

**https://github.com/m98978672-boop/games/releases/latest/download/phone-skins.apk**

Скачайте и откройте на телефоне, Android попросит разрешить установку
для приложения — подтвердите. Подписан постоянным ключом проекта
(`release/`), поэтому обновы ставятся поверх старых версий.
Для Google Play ключ заменить своим.

## Что умеет приложение сверх веба

### Откат к заводской — буквально всё назад
- Телефон (код, текстуры, картинки) живёт в APK как `assets/factory/`
  и отдаётся WebView напрямую из APK. Моды его **не меняют и не могут
  изменить** — мод это JSON-тема в состоянии веб-интерфейса. Поэтому
  заводские код и текстуры — это всегда файлы из APK.
- Эталон синхронизируется из веб-кода скриптом
  `tools/sync-factory-assets.mjs` (и в CI перед каждой сборкой) —
  заводская копия всегда совпадает с веб-версией.
- Состояние телефона (тема, ваши моды, снимки, паки) хранится в
  `filesDir/skin/state.json` + echo в localStorage.
- Перед установкой мода нативный слой снимает **снимок состояния**
  (`skin/snapshots/<id>/`: state.json + packs.json, хранятся последние 10).
- **«↩ К заводской внешности»** сбрасывает состояние к заводскому:
  интерфейс перегружается с кодом и текстурами из APK, тема — заводская.
  Сброс телефона не нужен и не используется.
- **Откат по снимку** восстанавливает файлы состояния снимка и тему из него.
- При обнове приложения код и текстуры берутся из нового APK,
  а тема, ваши моды и снимки сохраняются.

### Автообновление с GitHub при входе (`UpdateChecker.java`)
1. **Приложение:** ищет свежий релиз с тегом `phone-skins-v*`, сравнивает
   `versionCode` из тега с установленным. Новее — диалог «Доступна обнова» →
   скачивание APK с релиза → установщик Android.
2. **Моды:** `phone-skins/packs/catalog.json` с ветки `main` скачивается
   молча и подмешивается в каталог (новые моды с GitHub без переустановки).

### Моды по ссылке
В интерфейсе есть поле «Ссылка на JSON-мод» — можно дать прямую ссылку
(например, `raw.githubusercontent.com/...`) на JSON темы.

## Сборка

Локально (нужны JDK 17 и Android SDK 34):

```bash
node phone-skins/android/tools/sync-factory-assets.mjs   # заводские ассеты из веба
cd phone-skins/android
gradle assembleRelease    # или ./gradlew, если сгенерируете wrapper локально
# APK: app/build/outputs/apk/release/app-release.apk
```

В CI всё это делает [`.github/workflows/phone-skins-apk.yml`](../../.github/workflows/phone-skins-apk.yml):
ручной запуск (Actions → Run workflow) или пуш тега `phone-skins-v*`
публикует релиз с файлом `phone-skins.apk`.

## Как выпустить новую версию

1. Поднять `versionCode`/`versionName` в `app/build.gradle`
   (versionCode — монотонно растущий, тег релиза: `phone-skins-v<versionName>-<versionCode>`).
2. Запустить workflow вручную **или** запушить тег, например:
   `git tag phone-skins-v1.0.2-3 && git push origin phone-skins-v1.0.2-3`
3. У пользователей приложение при входе само предложит обнову.

## Структура

| Файл | Что |
|---|---|
| `app/src/main/java/.../MainActivity.java` | WebView + WebViewAssetLoader (ассеты как https-origin) |
| `.../SkinFiles.java` | Состояние и снимки состояния в filesDir |
| `.../SkinBridge.java` | Мост `window.AndroidSkin` для веб-интерфейса |
| `.../UpdateChecker.java` | Обновы с GitHub-релизов + паки модов |
| `app/src/main/assets/factory/` | Эталон телефона (синхронизируется из веба, неизменяем модами) |
| `release/phone-skins.keystore` | Постоянный ключ подписи (пересоздать: `tools/gen-release-key.py`) |
| `tools/sync-factory-assets.mjs` | Сборка эталона из `../app.js` и др. |
