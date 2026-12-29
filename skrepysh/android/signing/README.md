# Подпись skrepysh.apk

`skrepysh-dev.p12` — постоянный dev-ключ: store password `pocketone-dev-pass`, alias `pocketone`, key password `pocketone-dev-pass`.
Ключ должен совпадать у всех версий приложения, иначе Android не поставит обновление поверх
(«Приложение не установлено, так как оно конфликтует с другим пакетом»), а автообновление не сработает.

Для своей сборки переопредели env: `SKREP_KEYSTORE_PATH`, `SKREP_STORE_PASSWORD`,
`SKREP_KEY_ALIAS`, `SKREP_KEY_PASSWORD` (см. `app/build.gradle`).
