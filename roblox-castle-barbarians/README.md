# Castle & Barbarians — Roblox Studio прототип

Полный Luau-генератор карты, блочных R6-шаблонов и семи настоящих `Tool`.
Исходные скрипты находятся в `scripts/`, без пропусков и псевдокода:

- [`scripts/CastleBarbariansGenerator.lua`](scripts/CastleBarbariansGenerator.lua) — карта, точки, персонажи и инструменты;
- [`scripts/CastleBarbariansDiagnostics.lua`](scripts/CastleBarbariansDiagnostics.lua) — проверка важных объектов в Output;
- [`scripts/CastleBarbariansToolTester.lua`](scripts/CastleBarbariansToolTester.lua) — тестовая выдача всех инструментов; в готовом place отключён, чтобы не мешать классовой системе;
- [`scripts/CastleBarbariansPlayBootstrap.lua`](scripts/CastleBarbariansPlayBootstrap.lua) — перегенерация, диагностика и запуск классовой системы при server Play;

## Готовый place-файл

[`CastleBarbarians.rbxlx`](CastleBarbarians.rbxlx) — реальный XML place, а не только Lua-код. В нём уже сохранены `Workspace.CastleBarbariansMap` (**180 × 180 studs** после пропорциональной нормализации), пять R6-шаблонов и семь Tools в `ServerStorage.CastleBarbariansAssets`, стандартный starter character и все скрипты. Внешние модели, меши и image-текстуры не требуются. Звуки используют реальные Roblox audio asset ID, вынесенные в `Config.Audio`; их права и воспроизведение нужно проверить в Studio. Подробности: [`TEXTURES_AND_AUDIO.md`](TEXTURES_AND_AUDIO.md).

У R6-шаблонов и `StarterCharacter` есть простое процедурное лицо: два глаза и рот, приваренные к `Head`. `CastleBarbariansPlayBootstrap` добавляет моргание и лёгкое движение рта. Это не dynamic-head мимика: настоящие мимические анимации требуют отдельного dynamic head. Для использования пользовательского `StarterCharacter` у `StarterPlayer.LoadCharacterAppearance` стоит `false`.

Откройте файл в Roblox Studio через **File → Open from File**. При нажатии **Play** встроенный `CastleBarbariansPlayBootstrap` запускает генератор, диагностику и систему классов. В готовом place старый `CastleBarbariansToolTester` отключён; для отдельной проверки его можно включить вручную.

> **Статус проверки:** XML, referents, ссылки, attributes, типы свойств и вложенность проверяются локальным exporter/validator; встроенные источники проходят Luau syntax check, а mock-тесты проверяют генерацию, структуру, ownership, выдачу Tools и серверную логику. Настоящий Studio/two-client Playtest для этой сборки ещё не выполнен: physics, replication, респавн, grips, audio воспроизведение и анимация лица требуют проверки в Studio.

## Нормализованный масштаб

Исходная авторская раскладка имела размер **900 × 900 studs**. По запросу масштаб полностью пропорционально уменьшен в **5 раз**: итоговая карта — **180 × 180 studs**, а стандартный R6-персонаж остался нормального размера (примерно 5 studs в высоту). Поперёк карты примерно 36 высот персонажа; стены имеют высоту 9,6 studs, а поля — 28 × 18 studs.

Масштаб применяется только к окружению `Workspace.CastleBarbariansMap`: позиций, размеров частей, точек и радиусов света. R6-шаблоны, Tools и стандартный объём `PlayerSpawn` не уменьшаются. В attributes корня карта хранит `MapScale = 0.2` и исходные `AuthoringMapWidth` / `AuthoringMapDepth` для повторной генерации.

Прямого доступа к Roblox Studio и его Toolbox из этого рабочего места нет. Поэтому обязательные объекты создаются стандартными классами Roblox (`Part`, `Model`, `Tool`, `Motor6D`, `WeldConstraint`) и не зависят от Toolbox. Внешние модели, меши и image-текстуры не используются; вымышленные ID не добавлены. Детализация карты и R6/Tools выполняется встроенными `Material` и существующей блочной геометрией. Звуковые ID реальны, но требуют проверки права доступа/воспроизведение в Studio. Если в Studio есть подходящий блочный объект из Toolbox, его можно добавить вручную как украшение, но для прототипа он не нужен.

## 1. План карты сверху

Итоговый размер карты: **180 × 180 studs**. В плане ниже используются исходные authoring-координаты **Z-up** размером 900 × 900: X/Y — плоскость земли, Z — высота. Перед сохранением генератор преобразует позицию `(x, y, z) → (x, z, -y)`, размеры `(sx, sy, sz) → (sx, sz, sy)` и затем умножает всё окружение на `0.2`. Например, `Ground` имеет Studio-размер `(180, 0.8, 180)` и центр `(0, -0.4, 0)`; его плоскость — X/Z. Координаты в ASCII-схеме относятся к authoring-осям, а не напрямую к Studio world Z.

