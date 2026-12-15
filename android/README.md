# Pocket One — гибридная оболочка консоли для Android

Нативное приложение (Java + `Canvas`, **ни одного WebView**), которое смешивает два стиля:
горизонтальную «крестовину» PlayStation (XMB) и зелёный выдвижной **Guide** от Xbox.
Внутри — запуск твоих образов игр в установленных эмуляторах, автообновление через
GitHub Releases и загрузочная анимация из двух фаз.

## Готовый APK

Сборка зелёная, файл лежит в релизе (≈1,44 МБ, ставится на телефон напрямую):

**https://github.com/m98978672-boop/games/releases/download/pocket-one-v1.1.0/pocket-one.apk**

Страница релиза: **https://github.com/m98978672-boop/games/releases/tag/pocket-one-v1.1.0**

Установить: скачать на телефоне → разрешить установку из этого источника → открыть.
Приложение само проверит `releases/latest` при запуске и предложит обновление, если появится
релиз с тегом выше `pocket-one-v1.1.0`.

## Почему APK нет в репозитории

В песочнице, где писался код, нет Java и Android SDK, а `dl.google.com` недоступен.
Поэтому APK собирает CI (`.github/workflows/pocket-one-apk.yml`): на раннере GitHub
есть и JDK, и Android SDK. Готовый файл появляется в двух местах:

- **Actions → Pocket One APK → artifact `pocket-one-apk`** — после любого пуша в `android/**`;
- **Releases** с тегом `pocket-one-v1.1.0` — оттуда приложение обновляет себя само.

## Что нового в 1.1.0

- **Своя иконка у каждой вкладки и каждого эмулятора** — всё рисуется кодом (`ui/Icons.java`):
  вкладки «Игры / Эмуляторы / Обновления / Настройки», консоли PS1, PS2, PSP, PS4, GameCube,
  NDS, GBA, N64 и RetroArch.
- **Кнопка прямо в карточке**: у эмулятора — зелёная стрелка «Скачать» (если не установлен)
  или голубой треугольник «Открыть» (если установлен); тап сразу запускает магазин или эмулятор.
- **Учёт библиотеки**: игры считаются в гигабайтах, вкладка «Игры» показывает
  «N из M игр · X ГБ из 60 ГБ», всё сверх 60 ГБ в оболочку не попадает.
- **Место хранения**: в настройках видно, откуда берутся игры (`Storage.locationLabel`),
  сколько свободно на устройстве, и можно выбрать другую папку — внутреннюю память, SD-карту
  или диск через SAF; выбор сохраняется между запусками.

## Интерфейс

| Часть | Откуда стиль | Что делает |
|---|---|---|
| Волны на фоне | PlayStation XMB | 4 синусоидальные ленты, синяя и зелёная, двигаются постоянно |
| Вертикальный столбец категорий | XMB | Игры · Эмуляторы · Обновления · Настройки, выбрано — синяя плашка |
| Горизонтальный ряд карточек | XMB | выбранная карточка крупнее, остальные уезжают под углом |
| Верхняя панель + `☰ GUIDE` | Xbox | плитка гайда и часы |
| Панель Guide | Xbox | зелёная панель справа, плитки 2×N, выезжает за 260 мс |
| Загрузка | обе | волны PS → вспышка Xbox → знак гибрида → название |

Управление: свайпы по экрану, экранные кнопки, геймпад (D-pad, A, START, Y) и клавиатура —
стрелки, Enter, Menu, Back. Тап по баннеру обновления запускает установку.

## Загрузочная анимация

`ui/BootView.java`, 2,8 секунды, три фазы, чистый Canvas:

1. **0–40%** — волны PlayStation сходятся к центру и гаснут.
2. **30–75%** — зелёная радиальная вспышка Xbox: кольцо + 90 частиц.
3. **55–100%** — знак (зелёный круг с X и синяя дуга), название `POCKET ONE`,
   три пульсирующие точки загрузки.

Тап по экрану после 0,6 с пропускает анимацию. Отключается в `Настройки → Загрузочная анимация`.

## Автообновление

`update/Updater.java` — без веба, только цифры и файлы:

1. `GET https://api.github.com/repos/m98978672-boop/games/releases/latest`
   (заголовки `Accept: application/vnd.github+json`, User-Agent приложения);
