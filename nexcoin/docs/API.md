# API Ядра (NexCoin Core)

База: `http://127.0.0.1:8788`

| Метод | Путь | Что делает |
|---|---|---|
| GET | `/health` | здоровье |
| GET | `/api/servers` | список твоих серверов |
| POST | `/api/servers/register` | регистрация сервера -> id + api_key |
| POST | `/api/wallets` | открыть кошелёк по device_id |
| GET | `/api/wallets/:device_id` | баланс |
| GET | `/api/bounty` | список баунти (?target_server_id=) |
| POST | `/api/bounty` | создать баунти с выбором сервера |
| POST | `/api/bounty/:id/accept` | взять баунти |
| POST | `/api/bounty/:id/progress` | прогресс от плагина (подпись + проверка сервера) |
| GET | `/api/bounty/:id/transfer` | токен перехода на сервер задания |
| POST | `/api/mining/click` | клик майнинга (лимит, энергия, капча) |
| POST | `/api/exchange/escrow` | эскроу для обмена вещей |
| GET | `/api/ledger` | блокчейн-журнал |
| GET | `/api/stats` | статистика экономики |

## Пример: баунти с привязкой к серверу
```
POST /api/bounty
{ "creator_device": "dev_test1", "title": "Добудь 32 алмаза", "reward": 100, "required": 32, "target_server_id": "srv_pro" }
```

## Пример: переход из задания
```
GET /api/bounty/bounty_abc/transfer?device_id=dev_test1
-> { "server_id": "srv_pro", "server_address": "pro.nexcoin.ru:25565", "token": "...", "direct_command": "/nexcoin join ..." }
```
