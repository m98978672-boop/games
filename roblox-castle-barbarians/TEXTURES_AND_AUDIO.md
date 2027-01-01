# Castle & Barbarians — материалы, текстуры и звуки

## 1. Что изменено

Обновление не создаёт новую карту и не меняет существующие gameplay-пути.
Для визуальной детализации использованы уже существующие блочные части, цвета и встроенные
Roblox `Material`. На соответствующих частях появляется attribute `CastleTextureStyle`; у корня
карты — `TextureDetail`. Это native-material detail, а не внешний PBR/texture pack.

В присланном исходном промте вместо списка объектов стоит placeholder
`[ВСТАВЬ СЮДА СПИСОК ПАПОК, ОБЪЕКТОВ И ПУТЕЙ ИЗ ПЕРВОГО ПРОМТА]`. Исходных image-текстур
и audio-файлов в place не было. Поэтому в place нет выдуманных `Decal`/texture ID.
Звуковые ID ниже являются реальными Roblox audio assets с указанными страницами источника;
их privacy/experience права доступа и фактическое воспроизведение ещё нужно проверить в Studio.

## 2. Таблица нативной детализации

| Объекты / части | Roblox Material | Что даёт детализацию |
|---|---|---|
| `Workspace.CastleBarbariansMap/Ground` | `Enum.Material.Grass` | трава на существующей земле |
| `Castle/Fields/*/*_Soil` и crop rows | `Enum.Material.Mud` | тёмная почва и отдельные борозды |
| `Forest/Paths/*` и другие path/road parts | `Enum.Material.Sand` | утрамбованная земля дорог |
| `Camp/CampGround` | `Enum.Material.Ground` | земля лагеря |
| `Castle/Walls/*`, `MainGateArch` | `Enum.Material.Brick` | отдельные кирпичи и чередующиеся ряды |
| камни, горы, `FireStone` | `Enum.Material.Cobblestone` | грубый камень и блоки |
| деревья, ящики, бочки, крыши, мебель, троны | `Enum.Material.WoodPlanks` | деревянные планки |
| деревянные ворота и двери зданий | `Enum.Material.WoodPlanks` | существующие door leaves без новой модели |
| решётки темницы, `Cell1Door`, `Cell2Door` | `Enum.Material.Metal` | iron bars и металлические двери |
| листва, кусты, кроны | `Enum.Material.Grass` | блочная листва |
| палатки и тканевые аксессуары | `Enum.Material.Fabric` | ткань на существующем блочном силуэте |
| факелы и `Campfire/FireFlame` | `Enum.Material.Neon` | emissive пламя и существующие PointLight |
| металлические R6 accessories | `Enum.Material.Metal` | шлем, щит, корона, рога |
| пояса, плащи, мех и волосы R6 | `Enum.Material.Fabric` | классические блочные аксессуары |
| видимые shafts/grips Tools | `Enum.Material.WoodPlanks` | деревянная рукоять |
| blades, guards, tips и metal bands | `Enum.Material.Metal` | forged metal edge |

Исходные цвета и размеры не сбрасываются. Material меняет поверхность, а существующая
геометрия сохраняет классический блочный силуэт R6. Это не имитация настоящих image-текстур:
для них нужны отдельные загруженные assets, описанные ниже.

## 3. Как добавить настоящие image-текстуры

Текущая сборка намеренно не содержит `Decal`, потому что соответствующих файлов и
подтверждённых image asset ID нет. Чтобы добавить их без выдуманных путей:

1. В Studio откройте **Asset Manager → Import** и загрузите собственное PNG/JPG, на которое
   есть права. Дождитесь успешной загрузки и скопируйте настоящий asset ID из Studio.
2. Выберите существующий `BasePart` карты, например `WestBrick_0001` в
   `Workspace.CastleBarbariansMap/Castle/Walls`, и вставьте в него **Decal** через Explorer.
3. В Properties укажите нужную `Face`. В текущем API Roblox используется
   `Decal.ColorMapContent`; старое `Decal.Texture` помечено deprecated. Значение берите
   напрямую из загруженного Studio asset, не из выдуманного числа.
   Documentation: https://create.roblox.com/docs/reference/engine/classes/Decal
4. Настройте `Transparency`, `Rotation`, `UVScale`/`UVOffset` только если нужен repeating
   pattern. Не меняйте `Size`, `Anchored`, `CanCollide` gameplay-частей ради текстуры.
5. Сохраните place и проверьте replication на двух клиентах. Для repeating surface можно
   отдельно рассмотреть Roblox `Texture`, но это уже отдельный asset workflow.

