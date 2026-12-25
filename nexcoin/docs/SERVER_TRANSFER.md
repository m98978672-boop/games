# Выбор сервера + переход из задания в 1 клик

## Проблема
Игрок берёт баунти "добудь 32 алмаза на PRO", а выполняет на LITE. Без привязки к серверу — фарм на слабом сервере.

## Решение (уже собрано в core/server.js)

### 1. Список твоих серверов
- `POST /api/servers/register` — регистрируешь сервер, получаешь `id` + `api_key`
- `GET /api/servers` — список для меню мода и сайта
- В меню мода и на сайте при создании баунти — выпадающий список: `Любой` / `PRO` / `LITE` / `BEDROCK`

### 2. Создание баунти с привязкой
`POST /api/bounty { creator_device, reward, title, target_server_id }`
- `target_server_id = "ANY"` — любой сервер
- `target_server_id = "srv_pro"` — только PRO. Ядро проверяет, что такой сервер есть в списке.

Монеты уходят в эскроу до выполнения.

### 3. Проверка при выполнении (3 гейта)
Плагин шлёт `POST /api/bounty/{id}/progress { server_id, device_id, amount, nonce, timestamp, signature }`
1. Подпись HMAC валидна? Нет — отказ.
2. `server_id` события == `target_server_id` квеста? Нет — `WRONG_SERVER`, прогресс не засчитывается, пишется в блокчейн.
3. Игрок реально был на этом сервере? Сверка с онлайном.

### 4. Переход из задания в 1 клик
В меню задания кнопка **"➡️ Перейти на сервер"**:
1. Мод делает `GET /api/bounty/{id}/transfer?device_id=...`
2. Ядро возвращает `{ server_id, server_name, server_address, token, direct_command: "/nexcoin join <token>", bungee_command: "/server <id>" }`
3. Мод выполняет `/nexcoin join <token>` на текущем сервере
4. Серверный плагин проверяет токен в Ядре (живёт 5 мин, одноразовый) и делает переход:
   - BungeeCord/Velocity: `server <id>`
   - Одиночный: `connect <address>`
   - Bedrock: `TransferPacket` на адрес сервера

Игрок не ищет сервер вручную — один клик из задания, и он уже на нужном сервере.
