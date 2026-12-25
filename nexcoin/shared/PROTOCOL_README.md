# NexCoin — общий протокол (shared)

## Идентичность (пираты/без паролей/лица/отпечатков)
- device_id = `dev_` + sha256(HWID(disk/MAC/motherboard/CPU) + nick + JA3 + version + XUID)
- Без паролей, без лица. Только сетевые отпечатки.
- VPN: меняет IP, но не HWID → кошелёк не пересоздаётся.

## Серверные события (подписанные HMAC)
```
Body:  { bounty_id, device_id, amount, server_id }
Sig = HMAC_SHA256(api_key, JSON.stringify({bounty_id, device_id, amount}) + nonce + timestamp)
Nonce: 16 случайных байт, timestamp = unix sec (с разницей менее 30с)
Replay: nonce одноразовый (Ядро хранит последние 60с, токен не может повторно использоваться)
```

## Блокчейн
```
hash = sha256(prev_hash + JSON.stringify({ type, from, to, amount, meta, ts }))
```
Каждый блок содержит prev_hash — история неизменяема. Якорь в реальный блокчейн (раз в N минут).
Проверка целостности: `GET /api/ledger/verify`.

## Переход по токену (задание → сервер), 1 клик
1. Мод: `GET /api/bounty/{id}/transfer?device_id=...`
2. Ядро: выпускает одноразовый токен (5 мин TTL) → мод: `/nexcoin join <token>`
3. Плагин: `GET /api/transfer/verify?token=...&device_id=...` (одноразово)
4. Плагин: `/server <id>` (BungeeCord) или `connect <address>` / TransferPacket (Bedrock)

Токен связан с device_id, может использоваться 1 раз и только в течение 5 минут.

## Майнинг-кликер
- 1 клик = 1 энергия (макс. 100), реген 1/сек
- 100 осколков = 1 NXC
- Капча каждые 50 кликов
- Лимит: не чаще 5 кликов в секунду

## Обмен вещей
- POST /api/exchange/escrow — создаёт эскроу
- Обе стороны подтверждают POST /api/exchange/escrow/:id/confirm
- После двукратного подтверждения предмет дропается (кейбинд дропа, не Q вслепую)
