# Туннели Кути, 1968 — Часть 1

## Установка
> Готовый файл места (.rbxlx): Command Bar запускать НЕ надо — при Play сервер сам
> строит мир (WorldBootstrap выполняет 01_CommandBar_Build: лобби, поверхность,
> префабы, UI), дождись в Output «[WorldBootstrap] Мир готов!» и жми Play-старт отряда.
1. Открой пустой **Baseplate** в Roblox Studio. Включи View → **Command Bar** и **Output**.
2. Вставь весь `01_CommandBar_Build.luau` в Command Bar и нажми Enter. Дождись `[Сборщик] Готово`.
3. Сборщик создаст 8 пустых скриптов с правильными типами. Открой каждый, удали содержимое и вставь код из одноимённого файла.
4. Выбери `Workspace` и выключи **StreamingEnabled** (Properties).
5. Выбери `Lighting` и проверь: `LightingStyle = Soft`, `PrioritizeLightingQuality = true` (аналог ShadowMap; если видишь `Technology`, поставь `ShadowMap`).
6. Нажми **Play**. В лагере подойди к рации на столе и удерживай `E`.

## Карта Explorer (куда что вставлять)

| Путь | Тип | Файл |
|---|---|---|
| ReplicatedStorage/GameConfig | ModuleScript | ReplicatedStorage/GameConfig.luau |
| ReplicatedStorage/AudioConfig | ModuleScript | ReplicatedStorage/AudioConfig.luau |
| ReplicatedStorage/AudioManager | ModuleScript | ReplicatedStorage/AudioManager.luau |
| ReplicatedStorage/CameraFX | ModuleScript | ReplicatedStorage/CameraFX.luau |
| ServerScriptService/SoldierMorphSystem | ModuleScript | ServerScriptService/SoldierMorphSystem.luau |
| ServerScriptService/EquipmentSystem | Script | ServerScriptService/EquipmentSystem.server.luau |
| StarterPlayer/StarterPlayerScripts/FirstPersonController | LocalScript | .../FirstPersonController.client.luau |
| StarterPlayer/StarterPlayerScripts/EquipmentClient | LocalScript | .../EquipmentClient.client.luau |

### Что строит Command Bar
- **ReplicatedStorage/Remotes (RemoteEvent):** CrawlState, PistolFire, PistolFX, FlashlightToggle, PlaceMark, Heal, MapData, Notify, PlaySound, CameraShake, LobbyRequest, LobbyUpdate, Jumpscare, ShowEnding
- **ServerStorage/Bindables:** DeploySquad, NoiseEvent, ShootableHit, ItemCollected
- **ServerStorage:** Items, Tools, Soldiers (4), Enemies (3 вьетнамца и монстр), Traps (8)
- **ServerStorage/MapModules:**
  - Sector1: S1_Straight, S1_Long, S1_Crawl, S1_TurnL, S1_TurnR, S1_Fork, S1_Cross, S1_DeadEnd, S1_Cap, S1_Gate, S1_Shaft
  - Sector2: S2_Straight, S2_Long, S2_Crawl, S2_TurnL, S2_TurnR, S2_Fork, S2_DeadEnd, S2_Cap, S2_Gate, S2_Shaft
  - Sector3: S3_Straight, S3_TurnL, S3_TurnR, S3_Fork, S3_DeadEnd, S3_Cap, S3_Flooded, S3_Submerged, S3_SecretPassage, FinalFork, Exit_True, Exit_False
  - Rooms: Room_HQ, Room_Warehouse, Room_Medbay, Room_Torture, Room_DeepSector, Room_Barracks, Room_Radio, Room_Collapse, SecretAltarRoom
- **Workspace:** Map_Lobby, Map_Surface, Map_Extraction, Map_TestTunnel, Map_Runtime, Marks
- **StarterGui:** HorrorHUD, FilmGrain, OldMapOverlay, WallMarkWheel, LobbyUI, EndingScreenUI

