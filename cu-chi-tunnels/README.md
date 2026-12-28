# CU CHI 1968 — кооперативный хоррор в туннелях Кути (Roblox Studio, Luau)

Полный исходник Roblox-проекта: **только Luau + официальный Roblox API**, без JS/HTML/Python,
без внешних ассетов, которые нужно загружать. Всё, что создаётся, лежит в `Workspace`,
`ReplicatedStorage`, `ServerStorage`, `ServerScriptService`, `StarterGui`, `StarterPlayer`.

Ретро-реалистика 2000-х: почти нулевой ambient, `ShadowMap`, плотный туман, грязно-болотный
`ColorCorrection`, плёночное зерно, виньетка, только луч фонарика и редкие лампы.
Материалы уровня — только `Mud`, `Ground`, `WoodPlanks`, `Slate`, `CorrodedMetal`, `Grass`
(вода — `Terrain`/`Enum.Material.Water`), все текстуры с `ResampleMode = Pixelated`.

> **Статус:** готовы **Часть 1 и Часть 2**.
> Часть 1: каркас плейса, лагерь на 30 игроков, поверхность с люком, 3D-префабы трёх ярусов,
> 4 солдата, 3 вьетнамца, Монстр, 8 ловушек, M1911 (7 патронов), фонарик, мел, карта,
> первое лицо и ползание.
> Часть 2: процедурный `MapGenerator` (3 яруса, Retry-Seed, `ValidateCriticalPath`),
> `LobbyManager` (комнаты/друзья/пароль/высадка), `SoldierMorphSystem`, `RoundDirector`
> (цели, кислород, C4, выходы), `TrapSystem`, `EnemyAI` (вьетнамцы + Монстр),
> `JumpscareSystem`, `EndingSystem` (5 концовок и доска `X / 5`), `MapClient` (живая схема
> туннелей), `LobbyClient`, `JumpscareClient`.

`cu-chi-tunnels/tools/audit.mjs` — служебный анализатор репозитория (Node, не часть игры):
проверяет контракты имён, пути файлов и синтаксис Luau. Подробности — §10.

---

## 1. Куда что вставлять (файлы → Explorer)

| Файл в репозитории | Класс | Точный путь в Explorer |
|---|---|---|
| `src/ReplicatedStorage/Modules/GameConfig.luau` | ModuleScript | `ReplicatedStorage/Modules/GameConfig` |
| `src/ReplicatedStorage/Modules/AudioConfig.luau` | ModuleScript | `ReplicatedStorage/Modules/AudioConfig` |
| `src/ReplicatedStorage/Modules/AudioManager.luau` | ModuleScript | `ReplicatedStorage/Modules/AudioManager` |
| `src/ReplicatedStorage/Modules/Net.luau` | ModuleScript | `ReplicatedStorage/Modules/Net` |
| `src/ServerScriptService/SoldierMorphSystem.luau` | ModuleScript | `ServerScriptService/SoldierMorphSystem` |
| `src/ServerScriptService/MapGenerator.luau` | ModuleScript | `ServerScriptService/MapGenerator` |
| `src/ServerScriptService/EquipmentSystem.luau` | **Script** | `ServerScriptService/EquipmentSystem` |
| `src/ServerScriptService/CharacterService.luau` | **Script** | `ServerScriptService/CharacterService` |
| `src/ServerScriptService/LobbyManager.luau` | **Script** | `ServerScriptService/LobbyManager` |
| `src/ServerScriptService/RoundDirector.luau` | **Script** | `ServerScriptService/RoundDirector` |
| `src/ServerScriptService/TrapSystem.luau` | **Script** | `ServerScriptService/TrapSystem` |
| `src/ServerScriptService/EnemyAI.luau` | **Script** | `ServerScriptService/EnemyAI` |
| `src/ServerScriptService/JumpscareSystem.luau` | **Script** | `ServerScriptService/JumpscareSystem` |
| `src/ServerScriptService/EndingSystem.luau` | **Script** | `ServerScriptService/EndingSystem` |
| `src/StarterPlayer/StarterPlayerScripts/FirstPersonController.luau` | **LocalScript** | `StarterPlayer/StarterPlayerScripts/FirstPersonController` |
| `src/StarterPlayer/StarterPlayerScripts/EquipmentInput.luau` | **LocalScript** | `StarterPlayer/StarterPlayerScripts/EquipmentInput` |
| `src/StarterPlayer/StarterPlayerScripts/LobbyClient.luau` | **LocalScript** | `StarterPlayer/StarterPlayerScripts/LobbyClient` |
| `src/StarterPlayer/StarterPlayerScripts/MapClient.luau` | **LocalScript** | `StarterPlayer/StarterPlayerScripts/MapClient` |
| `src/StarterPlayer/StarterPlayerScripts/JumpscareClient.luau` | **LocalScript** | `StarterPlayer/StarterPlayerScripts/JumpscareClient` |
| `src/ServerScriptService/BakeWorld.luau` | **Script** (`Disabled = true`) | `ServerScriptService/BakeWorld` — запекает мир в файл в режиме **Run** (F8) |
| `studio/Builder.luau` | Command Bar | вставляется в Command Bar Studio, в Explorer не остаётся |
| `CuChi1968.rbxlx` | готовое место | `File → Open from File…` — все скрипты уже на своих путях |

