# GTR опубликован — состояние на 7 декабря 2026

## Бот

**@GrandTheftRat_bot** → [открыть в Telegram](https://t.me/GrandTheftRat_bot)

В боте: кнопка меню «Играть в GTR» (web_app), команды `/start`, `/play`, `/choice`,
`/daily`, `/profile`, `/top`, `/help`, закреплённые развилки на день и лидеры города.

## Игра

https://m98978672-boop.github.io/games/rat-city/index.html

Открывается в Mini App внутри Telegram. Загрузочный экран → меню → город.

## Что живо прямо сейчас

| Проверка | Результат |
|---|---|
| Бот отвечает | @GrandTheftRat_bot, getMe 200 |
| Webhook | `…/functions/v1/gtr-bot?action=hook`, ошибок 0, pending 0 |
| Кнопка Mini App | тип `web_app`, «Играть в GTR» |
| Страница игры | 200, 13 730 байт, загрузочный экран на месте |
| `game.js` на Pages | 200, финал ночи + кооп-транспорт внутри |
| `coop.js` на Pages | 200, 12 793 байта, канал `gtr-city-v1` |
| Профили | таблица `gtr_profiles`, RLS включён |

## Чужие крысы в городе

Из Telegram страница статическая, поэтому игра не пытается достучаться до
`localhost:8787`. Транспорт — Supabase Realtime: канал `realtime:gtr-city-v1`,
broadcast-сообщения, ничего не пишется в базу.

Протокол проверен на живом сервере двумя WebSocket-клиентами:
`join ok`, A увидел B, B увидел A. В репозитории это закреплено
`tests/coop.test.mjs` (36 проверок на фейковом сокете, без сети).

## Тесты

```
client 70 · avatar 28 · coop 36 · server 37 · bot 43 · portal 21 · finale 52/0
bughunt --only rat-city: критично 0, важно 0
```

## Если понадобится перевесить

1. Бот и кнопка: `POST …/gtr-bot?action=setup` (см. `SUPABASE-BOT.md`).
2. Адрес игры: секрет `GTR_GAME_URL`, затем повторить setup.
