# Грузовой край — Voxel Logistics Tycoon

Воксельная игра про грузоперевозки: три города, ~700 моделей машин,
заказы, водители-npc, базы, до 5 игроков в комнате по коду. Веб-версия —
Next.js 16 + React 19 + Three.js; есть параллельная Roblox-версия на Luau
из тех же данных мира (`scripts/build-roblox.ts`).

Проект пришёл в репозиторий ZIP-архивом через Zip-Drop
(`voxel-logistics-tycoon-game.zip`, 35 файлов) и адаптирован агентом для
запуска без PostgreSQL — см. «Режим без базы».

## Запуск

```bash
cd voxel-logistics-tycoon-game
npm install
npm run build && npm run start    # продакшен, порт 3000
# или разработка: npm run dev
```

Проверка: `curl localhost:3000/api/health` → `{"ok":true,"mode":"memory"}`.

## Режим без базы (агентская адаптация)

В исходном ZIP мультиплеер (`/api/join`, `/api/action`, `/api/sync`) требовал
PostgreSQL через `DATABASE_URL`, иначе сервер падал при импорте. Агент
добавил fallback с тем же контрактом:

- `src/server/rooms.ts` — диспетчер: есть `DATABASE_URL` → PostgreSQL,
  нет → память процесса.
- `src/server/rooms.pg.ts` — оригинальная серверная логика на Drizzle/pg
  (без изменений).
- `src/server/rooms.memory.ts` — in-memory комнаты: игроки, места 0–4,
  коды комнат, вытеснение отсутствующих через 90 с. Вся игровая логика
  (`src/game/rules.ts`: `newGame/apply/settle/drive`) общая для обоих режимов.
- `src/db/index.ts` — без `DATABASE_URL` больше не бросает ошибку при импорте.
- `src/app/api/health/route.ts` — без базы отвечает `{"ok":true,"mode":"memory"}`.

В memory-режиме состояние сбрасывается при перезапуске сервера, но комнаты
и мультиплеер между игроками одного процесса работают полностью.

## Настоящий PostgreSQL

Задай `DATABASE_URL` (например, Supabase Postgres) — игра сама перейдёт на
`rooms.pg.ts`, таблицу `players` создаст при первом входе (`ensureSchema`).
Схема также описана в `src/db/schema.ts` + `drizzle.config.json`.

## Roblox-версия

- `public/roblox/CargoTycoon.rbxlx` — готовая плейс-файл (также скачивается
  из игры, вкладка «Roblox»), `public/roblox/CargoTycoon-scripts.txt` — скрипты.
- `roblox/src/*.luau` — исходники Luau (Builder, Client, Main.server, Rules).
- Пересборка rbxlx из данных сайта: см. шапку `scripts/build-roblox.ts`.

## Структура

- `src/game/` — чистая игровая логика и генерация мира (catalog, city,
  engine на Three.js, rules, vehicles, voxel, world, geometry)
- `src/components/` — UI (Game, Panels, Minimap)
- `src/app/` — страницы и API-роуты Next.js
- `src/server/` — комнаты мультиплеера (pg / memory / диспетчер)
- `src/db/` — Drizzle-схема и пул PostgreSQL