Имена **ModuleScript / Script / LocalScript** должны совпадать с таблицей: модули подключаются
через `require(script.Parent:WaitForChild("SoldierMorphSystem"))` и
`require(Modules:WaitForChild("GameConfig"))`, скрипты — по именам в дереве.

## 2. Установка

### Вариант А (быстрый): открыть готовое место `CuChi1968.rbxlx`

1. `Roblox Studio → File → Open from File…` → выбери `cu-chi-tunnels/CuChi1968.rbxlx`.
2. Нажми `Play`. Script `Builder` в `ServerScriptService` за доли секунды строит лагерь,
   поляну с люком, префабы трёх ярусов, солдат, врагов, ловушек и весь интерфейс.
   Все 20 скриптов игры уже лежат по путям из §1 — вставлять ничего не нужно.
3. В лагере: `LobbyUI → СОЗДАТЬ ОТРЯД → ВЫСАДКА В ТУННЕЛИ`.
4. `Lighting → Technology = ShadowMap` выстави один раз в Properties (Studio не даёт
   скрипту менять эту опцию), `Ctrl+S` — и геометрия останется в файле места.

Пересобрать место после правок скриптов: `node cu-chi-tunnels/tools/build-place.mjs`
(упаковщик `tools/build-place.mjs` читает `.luau`-файлы и пишет `CuChi1968.rbxlx`).

**Прямая ссылка для скачивания** (браузер сохраняет файл, а не показывает XML):

```
https://github.com/m98978672-boop/games/releases/download/cuchi-1968-place/CuChi1968.rbxlx
```

Её перезаливает workflow `.github/workflows/cuchi-place-release.yml` при каждом коммите,
который меняет `CuChi1968.rbxlx`. Почему не raw-ссылка: GitHub отдаёт raw-файлы с
`Content-Disposition: inline`, и `.rbxlx` (это XML) открывается как текст; ассеты релиза
отдаются как `attachment`, поэтому скачиваются. Резервные варианты — архив
`cu-chi-tunnels/CuChi1968-place.zip` (110 КБ, внутри тот же `.rbxlx`) и
`curl -LO <raw-ссылка>` в терминале.

### Вариант В: запечь мир в файл, чтобы карта была видна без Play

По умолчанию в `.rbxlx` лежат только скрипты: лагерь строит Script `Builder` при старте
сервера, а туннели — `MapGenerator` уже в раунде, после «ВЫСАДКА В ТУННЕЛИ». Поэтому в
редакторе `Workspace` почти пустой, а «карты нет». Запечь её в файл:

1. `ServerScriptService → BakeWorld → Disabled = false` (по умолчанию `true`).
2. Нажми **`Run` (F8)**, не `Play`. Именно Run выполняет скрипты в самом месте,
   поэтому созданная геометрия остаётся, а `Play` её отбрасывает после `Stop`.
3. Дождись в Output: `[Bake] готово: сид …, комнат N, ярусов 3, X с`.
4. `Stop` → `Ctrl+S`. Три яруса, ветки, ловушки и `Spawn_У_Люка` останутся в файле.
5. Верни `BakeWorld → Disabled = true`; `Builder` тоже можно выключить, мир уже внутри.

Сид задаётся константой `FIXED_SEED` в начале `BakeWorld`. В обычном раунде карта
всё равно генерируется заново на каждую высадку — запекание нужно для правок в редакторе
и для «быстрого старта» в туннелях.

### Вариант Б (ручной, из пустого места)

