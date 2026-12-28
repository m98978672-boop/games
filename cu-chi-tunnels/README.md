# CU CHI 1968 — кооперативный хоррор в туннелях Кути (Roblox Studio, Luau)

Полный исходник Roblox-проекта: **только Luau + официальный Roblox API**, без JS/HTML/Python,
без внешних ассетов, которые нужно загружать. Всё, что создаётся, лежит в `Workspace`,
`ReplicatedStorage`, `ServerStorage`, `ServerScriptService`, `StarterGui`, `StarterPlayer`.

Ретро-реалистика 2000-х: почти нулевой ambient, `ShadowMap`, плотный туман, грязно-болотный
`ColorCorrection`, плёночное зерно, виньетка, только луч фонарика и редкие лампы.

> **Статус:** готов **Часть 1** — каркас плейса, лобби 30 игроков, поверхность с люком,
> 3D-префабы всех трёх ярусов с коннекторами, 4 солдата, 3 вьетнамца, Монстр, 8 ловушек,
> фонарик, M1911, мел, карта, идеальное первое лицо и ползание.
> Часть 2 (по запросу «ДАЛЬШЕ»): `MapGenerator`, `LobbyManager`, `TrapSystem`, ИИ врагов,
> скримеры, 5 концовок, `MapOverlay`-рендер схемы, кислород и вода.

---

## 1. Куда что вставлять (файлы → Explorer)

| Файл в репозитории | Класс | Точный путь в Explorer |
|---|---|---|
| `src/ReplicatedStorage/Modules/GameConfig.luau` | ModuleScript | `ReplicatedStorage/Modules/GameConfig` |
| `src/ReplicatedStorage/Modules/AudioConfig.luau` | ModuleScript | `ReplicatedStorage/Modules/AudioConfig` |
| `src/ReplicatedStorage/Modules/AudioManager.luau` | ModuleScript | `ReplicatedStorage/Modules/AudioManager` |
| `src/ReplicatedStorage/Modules/Net.luau` | ModuleScript | `ReplicatedStorage/Modules/Net` |
| `src/ServerScriptService/EquipmentSystem.luau` | **Script** | `ServerScriptService/EquipmentSystem` |
| `src/StarterPlayer/StarterPlayerScripts/FirstPersonController.luau` | **LocalScript** | `StarterPlayer/StarterPlayerScripts/FirstPersonController` |
| `src/StarterPlayer/StarterPlayerScripts/EquipmentInput.luau` | **LocalScript** | `StarterPlayer/StarterPlayerScripts/EquipmentInput` |
| `studio/Builder.luau` | Command Bar | вставляется в Command Bar Studio, в Explorer не остаётся |

Имена **ModuleScript / Script / LocalScript** должны совпадать с таблицей: модули подключаются
через `require(Modules:WaitForChild("GameConfig"))`, скрипты — по именам в дереве.

## 2. Установка за 6 шагов

1. Создай новый Place (Baseplate), удали `Baseplate`.
2. `View → Command Bar`, вставь **весь** `studio/Builder.luau`, Enter.
   Если Command Bar не принимает длинный текст: вставь код в `ServerScriptService` **Script**,
   нажми Play, дождись `[Builder] 7/7 готово`, Stop, удали этот Script.
3. В `ReplicatedStorage` уже есть папка `Modules` — вставь туда 4 ModuleScript из таблицы выше
   (имя каждого = имя файла без `.luau`).
4. В `ServerScriptService` создай **Script** `EquipmentSystem` и вставь код.
5. В `StarterPlayer/StarterPlayerScripts` создай два **LocalScript**: `FirstPersonController`,
   `EquipmentInput`, вставь код.
6. Play. Проверь: камера Classic в лагере, свободный курсор, слева панель `LobbyUI`,
   доска концовок `0 / 5`, у люка лестница вниз, в руках M1911 (7 патронов).

Builder идемпотентен: повторный запуск пересоздаёт всё, кроме `ReplicatedStorage/Modules`
(там твои скрипты). Скрипты удаляются только тобой.

## 3. Карта Explorer

