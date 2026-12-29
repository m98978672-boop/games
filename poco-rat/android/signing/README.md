# Подпись poco-rat.apk

`poco-rat-dev.p12` — постоянный dev-ключ (тот же, что у Pocket One в `android/signing/`):
store password `pocketone-dev-pass`, alias `pocketone`, key password `pocketone-dev-pass`.
Ключ должен совпадать у всех версий приложения, иначе Android не поставит обновление поверх
(«Приложение не установлено, так как оно конфликтует с другим пакетом»).

Для своей сборки переопредели env: `POCO_RAT_KEYSTORE_PATH`, `POCO_RAT_STORE_PASSWORD`,
`POCO_RAT_KEY_ALIAS`, `POCO_RAT_KEY_PASSWORD` (см. `app/build.gradle`).