1. Создай новый Place (Baseplate), удали `Baseplate`.
2. `View → Command Bar`, вставь **весь** `studio/Builder.luau`, Enter.
   Если Command Bar не принимает длинный текст: вставь код в `ServerScriptService` **Script**,
   нажми Play, дождись `[Builder] 7/7 готово`, Stop, удали этот Script.
3. В `ReplicatedStorage/Modules` вставь 4 ModuleScript: `GameConfig`, `AudioConfig`,
   `AudioManager`, `Net`.
4. В `ServerScriptService` вставь **ModuleScript** `SoldierMorphSystem`, **ModuleScript**
   `MapGenerator` и **Script**-ы: `EquipmentSystem`, `CharacterService`, `LobbyManager`,
   `RoundDirector`, `TrapSystem`, `EnemyAI`, `JumpscareSystem`, `EndingSystem`.
5. В `StarterPlayer/StarterPlayerScripts` вставь 5 **LocalScript**:
   `FirstPersonController`, `EquipmentInput`, `LobbyClient`, `MapClient`, `JumpscareClient`.
6. `Play`. Лагерь: свободный курсор, панель `LobbyUI`, «СОЗДАТЬ ОТРЯД» → «ВЫСАДКА В ТУННЕЛИ»,
   после затемнения карта строится, отряд появляется у люка на поляне.
7. Публикация (по желанию): `Game Settings → Security → Enable Studio Access to API Services`
   (нужно для сохранения открытых концовок), в `GameConfig.Session.TeleportPlaceId` впиши
   PlaceId отдельного места-забега и поставь `UsePlaceTeleport = true`. По умолчанию `false`:
   карта строится прямо в текущем сервере — так работает кнопка Play в Studio.

Builder идемпотентен: повторный запуск пересоздаёт всё, кроме `ReplicatedStorage/Modules`
(там твои скрипты). Скрипты удаляются только тобой.

## 3. Карта Explorer

```
ReplicatedStorage
├── Modules
│   ├── GameConfig            (ModuleScript: все константы и имена)
│   ├── AudioConfig           (ModuleScript: 60+ звуков и группы)
│   ├── AudioManager          (ModuleScript: 3D/локальное воспроизведение)
│   └── Net                   (ModuleScript: доступ к Remotes по ключам)
├── Remotes                    (Folder — создаёт Builder, чинит Net.EnsureAll)
│   ├── RE_SetCrawl  RE_Fire  RE_Flashlight  RE_Chalk  RE_MapRequest  RE_Interact
│   ├── RE_Pickup  RE_LobbyAction  RE_MapData  RE_Notify  RE_LobbyState
│   ├── RE_Jumpscare  RE_Objective  RE_Ending  RE_EnemyAlert  RE_ChalkPaint
│   ├── BE_GiveAmmo  BE_GiveBattery  BE_HealPlayer  BE_SetDeployed   (BindableFunction)
│   └── BE_StartRound  BE_RequestEnding  BE_RoundPhase               (BindableEvent)
├── Tools
│   └── Pistol                 (Tool: Handle + Slide + Grip + Trigger, Attachment "Muzzle")
└── RoundState
    ├── MapGraph               (StringValue — JSON схемы от MapGenerator)
    ├── Seed                   (NumberValue)
    └── FoundEndings           (StringValue — id открытых концовок через запятую)

Workspace
├── Map_Lobby                  (Model: лагерь на 30 игроков, SpawnLocation, доска концовок)
├── Map_Surface                (Model: ночная поляна, люк, шахта -25, Spawn_Surface_1..4)
├── Map_Generated              (Folder — сюда MapGenerator кладёт собранную карту)
├── ChalkMarks                 (Folder — отметки мелом для всех игроков)
├── Effects                    (Folder — трассеры, пыль, обвал)
└── AudioSources               (Folder — временные 3D-источники AudioManager)

ServerStorage
├── MapModules                 (Folder — префабы с коннекторами, см. §5)
│   ├── S1_Straight  S1_Corner_A  S1_Corner_B  S1_LowCrawl  S1_Branch  S1_DeadEnd
│   ├── S2_Straight  S2_Corner_A  S2_Corner_B  S2_LowCrawl  S2_Branch  S2_DeadEnd
│   ├── Room_HQ  Room_Warehouse  Room_Medbay  Room_Torture  Room_DeepSector
│   ├── Room_Barracks  Room_Radio  Room_Collapse
│   ├── S3_Straight  S3_Flooded  S3_Corner_A  S3_Corner_B  S3_LowCrawl  S3_DeadEnd
│   ├── SecretAltarRoom  Exit_True  Exit_False
│   └── Map_Extraction
├── Interactables              (Folder: BulkheadGate, SectorValve, Blast_Anchor)
├── SoldierKits                (Folder: Soldier_Commander / Medic / RTO / Assault)
├── Enemies                    (Folder: NPC_Vietcong_Scout / Guard / Sapper, Monster_TunnelHorror)
├── Traps                      (Folder: 8 ловушек Trap_*)
└── Pickups                    (Folder: AmmoBox, BatteryPickup, Intel_Documents,
                                 OldPaperMap_Pickup, Explosives_C4, RustKey_Crowbar,
                                 RitualNote_1..3, CursedHeart)

StarterGui
├── HorrorHUD        (прицел-точка, виньетка, зерно, урон, патроны, батарея, мел, ярус,
│                     OxygenFrame/OxygenFill/OxygenLabel)
├── LobbyUI          (комнаты, видимость, пароль, 4 слота отряда, «ВЫСАДКА»)
├── OldMapOverlay    (бумага, 3 вкладки ярусов, MapCanvas, MapStatus)
├── WallMarkWheel    (4 значка мела + закрытие)
└── EndingScreenUI   (чёрный экран концовки + возврат в лагерь)

ServerScriptService
├── SoldierMorphSystem  (ModuleScript: морф солдата по роли)
├── MapGenerator        (ModuleScript: процедурная карта)
├── EquipmentSystem     (Script: пистолет/фонарь/мел/карта/ползание)
├── CharacterService    (Script: роль, морф на респавне, состояния)
├── LobbyManager        (Script: комнаты, пароль, друзья, высадка)
├── RoundDirector       (Script: цели, кислород, C4, выходы)
├── TrapSystem          (Script: 8 ловушек)
├── EnemyAI             (Script: вьетнамцы и Монстр)
├── JumpscareSystem     (Script: когда и какой скример)
└── EndingSystem        (Script: 5 концовок и доска X / 5)

StarterPlayer/StarterPlayerScripts
├── FirstPersonController  (LocalScript: камера, ползание, скрытие головы)
├── EquipmentInput         (LocalScript: ЛКМ/F/G/M, HUD снаряжения)
├── LobbyClient            (LocalScript: LobbyUI)
├── MapClient              (LocalScript: схема туннелей, кислород, экран концовки)
└── JumpscareClient        (LocalScript: 5 скримеров и камера ужаса)
```