```text
                         СЕВЕР / Y+
             горы, горы, горы, горы, горы

 ЗАМОК                         ЛЕС                         ЛАГЕРЬ ВАРВАРОВ
 X -420…-40                    X -40…190                   X 190…410
 Y -190…190                    Y -240…240                  Y -110…110

 • стены 380 × 380             • основная дорога Y=0       • 3 палатки
 • внутренний двор 348 × 348   • боковые тропы Y=±120      • костёр
 • поля 2 × (140 × 90)         • деревья, кусты, камни     • трон короля
 • амбар                       • точки патрулей            • спавны варваров
 • оружейная                   • точки сбора               • точка атаки
 • темница с 2 камерами

             ГОРЫ И НЕВИДИМЫЕ ГРАНИЦЫ ПО ВСЕМ ЧЕТЫРЁМ КРАЯМ
                         ЮГ / Y-

Направление главного маршрута: ЗАМОК → ЛЕС → ЛАГЕРЬ.
Внешние стены замка: 380 × 380. Внутреннее свободное пространство: 348 × 348.
Каждое поле в authoring-раскладке: 140 × 90; после нормализации — 28 × 18 studs. Вместе они образуют два больших участка с проходами.
Высота кирпичных стен: 48. Ширина главного проёма ворот: 48.
```

## 2. Структура в Explorer

```text
Workspace
└── CastleBarbariansMap
    ├── Ground
    ├── Boundaries
    ├── Mountains
    ├── Castle
    │   ├── Walls
    │   ├── Gate
    │   │   ├── MainGate
    │   │   ├── MainGateArch
    │   │   ├── MainGateLeftDoor
    │   │   └── MainGateRightDoor
    │   ├── Paths
    │   ├── Fields
    │   │   ├── Field1 / Field1_Soil
    │   │   └── Field2 / Field2_Soil
    │   ├── Barn
    │   │   ├── Building
    │   │   └── Furniture / HarvestCounter, HarvestDropoffPad
    │   ├── Armory
    │   │   ├── Building
    │   │   └── Furniture
    │   │       ├── KingThrone
    │   │       ├── DecreeBoard
    │   │       ├── GuardBench1, GuardBench2
    │   │       └── WeaponRackLeft, WeaponRackRight
    │   ├── Dungeon
    │   │   ├── Building
    │   │   └── Cells
    │   │       ├── Cell1 / Bars
    │   │       ├── Cell1 / Cell1Door
    │   │       ├── Cell2 / Bars
    │   │       └── Cell2 / Cell2Door
    │   └── Decorations
    ├── Forest
    │   ├── Paths / MainRoad, SidePathNorth, SidePathSouth
    │   ├── Trees, Bushes, Rocks, Logs
    ├── Camp
    │   ├── CampGround
    │   ├── Tents / Tent1, Tent2, Tent3
    │   ├── Campfire
    │   ├── BarbarianKingThroneArea / BarbarianKingThrone
    │   └── Decorations
    └── Points
        ├── Spawns
        ├── Work
        ├── Castle
        ├── Dungeon
        ├── Forest
        ├── Camp
        └── Path

ServerStorage
└── CastleBarbariansAssets
    ├── Characters
    │   ├── Worker
    │   ├── Guard
    │   ├── King
    │   ├── Barbarian
    │   └── BarbarianKing
    └── Tools
        ├── Sword, Spear, BattleAxe, Club, Dagger, Hoe, Sickle
```

Точки — невидимые `BasePart` с атрибутом `PointType` (обычные `Part`, а `PlayerSpawn` — `SpawnLocation`). Их можно найти в Explorer по полному пути ниже. У точек появления классов атрибут `ClassName` содержит имя класса.

## 3. Запуск генерации и сохранение

В готовом `CastleBarbarians.rbxlx` эти скрипты уже встроены в `ServerScriptService`; ниже описан ручной вариант для другого place.

1. Откройте место в Roblox Studio.
2. В `ServerScriptService` вставьте **ModuleScript** и назовите его точно `CastleBarbariansGenerator`.
3. Скопируйте весь [`scripts/CastleBarbariansGenerator.lua`](scripts/CastleBarbariansGenerator.lua) в его редактор. Это ModuleScript, а не Script.
4. Откройте `View → Command Bar` и выполните одну строку:

   ```luau
   require(game:GetService("ServerScriptService").CastleBarbariansGenerator)()
   ```

   Команда выполняет генератор в режиме редактора Studio; Play для создания карты не нужен.