```
ReplicatedStorage
├── Modules
│   ├── GameConfig            (ModuleScript)
│   ├── AudioConfig           (ModuleScript)
│   ├── AudioManager          (ModuleScript)
│   └── Net                   (ModuleScript)
├── Remotes                    (Folder — создаёт Builder, чинит Net.EnsureAll)
│   ├── RE_SetCrawl  RE_Fire  RE_Flashlight  RE_Chalk  RE_MapRequest  RE_Interact
│   ├── RE_Pickup  RE_LobbyAction  RE_MapData  RE_Notify  RE_LobbyState
│   ├── RE_Jumpscare  RE_Objective  RE_Ending  RE_EnemyAlert  RE_ChalkPaint
│   └── BE_GiveAmmo  BE_GiveBattery  BE_HealPlayer  BE_SetDeployed   (BindableFunction)
├── Tools
│   └── Pistol                 (Tool: Handle + Slide + Grip + Trigger, Attachment "Muzzle")
└── RoundState
    ├── MapGraph               (StringValue — сюда MapGenerator пишет JSON схемы)
    └── Seed                   (NumberValue)

Workspace
├── Map_Lobby                  (Model: лагерь на 30 игроков, SpawnLocation, доска концовок)
├── Map_Surface                (Model: ночная поляна, люк, шахта -25, 4 точки спавна)
├── Map_Generated              (Folder — сюда MapGenerator кладёт собранную карту)
├── ChalkMarks                 (Folder — отметки мелом для всех игроков)
├── Effects                    (Folder — следы пуль, дым)
└── AudioSources               (Folder — временные 3D-источники AudioManager)

ServerStorage
├── MapModules                 (Folder — префабы с коннекторами, см. §5)
│   ├── S1_Straight  S1_Corner  S1_LowCrawl  S1_Branch  S1_DeadEnd
│   ├── S2_Straight  S2_LowCrawl  S2_Branch  S2_DeadEnd
│   ├── Room_HQ  Room_Warehouse  Room_Medbay  Room_Torture  Room_DeepSector
│   ├── Room_Barracks  Room_Radio  Room_Collapse
│   ├── S3_Straight  S3_Flooded  S3_LowCrawl  SecretAltarRoom  Exit_True  Exit_False
│   └── Map_Extraction
├── Interactables              (Folder: BulkheadGate, SectorValve, Blast_Anchor)
├── SoldierKits                (Folder: Soldier_Commander / Medic / RTO / Assault)
├── Enemies                    (Folder: NPC_Vietcong_Scout / Guard / Sapper, Monster_TunnelHorror)
├── Traps                      (Folder: 8 ловушек Trap_*)
└── Pickups                    (Folder: AmmoBox, BatteryPickup, Intel_Documents,
                                 OldPaperMap_Pickup, Explosives_C4, RustKey_Crowbar,
                                 RitualNote_1..3, CursedHeart)

StarterGui
├── HorrorHUD        (прицел-точка, виньетка, зерно, урон, патроны, батарея, мел, ярус)
├── LobbyUI          (комнаты, видимость, пароль, 4 слота отряда, «ВЫСАДКА»)
├── OldMapOverlay    (бумага, 3 вкладки ярусов, MapCanvas, MapStatus)
├── WallMarkWheel    (4 значка мела + закрытие)
└── EndingScreenUI   (чёрный экран концовки + возврат в лагерь)

ServerScriptService
└── EquipmentSystem  (Script, Часть 1)

StarterPlayer/StarterPlayerScripts
├── FirstPersonController  (LocalScript, Часть 1)
└── EquipmentInput         (LocalScript, Часть 1)
```

## 4. Remote-контракт (имена совпадают байт-в-байт)

Имена живут **только** в `GameConfig.Remotes`. Скрипты обращаются по ключам:
`Net.Event("Fire")`, `Net.Bindable("GiveAmmo")`. Если ключа нет — падение на этапе разработки,
а не молчаливая поломка у игрока. `Net.EnsureAll()` на сервере досоздаёт недостающие объекты.

| Ключ | Имя | Направление | Аргументы |
|---|---|---|---|
| `SetCrawl` | `RE_SetCrawl` | client → server | `(wantCrawl: boolean)` |
| `Fire` | `RE_Fire` | client → server | `(origin: Vector3, direction: Vector3)` |
| `Flashlight` | `RE_Flashlight` | client → server | `()` |
| `Chalk` | `RE_Chalk` | client → server | `(glyph: string, origin: Vector3, direction: Vector3)` |
| `MapRequest` | `RE_MapRequest` | client → server | `()` |
| `Interact` / `Pickup` / `LobbyAction` | `RE_Interact` / `RE_Pickup` / `RE_LobbyAction` | client → server | для Части 2 |
| `MapData` | `RE_MapData` | server → client | `(json: string)` |
| `Notify` | `RE_Notify` | server → client | `(kind: string, a: any, b: any)` |
| `ChalkPaint` | `RE_ChalkPaint` | server → all | `(glyph, position: Vector3, normal: Vector3)` |
| `Jumpscare` / `Objective` / `Ending` / `EnemyAlert` / `LobbyState` | одноимённые | server → client | для Части 2 |

