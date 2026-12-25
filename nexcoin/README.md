# NexCoin — крипта для Minecraft-серверов

Одна валюта NXC работает через все серверы и версии (Java 1.20.1/1.21, Bedrock/PE).

> 📖 Не знаешь как это работает? Прочитай **[TUTORIAL.md](TUTORIAL.md)** — понятным языком, за 5 минут.


## Структура
```
nexcoin/
  core/            — Ядро-Биржа (Node.js, zero-dependency, JSON-хранилище + hash-chain ledger)
  core/test/       — юнит-тесты (13 тестов, node:test)
  server-plugin/   — Paper/Spigot плагин (Minecraft Java) — источник, требует Paper API
  client-mod/      — Fabric мод (Minecraft Java) — источник, требует Fabric Loom
  bedrock-plugin/  — Bedrock/PE плагин (PocketMine) — источник, требует PocketMine-MP
  web/             — сайт: блокчейн-эксплорер + торговая площадка (7 вкладок)
  downloads/       — архив установщика мода (скачивается с сайта)
  supabase/        — схема БД для Supabase (Postgres + RLS)
  shared/          — общий протокол
  scripts/         — проверки синтаксиса Java/PHP (tree-sitter)
  docs/            — документация
```

## Статус (2026-12-25)
- ✅ Ядро (Node) — написано, протестировано (13 тестов), E2E-проверено
- ✅ Web-дашборд — работает, 7 вкладок, проверено через HTTP
- ✅ Установщик мода — скачивается с сайта (`/downloads/nexcoin-client-mod.zip`), автоустановщик .sh/.bat сам находит `.minecraft/mods`
- ✅ Java-плагин — источник полный, синтаксис проверен (tree-sitter), **не компилировался** (нет Paper API)
- ✅ Bedrock плагин — источник полный, синтаксис проверен, **не компилировался** (нет PHP runtime)
- ✅ Fabric мод — источник полный; сборка .jar идёт через GitHub Actions (CI) — без локального JDK/Loom
  Результат: .jar в артефакте CI. Локально: `cd client-mod && ./gradlew build` (нужен JDK 25+)
- ✅ Supabase схема — готова к применению (5 таблиц применено); опц. зеркалирование работает через env
- ⏳ Java/Paper/Bedrock-сборка — нужен JDK 17+ (Paper) / PHP + PocketMine

## Запуск (демо)
```
cd nexcoin/core && node server.js   # http://0.0.0.0:8788
```
По умолчанию демо-серверы srv_pro / srv_lite / srv_bedrock зарегистрированы (только локально).

Site: http://127.0.0.1:8788/ · API: /api/*

## Установка мода (из сайта, «скачать → установить → открыть сервер»)
1. Сайт → вкладка **Мод** → большая зелёная кнопка **⚡ Автоустановка мода в Minecraft** (`/install.html`)
   - браузер спросит папку Minecraft — это единственное действие руками
2. Запусти bootstrap скрипт (`.sh`/`.bat`) в терминале — **сам скачает мод с сайта, определит версию, соберёт .jar и поставит в `.minecraft/mods`**
   - если версия игры другая (мод для 1.21.1) — bootstrap предупредит и покажет команду пересборки
3. Запусти Minecraft с Fabric → нажми **B** → меню NexCoin
4. Вкладка **Серверы** → кнопка **🎮 Открыть сервер** (или 📋 Скопировать адрес)

⚠️ .jar **не вшивается в архив**: в среде сборки проекта нет JDK. Bootstrap скачивает мод
через сайт, пытается сам собрать jar (нужен Java 25+ на твоей машине) — иначе говорит точную команду.
Готовый .jar можно взять из артефактов CI: GitHub → Actions → «NexCoin — Fabric mod build» → `nexcoin-client-mod`.

Скрипт для сборки архива: `bash scripts/build-zip.sh`

## Тесты
```
cd nexcoin && node --test core/test/core.test.js
# или
cd core && npm test
```