## 4. Remote-контракт (имена совпадают байт-в-байт)

Имена живут **только** в `GameConfig.Remotes`. Скрипты обращаются по ключам:
`Net.Event("Fire")`, `Net.Bindable("GiveAmmo")`, `Net.BindableEvent("StartRound")`.
Если ключа нет — падение на этапе разработки, а не молчаливая поломка у игрока.
`Net.EnsureAll()` на сервере досоздаёт недостающие объекты.

| Ключ | Имя | Направление | Аргументы |
|---|---|---|---|
| `SetCrawl` | `RE_SetCrawl` | client → server | `(wantCrawl: boolean)` |
| `Fire` | `RE_Fire` | client → server | `(origin: Vector3, direction: Vector3)` |
| `Flashlight` | `RE_Flashlight` | client → server | `()` |
| `Chalk` | `RE_Chalk` | client → server | `(glyph: string, origin: Vector3, direction: Vector3)` |
| `MapRequest` | `RE_MapRequest` | client → server | `()` |
| `LobbyAction` | `RE_LobbyAction` | client → server | `(action: string, a: any, b: any)` |
| `MapData` | `RE_MapData` | server → client | `(json: string)` |
| `Notify` | `RE_Notify` | server → client | `(kind: string, a: any, b: any)` |
| `LobbyState` | `RE_LobbyState` | server → client | `(state: table)` |
| `Objective` | `RE_Objective` | server → client | `({ text, valves, valvesTotal, bulkhead, c4, c4Timer })` |
| `Jumpscare` | `RE_Jumpscare` | server → client | `(kind: string, payload: table)` |
| `EnemyAlert` | `RE_EnemyAlert` | server → client | `(kind: string, position: Vector3?)` |
| `Ending` | `RE_Ending` | server → client | `({ id, title, number, found, total, subtitle })` |
| `ChalkPaint` | `RE_ChalkPaint` | server → all | `(glyph, position: Vector3, normal: Vector3)` |
| `GiveAmmo` | `BE_GiveAmmo` | server → server | `Invoke(player, amount) → boolean` |
| `GiveBattery` | `BE_GiveBattery` | server → server | `Invoke(player, amount) → boolean` |
| `HealPlayer` | `BE_HealPlayer` | server → server | `Invoke(player, amount) → boolean` |
| `SetDeployed` | `BE_SetDeployed` | server → server | резерв |
| `StartRound` | `BE_StartRound` | server → server | `Fire(roomId: string, members: {Player}, seed: number)` |
| `RequestEnding` | `BE_RequestEnding` | server → server | `Fire(endingId: string, player: Player?, note: string?)` |
| `RoundPhase` | `BE_RoundPhase` | server → server | `Fire(phase: string, data: table)` |

