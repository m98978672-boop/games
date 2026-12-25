# NexCoin — крипта для Minecraft-серверов

Одна валюта NXC работает через все серверы и версии (Java 1.20.1/1.21, Bedrock/PE).

## Структура
```
n nexcoin/
  core/           — Ядро-Биржа (Node.js без зависимостей + PostgreSQL/Redis в проде)
  server-plugin/  — Paper/Spigot плагин (Minecraft Java)
  client-mod/     — Fabric/Forge мод (Minecraft Java)
  bedrock-plugin/ — Bedrock/PE плагин (PocketMine / Nukkit)
  web/            — сайт: блокчейн-эксплорер + торговая площадка
  supabase/       — схема БД для Supabase
  shared/         — общий протокол
  docs/           — документация
```

## Как устроено
1. **Идентичность (пираты/без паролей):** сервер собирает сетевой отпечаток — IP + ASN + HWID (disk/MAC/motherboard/CPU) + ник + JA3 + XUID (Bedrock). Это `device_id`. Кошелёк привязан к device_id. VPN меняет IP, но не HWID — кошелёк не пересоздаётся.
2. **Монеты:** capped supply 21M, mining клик (кликер): 100 shards = 1 NXC, следуя 99% майнить + 5% аукцион сжигание.
3. **Поиск цены:** order-book / аукцион. Bids/asks → Best bid/ask → EMA-цена. Сессии на сайте.
4. **Баунти (задания за монеты):** создаёшь с выбором сервера (ANY или конкретный из твоих). Монеты уходят в эскроу. Исполнитель: забирает задание → 1 клик "Перейти на сервер" → выполняет задание на сервере → прогресс подписывается HMAC → Ядро проверяет сервер → 5% комиссия бурится, 95% исполнителю.
5. **Обмен вещей:** эскроу, безопасная точка, обе стороны подтверждают, <2s чек, бот бросает вещь не вслепую — читает кейбинд дропа или шлёт пакет через сервер.
6. **Защита-матрёшка 5→3→2→1:** 5 слоёв × 3 подслоёв × 2 проверки = 30 проверок. Подпись HMAC-SHA256 + nonce (30с) + timestamp + replay-защита. Блокчейн: hash = sha256(prev_hash + сделка).

## Запуск (демо)
```
cd nexcoin/core && node server.js   # http://0.0.0.0:8788
```
По умолчанию демо-серверы srv_pro / srv_lite / srv_bedrock зарегистрированы.

Site: http://127.0.0.1:8788/ · API: /api/*

## API
Смотри docs/API.md

## Команды плагина
- `/nexcoin join <token>` — перейти на сервер задания (токен из кнопки "Перейти")
- `/nexcoin balance`

## Ключи
- Серверный плагин хранит `api-key` в `config.yml` (генерируется `POST /api/servers/register`)
- Ядро хранит этот ключ в `data.json` (runtime-only, НЕ отдаётся через API)
- `NEXCOIN_ADMIN_KEY` — dev-фаундʙ (даёт монеты для теста)

## Заготовка под Supabase
При получении супербазы: выполнить supabase/schema.sql в Supabase Dashboard (SQL Editor).
Дропбокс — для артефактов (jar/apk/zip модов).