Для текущего прототипа такие Decal не обязательны: native materials дают читаемую
dетализацию без внешних зависимостей.

## 4. Пути звуковой системы и атаки Tools

```text
ServerScriptService.CastleGame/CastleGameAudio          ModuleScript, server dispatcher
StarterPlayer.StarterPlayerScripts/CastleGameAudioClient LocalScript, Sound воспроизведение
StarterPlayer.StarterPlayerScripts/CastleGameToolClient  LocalScript, Tool input bridge
ReplicatedStorage.CastleGame/Config                     ModuleScript, shared audio settings
ReplicatedStorage.CastleGame/Remotes/CastleAudio        RemoteEvent, server → clients only
ReplicatedStorage.CastleGame/Remotes/CastleAttack       RemoteEvent, client → server input
```

Исходники: `scripts/CastleGameAudio.lua`, `scripts/CastleGameAudioClient.lua` и
`scripts/CastleGameToolClient.lua`.

Сервер отправляет в `CastleAudio` только `{ Event, Position, Source, Global }`.
Клиент берёт `SoundId`, volume и воспроизведение speed из `Config.Audio.Events`; клиент не может
прислать собственный SoundId. Позиционный Sound создаётся локально под `Attachment` в
`Workspace`; global уведомления — под `SoundService`. Активные звуки ограничены
`Config.Audio.MaxConcurrent`.

`CastleGameToolClient` наблюдает `Tool.Activated` в LocalScript и отправляет только имя
equipped Tool. `CastleGameCombat` на сервере проверяет managed Tool в `Character`, класс,
кулдаун, дистанцию, направление и противоположную сторону. Клиент не передаёт цель или урон.
NPC-боты вызывают тот же server-side `combat.attack` напрямую.

## 5. Звуковые события и реальные источники

| Event | SoundId | Использование | Источник |
|---|---|---|---|
| `Equip` | `rbxassetid://282906960` | выдача класса/R6 | [Roblox Create player tools](https://create.roblox.com/docs/tutorials/use-case-tutorials/scripting/intermediate-scripting/create-player-tools) |
| `Swing` | `rbxassetid://257091803` | melee swing | [Sword Swing](https://create.roblox.com/store/asset/257091803/Sword-Swing) |
| `Hit` | `rbxassetid://210946558` | попадание по противнику | [Sword Sound](https://create.roblox.com/store/asset/210946558/Sword-Sound) |
| `Work` | `rbxassetid://4039521593` | Hoe/Sickle и ремонт | [Hammer Sound Effect](https://create.roblox.com/store/asset/4039521593/Hammer-Sound-Effect) |
| `Deposit` | `rbxassetid://168374943` | сдача урожая | [Coin Collect](https://create.roblox.com/store/asset/168374943/Coin-Collect) |
| `Gate` | `rbxassetid://2093015544` | damage ворот | [Door Kick Down Sound Effect](https://create.roblox.com/store/asset/2093015544/Door-Kick-Down-Sound-Effect) |
| `Door` | `rbxassetid://4416840411` | арест/освобождение камеры | [door open metal](https://create.roblox.com/store/asset/4416840411/door-open-metal) |
| `Notice` | `rbxassetid://7383525713` | указы и quick chat | [Audio/Notification Sound](https://create.roblox.com/store/asset/7383525713/AudioNotification-Sound) |

Полные URL также хранятся в `Config.Audio.Events` для аудита и замены. Creator Store audio
имеет отдельные правила privacy/права доступа. Перед публикацией проверьте доступность записи
для всех участников experience либо замените ID на собственные загруженные записи.

## 6. Studio Playtest

1. Откройте `CastleBarbarians.rbxlx` через **File → Open from File**.
2. Проверьте Output: `DIAGNOSTICS OK`, отсутствие `MISSING` и ошибок новых modules.
3. Запустите Play минимум с двумя клиентами. Проверьте Equip, Hoe/Sickle, Deposit,
   Swing/Hit, Gate, Door и Notice. Позиционный звук должен уменьшаться с расстоянием.
4. Проверьте, что атака работает только с equipped managed Tool, а попытка вызвать
   `CastleAttack` с произвольным уроном/целью отклоняется сервером.
5. Проверьте native materials в Studio viewport и на клиентах. Image Decal не требуется.
6. Если звук молчит, проверьте SoundId, asset privacy/experience права доступа и Volume;
   не подставляйте случайный ID.

Mock-тесты проверяют dispatcher, локальное создание Sound и защиту от подмены SoundId.
Они не заменяют реальное Studio audio воспроизведение, replication, физику и two-client Playtest.