5. Дождитесь в Output сообщения `[CastleBarbarians] Generated ...`.
6. Сохраните место: `File → Save` или `File → Save to File As`. Созданные объекты находятся в `Workspace` и `ServerStorage`, поэтому они сохраняются вместе с местом. Не публикуйте место, пока не пройдёте Playtest.

### Повторный запуск

Повторите ту же команду Command Bar. Генератор удаляет и создаёт заново только корни с атрибутом `CastleBarbariansOwned = true`:

- `Workspace.CastleBarbariansMap`;
- `ServerStorage.CastleBarbariansAssets`.

Посторонние объекты проекта не трогаются. Если объект с таким же именем существует, но не принадлежит генератору, или внутри owned-папки появился ваш незамеченный объект, генератор останавливается с ошибкой вместо удаления. Это защита пользовательского содержимого.

## 4. Диагностика

1. В `ServerScriptService` вставьте ModuleScript с именем `CastleBarbariansDiagnostics`.
2. Вставьте весь [`scripts/CastleBarbariansDiagnostics.lua`](scripts/CastleBarbariansDiagnostics.lua).
3. В Command Bar выполните:

   ```luau
   require(game:GetService("ServerScriptService").CastleBarbariansDiagnostics)()
   ```

В Output будут `MISSING` для отсутствующих или некорректных объектов и итог `DIAGNOSTICS OK`, если структурные проверки прошли. Скрипт проверяет размер полей и ground, Y-up-положение `PlayerSpawn`, стандартные части и точные `C0/C1` суставов R6, grip-attachments, а у каждого Tool — один непосредственный `Handle`, `Anchored = false` и связность всех видимых частей с Handle через weld-граф. Это статические проверки, а не тест физики, replication или анимации.

## 5. Тестовая выдача всех семи инструментов

В готовом place тестер уже встроен, но отключён, чтобы не выдавать все Tools одновременно с классовой системой. Ниже — ручной вариант для другого place или отдельной проверки.

1. В `ServerScriptService` вставьте **Script** (не ModuleScript) с именем `CastleBarbariansToolTester`.
2. Вставьте весь [`scripts/CastleBarbariansToolTester.lua`](scripts/CastleBarbariansToolTester.lua).
3. Оставьте флажок `Enabled` включённым и нажмите **Play**. Тестер по умолчанию автоматически выдаёт все инструменты при присоединении.
4. Если вы уже находитесь в игре, можно также написать в игровом чате:

   ```text
   /givealltools
   ```

Инструменты клонируются из `ServerStorage` в ваш `Backpack`. Откройте рюкзак и выберите инструмент иконкой или клавишей. Повторная команда не создаёт дубликаты с тем же именем. Для проверки именно R6 используйте стандартный R6 в `StarterPlayer → StarterCharacter` или клонируйте туда шаблон `Worker`.

Чтобы отключить тестер, снимите флажок `Enabled` у `CastleBarbariansToolTester`. Уже выданные инструменты останутся в рюкзаке; их можно удалить вручную. Для выдачи только по команде установите `AUTO_GIVE_ON_JOIN = false` в тестовом Script.

У каждого шаблона есть непосредственный дочерний `Part` с именем `Handle`, `RequiresHandle = true`, невидимый handle и видимые блоки, приваренные к нему. Модели направлены по локальному `+Y`, а `Tool.Grip` оставлен стандартным единичным CFrame (identity). У классического R6 `LeftGripAttachment` и `RightGripAttachment` также имеют identity-ориентацию; поворот `-90°` по X относится к R15 и в R6-шаблон не копируется. Повторная команда `/givealltools` учитывает инструменты и в Backpack, и в экипированном Character, поэтому не создаёт дубликат. Визуальный угол конкретного Tools всё равно проверьте в Playtest; при нестандартном базовом R6 его можно подправить в Properties выбранного Tool → `Grip`.

## 6. R6-шаблоны: код и ручной резервный способ

Генератор создаёт пять блочных R6-моделей с стандартными именами частей и суставов: `HumanoidRootPart`, `Torso`, `Head`, `Left Arm`, `Right Arm`, `Left Leg`, `Right Leg`, `RootJoint`, `Neck`, `Left/Right Shoulder`, `Left/Right Hip`. `HumanoidRootPart` имеет размер `(2, 2, 1)`, конечности имеют `CanCollide = false`, а суставы — классические R6 `C0/C1` и `MaxVelocity = 0.1`. Одежда и головные уборы сделаны из цветных блоков, без ID одежды. Стандартные collar/waist/grip-attachments также присутствуют.

Шаблоны содержат rig, но **не содержат анимаций**: для player character нужно сохранить или добавить стандартный `Animate`/`Animator` и анимации. Перед публикацией клонируйте один шаблон в тестового NPC и проверьте, что Humanoid видит R6, а инструмент прикрепляется к `Right Arm`. Модель имеет pivot в центре torso; ступни находятся на 3 studs ниже неё. NPC-маркеры `WorkerSpawn`, `GuardSpawn` и остальные классовые спавны находятся на высоте torso (`Y = 3` в world), поэтому для них можно использовать:

