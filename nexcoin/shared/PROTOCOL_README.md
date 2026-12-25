# NexCoin — общий протокол (shared)

## Идентичность (пираты/без паролей/лица/отпечатков)
- device_id = `dev_` + sha256(HWID(disk/MAC/motherboard/CPU) + nick + JA3 + version + XUID)
- Без паролей, без лица. Только сетевые отпечатки.
- VPN: меняет IP, но не HWID → кошелёк не пересоздаётся.

## Серверные события (подписанные HMAC)
```
Body:  { bounty_id, device_id, amount, server_id }
Sig = HMAC_SHA256(api_key, JSON.stringify(body) + nonce + timestamp)
Nonce: 16 случайных байт, timestamp = unix sec (с разницей менее 30с)
Replay: nonce одноразовый
```

## Блокчейн
```
hash = sha256(prev_hash + JSON.stringify({ type, from, to, amount, meta, ts }))
```
Каждый блок содержит prev_hash — история неизменяема. Якорь в реальный блокчейн (раз в N минут).

## Переход по токену (задание → сервер)
1. Мод: GET /api/bounty/{id}/transfer?device_id=...
2. Ядро: token (5 мин) → мод: `/nexcoin join <token>`
3. Плагин: verify token (GET /api/verify-transfer — написать) → /server <id> или connect <address>