`Notify` kinds: `Shake` (a=сила, b=сек), `Recoil`, `DryFire`, `Message` (a=текст, b=сек),
`Flash`, `Hurt`, `Sector`. Их обрабатывают `FirstPersonController` (тряска/отдача) и
`EquipmentInput` (подсказки/сухой щелчок).

**Сервер уже публикует шум для ИИ:** `workspace:GetAttribute("NoisePosition")`,
`"NoiseRadius"`, `"NoiseTime"` — обновляются на каждый выстрел и на каждую отметку мелом.
`EnemyAI` из Части 2 читает их и идёт на звук (это же приманивает Монстра).

## 5. Контракт префабов (важно для `MapGenerator`)

* Коннекторы — невидимые Part с тегом `Connector`, именами `EntryPoint`, `ExitPoint`,
  `ExitPoint_B`. **Все на уровне пола `y = 0`** (пол префаба — верх плоскости `y = 0`).
* `EntryPoint.LookVector` смотрит **внутрь** префаба.
  `ExitPoint.LookVector` смотрит **наружу**.
  Стыковка: `next.EntryPoint.CFrame = prev.ExitPoint.CFrame` (без дополнительных поворотов).
* Размеры проверены под R15:
  | Что | Размер | Кто проходит |
  |---|---|---|
  | Коридор | 6 (X) × 7 (Y) | R15 стоя, полный рост |
  | Лаз `*_LowCrawl` | 5 × 3.6 | только ползком (сервер форсит) |
  | Дверной проём | 7 × 7 | R15 стоя + камера |
  | Комната HQ | 26 × 9 × 20 | 4 игрока + стол |
* **Как работает лаз без багов:** потолок лаза `CanCollide = false`, `CanQuery = true`
  (иначе стоящий R15 физически не войдёт), а внутри лежит триггер `CrawlZone`
  (`CanTouch = true`, тег `CrawlZone`). Касание триггера держит состояние «ползком» и на
  клиенте (`FirstPersonController`), и на сервере (`EquipmentSystem`) — встать в лазе нельзя,
  `Raycast` в потолок это подтверждает. Персонаж **не** использует `Sit`, `PlatformStand`
  и не крутит `HumanoidRootPart`: поза строится через `Motor6D.Transform`.
* Вода яруса 3: Part с атрибутом `IsWater = true`, `WaterDepth`, тег `WaterVolume`
  (`S3_Flooded`, `SecretAltarRoom`). Твоя `Oxygen`-логика (Часть 2) читает их.

## 6. Контракты моделей

**Солдаты** (`ServerStorage/SoldierKits/Soldier_*`): внутри Model-и `Mount_Head` и
`Mount_UpperTorso` с атрибутом `MountTo`. Детали внутри заданы **относительно центра**
части тела, у всех `CanCollide = false`, `Massless = true`, `HideInFirstPerson = true`.
`SoldierMorphSystem`: для каждой детали — `part.CFrame = bodyPart.CFrame * part.CFrame`,
затем `WeldConstraint` к `bodyPart`. `Head` и `Neck` **никогда не удалять** — только скрывать
локально (`FirstPersonController` это уже делает, включая антенну рации).

**Враги** — R6-риги с корректными `Motor6D` (`RootJoint`, `Neck`, `Left/Right Shoulder`,
`Left/Right Hip`), тегом `Enemy`, атрибутами `IsEnemy`, `EnemyKind`, `SightRange`,
`HearingRadius`, `Damage`. Монстр дополнительно: тег `Monster`, атрибут `Monster = true`,
`ScaleTo(1.45)`, невидимая деталь `JumpscareCamAnchor` (приварена к голове).

**Ловушки** — 8 моделей, тег `Trap`, атрибут `TrapType` (`PunjiPit`, `BambooWhip`,
`SpikedPendulum`, `TripwireGrenade`, `CartridgeSpike`, `SpiderHole`, `BambooViper`,
`FalseCollapse`), внутри `Trigger` (`CanTouch`, невидимый) и якоря
(`EscapeAnchor`, `AmbushAnchor`, `WhipArm`, `PendulumHead`, `Grenade`, `Hatch`, `SnakeHead`).
Числовые параметры (урон, горение, радиус взрыва, шум) — `GameConfig.Traps`.

**Пикапы** — Model с тегом `Pickup`, атрибутом `PickupType` и `ProximityPrompt`
(`ActionText = "Взять"`). Часть 2 вешает `PromptTriggered` и вызывает
`Net.Bindable("GiveAmmo"):Invoke(player, 7)` / `GiveBattery` / `HealPlayer`.

## 7. Управление