`phase`: `deploy`, `c4`, `altar`, `sector3`, `escape`, `over`.

`Notify` kinds: `Shake` (a=сила, b=сек), `Recoil`, `DryFire`, `Message` (a=текст, b=сек),
`Flash`, `Hurt`, `Sector`. Их обрабатывают `FirstPersonController` (тряска/отдача) и
`EquipmentInput` (подсказки/сухой щелчок).

**Сервер публикует шум для ИИ:** `workspace:GetAttribute("NoisePosition")`, `"NoiseRadius"`,
`"NoiseTime"` — обновляются на выстрел, вентиль, лом, взрыв и отметку мелом. `EnemyAI` идёт
на звук, это же приманивает Монстра.

### 4.1 Действия лобби (`RE_LobbyAction`)

| `action` | `a` | `b` | Что происходит |
|---|---|---|---|
| `create` | `"public"` / `"friends"` / `"password"` | 4-значный код | создать комнату, игрок = слот 1 (Commander) |
| `join` | `roomId` | код (если нужен) | войти в комнату, слот выдаётся свободный |
| `joincode` | 4-значный код | — | войти в комнату по коду |
| `leave` | — | — | выйти из отряда |
| `refresh` | — | — | переслать состояние (RE_LobbyState) |
| `role` | номер слота 1..4 | — | сменить роль (слоты меняются местами) |
| `visibility` | `public`/`friends`/`password` | код | только хозяин комнаты |
| `start` | — | — | только хозяин: высадка |

`RE_LobbyState` — одна таблица:
`{ rooms = {{id, host, visibility, players, max, running}}, roomId, visibility, isHost, running, squad = {{slot, name, role, isHost, userId}}, status, endings = {found, total}, deployed }`.
Комнаты «только друзья» не видны тем, кто не в друзьях у хозяина (`IsFriendsWithAsync`
в `pcall` + кэш), комнаты с кодом в список не попадают вовсе — вход только по коду.

## 5. Контракт префабов (важно для `MapGenerator`)

* Коннекторы — невидимые Part с тегом `Connector`, именами `EntryPoint`, `ExitPoint`,
  `ExitPoint_B`. **Все на уровне пола `y = 0`** (пол префаба — плоскость `y = 0`).
* `EntryPoint.LookVector` смотрит **внутрь** префаба, `ExitPoint` — **наружу**.
  Стыковка: `next.EntryPoint.CFrame = prev.ExitPoint.CFrame` (без дополнительных поворотов).
* Размеры проверены под R15:

  | Что | Размер | Кто проходит |
  |---|---|---|
  | Коридор | 6 (X) × 7 (Y) | R15 стоя, полный рост |
  | Лаз `*_LowCrawl` | 5 × 3.6 | только ползком (сервер форсит) |
  | Дверной проём | 7 × 7 | R15 стоя + камера |
  | Комната HQ | 26 × 9 × 20 | 4 игрока + стол |

* **Лаз без багов:** потолок лаза `CanCollide = false`, `CanQuery = true`, внутри лежит
  триггер `CrawlZone` (`CanTouch = true`, тег `CrawlZone`). Касание держит состояние «ползком»
  и на клиенте, и на сервере; встать в лазе нельзя (`Raycast` в потолок).
  Персонаж **не** использует `Sit`, `PlatformStand` и не крутит `HumanoidRootPart`:
  поза строится через `Motor6D.Transform`.
* Вода яруса 3: Part с атрибутом `IsWater = true`, `WaterDepth`, тег `WaterVolume`
  (`S3_Flooded`, `SecretAltarRoom`) плюс `Terrain:FillBlock(..., Enum.Material.Water)`.
  `RoundDirector` считает по схеме AABB-объёмы и тратит кислород.