```luau
local spawnPoint = workspace.CastleBarbariansMap.Points.Spawns.WorkerSpawn
npc:PivotTo(spawnPoint.CFrame)
```

`PlayerSpawn` — отдельный `SpawnLocation` для игрока с центром `Y = 0.5`; его не нужно использовать как pivot NPC.

Если в вашем Studio программно созданный rig ведёт себя нестабильно, надёжный ручной вариант — дублировать стандартный R6:

1. Найдите `StarterPlayer → StarterCharacter` (стандартный R6). Если его нет, сначала создайте стандартный R6 через официальный шаблон в Toolbox или используйте сгенерированную модель.
2. Сделайте пять копий и назовите их `Worker`, `Guard`, `King`, `Barbarian`, `BarbarianKing`.
3. Перенесите копии в `ServerStorage → CastleBarbariansAssets → Characters`.
4. Сохраните стандартные имена частей и суставов. Перекрасьте Torso/arms/legs; добавьте блоковый шлем Guard, корону King, грубую одежду Barbarian и головной убор BarbarianKing.
5. Не вставляйте выдуманные ID одежды или аксессуаров. Блочные аксессуары можно приварить к соответствующей части.

## 7. Ручная проверка в Roblox Studio

Сначала проверьте статическую структуру:

- [ ] Большие поля находятся внутри стен замка, каждый имеет размер не меньше 140 × 90.
- [ ] Рядом с полями находятся амбар и заметная `HarvestDropoff`.
- [ ] В оружейной есть трон короля, доска указов, места стражи, стойки и стол.
- [ ] В темнице есть две отдельные камеры, решётки, двери, коридор и все точки заключения.
- [ ] Лес находится между замком и лагерем.
- [ ] По главной тропе можно пройти от лагеря к воротам замка; деревья и камни не стоят на дороге.
- [ ] У варваров и их короля есть отдельные спавны в лагере, не на костре и не внутри объектов.
- [ ] Горы и невидимые границы закрывают края карты.
- [ ] Существуют все пять атакующих и два рабочих Tool.
- [ ] Подготовлены модели и точки появления всех пяти классов.
- [ ] Диагностика выводит `DIAGNOSTICS OK`.

Затем выполните Playtest и сохраните место только после него:

- [ ] Игрок появляется на земле, не падает сквозь `Ground` и может пройти от замка через лес к лагерю.
- [ ] Клонированные R6-шаблоны не разваливаются, суставы сохраняют начальную позу, а humanoid распознаёт R6.
- [ ] Стандартные R6-анимации (если добавлены) двигают руки и ноги без перекоса модели.
- [ ] Каждый из семи Tools можно выбрать, экипировать и снять; видимые части остаются приваренными к `Handle`.
- [ ] Sword, Spear, BattleAxe, Club, Dagger, Hoe и Sickle видны в руке и не проходят через тело; при необходимости отдельно отрегулируйте `Tool.Grip`.
- [ ] Повторный `/givealltools` не создаёт дубликаты ни в Backpack, ни при экипированном Tool.
- [ ] Изменения видно другим клиентам: replication и ссылки weld/Motor6D после `Clone` работают в Studio.

На этом этапе урон, добыча ресурсов, арест, экономика, указы и ИИ намеренно не добавлены.

## 8. Точные пути важных объектов

Все пути ниже начинаются с `Workspace.CastleBarbariansMap`, если не указано иное.

### Карта и замок

```text
Workspace.CastleBarbariansMap
Workspace.CastleBarbariansMap/Ground
Workspace.CastleBarbariansMap/Boundaries
Workspace.CastleBarbariansMap/Mountains
Workspace.CastleBarbariansMap/Castle/Walls
Workspace.CastleBarbariansMap/Castle/Gate/MainGate
Workspace.CastleBarbariansMap/Castle/Gate/MainGateArch
Workspace.CastleBarbariansMap/Castle/Gate/MainGateLeftDoor
Workspace.CastleBarbariansMap/Castle/Gate/MainGateRightDoor
Workspace.CastleBarbariansMap/Castle/Fields/Field1
Workspace.CastleBarbariansMap/Castle/Fields/Field1/Field1_Soil
Workspace.CastleBarbariansMap/Castle/Fields/Field2
Workspace.CastleBarbariansMap/Castle/Fields/Field2/Field2_Soil
Workspace.CastleBarbariansMap/Castle/Barn/Furniture/HarvestCounter
Workspace.CastleBarbariansMap/Castle/Barn/Furniture/HarvestDropoffPad
Workspace.CastleBarbariansMap/Castle/Armory/Furniture/KingThrone
Workspace.CastleBarbariansMap/Castle/Armory/Furniture/DecreeBoard
Workspace.CastleBarbariansMap/Castle/Dungeon/Cells/Cell1/Bars
Workspace.CastleBarbariansMap/Castle/Dungeon/Cells/Cell1/Cell1Door
Workspace.CastleBarbariansMap/Castle/Dungeon/Cells/Cell2/Bars
Workspace.CastleBarbariansMap/Castle/Dungeon/Cells/Cell2/Cell2Door
```

