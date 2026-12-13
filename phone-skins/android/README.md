# Phone Skins — Android (APK)

Настоящее Android-приложение: виртуальный телефон из веб-версии
(`../index.html` + `style.css` + `app.js`), упакованный в WebView-оболочку,
но с нативными снимками файлов, откатом к заводской целиком и
автообновлением с GitHub.

## Скачать APK

Прямая ссылка на свежий файл (GitHub Release, собирается CI):

**https://github.com/m98978672-boop/games/releases/latest/download/phone-skins.apk**

Скачайте и откройте на телефоне, Android попросит разрешить установку
для приложения — подтвердите. (Подписан постоянным ключом проекта в release/: обновления будут
ставиться поверх старых версий. Для Google Play ключ заменить своим.)

## Что умеет приложение сверх веба

### Откат к заводской — буквально всё назад
- Эталон телефона лежит в APK (`assets/factory/`) и модами **никогда не
  меняется**. Синхронизируется из веб-кода скриптом
  `tools/sync-factory-assets.mjs` (и в CI перед каждой сборкой), поэтому
  заводская копия всегда байт-в-байт совпадает с веб-версией.
- Рабочая папка телефона — `filesDir/skin/current/`; её грузит WebView.
- Перед установкой мода нативный слой снимает **полную копию папки**
  (`skin/snapshots/<id>/`: код, текстуры, картинки + `_state.json`).
- **«↩ К заводской внешности»** переписывает рабочую папку из эталона
  целиком и возвращает заводскую тему. Сброс телефона не используется.
- **Откат по снимку** восстанавливает папку снимка целиком и тему из него.
- При обнове приложения код/текстуры в рабочей папке пересобираются из
  нового эталона, а тема, ваши моды и снимки сохраняются.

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
   `git tag phone-skins-v1.0.1-2 && git push origin phone-skins-v1.0.1-2`
3. У пользователей приложение при входе само предложит обнову.

## Структура

| Файл | Что |
|---|---|
| `app/src/main/java/.../MainActivity.java` | WebView + стартовая распаковка |
| `.../SkinFiles.java` | Папки current/snapshots/factory, копирование файлов |
| `.../SkinBridge.java` | Мост `window.AndroidSkin` для веб-интерфейса |
| `.../UpdateChecker.java` | Обновы с GitHub-релизов + паки модов |
| `app/src/main/assets/factory/` | Эталон телефона (синхронизируется из веба) |
| `tools/sync-factory-assets.mjs` | Сборка эталона из `../app.js` и др. |
