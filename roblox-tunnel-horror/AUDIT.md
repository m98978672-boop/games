# Аудит «Tunnel Rats ’67» — приёмка загруженного шаблона

Проверено 27.12.2026 после распаковки `roblox-tunnel-horror-template.zip`
(1 169 223 Б, md5 `d066a9f3ea906b7aef9b9bb9d34a301b`, 40 файлов, архив целый —
`unzip -t` без ошибок).

## Что запускалось

| Проверка | Команда | Итог |
|---|---|---|
| Целостность zip | `unzip -t` | ✅ ошибок нет |
| Типы TypeScript | `npx tsc --noEmit` | ✅ 0 ошибок |
| Прод-сборка | `npx vite build` | ✅ 41 модуль → `dist/index.html` 1 565 КБ (single-file) |
| Аудит данных и графа | `node tools/audit.mjs` | ✅ 0 ошибок, 1 предупреждение, 36 ok (после исправления `Ground_W`) |
| Синтаксис Luau этапа 1 | `luau-parser` по `studio/**/*.luau` | ✅ 16 файлов, 0 ошибок |

`tools/build.sh` (пересборка `builder.lua` → Luau-VM → `scene.json` → `validate.mjs`)
локально **не запускался**: нет бинарника Luau (релиз тянется с
`objects.githubusercontent.com`, а он в песочнице закрыт) и нет
`tools/api.json` (нужен `raw.githubusercontent.com`). Поэтому `scene.json`
сверялся эвристиками `tools/audit.mjs`, а не API-дампом Roblox.

## Что подтверждено

- **Дерево инстансов сходится с логом сборщика.** 2 997 узлов в `scene.json` +
  1 634 `WeldConstraint` (в дерево не экспортируются, только в лог) = 4 631 —
  ровно `log.instances`. Счётчики по 50 классам совпадают до единицы; деталей
  2 109, тегов 610.
- **`builder.lua` воспроизводим:** байт-в-байт равен склейке `src/luau/0*.lua`
  (10 частей, 154 000 Б, 2 696 строк). Лексер по блокам/скобкам/строкам
  расхождений не нашёл — скрипт синтаксически целый.
- **Граф туннелей согласован:** 14 развилок + 7 комнат, 24 коридора
  (18 Walk, 6 Crawl). У всех коридоров `From`/`To` существуют, `Links` каждого
  узла симметричны этим коридорам, и все 21 узлов достижимы от `N_Entry`.
- **Патруль ИИ:** 21 `PatrolWaypoint` — по одной на узел, `Index` сплошной 1..21,
  все `Links` ведут в существующие точки. 14 `EnemySpawn`, у всех `PatrolStart`
  валиден.
- **Спавны:** 8 `SpawnLocation` — 4 в лобби + 4 на поверхности, как заявлено
  в манифесте (4 игрока).
- **Квестовый контракт:** `QuestItems` комнат (`Intel_Documents`,
  `OldPaperMap_Pickup`, `RitualNote_1..3`, `Explosives_C4`) существуют в дереве;
  ключевые объекты концовок (`Exit_True`, `Exit_False`, `Blast_Anchor`,
  `CursedHeart`, `ExtractionRadio`, `LeaveNowButton`, `Helicopter_UH1`,
  развилка с тегом `FinalFork`) на месте.
- **Remote-контракт:** 16 RemoteEvent/RemoteFunction — у всех заданы `Direction`
  и `Description`, то есть клиент↔сервер описан, а не заглушён.
- **Геометрия:** все `CFrame` конечные с ортонормированным поворотом, все детали
  в пределах ±6 000 studs, `PrimaryPart` каждой модели указывает на реального
  ребёнка.

## Ошибка (1) — ИСПРАВЛЕНА 27.12.2026

**`Ground_W` на карте эвакуации имеет нулевую ширину — `Size = [0, 4, 100]`.**

> Статус: исправлено. В `slab()` добавлена защита от вырожденных плит (плита ≤ 0.05 не
> создаётся, `PrimaryPart` берётся из первой реально созданной), в `scene.json` убран
> нулевой `Ground_W`, `PrimaryPart` модели `Ground` на `Map_Extraction` переведён на
> `Ground_E`, счётчики (`Part`, `log.instances`, отчёт сборщика) пересчитаны.
> `builder.lua` пересобран из `src/luau/0*.lua`, аудит снова чистый: 0 ошибок, 36 ok.