### Точки появления и работы

```text
Workspace.CastleBarbariansMap/Points/Spawns/WorkerSpawn
Workspace.CastleBarbariansMap/Points/Spawns/GuardSpawn
Workspace.CastleBarbariansMap/Points/Spawns/KingSpawn
Workspace.CastleBarbariansMap/Points/Spawns/BarbarianSpawn
Workspace.CastleBarbariansMap/Points/Spawns/BarbarianKingSpawn
Workspace.CastleBarbariansMap/Points/Work/FieldWork1
Workspace.CastleBarbariansMap/Points/Work/FieldWork2
Workspace.CastleBarbariansMap/Points/Work/FieldWork3
Workspace.CastleBarbariansMap/Points/Work/FieldWork4
Workspace.CastleBarbariansMap/Points/Work/HarvestDropoff
Workspace.CastleBarbariansMap/Points/Castle/DungeonEntrance
Workspace.CastleBarbariansMap/Points/Castle/KingThronePlace
Workspace.CastleBarbariansMap/Points/Castle/DecreeBoardPlace
```

### Темница

```text
Workspace.CastleBarbariansMap/Points/Dungeon/Cell1Front
Workspace.CastleBarbariansMap/Points/Dungeon/Cell1Inside
Workspace.CastleBarbariansMap/Points/Dungeon/Cell2Front
Workspace.CastleBarbariansMap/Points/Dungeon/Cell2Inside
Workspace.CastleBarbariansMap/Points/Dungeon/GuardSpot
```

### Лес, лагерь и путь

```text
Workspace.CastleBarbariansMap/Forest/Paths/MainRoad
Workspace.CastleBarbariansMap/Forest/Paths/SidePathNorth
Workspace.CastleBarbariansMap/Forest/Paths/SidePathSouth
Workspace.CastleBarbariansMap/Forest/Trees
Workspace.CastleBarbariansMap/Camp/Tents
Workspace.CastleBarbariansMap/Camp/Campfire
Workspace.CastleBarbariansMap/Camp/BarbarianKingThroneArea/BarbarianKingThrone
Workspace.CastleBarbariansMap/Points/Forest/Patrol1
Workspace.CastleBarbariansMap/Points/Forest/Patrol2
Workspace.CastleBarbariansMap/Points/Forest/Patrol3
Workspace.CastleBarbariansMap/Points/Forest/Patrol4
Workspace.CastleBarbariansMap/Points/Forest/BarbarianGather1
Workspace.CastleBarbariansMap/Points/Forest/BarbarianGather2
Workspace.CastleBarbariansMap/Points/Camp/BarbarianGather1
Workspace.CastleBarbariansMap/Points/Camp/BarbarianGather2
Workspace.CastleBarbariansMap/Points/Camp/BarbarianGather3
Workspace.CastleBarbariansMap/Points/Camp/BarbarianRally
Workspace.CastleBarbariansMap/Points/Camp/BarbarianKingPlace
Workspace.CastleBarbariansMap/Points/Path/CampToCastle1
Workspace.CastleBarbariansMap/Points/Path/CampToCastle2
Workspace.CastleBarbariansMap/Points/Path/CampToCastle3
Workspace.CastleBarbariansMap/Points/Path/CampToCastle4
Workspace.CastleBarbariansMap/Points/Path/CampToCastle5
```

### Модели и инструменты

```text
ServerStorage.CastleBarbariansAssets/Characters/Worker
ServerStorage.CastleBarbariansAssets/Characters/Guard
ServerStorage.CastleBarbariansAssets/Characters/King
ServerStorage.CastleBarbariansAssets/Characters/Barbarian
ServerStorage.CastleBarbariansAssets/Characters/BarbarianKing
ServerStorage.CastleBarbariansAssets/Tools/Sword
ServerStorage.CastleBarbariansAssets/Tools/Spear
ServerStorage.CastleBarbariansAssets/Tools/BattleAxe
ServerStorage.CastleBarbariansAssets/Tools/Club
ServerStorage.CastleBarbariansAssets/Tools/Dagger
ServerStorage.CastleBarbariansAssets/Tools/Hoe
ServerStorage.CastleBarbariansAssets/Tools/Sickle
```