## Управление
`C` / `LeftControl` — ползти · `F` — фонарь · `ЛКМ` — выстрел / действие предметом · `G` — мел · `M` — карта · `H` — бинт себе · `T` — перевязать напарника · `E` — взять · `1–3` — инвентарь

## Проверочный маршрут (тестовый участок)
1. Высадка → люк → вниз по лестнице.
2. Прямой коридор → низкий лаз (нажми `C`; внутри встать нельзя) → развилка.
3. Налево: патроны и батарея в тупике.
4. Направо: штаб с картой (`M`) и неподвижной мишенью для стрельбы.

## Что пока не работает (войдёт в Часть 2)
Генератор трёх ярусов, комнаты отрядов в лобби, срабатывание ловушек, ИИ врагов и монстра, скримеры, ключ, вентили, C4, вода с кислородом и 5 концовок. Модели и префабы для них уже строятся. Смерть сейчас возвращает в лагерь.

## Звуки
В `AudioConfig` стоят временные встроенные звуки Roblox с изменённой высотой тона. Для финальной атмосферы замени `Id` на свои из Creator Store. Если звук не загрузился, в Output появится `[AudioMissing]`.

## Часть 2 — генератор карты, лобби, ловушки, враги, скримеры, концовки

Установка — после Части 1 (01_CommandBar_Build + 8 скриптов):

1. Открой пустой **Baseplate** (или уже собранный мир Части 1) в Roblox Studio, включи View → Command Bar.
2. Вставь весь `02_CommandBar_Part2.luau` в Command Bar и нажми Enter — создадутся 10 пустых скриптов с правильными типами.
3. Открой каждый новый скрипт, удали содержимое и вставь код из одноимённого файла:

| Путь в Explorer | Тип | Файл |
|---|---|---|
| ServerScriptService/MapGenerator | ModuleScript | ServerScriptService/MapGenerator.luau |
| ServerScriptService/LobbyManager | Script | ServerScriptService/LobbyManager.server.luau |
| ServerScriptService/TrapSystem | Script | ServerScriptService/TrapSystem.server.luau |
| ServerScriptService/EnemyAI | Script | ServerScriptService/EnemyAI.server.luau |
| ServerScriptService/JumpscareSystem | Script | ServerScriptService/JumpscareSystem.server.luau |
| ServerScriptService/EndingsSystem | Script | ServerScriptService/EndingsSystem.server.luau |
| StarterPlayer/StarterPlayerScripts/LobbyClient | LocalScript | .../LobbyClient.client.luau |
| StarterPlayer/StarterPlayerScripts/JumpscareClient | LocalScript | .../JumpscareClient.client.luau |
| StarterPlayer/StarterPlayerScripts/EndingClient | LocalScript | .../EndingClient.client.luau |
| StarterPlayer/StarterPlayerScripts/OxygenClient | LocalScript | .../OxygenClient.client.luau |

4. Нажми **Play**. В лагере справа панель «ОТРЯДЫ»: создай отряд (режим Публичная / Друзья / Пароль, мест 1–4),
   позови друзей в тот же сервер Studio — и жми **«Начать высадку»**. LobbyManager сгенерирует карту
   (MapGenerator, Retry-Seed) и высадит отряд к люку. Быстрый тест без лобби по-прежнему работает:
   рация на столе лагеря (QuickDeploy из Части 1) — но без LobbyManager карта не сгенерируется,
   поэтому для полного забега нужен именно старт через панель отрядов.

### Что делает Часть 2

- **MapGenerator** собирает забег из префабов `ServerStorage/MapModules`: ствол вниз от люка,
  Сектор 1 (с ключом `RustKey_Crowbar` в тупике ветки → затвор `Gate_RustKey`), Сектор 2
  (Штаб с картой и разведданными, Склад с C4, Медпункт, Комната пыток, Глубокий сектор с точкой подрыва,
  3 вентиля `SectorValve` → гермодверь `BulkheadGate`), Сектор 3 (затопленные и подводные участки
  с кислородом и воздушным карманом, потайной проход в алтарь, финальная развилка
  `Exit_True`/`Exit_False`). Проверка перекрытий AABB + Retry-Seed до 15 попыток,
  все свободные торцы закрываются `DeadEnds`/`Caps`. Вода: атрибуты игрока `Underwater`/`Oxygen`.
