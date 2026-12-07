# Бот в облаке: Supabase Edge Function `gtr-bot`

Локальный бот (`bot/`, `start-bot.mjs`) умеет всё то же самое, но требует
постоянно работающего процесса. Публичная версия живёт в Supabase и работает
по webhook — ей не нужен включённый компьютер.

- Проект: `games-cloud-save` (`cuhfnzgytndyntpbnbda`, eu-central-1)
- Функция: `gtr-bot`, версия 2, `verify_jwt: false` (Telegram не присылает JWT)
- Адрес: `https://cuhfnzgytndyntpbnbda.supabase.co/functions/v1/gtr-bot`
- Бот: **@GrandTheftRat_bot**

## Эндпоинты

| Запрос | Что делает |
|---|---|
| `POST ?action=setup` | `setWebhook` + `setChatMenuButton` (web_app) + `setMyCommands` |
| `POST ?action=hook` | приём update от Telegram (`message`, `callback_query`) |
| `GET ?action=info` | getMe + getWebhookInfo, без секретов в ответе |

## Секреты проекта

`GTR_BOT_TOKEN` — токен бота, `GTR_GAME_URL` — адрес игры.
Токен не хранится в git.

## Адрес webhook задаётся константой

За прокси `req.url` приходит с `http://`, а Telegram принимает только `https://`
(ошибка 400 «An HTTPS URL must be provided for webhook»). Поэтому адрес хука
собирается из `SUPABASE_URL` с принудительной заменой схемы.

## Хранилище

`public.gtr_profiles` — профили: `id` (telegram user id), деньги, уважение,
серия, розыск, здоровье, `last_daily`. RLS включён; Edge Function ходит
сервисным ключом, из браузера таблица недоступна.

## Если переехала игра или бот

```sql
select net.http_post(
  url := 'https://cuhfnzgytndyntpbnbda.supabase.co/functions/v1/gtr-bot?action=setup',
  headers := '{"content-type":"application/json"}'::jsonb,
  body := '{}'::jsonb
);
-- ответ: select * from net._http_response order by id desc limit 1;
```

`hook.ok = true` и `hook.result.description = "Webhook was set"` — webhook живой.