У каждого Tool полный путь к handle: добавьте `/Handle` к пути инструмента.

## Часть 1 — классы, стороны и конфигурация

В place добавлены следующие объекты (карта не перестраивается заново):

```text
ReplicatedStorage.CastleGame/Config                         ModuleScript, общие настройки
ReplicatedStorage.CastleGame/Remotes/SelectClass            RemoteFunction
ReplicatedStorage.CastleGame/Remotes/GetState               RemoteFunction
ReplicatedStorage.CastleGame/Remotes/ClassChanged           RemoteEvent
ReplicatedStorage.CastleGame/Remotes/Notice                 RemoteEvent
ServerScriptService.CastleGame/CastleGameServer             серверный ModuleScript
StarterPlayer.StarterPlayerScripts/CastleGameClient          LocalScript с выбором класса
Workspace.CastleGameRuntime                                 создаётся сервером при Play
Teams.CastleKingdom / Teams.BarbarianCamp                   создаётся сервером при Play
```

Исходные файлы находятся в `scripts/CastleGameConfig.lua`,
`scripts/CastleGameServer.lua` и `scripts/CastleGameClient.lua`.
`CastleBarbariansPlayBootstrap` запускает `CastleGameServer` после генератора карты.
Старый `CastleBarbariansToolTester` оставлен для справки, но его `Enabled` выключен:
он больше не должен выдавать все семь Tools вместе с классовой системой.

Стартовый баланс:

| Класс | Сторона | Здоровье | Скорость | Tools |
|---|---|---:|---:|---|
| Worker | Королевство | 75 | 16 | Hoe, Sickle |
| Guard | Королевство | 150 | 14 | Sword, Spear |
| King | Королевство | 200 | 15 | BattleAxe, Dagger |
| Barbarian | Варвары | 100 | 18 | Club, Dagger |
| BarbarianKing | Варвары | 225 | 16 | BattleAxe, Club |

Сервер проверяет название класса, доступность короля и кулдаун смены класса.
При смерти используется `Player.RespawnLocation`; при смене класса старое снаряжение
из семи известных Tools удаляется и выдаётся заново. Runtime SpawnLocation создаются
на основе существующих маркеров `Points/Spawns/*`, поэтому новые точки на карте не нужны.

### Проверка Part 1 в Studio

1. Откройте готовый place и нажмите **Play** минимум с двумя клиентами.
2. Проверьте Output: ошибок запуска `CastleGameServer` и `MISSING` для обязательных
   объектов быть не должно.
3. Выберите Worker, Guard, King, Barbarian и BarbarianKing по очереди. Проверяются
   сторона, здоровье, скорость и Tools; старый классовый Tool удаляется.
4. Попытайтесь выбрать второго King или BarbarianKing другим игроком: сервер должен
   отклонить выбор. После смены класса роли освобождаются.
5. Проверьте повторное появление после смерти и смену класса после двухсекундного
   кулдауна. Сторону и класс должен определять только сервер.

## Часть 2 — экономика, указы и темница

Добавлены серверные RemoteFunction:

```text
ReplicatedStorage.CastleGame/Remotes/Work
ReplicatedStorage.CastleGame/Remotes/Deposit
ReplicatedStorage.CastleGame/Remotes/IssueDecree
ReplicatedStorage.CastleGame/Remotes/Arrest
ReplicatedStorage.CastleGame/Remotes/Release
```

Gameplay-действия используют только существующие объекты карты; новые gameplay-пути не введены. Звуковые asset ID находятся отдельно в `Config.Audio` и описаны в [`TEXTURES_AND_AUDIO.md`](TEXTURES_AND_AUDIO.md):

```text
Workspace.CastleBarbariansMap/Points/Work/FieldWork1 … FieldWork4
Workspace.CastleBarbariansMap/Points/Work/HarvestDropoff
Workspace.CastleBarbariansMap/Points/Castle/DecreeBoardPlace
Workspace.CastleBarbariansMap/Points/Camp/BarbarianKingPlace
Workspace.CastleBarbariansMap/Points/Dungeon/Cell1Front
Workspace.CastleBarbariansMap/Points/Dungeon/Cell1Inside
Workspace.CastleBarbariansMap/Points/Dungeon/Cell2Front
Workspace.CastleBarbariansMap/Points/Dungeon/Cell2Inside
Workspace.CastleBarbariansMap/Castle/Dungeon/Cells/Cell1/Cell1Door
Workspace.CastleBarbariansMap/Castle/Dungeon/Cells/Cell2/Cell2Door
```

Отдельного release-point в карте нет. Освобождение использует уже существующие
`Cell1Front` и `Cell2Front`; это не выдуманный новый объект.

- `Work` разрешен только Worker у field work point. Сервер выдаёт ограниченное
  количество урожая и ставит поле на growth-таймер.