2. тег должен начинаться с `pocket-one-v`; версия сравнивается с `BuildConfig.VERSION_CODE`
   по формуле `major*10000 + minor*100 + patch`;
3. из `assets` берётся первый файл `*.apk`, качается через `DownloadManager`
   в `getExternalFilesDir(DIRECTORY_DOWNLOADS)`;
4. по `ACTION_DOWNLOAD_COMPLETE` файл отдаётся системному установщику через `FileProvider`;
5. если пользователь запретил установку из неизвестных источников — открывается
   `Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES`, а не «тихий» обход.

Проверка идёт при запуске (если включено), по кнопке `Проверить обновление`
и из Guide. Ошибки сети показываются строкой состояния, приложение не падает.

## Как выпустить обновление

```bash
# 1. поднимите версию в android/app/build.gradle (по умолчанию 1.0.0) или не трогайте —
#    CI подставит версию из тега
git tag pocket-one-v1.1.0
git push origin pocket-one-v1.1.0
# 2. workflow соберёт APK, создаст Release и загрузит pocket-one.apk
```

После этого у всех, у кого включено автообновление, при следующем запуске появится
баннер `↓ Обновление 1.1.0 — установить`.

## Локальная сборка

```bash
cd android
# нужен JDK 17 + Android SDK (compileSdk 34)
gradle :app:assembleRelease \
  -PpocketVersionName=1.0.0 -PpocketVersionCode=10000
# APK: app/build/outputs/apk/release/app-release.apk
```

Или откройте папку `android/` в Android Studio (Giraffe/Koala или новее) — она сама
сгенерирует Gradle wrapper.

Release-сборка в CI подписывается debug-ключом, чтобы APK ставился на телефон.
Для публикации в магазине замените подпись на свой keystore:

```bash
keytool -genkeypair -keystore pocket-one.jks -alias pocket-one -keyalg RSA -keysize 2048 -validity 10000
```

и передайте в CI секреты `SIGNING_KEY_BASE64`, `SIGNING_STORE_PASSWORD`, `SIGNING_KEY_ALIAS`,
`SIGNING_KEY_PASSWORD` (см. `signingConfigs` в `app/build.gradle`).

## Состав проекта

```
android/
├── app/src/main/java/com/pocketone/app/
│   ├── MainActivity.java          — экран, ввод, меню, обновления, выбор папки (SAF)
│   ├── ui/XmbView.java            — гибрид XMB + плитки, всё на Canvas
│   ├── ui/GuideView.java          — зелёная панель гайда Xbox
│   ├── ui/BootView.java           — загрузочная анимация (волны + вспышка)
│   ├── data/Catalog.java          — эмуляторы и соответствие расширений
│   ├── data/GameLibrary.java      — поиск образов (MediaStore + SAF) и запуск
│   └── update/Updater.java        — GitHub Releases API, DownloadManager, установка
├── app/src/main/res/              — строки, тема, иконка (вектор + PNG), file_paths
├── app/build.gradle               — AGP 8.5.2, minSdk 24, targetSdk 34
└── tests/project.mjs              — проверки без Android SDK
```

## Разрешения и приватность

| Разрешение | Зачем |
|---|---|
| `INTERNET` | только запрос к `api.github.com` и скачивание APK |
| `ACCESS_NETWORK_STATE` | понять, есть ли сеть перед проверкой |
| `REQUEST_INSTALL_PACKAGES` | установка скачанного обновления |
| `READ_EXTERNAL_STORAGE` (≤ Android 12) | поиск образов через MediaStore |
| `POST_NOTIFICATIONS` | уведомление о скачанном обновлении |

На Android 13+ «прочие файлы» через MediaStore недоступны — поэтому основной путь
это выбор папки через SAF (`ACTION_OPEN_DOCUMENT_TREE`), доступ сохраняется между запусками.
Ни аналитики, ни рекламы, ни отправки списка игр куда-либо: приложение знает только
адрес GitHub-релиза.

## Проверки

```bash
node android/tests/project.mjs    # структура, версии, отсутствие WebView, права, CI
```

Тест падает, если в коде появится `WebView`, `loadUrl`, `javascript:` или ссылка
на скачивание APK не с GitHub Releases.