* Ярусы: `Y = -25` (ярус 1), `-65` (ярус 2), `-105` (ярус 3). Переходы — процедурная
  комната с шахтой и `TrussPart` (глубина 40 стадов).

## 6. Контракты моделей

**Солдаты** (`ServerStorage/SoldierKits/Soldier_*`): внутри Model-и `Mount_Head` и
`Mount_UpperTorso` с атрибутом `MountTo`. Детали заданы **относительно центра** части тела,
у всех `CanCollide = false`, `CanTouch = false`, `Massless = true`, `HideInFirstPerson = true`.
`SoldierMorphSystem` ставит `part.CFrame = bodyPart.CFrame * part.CFrame` и приваривает
`WeldConstraint` к части тела. `Head` и `Neck` (и вообще скелет) **никогда не удаляются** —
клиент только скрывает лицо/аксессуары через `LocalTransparencyModifier = 1`.
Роли: `GameConfig.Roles` = 1 Commander, 2 Medic, 3 RTO, 4 Assault; слот выдаёт `LobbyManager`,
`CharacterService` применяет морф на каждый респавн и при смене роли в лагере.

**Враги** — R6-риги с корректными `Motor6D` (`RootJoint`, `Neck`, `Left/Right Shoulder`,
`Left/Right Hip`), тегом `Enemy`, атрибутами `IsEnemy`, `EnemyKind`, `SightRange`,
`HearingRadius`, `Damage`. Монстр дополнительно: тег `Monster`, атрибут `Monster = true`,
`ScaleTo(1.45)`, невидимая деталь `JumpscareCamAnchor` (приварена к голове).

**Ловушки** — 8 моделей, тег `Trap`, атрибут `TrapType` (`PunjiPit`, `BambooWhip`,
`SpikedPendulum`, `TripwireGrenade`, `CartridgeSpike`, `SpiderHole`, `BambooViper`,
`FalseCollapse`), внутри `Trigger` (`CanTouch`, невидимый) и якоря (`EscapeAnchor`,
`AmbushAnchor`, `WhipArm`, `PendulumHead`, `Grenade`, `Hatch`, `SnakeHead`).
Числовые параметры — `GameConfig.Traps`.

**Пикапы** — Model с тегом `Pickup`, атрибутом `PickupType` и `ProximityPrompt` на **первой
BasePart** (`ActionText = "Взять"`). Промпт внутри `Model` не работает — это проверяет аудит.
`RoundDirector` подключает `Triggered` и выдаёт: лом, карту (всем), интел, C4, записки,
патроны (`BE_GiveAmmo`), батарею (`BE_GiveBattery`), бинты (`BE_HealPlayer`), сердце.

## 7. Управление

| Клавиша | Действие |
|---|---|
| `C` / `LeftControl` | ползание (встать можно только если `Raycast` в потолок чист) |
| `F` | фонарик (серверная батарея ~165 сек, ниже 20% мерцает, на нуле гаснет) |
| `G` | колесо значков мела (стрелка / крест / череп / галочка; `1..4` — быстрый выбор) |
| `M` | старая карта (запрос схемы у сервера, только при наличии карты у отряда) |
| `ЛКМ` | выстрел из M1911 (если пистолет в руках), иначе переключение фонаря |
| `Esc` | закрыть любое меню (курсор возвращается в захват, никаких невидимых кнопок) |

## 8. Звук

`AudioConfig` — 60+ звуков, 7 звуковых групп с эффектами: эхо туннелей (`ReverbSoundEffect`),
глухой звук под водой (`EqualizerSoundEffect`), «жесть» выстрела (`DistortionSoundEffect`).
По умолчанию стоят **встроенные звуки клиента** `rbxasset://sounds/*` — они есть у каждого
игрока и не проходят модерацию; характер делается питчем и группой. Свои звуки: замени `Id`
на `rbxassetid://…`. Если звук не прогрузился за 5 секунд, `AudioManager` пишет
`warn("[AudioMissing]:", <имя>, <SoundId>)` и подставляет `AudioConfig.FallbackSoundId`.

## 9. Логика Части 2

### 9.1 `MapGenerator` (ModuleScript)

`MapGenerator.Generate(seed)` → таблица схемы (она же JSON в `RoundState/MapGraph`).

* три яруса по 12–16 / 18–24 / 12–16 сегментов, стыковка строго по коннекторам;
* проверка пересечений `Model:GetBoundingBox()` по XZ с запасом
  `GameConfig.Round.RoomOverlapPadding = 3` стада (запас по высоте не нужен: ярусы разнесены на 40);