## Как устроено
1. **Идентичность:** сервер собирает сетевой отпечаток — IP + ASN + HWID + ник + JA3 + XUID. Это `device_id`. VPN меняет IP, но не HWID — кошелёк не пересоздаётся.
2. **Монеты:** capped supply 21M, mining клик (кликер): 10 shards = 1 NXC, ~6 кликов/сек, 99% майнить + 5% аукцион сжигание.
3. **Поиск цены:** order-book / аукцион. Bids/asks → Best bid/ask → EMA-цена. Сессии на сайте.
4. **Баунти:** создаёшь с выбором сервера (ANY или конкретный из твоих). Монеты уходят в эскроу. Исполнитель: принимает задание → 1 клик "Перейти на сервер" → выполняет на сервере → прогресс подписывается HMAC → Ядро проверяет подпись и сервер → 5% комиссия бурится, 95% исполнителю.
5. **Обмен вещей:** эскроу, безопасная точка, обе стороны подтверждают, <2s чек, бот бросает вещь не вслепую — читает кейбинд дропа или шлёт пакет через сервер.
6. **Защита матрёшка 5→3→2→1:** 5 слоёв × 3 подслоя × 2 проверки = 30 проверок. Подпись HMAC-SHA256 + nonce (30с) + timestamp + replay-защита. Блокчейн: hash = sha256(prev_hash + сделка).

## Проверка синтаксиса (без Java/PHP)
```
npm install tree-sitter tree-sitter-java tree-sitter-php
node scripts/check-java.js <файл.java>
node scripts/check-php.js <файл.php>
```

## Supabase (опционально)
- Схема БД (5 таблиц: wallets, servers, bounties, escrows, ledger) — `supabase/schema.sql`. Применено в проекте (см. docs/supabase.md).
- Ядро НЕ зависит от Supabase: основное хранилище — `core/data.json` (JSON, атомарная запись).
- ЕСЛИ нужно постоянное хранилище: включи зеркало через env:
  ```
  NEXCOIN_SUPABASE_URL=https://<project-ref>.supabase.co
  NEXCOIN_SUPABASE_KEY=<anon или secret key>   # НИКОГДА не коммитьть
  node core/server.js
  ```
  Ядро асинхронно зеркалит wallets/servers/bounties/escrows/ledger в Supabase (best-effort, не ломает работу при недоступности).
- Однократная миграция локальных данных в Supabase:
  ```
  NEXCOIN_SUPABASE_URL=... NEXCOIN_SUPABASE_KEY=... node scripts/migrate-to-supabase.js
  ```
  Оно НЕ удалит или не изменит `core/data.json`.

## Dropbox
Артефакты (jar/apk/zip) хранятся в Dropbox в /NexCoin/.

## Запуск плагинов
- **Java Paper (PaperMC):** `cd server-plugin && mvn package` — потребуется JDK 21+ и Paper API. Результат: `target/nexcoin-plugin-*.jar`.
- **Bedrock (PocketMine-MP):** символьно скопировать `bedrock-plugin/src/NexCoinBedrock.php` в `plugins/` PocketMine-MP.
- **Fabric мод:** `cd client-mod && ./gradlew build` — потребуется JDK 25+ и Fabric Loom. Результат: `build/libs/*.jar`.

## Команды плагина
- `/nexcoin join <token>` — перейти на сервер задания (токен из кнопки "Перейти")
- `/nexcoin balance`
- `/nexcoin report <bounty-id> <amount>` — отправить подписанный прогресс
- `/nexcoin status` — показать конфигурацию плагина

## Ключи
- Серверный плагин хранит `api-key` в `config.yml` (генерируется `POST /api/servers/register`)
- Ядро хранит этот ключ в `data.json` (runtime-only, НЕ отдаётся через API)
- `NEXCOIN_ADMIN_KEY` — dev-faucet (даёт монеты для теста)
