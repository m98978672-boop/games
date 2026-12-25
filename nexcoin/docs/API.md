# API Ядра (NexCoin Core)

База: `http://127.0.0.1:8788`

| Метод | Путь | Что делает |
|---|---|---|
| GET | `/health` | здоровье |
| GET | `/api/servers` | список твоих серверов (apiKey НИКОГДА не отдаётся) |
| POST | `/api/servers/register` | регистрация сервера -> id + api_key |
| POST | `/api/wallets` | открыть кошелёк по device_id |
| GET | `/api/wallets/:device_id` | баланс |
| GET | `/api/bounty` | список баунти (?target_server_id=) |
| POST | `/api/bounty` | создать баунти с выбором сервера |
| POST | `/api/bounty/:id/accept` | взять баунти (строго по текущему серверу исполнителя) |
| POST | `/api/bounty/:id/progress` | прогресс от плагина (подпись HMAC + проверка сервера) |
| GET | `/api/bounty/:id/transfer` | токен перехода на сервер задания |
| GET | `/api/transfer/verify` | одноразовая проверка токена (вызывается плагином при join) |
| POST | `/api/mining/click` | клик майнинга (лимит 200мс, энергия, капча каждые 50) |
| POST | `/api/exchange/escrow` | эскроу обмена вещей |
| POST | `/api/exchange/escrow/:id/confirm` | подтверждение участника эскроу |
| GET | `/api/orders` | список открытых ордеров |
| POST | `/api/order` | разместить ордер (bid замораживает деньги, ask — монеты) |
| POST | `/api/order/:id/cancel` | отменить ордер (возврат эскроу) |
| POST | `/api/match` | исполнить сделки (best bid vs best ask) |
| GET | `/api/price` | обнаруженная цена (EMA сделок -> mid -> ask -> bid) |
| GET | `/api/ledger` | блокчейн-журнал (?limit=) |
| GET | `/api/ledger/verify` | проверка целостности цепочки хэшей |
| GET | `/api/stats` | статистика экономики |
| POST | `/api/dev/faucet` | dev-faucet (только с NEXCOIN_ADMIN_KEY) |

## Пример: баунти с привязкой к серверу
```
POST /api/bounty
{ "creator_device": "dev_test1", "title": "Добудь 32 алмаза", "reward": 100, "required": 32, "target_server_id": "srv_pro" }
```

## Пример: переход из задания (1 клик)
```
GET /api/bounty/bounty_abc/transfer?device_id=dev_test1
-> { "server_id": "srv_pro", "server_address": "pro.nexcoin.ru:25565", "token": "...", "direct_command": "/nexcoin join ..." }

# Плагин выполняет direct_command; плагин при исполнении вызывает:
GET /api/transfer/verify?token=...&device_id=dev_test1
-> { "ok": true, "server_id": "srv_pro", "server_address": "pro.nexcoin.ru:25565", "bounty_id": "bounty_abc" }
```

Токен одноразовый: 1 использование, 5 минут жизни, связан с device_id.

## Пример: подписанный прогресс от плагина
```
POST /api/bounty/bounty_abc/progress
{ "server_id": "srv_pro", "device_id": "dev_worker", "amount": 1,
  "nonce": "<16 байт hex>", "timestamp": 1730000000,
  "signature": "<hmac(api_key, json(body) + nonce + timestamp)>" }
# body = { "bounty_id": "bounty_abc", "device_id": "dev_worker", "amount": 1 }
```

## Ограничения
- Rate-limit: 240 запросов/мин на IP
- Тело запроса: максимум 64 КБ
- /api/dev/faucet: только с NEXCOIN_ADMIN_KEY