* комнаты яруса 2 (`Room_HQ`, `Warehouse`, `Medbay`, `Torture`, `DeepSector`, `Barracks`,
  `Radio`, `Collapse`) пробуются на каждом шаге — до трёх разных имён за шаг, критичные первыми;
* ветки от `ExitPoint_B` (`BranchChance = 0.55`, 1–3 сегмента) и тупики с наградами;
* переходы между ярусами — процедурная комната 14×14 с шахтой 8×8 и `TrussPart`;
* засов на ломе (`CrowbarGate`) на переходе 1→2, гермодверь (`BulkheadGate`) на 2→3;
* 3 `SectorValve`, лом, интел, C4, точка подрыва, 3 записки, алтарь с `CursedHeart`,
  `Exit_True` и `Exit_False` в финальной развилке;
* ловушки `{6, 8, 5}` и враги `{2, 4, 3}` по ярусам — на случайных коридорах/комнатах;
* вода `Terrain:FillBlock` в `S3_Flooded` и алтаре;
* `MapGenerator.Validate()` — критический путь (лом, 3 вентиля, гермодверь, интел, C4, точка
  подрыва, сердце, оба выхода, 3 записки). Не прошло — новый сид, до
  `GameConfig.Round.SectorSeedAttempts = 15` попыток; после — аварийная сборка без проверки
  пересечений (полный состав карты сохраняется).

### 9.2 `LobbyManager` + `LobbyClient`

Комнаты до 4 бойцов (лагерь — до 30), видимость `public`/`friends`/`password`,
`IsFriendsWithAsync` в `pcall` с кэшем, код — ровно 4 цифры, антиспам действий 0.35 с.
Хозяин жмёт «ВЫСАДКА В ТУННЕЛИ» → `BE_StartRound`. При
`GameConfig.Session.UsePlaceTeleport = true` и заданном `TeleportPlaceId` — `ReserveServer` +
`TeleportToPrivateServer`; при любой ошибке (в том числе в Studio) карта строится на месте.
`LobbyClient` рисует список комнат, состав отряда (клик по слоту меняет роль), счётчик
концовок, скрывает `LobbyUI`/показывает HUD по атрибуту `Deployed`.

### 9.3 `RoundDirector`

Высадка к `Spawn_Surface_1..4`, атрибуты `Deployed/SafeZone/Sector/Oxygen`, подключение
промптов (вентили, гермодверь, засов, C4, оба выхода, крысиная нора), подбор предметов,
кислород (40 с полного баллона, `0.45/с` восстановление, урон при нуле), таймер C4
(`C4EscapeSeconds = 45` → взрыв, 60 с на выход), отслеживание яруса по Y, определение
«отряд погиб» и вызов концовок через `BE_RequestEnding`.

### 9.4 `TrapSystem`, `EnemyAI`, `JumpscareSystem` + `JumpscareClient`

* `TrapSystem`: 8 типов, урон/тайминги из `GameConfig.Traps`, `Touched` + геометрическая
  страховка раз в 0.2 с (быстрый шаг не проскакивает), пунджи — 4 нажатия «выбраться»,
  хлыст безопасен ползком, растяжка даёт 1.2 с фитиля и радиус 14, паучий люк может
  выбросить засаду-вьетконговца, обвал перекрывает проход на 12 с.
* `EnemyAI`: `PathfindingService` (AgentRadius 2.2 / AgentHeight 5.2), патруль, слух на
  `Workspace.Noise*`, зрение 110° с `Raycast`, стрельба или мачете, патроны убийце,
  Монстр раз в 2–4 минуты: идёт на ближайшего, на 9 стадах срывает камеру скримером
  `MonsterFace` с `JumpscareCamAnchor` и уходит.
* `JumpscareSystem` решает когда: страх = здоровье + кислород + кровотечение + глубина +
  C4 + `ScareBoost`, интервал от 55 с (спокойно) до 8 с (паника). Пять видов:
  `MonsterFace`, `TunnelFace`, `WallHand`, `BatSwarm`, `FallingBody`.
  `JumpscareClient` на 1–2 секунды ставит `CameraType.Scriptable`, ведёт камеру к источнику,
  рисует силуэт из `Frame`/`UICorner` (внешних картинок нет) и возвращает управление.

### 9.5 `EndingSystem` + `MapClient`