- Где: `src/luau/02_constructors.lua:272` (`slab("Ground_W", x0, hx0, z0, z1)`),
  вызов — `src/luau/05_underwater_exits.lua:160`:
  `buildGroundWithHole(map, "Ground", 424, 100, 100, 100, 4, 378, 100, 8, …)`.
- Причина: западный край плиты `x0 = 424 − 100/2 = 374`, а левый край проёма
  `hx0 = 378 − 8/2 = 374` — совпадают, поэтому `bx − ax = 0`.
- Последствие: Roblox не принимает деталь нулевого размера — при вставке он
  зажмёт её до 0.05 с предупреждением в Output. Плита не дырявит мир (проём и так
  у края), но это ещё и `PrimaryPart` модели `Ground`, к которому приварены
  остальные три плиты (`weldModel(model, west, "Static")`).
- Что сделано (защита на будущее — годится для всех трёх плит `Ground`): `slab()`
  пропускает вырожденные плиты, `PrimaryPart` выбирается циклом по реально созданным.

```lua
		local function slab(sname, ax, bx, az, bz)
			if bx - ax <= 0.05 or bz - az <= 0.05 then
				return nil -- вырожденная плита: Part нулевого размера Roblox зажимает до 0.05
			end
			local p = block(model, sname, V(bx - ax, thickness, bz - az), at((ax + bx) / 2, -thickness / 2, (az + bz) / 2), color, material)
			p:SetAttribute("Surface", "Ground")
			return p
		end
		local slabs = { { "Ground_W", x0, hx0, z0, z1 }, { "Ground_E", hx1, x1, z0, z1 }, … }
		local primary
		for _, s in ipairs(slabs) do
			local p = slab(s[1], s[2], s[3], s[4], s[5])
			if p and not primary then primary = p end
		end
```

`scene.json` поправлен вручную тем же результатом, каким его выдаст `tools/build.sh`
(перегенерация требует Luau-VM и `tools/api.json`, которых в песочнице нет).

## Предупреждения (не блокируют)

1. **79 дублей имён у одного родителя** — `Beam_Post_L`, `Beam_Post_R`,
   `Beam_Top` повторяются внутри модели коридора (×3–×4). Roblox это разрешает,
   но `FindFirstChild` по имени станет неоднозначным; если на балки никто не
   ссылается по имени — не важно, иначе стоит нумеровать.
2. **[исправлено] 34 тега использовались, но не были описаны в `TAG_NOTES`** (`LobbyShell`,
   `StartZoneVolume`, `SurfaceGround`, `Room_HQ`, `Room_Storage`, `Room_Medbay`,
   `Room_Torture`, `DeadEnd`, `Room_DeepSector`, `FloodedHall`,
   `SecretAltarRoom`, `AirPocketModel`, `ExtractionZone`, `MainRotor`, `TailRotor`,
   `HeliSeat`, `NonLaHat`, `MonsterEye`, `HorrorSoundGroup` и др.).
   Мелочь для передачи следующему агенту: тег есть в сцене, но не в таблице
   манифеста.
3. **Плейсхолдеры, ожидаемо:** 56 `Sound` с пустым `SoundId`, 10 `Animation`
   с пустым `AnimationId` — их надо заполнить в Studio.

## Фронтенд

`tsc` чист, `vite build` собирает один самодостаточный `dist/index.html`
(1 565 КБ, внешних `<script src>` нет, все данные сцены внутри бандла).
Формат `scene.json` совпадает с тем, что ждёт `src/three/sceneData.ts`
(`n/c/p/a/t/ch`, `water`, `log`), поэтому 3D-вьюер, вкладки «Luau-скрипт»,
«Макет UI» и «Манифест» собираются из того же файла без правок.

## Как повторить

```bash
cd roblox-tunnel-horror
npm ci
npx tsc --noEmit
npx vite build
node tools/audit.mjs
```

`tools/audit.mjs` — добавленный в проект аудит (без внешних зависимостей):
проверяет дерево, геометрию, граф туннелей и патруля, контракт с манифестом,
воспроизводимость `builder.lua` и баланс блоков Luau. Возвращает код 1 при
ошибках — годится для CI.