- **LobbyManager** — комнаты 1–4 игрока (публичные / друзья через `IsFriendsWithAsync` / пароль),
  список отрядов, старт высадки; в продакшене при `GameConfig.UsePlaceTeleport=true` увозит отряд
  на `TeleportService:ReserveServer`, в Studio сразу генерирует карту.
- **TrapSystem** — все 8 ловушек Кути по-настоящему: punji-яма с кровотечением и подсказкой выбраться,
  хлыст (только ползком), качающийся маятник, растяжка с гранатой (1.2 сек на отбежать, шум привлекает Монстра),
  патрон в ногу (хромота), люк-засада со скримером, змея (яд), ложный обвал с падающими балками.
- **EnemyAI** — Scout (мачете), Guard (АК, очереди), Sapper (СКС) на PathfindingService:
  видят свет фонаря, реагируют на шум выстрелов, вентилей и взрывов. Редкий **Монстр**:
  просыпается через 2–4 минуты или от большого шума, пули его не берут, захват камеры по `JumpscareCamAnchor`.
- **JumpscareSystem + JumpscareClient** — галлюцинация-силуэт в Комнате пыток, подводный силуэт при O₂ < 30%,
  редкие шёпоты под землёй, тряска/вспышки локально у каждого игрока.
- **EndingsSystem + EndingClient** — сюжетные предметы, ворота, C4 с 45-секундным побегом,
  рация и посадка в вертолёт, доска «Открыто концовок: X / 5» в лобби, все 5 концовок:
  1 «Эвакуация на рассвете», 2 «Погребённые заживо», 3 «Тайна проклятия» (3 записки + выстрел в сердце),
  4 «Крысиная нора», 5 «Ложный выход». Прогресс пишется в DataStore (в Studio — в память).

Проверочный маршрут Части 2: старт через панель отрядов → люк → Сектор 1: найти ключ в тупике →
затвор → Сектор 2: Штаб (карта+intel), Склад (C4), 3 вентиля → гермодверь → Сектор 3: под водой
к воздушному карману → развилка: Exit_True → поляна → рация → зона посадки.

## Доработки: анимации, эффекты, звук, стелс
- **Анимации врагов** (EnemyAI, процедурно в Motor6D): ходьба/бег с покачиванием, голова следит за целью,
  разведчик замахивается мачете, автоматчики целятся и дергаются от отдачи, вздрог при попадании,
  монстр идёт сгорбившись с нервным тиком головы. Анимация перевязки у игрока (атрибут HealingSelf).
- **Эффекты**: трассеры и вспышки выстрелов (игрок и враги), дым у дула/попаданий, хитмаркер «✕»,
  взрыв-шары и пыль у гранат, обвалов, ворот и C4, пыль из-под колен при ползке, проседание камеры
  при приземлении, пульс красной виньетки при низком HP, синяя вуаль под водой, пыль при смерти врагов.
- **Звук**: шаги врагов (монстр топает отдельно), сердцебиение при низком HP/кислороде/монстре рядом,
  дыхание монстра, стингер скримеров, радиопомехи у радиста при открытии карты. Позиционные лупы
  больше не висят вечно.
- **Геймплей**: спринт на Shift со стаминой (бег слышат враги!), стелс-шум шагов для ИИ
  (ползком почти бесшумно), трекер текущих целей и компас на HUD, точки целей на карте,
  патроны с убитых врагов, силуэт в темноте при долго выключенном фонаре, фонарь мигает
  при приближении монстра. Плавный переход света/тумана на границе «поверхность/туннели».