Пять концовок (`GameConfig.Endings`): `evac`, `buried`, `curse`, `rat`, `false`.
`RoundDirector` вызывает `BE_RequestEnding`, игрок сразу видит свой экран,
отряд ждёт остальных; когда все определились — раунд закрывается, новые концовки
сохраняются (`DataStoreService`, при выключенном API — только на сервер), доска в лагере
показывает `ОТКРЫТО КОНЦОВОК: X / 5`, через 9 секунд все возвращаются в лагерь.
`MapClient` рисует настоящую схему из `RoundState/MapGraph` (резерв — обход
`Workspace/Map_Generated`): три вкладки-яруса, комнаты с подписями (ШТАБ, СКЛАД, МЕДПУНКТ…),
метка `Exit_True`, точка «ты здесь» (обновляется, пока карта открыта), `OxygenFrame` с
процентами, синий оттенок и подводный звук по атрибуту `InWater`, экран концовки.

## 10. Проверка кода в репозитории

```bash
node cu-chi-tunnels/tools/build-place.mjs   # упаковать CuChi1968.rbxlx из .luau
node cu-chi-tunnels/tools/audit.mjs
# синтаксис Luau дополнительно проверяется, если рядом доступен пакет luau-web:
#   npm i --no-save luau-web
```

`tools/build-place.mjs` собирает `CuChi1968.rbxlx`: Workspace + Lighting + все модули
(`ReplicatedStorage/Modules`), 11 серверных скриптов (включая `Builder`), 5 клиентских
LocalScript в `StarterPlayer/StarterPlayerScripts`, папку-инструкцию в Workspace.
Мир генерируется `Builder`-ом при Play — упаковщик не исполняет Luau, но гарантирует,
что Explorer совпадает с README, а Builder идемпотентен.

Аудит проверяет: наличие всех 23 файлов и их описание в `README.md`; совпадение имён
`RemoteEvent`/`BindableFunction`/`BindableEvent` в `GameConfig`, `studio/Builder.luau` и в
каждом вызове `Net.Event/Net.Bindable/Net.BindableEvent`; что `ATTR.*`, `TAGS.*`,
`NotifyKinds.*` объявлены; что префабы из `MapGenerator.PREFABS` реально создаются Builder'ом;
наличие обязательных объектов (комнаты, ловушки, враги, HUD, кислород) и настроек
(`UsePlaceTeleport`, `C4EscapeSeconds`, `OxygenDrainSeconds` и т.д.); отсутствие заглушек
`TODO` / «добавьте код сами»; при установленном `luau-web` — синтаксис всех 20 `.luau`.

## 11. Как проверить игру

Одиночная проверка в Studio (`Play`, затем Command Bar):

```lua
local player = game.Players.LocalPlayer
player:SetAttribute("HasMap", true)        -- карта отряда (M)
player:SetAttribute("HasCrowbar", true)    -- засов на ярусе 1
player:SetAttribute("HasC4", true)         -- закладка C4 на точке подрыва
player:SetAttribute("HasIntel", true)      -- эвакуация через Exit_True
player:SetAttribute("Sector", 3)           -- кислород и вода
```

Проверка карты: `workspace.Map_Generated` должен содержать `Sector_1..3`, в каждом — префабы
с коннекторами, в ярусе 2 — 8 комнат, на финале — `Exit_True`/`Exit_False`.
Проверка концовок: `game.ReplicatedStorage.Remotes.BE_RequestEnding:Fire("curse", player, "тест")`
— экран концовки, доска в лагере увеличивает счётчик.

## 12. Ограничения и решения

* Никаких `Sit`/`PlatformStand`/доворотов `HumanoidRootPart` — только `Motor6D.Transform`
  и `CameraOffset`; поза ползания считается каждым клиентом по атрибуту `Crawling`.
* `Motor6D.Transform` не реплицируется — поэтому `FirstPersonController` анимирует
  **все** риги, а не только свой.
* У `Tool` каждая деталь `Anchored = false`, `CanCollide = false`, `Massless = true`,
  приварена `WeldConstraint` к `Handle`; стрельба идёт из `InputBegan`, а не из `Tool.Activated`,
  поэтому запертый курсор не мешает и пистолет не выпадает.
* `Model:GetBoundingBox()` возвращает `(CFrame, Vector3x)` — оба значения читаются всегда
  (иначе `ExitPoint` теряется и карта «схлопывается»).
* Меню (`OldMapOverlay`, `WallMarkWheel`, `EndingScreenUI`) при закрытии **выключены**
  (`Enabled = false`), а не прозрачны: невидимых кнопок поверх игры нет.