- `Deposit` разрешен только Worker у `HarvestDropoff`; клиент не передаёт ни
  количество урожая, ни результат.
- `IssueDecree` разрешен только King у `DecreeBoardPlace` и BarbarianKing у
  `BarbarianKingPlace`. King может выдать `Defense`, `Harvest`, `Release`;
  BarbarianKing — `Rally`, `Gather`.
- `Arrest` разрешен только Guard у cell front. Сервер сам выбирает nearest
  подходящего противника около камеры, телепортирует его в `CellInside`,
  блокирует движение и закрывает дверь.
- `Release` разрешен Guard у камеры; сервер сам выбирает заключённого. Срок
  заключения и royal `Release` также обрабатываются сервером.

Числовые значения economy/decrees/dungeon находятся в
`scripts/CastleGameConfig.lua`. Это явно помеченные prototype defaults, потому что
в присланном тексте точные числа не были указаны. Указы сохраняют server-side
состояние; `Defense` меняет цель guard-ботов, а `Rally` включает маршрут
barbarian-ботов к замку.

Интерфейс `CastleGameClient` получил вторую прямоугольную панель `ActionPanel`.
Проверка в Studio после обновления place обязательна: mock-тесты не заменяют
телепортацию, collision дверей и replication.

## Часть 3 — бой, ворота, боты и quick chat

Новые серверные ModuleScript:

```text
ServerScriptService.CastleGame/CastleGameCombat
ServerScriptService.CastleGame/CastleGameBots
ServerScriptService.CastleGame/CastleGameChat
```

Новые network objects:

```text
ReplicatedStorage.CastleGame/Remotes/RepairGate       RemoteFunction
ReplicatedStorage.CastleGame/Remotes/CastleAttack     RemoteEvent, equipped Tool input only
ReplicatedStorage.CastleGame/Remotes/QuickChat        RemoteFunction
ReplicatedStorage.CastleGame/Remotes/QuickChatMessage RemoteEvent
```

`CastleBarbariansPlayBootstrap` запускает их после `CastleGameServer.start()`.
Боты создаются как клоны существующих R6-шаблонов в
`Workspace.CastleGameRuntime/Bots`; новая карта и новые asset ID не нужны.

### Серверный бой и ворота

- `CastleGameToolClient` LocalScript наблюдает `Tool.Activated` и отправляет в
  `CastleAttack` только имя equipped Tool. Сервер проверяет managed Tool в
  `Character`, класс, кулдаун, дистанцию, направление и противоположную сторону.
- Клиент не передаёт цель, Tool instance или урон. Цель выбирается по серверным
  позициям R6; NPC-боты вызывают тот же server-side `combat.attack` напрямую.
- Barbarian может наносить урон `MainGate`, `MainGateLeftDoor` и
  `MainGateRightDoor`; Kingdom может ремонтировать их только real Hoe/Sickle
  рядом с воротами через `RepairGate`.
- Health ворот хранится на сервере и в attributes частей; при нулевом health
  двери открываются, при ремонте исходное collision/transparency восстанавливаются.

### Боты

- Worker бот работает на полях и сдаёт урожай; Guard бот patrol/Defense;
  Barbarian бот gather/Rally и атакует; king боты остаются возле тронов и
  периодически издают указы.
- Движение использует `PathfindingService:CreatePath()` и `ComputeAsync`.
  При неуспешном pathfinding есть простой server-side fallback к `MoveTo`.
- Death и respawn обрабатываются сервером. Если реальный игрок выбирает King
  или BarbarianKing, занятую ботом роль он получает: бот удаляется и не
  respawnится как король, пока роль занимает реальный игрок.
- Количество ботов, интервалы и урон находятся в `CastleGameConfig`.

### Preset quick chat

Клиент передаёт только numeric index preset из `Config.QuickChat.Messages`.
Сервер проверяет диапазон и кулдаун, затем replicates сообщение через
`QuickChatMessage` и, если доступен, через `TextChatService`.

### Ограничения и тест-план

Близкий бой сейчас использует дистанцию и направление, а не full line-of-sight
raycast. Двери камер используют простые states collision/transparency. Навигация
ботов, физика и replication всё ещё требуют реального Studio Playtest. Числовые
значения — prototype defaults, потому что в присланном промте их не было.
Dynamic-head facial animation всё ещё не реализована; процедурное моргание и рот
остаются отдельными.

Проверьте в Studio с двумя клиентами: классовые Tools и урон, кулдаун,
damage/repair ворот, арест/освобождение, takeover короля-бота, respawn NPC
и quick-chat. В Output не должно быть ошибок запуска новых модулей.

## Часть 4 — материалы, текстуры и звуки

