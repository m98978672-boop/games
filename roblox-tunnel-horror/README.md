# Tunnel Rats ’67 — шаблон кооп-хоррора про туннели Кути

Два независимых слоя в одной папке:

| Слой | Где | Что это |
|---|---|---|
| **Карта + 3D-вьюер** | `src/` (Luau-сборщик `luau/0*.lua` → `builder.lua`, `scene.json`, Three.js-вьюер) | `builder.lua` собирает готовую карту в Roblox Studio за ~10 секунд, `scene.json` — её превью в браузере |
| **Игровой код** | `studio/` | Готовые скрипты для Roblox Studio по этапам: лобби, игрок, вода и ловушки, ИИ, скримеры, звук, HUD и концовки |

## С чего начать

1. [`AUDIT.md`](./AUDIT.md) — приёмка загруженного шаблона: что проверено, что исправлено.
2. [`docs/STAGE-1.md`](./docs/STAGE-1.md) — **Этап 1**: лобби до 4 игроков, телепорт ко входу
   в туннель, ночная атмосфера. Структура Explorer, ассеты из Creator Store, порядок сборки,
   контракт Remote, чек-лист приёмки.
3. [`docs/STAGE-2.md`](./docs/STAGE-2.md) — **Этап 2**: ползание и камера, фонарик с батареей,
   пистолет на 7 патронов (серверный Raycast), выносливость, HUD.
4. [`docs/STAGE-3.md`](./docs/STAGE-3.md) — **Этап 3**: затопленные туннели с кислородом,
   три ловушки вьетнамцев на `CollectionService`, вид от первого лица (включён по умолчанию).
5. [`docs/STAGE-4.md`](./docs/STAGE-4.md) — **Этап 4**: ИИ вьетнамцев (PathfindingService +
   Raycast, реакция на свет и выстрелы, 3 попадания / 1 в голову) и редкий Монстр.
6. [`docs/STAGE-5.md`](./docs/STAGE-5.md) — **Этап 5**: пять скримеров, командные задачи,
   звуковой менеджер, финальный HUD, жизни и пять концовок с экраном результатов.
7. [`docs/STAGE-6.md`](./docs/STAGE-6.md) — **Этап 6**: хаб на 30 спавнов, отряд на 4,
   процедурные солдаты/NPC и восемь ловушек.
8. [`studio/`](./studio) — код этапов 1–6: ModuleScripts Luau (`--!strict`), раскладка повторяет
   сервисы Roblox (`ReplicatedStorage/`, `ServerScriptService/`, `StarterPlayer/`, `tools/`).

Во вкладке **Luau-скрипт** превью можно выбрать `builder.lua` или один из новых
ModuleScript этапа 5 — код берётся напрямую из `studio/`, без дублирования.

Играть от первого лица: Studio → **Play**, либо **Test → Clients and Servers → 2 players**
для проверки кооператива. Подробности — `docs/STAGE-3.md`, раздел 1.

## Порядок сборки (кратко)

```bash
# 1. карта: вставить src/data/builder.lua в Command Bar Studio
# 2. папки и Remote-объекты: вставить studio/tools/Scaffold.luau в Command Bar
# 3. вставить файлы из studio/ по путям из docs/STAGE-1.md (шаг 4–6),
#    docs/STAGE-2.md (шаг 3), docs/STAGE-3.md (раздел 5), docs/STAGE-4.md (раздел 5)
#    и docs/STAGE-5.md (раздел 2)
# 4. Play (F5)
```

## Проверки репозитория

```bash
node tools/audit.mjs      # структура scene.json, граф туннелей, манифест, Luau-баланс
npx tsc --noEmit          # типы вьюера
npm run build             # сборка превью-страницы → dist/index.html
```