| Клавиша | Действие |
|---|---|
`C` / `LeftControl` | ползание (встать можно только если `Raycast` в потолок чист) |
`F` | фонарик (серверная батарея ~165 сек, ниже 20% мерцает, на нуле гаснет) |
`G` | колесо значков мела (стрелка / крест / череп / галочка; `1..4` — быстрый выбор) |
`M` | старая карта (запрос схемы у сервера, только при наличии карты у отряда) |
`ЛКМ` | выстрел из M1911 (если пистолет в руках), иначе переключение фонаря |
`Esc` | закрыть любое меню (курсор возвращается в захват, никаких невидимых кнопок) |

## 8. Звук

`AudioConfig` — 40+ звуков, 7 звуковых групп с эффектами: эхо туннелей (`ReverbSoundEffect`),
глухой звук под водой (`EqualizerSoundEffect` на сознании `Master`), «жесть» выстрела
(`DistortionSoundEffect`). По умолчанию стоят **встроенные звуки клиента** `rbxasset://sounds/*` —
они есть у каждого игрока и не проходят модерацию; характер делается питчем и группой.
Свои звуки: замени `Id` на `rbxassetid://…`. Если звук не прогрузился за 5 секунд,
`AudioManager` пишет `warn("[AudioMissing]:", <имя>, <SoundId>)` и подставляет
гарантированный `AudioConfig.FallbackSoundId` — как требует ТЗ.

## 9. Что проверено и как тестировать

`FirstPersonController`:
- в лагере `Classic`, курсор свободный; после `player:SetAttribute("Deployed", true)` —
  `LockFirstPerson`, зум 0.5/0.5, прицел 6×6, курсор заперт;
- все меню (`OldMapOverlay`, `WallMarkWheel`, `EndingScreenUI`) при `Enabled = true`
  освобождают курсор, при закрытии — снова захват, прицел гаснет;
- `Head`, лицо, все `Accessory` и детали с `HideInFirstPerson` скрыты
  (`LocalTransparencyModifier = 1`), торс/руки/ноги принудительно видимы (`0`);
- ползание: камера `Y ≈ -1.9`, скорость 4.5, `Motor6D.Transform` перебирает руки/ноги,
  встать внутри лаза нельзя (и клиент, и сервер делают `Raycast`);
- поза ползания считается **каждым клиентом для всех персонажей** по атрибуту `Crawling`
  (`Motor6D.Transform` не реплицируется), поэтому напарник ползёт по-настоящему, а не «столбом»;
- сервер держит ползание геометрической проверкой границ `CrawlZone`, а не только `Touched`
  (у персонажа, которым владеет клиент, серверный `Touched` может не сработать на скорости).

Как быстро проверить без Части 2 (в Play, один игрок):

```lua
-- Command Bar, пока игра запущена:
game.Players.LocalPlayer:SetAttribute("Deployed", true)   -- включает первое лицо/туннельный режим
game.Players.LocalPlayer:SetAttribute("HasMap", true)     -- разрешает запрос карты (M)
workspace.Map_Generated:FindFirstChild("Test")            -- пусто: карту соберёт MapGenerator из Части 2
```

Проверка туннеля руками: склонируй `ServerStorage/MapModules/S1_LowCrawl` в
`workspace.Map_Generated`, встань у входа — сервер включит ползание, встать внутри не даст.
Стрельба: `EquipmentSystem` уже raycast-ит, наносит урон моделям с тегом `Enemy`,
оставляет след пули, шумит на 140 стадов (`workspace.NoiseRadius`).

## 10. Проверка кода в репозитории

```bash
node cu-chi-tunnels/tools/audit.mjs
# синтаксис Luau дополнительно проверяется, если рядом доступен пакет luau-web:
#   npm i --no-save luau-web
```

Скрипт проверяет: отсутствие заглушек `TODO/-- добавьте`, совпадение всех имён `RemoteEvent` /
`BindableFunction` в `GameConfig` и в `studio/Builder.luau`, наличие файлов по путям из README,
согласованность атрибутов/тегов/`Notify`-типов между сервером и клиентом, наличие всех
обязательных моделей и локаций в Builder, а при установленном `luau-web` — синтаксис Luau.

## 11. Часть 2 (следующее сообщение «ДАЛЬШЕ»)

`MapGenerator` (3 яруса, Retry-Seed до 15 попыток, `ValidateCriticalPath`), `LobbyManager`
(публичные комнаты / друзья через `IsFriendsWithAsync` / пароль, `TeleportService:ReserveServer`
при `GameConfig.Session.UsePlaceTeleport = true`), `TrapSystem` (8 ловушек), ИИ вьетнамцев
(`PathfindingService`) и Монстра, 5 скримеров, `EndingsSystem` + доска `0/5`, рендер схемы
в `OldMapOverlay`, кислород/вода, `SoldierMorphSystem`.
