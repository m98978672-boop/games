# Антиблок — приложение для Android

APK-обёртка страницы «Антиблок» с обновлением через GitHub.

- Страница лежит внутри APK и открывается без сети: `assets/antiblock` — копия
  `antiblock/` из репозитория, `assets/shared` — общие токены оформления,
  `assets/ratcore` — движок витрины, `assets/site` — значок сайта.
- Живые данные (`proxies.json`, `status.json`, `instances.json`) берутся с сайта,
  если сеть есть, и из снимка в APK, если её нет.
- Приложение проверяет релизы GitHub при запуске (раз в 6 часов) и по пункту
  меню «Проверить обновления»: скачивает APK и показывает системный установщик.
  Последний шаг всегда подтверждает человек — Android не ставит APK молча.
- Если API GitHub недоступен или упёрся в лимит запросов (60 в час на один IP,
  а у мобильных операторов IP общий), приложение берёт список меток у git-сервера
  (`info/refs`): там нет ни лимитов, ни ограничения на число релизов.

## Сборка

Сборка идёт в GitHub Actions: `.github/workflows/build-antiblock-apk.yml`.

- push в ветку `arena/fe1e6700-games` и pull request — тесты, lint и сборка;
- тег `apk-vX.Y.Z` или ручной запуск «Run workflow» — сборка, публикация
  релиза и проверка на эмуляторе Android. На обычных runner'ах нет KVM,
  эмулятор идёт программно, поэтому проверка занимает 10–20 минут.

Локально нужны JDK 17, Android SDK (platform 34, build-tools 34.0.0) и Gradle 8.7:

    cd antiblock-android
    ci/stage-assets.sh          # копирует страницу в app/src/main/assets
    gradle :app:assembleRelease

Без `stage-assets.sh` соберётся пустая оболочка: страницы в APK не будет.

## Новая версия

1. Поменять `antiblock-android/VERSION` (например, на `1.0.1`).
2. Запустить workflow «Антиблок APK» вручную (Actions → Run workflow)
   или запушить тег `apk-v1.0.1`.

## Ключ подписи

Все сборки подписаны одним ключом — иначе обновление не встанет поверх старой
версии. Отпечаток ключа лежит в `ci/keystore/SHA256.txt`, и сборка падает,
если ключ вдруг изменился.

Ключ `ci/keystore/antiblock-release.p12` (пароль `antiblock`) лежит в
репозитории, потому что репозиторий публичный, а хранить его в секретах
GitHub из этой среды было нельзя. **Лучше перенести его в секрет**
(Settings → Secrets and variables → Actions):

- `ANTIBLOCK_KEYSTORE_B64` — `base64` файла `.p12`;
- `ANTIBLOCK_STORE_PASSWORD`, `ANTIBLOCK_KEY_ALIAS`, `ANTIBLOCK_KEY_PASSWORD` —
  по умолчанию везде `antiblock`, можно не задавать.

После этого файл из репозитория можно удалить: workflow возьмёт ключ из секрета.

## Что где

- `app/src/main/java/com/antiblock/app/MainActivity.java` — WebView, меню,
  ссылки на приложения, «Поделиться».
- `PageServer.java` — отдаёт страницу из APK и подмешивает живые данные.
- `UpdateManager.java` — проверка, загрузка и установка обновления.
- `UpdateLogic.java` — разбор ответа GitHub, списка меток и сравнение версий;
  без Android, покрыт тестами `app/src/test`.
- `ci/emulator-test.sh` — смоук-тест на эмуляторе: запуск, страница, обновление
  поверх старой версии, `window.open`, поворот экрана, «Назад». На программном
  эмуляторе System UI иногда показывает диалог «не отвечает» поверх всего —
  тест сам закрывает его, иначе до приложения не достучаться.
- `ci/setup-android-sdk.sh` — ставит Android SDK на runner'е (свой, без
  стороннего action); `ci/annotate-log.sh` — выносит причину ошибки сборки
  в аннотации; `ci/stage-assets.sh` — копирует страницу в `app/src/main/assets`.
- `ci/create-avd.sh` — создаёт виртуальное устройство и следит, чтобы
  `avdmanager` и эмулятор смотрели в один каталог (новые cmdline-tools при
  заданном `XDG_CONFIG_HOME` кладут AVD туда, куда эмулятор не заглядывает);
  `ci/emulator-diag.sh` — собирает сведения об AVD и эмуляторе для аннотаций.
- `ci/make-icons.py`, `ci/make-keystore.sh` — как сделаны иконки и ключ.
