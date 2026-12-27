# Tunnel Rats ’67 — шаблон кооп-хоррора про туннели Кути

Два независимых слоя в одной папке:

| Слой | Где | Что это |
|---|---|---|
| **Карта + 3D-вьюер** | `src/` (Luau-сборщик `luau/0*.lua` → `builder.lua`, `scene.json`, Three.js-вьюер) | `builder.lua` собирает готовую карту в Roblox Studio за ~10 секунд, `scene.json` — её превью в браузере |
| **Игровой код** | `studio/` | Готовые скрипты для Roblox Studio по этапам: лобби, игрок, вода и ловушки, ИИ, скримеры и HUD |

## С чего начать

1. [`AUDIT.md`](./AUDIT.md) — приёмка загруженного шаблона: что проверено, что исправлено.
2. [`docs/STAGE-1.md`](./docs/STAGE-1.md) — **Этап 1**: лобби до 4 игроков, телепорт ко входу
   в туннель, ночная атмосфера. Структура Explorer, ассеты из Creator Store, порядок сборки,
   контракт Remote, чек-лист приёмки.
3. [`docs/STAGE-2.md`](./docs/STAGE-2.md) — **Этап 2**: ползание и камера, фонарик с батареей,
   пистолет на 7 патронов (серверный Raycast), выносливость, HUD.
4. [`studio/`](./studio) — код этапов 1–2: 28 файлов Luau (`--!strict`), раскладка повторяет
   сервисы Roblox (`ReplicatedStorage/`, `ServerScriptService/`, `StarterPlayer/`, `tools/`).

## Порядок сборки (кратко)

```bash
# 1. карта: вставить src/data/builder.lua в Command Bar Studio
# 2. папки и Remote-объекты: вставить studio/tools/Scaffold.luau в Command Bar
# 3. вставить файлы из studio/ по путям из docs/STAGE-1.md (шаг 4–6) и docs/STAGE-2.md (шаг 3)
# 4. Play (F5)
```

## Проверки репозитория

```bash
node tools/audit.mjs      # структура scene.json, граф туннелей, манифест, Luau-баланс
npx tsc --noEmit          # типы вьюера
npx vite build            # сборка превью-страницы
```