Подробная таблица материалов и реальных audio sources находится в
[`TEXTURES_AND_AUDIO.md`](TEXTURES_AND_AUDIO.md). В текущей сборке детализация — это
встроенные Roblox `Material` плюс существующая блочная геометрия. Не добавлены
выдуманные `Decal`/image texture ID. Для настоящих PNG/JPG текстур нужно сначала
загрузить их через Studio Asset Manager; инструкция вставки `Decal.ColorMapContent`
находится в указанном документе.

### Файлы и места вставки

| Файл исходника | Точный объект в place | Назначение |
|---|---|---|
| `scripts/CastleBarbariansGenerator.lua` | `ServerScriptService.CastleBarbariansGenerator` ModuleScript | карта, R6, Tools и native `Material` detail |
| `scripts/CastleGameConfig.lua` | `ReplicatedStorage.CastleGame.Config` ModuleScript | баланс, quick-chat presets и `Audio.Events` |
| `scripts/CastleGameServer.lua` | `ServerScriptService.CastleGame.CastleGameServer` ModuleScript | серверные классы, economy, decrees, dungeon и sound hooks |
| `scripts/CastleGameCombat.lua` | `ServerScriptService.CastleGame.CastleGameCombat` ModuleScript | server-side attack/gate/repair |
| `scripts/CastleGameBots.lua` | `ServerScriptService.CastleGame.CastleGameBots` ModuleScript | R6 bots и pathfinding |
| `scripts/CastleGameChat.lua` | `ServerScriptService.CastleGame.CastleGameChat` ModuleScript | preset quick chat |
| `scripts/CastleGameAudio.lua` | `ServerScriptService.CastleGame.CastleGameAudio` ModuleScript | server-only audio dispatcher |
| `scripts/CastleGameClient.lua` | `StarterPlayer.StarterPlayerScripts.CastleGameClient` LocalScript | старый прямоугольный UI |
| `scripts/CastleGameAudioClient.lua` | `StarterPlayer.StarterPlayerScripts.CastleGameAudioClient` LocalScript | локальное создание и воспроизведение Sound |
| `scripts/CastleGameToolClient.lua` | `StarterPlayer.StarterPlayerScripts.CastleGameToolClient` LocalScript | клиентский ввод equipped Tool |

Для ручной установки скопируйте **весь** соответствующий `.lua` файл в указанный объект
с тем же именем. Не нужно встраивать audio-код в `CastleGameServer` вручную: Bootstrap
уже выполняет factory `require` и связывает `audio.play` с `castleGame.setSoundPlayer`.
Важная часть запуска выглядит так:

```luau
local audio = require(audioModule)(castleGame)
audio.start()
castleGame.setSoundPlayer(audio.play)
castleGame.start()

local combat = require(combatModule)(castleGame)
combat.start()
local bots = require(botsModule)(castleGame, combat)
bots.start()
local chat = require(chatModule)(castleGame)
chat.start()
```

Это именно factory-модули, а не таблицы с методом `start`; вызов `require(module).start(...)`
для них был бы ошибкой.

### Network objects

```text
ReplicatedStorage.CastleGame/Remotes/CastleAudio     сервер → все клиенты, только event data
ReplicatedStorage.CastleGame/Remotes/CastleAttack    клиент → сервер, только tool name
ReplicatedStorage.CastleGame/Remotes/RepairGate      серверная RemoteFunction
```

`CastleAudio` payload не содержит SoundId. Клиент берёт ID из `Config.Audio.Events`.
`CastleAttack` payload не содержит цель или урон; сервер проверяет equipped managed Tool,
класс, кулдаун, расстояние и сторону. Это не новая игровая механика, а защита существующего боя.

### Звуковые события

`Equip`, `Swing`, `Hit`, `Work`, `Deposit`, `Gate`, `Door`, `Notice`.
Точные `rbxassetid://...`, volume, воспроизведение speed, rolloff и ссылки на источники находятся
в `scripts/CastleGameConfig.lua` в разделе `Audio.Events` и продублированы в
`TEXTURES_AND_AUDIO.md`. ID являются реальными Roblox assets, но не прошли проверку прав
для конкретной experience и реального воспроизведения в Studio.

### Ограничения этой сборки

- Native `Material` не равен загруженной image-текстуре; настоящие Decal не вставлены,
  потому что исходные исходные image-файлы/подтверждённые ID отсутствуют.
- Audio права доступа/воспроизведение и positional rolloff нужно проверить в Studio.
- Нет DataStore; состояние прототипа существует только во время server Play.
- Original prompt содержит placeholder вместо object list и обрывается после условия
  про takeover короля-бота. Отсутствующие правила не угадываются.
- Настоящий Studio/two-client Playtest этой сборки ещё не выполнен. Mock и XML checks
  не доказывают physics, replication, R6 grips, navigation, audio loading или respawn.
