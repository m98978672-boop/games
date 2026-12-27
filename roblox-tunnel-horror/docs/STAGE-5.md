# Tunnel Rats ’67 — Этап 5: скримеры, звук, HUD и 5 концовок

Код этапа лежит в [`studio/`](../studio). Предыдущие инструкции:
[`STAGE-1.md`](./STAGE-1.md), [`STAGE-2.md`](./STAGE-2.md),
[`STAGE-3.md`](./STAGE-3.md), [`STAGE-4.md`](./STAGE-4.md).

> Задача этапа — связать готовую карту в единый финал: пять `ScareTrigger`,
> командные предметы и задачи, звуковой микс, рабочий `HorrorHUD`, жизни команды,
> пять концовок и экран результатов. Сервер отвечает за правила и состояние;
> клиент только показывает эффекты и отправляет команды.

---

## 1. Что добавлено в Explorer

```
ServerScriptService/GameServer/Services       ← +3 модуля этапа 5
├── TeamService    (ModuleScript)  командная карта/документы/C4/записки, опора и сердце
├── ScareService   (ModuleScript)  пять ScareTrigger, кулдауны, эффекты и пакет клиенту
└── EndingService  (ModuleScript)  выходы, жизни, респавн, DataStore и экран результатов

StarterPlayer/StarterPlayerScripts/ClientBootstrap/Modules ← +4 модуля
├── SoundManager   (ModuleScript)  сцены, duck, подводный muffle и сердцебиение
├── ScareFx        (ModuleScript)  JumpscareOverlay, шум, вспышки, тряска и шаги
├── EndingScreen   (ModuleScript)  EndingScreenUI, статистика и возврат в лобби
└── PlayerHud      (ModuleScript)  переписан на готовый StarterGui/HorrorHUD

ReplicatedStorage/Remotes                    ← +3 RemoteEvent
├── PickupItem       (S→C)  предмет команды и текст записки
├── TriggerJumpscare (S→C)  скример или направленный звук для соседа
└── TriggerEnding    (S→C)  концовка, статистика команды и прогресс X/5
```

`GameServer.server.luau` и `ClientBootstrap.client.luau` уже подключают новые модули.
`tools/Scaffold.luau` создаёт папки и весь Remote-контракт; повторный запуск Scaffold
не перезаписывает существующие объекты.

Карта и GUI не нужно заново рисовать. Используются объекты из `src/data/builder.lua`:

| Объект | Где / атрибуты | Роль |
|---|---|---|
| `Scare_MonsterJumpscare` | `Workspace/ScareTriggers`, `ScareId=1`, `Chance=0.6`, `Cooldown=120` | появление Монстра и камера `JumpscareCamAnchor` |
| `Scare_Hallucination` | `ScareId=2`, `Figure=HallucinationFigure`, `VanishOnFlashlight` | силуэт и шёпот |
| `Scare_VietcongAmbush` | `ScareId=3`, `OneShot=true`, `SpawnPoint=Scare3_AmbushSpawn` | одноразовая засада вьетнамца |
| `Scare_UnderwaterGhost` | `ScareId=4`, `OxygenThreshold=0.3`, `GhostSpawn=GhostSpawnPoint` | призрак при малом кислороде |
| `Scare_LightsFlicker` | `ScareId=5`, `FlickerDuration=3.5`, `FalseFootsteps` | мерцание света и ложные шаги |
| `OldPaperMap_Pickup`, `Intel_Documents`, `Explosives_C4` | тег `QuestItem`, `ItemId` | командные флаги карты, документов и C4 |
| `RitualNote_1..3` | `NoteIndex`, `NoteText`, `EndingLink=3` | три записки ритуала |
| `Blast_Anchor` | `Timer=45`, `EndingLink=2` | точка закладки C4 на опоре |
| `C4EscapeDoor` | `OpensOnC4=true` | завал аварийного лаза, открывается при взрыве |
| `CursedHeart` | `RequiresNotes=3`, `Shootable` | цель концовки 3; без записок `Health` не задан |
| `Exit_True` | `ExitType=True`, `EndingIds="1,4"`, `LeadsTo=Map_Extraction` | настоящий выход |
| `Exit_False` | `ExitType=False`, `EndingIds="5"`, `ScareSound=Scare_Ending5Stinger` | ложный выход и засада |
| `HorrorHUD/JumpscareOverlay` | `ScareImage`, `StaticNoise`, `FlashWhite`, `FlashRed`, `Placeholder` | оверлей скримеров |
| `EndingScreenUI/EndingsData/Ending_1..5` | `Configuration`, `Title`, `Description` | тексты пяти концовок |

`Blast_Anchor` и `EndingScreenUI` ищутся по имени: у них нет отдельного специального
тега. Остальные квестовые объекты имеют теги `QuestItem`, `ExitTrigger`, `ScareTrigger`,
`CursedHeart`, `BlastAnchor` и `C4EscapeDoor`.

---

## 2. Порядок установки в Studio

1. Один раз соберите карту: вставьте `src/data/builder.lua` в **View → Command Bar**.
   Это склейка `src/luau/0*.lua`; повторный запуск безопасен.
2. Вставьте `studio/tools/Scaffold.luau` в Command Bar ещё раз. Он добавит отсутствующие
   Remote-объекты и папки, но не удалит вашу карту.
3. Замените `ServerScriptService/GameServer.server.luau` на файл из `studio/` и положите
   все `studio/ServerScriptService/Services/*.luau` внутрь `GameServer/Services` как
   `ModuleScript` с теми же именами.
4. Замените `StarterPlayer/StarterPlayerScripts/ClientBootstrap.client.luau` на файл из
   `studio/`; все `studio/StarterPlayer/StarterPlayerScripts/Modules/*.luau` положите в
   его дочернюю папку `Modules` как `ModuleScript`.
5. Положите `Config.luau`, `Net.luau` и `Util.luau` в
   `ReplicatedStorage/Shared` как `ModuleScript` с теми же именами.
6. Запустите **Play**. Для проверки кооператива используйте
   **Test → Clients and Servers → 2 players**.

Порядок инициализации в `GameServer` важен: `TeamService` и `ScareService` подключаются
после `MatchService`, а `EndingService` — после `LobbyService`, потому что он получает
API возврата в лобби и подписывается на команды экрана результатов.

---

## 3. Сервер: правила этапа

### 3.1 `ScareService`

Сервер читает атрибуты триггера напрямую из карты, поэтому баланс можно менять в Explorer:
`ScareId`, `Enabled`, `Cooldown`, `OneShot`, `Chance`, `OxygenThreshold`, `Sound`,
`Description`, `CamAnchor`, `SpawnPoint`, `Figure`, `FalseFootsteps`.

Общие ограничения из `Config.STAGE5.scares`:

- общий кулдаун на игрока — `playerCooldown = 20` секунд;
- максимум `maxPerPlayerPerMatch = 10` скримеров на матч;
- `OneShot` хранится отдельно для каждого `ScareId`;
- `Chance` применяется только к триггерам, у которых он задан;
- скример запускается только в матче и только для живого игрока;
- соседям в радиусе 45 studs отправляется `kind="ambient"`: направленный звук и лёгкая
  тряска, без полного оверлея на их экране.

Особенности пяти сценариев:

1. **MonsterJumpscare** — `ScareId=1`: получает `anchor` с `JumpscareCamAnchor`, включает
   принудительное мерцание фонаря и отправляет полный оверлей.
2. **Hallucination** — `ScareId=2`: показывает `HallucinationFigure`; при включённом
   фонаре силуэт скрывается раньше. Длительность оверлея больше обычной.
3. **VietcongAmbush** — `ScareId=3`: активирует `Scare3_AmbushSpawn`, вызывает
   `EnemyService.spawnAt` и проигрывает `VC_Shout_1` в точке засады.
4. **UnderwaterGhost** — `ScareId=4`: проверяет кислород относительно
   `Config.STAGE3.oxygenMax`; при пороге `< 0.3` забирает `ghostOxygenPenalty = 12`
   единиц кислорода через серверный `PlayerState`.
5. **LightsFlicker** — `ScareId=5`: мерцает `PointLight` у `TunnelLamp`, включает
   `forcedFlicker` у команды и передаёт `Scare_FalseFootsteps` клиенту.

Клиент `ScareFx` рисует `JumpscareOverlay`, `StaticNoise`, белую/красную вспышки,
`CameraFx.shake`, аддитивный сдвиг `Humanoid.CameraOffset` и ложные шаги позади игрока.
Если оверлей удалён из StarterGui, модуль создаёт запасной вариант с теми же именами.

### 3.2 `TeamService`

Командные флаги хранятся на сервере и передаются в обычном пакете `PlayerStats`
(поля `teamNotes`, `teamMap`, `teamDocs`, `teamC4`, `objective`, `c4Timer`).

| Действие | Результат |
|---|---|
| Подобрать `OldPaperMap_Pickup` | `hasMap=true`; настоящий выход отмечается в цель команды |
| Подобрать `Intel_Documents` | `hasDocs=true`; открывает концовку 1 при `Exit_True` |
| Подобрать `Explosives_C4` | `hasC4=true`; позволяет использовать `C4Prompt` на `Blast_Anchor` |
| Прочитать `RitualNote_1..3` | `notes` увеличивается до 3; текст записки уходит всем через `PickupItem` |
| Заложить C4 | включается таймер из атрибута `Timer` (fallback 45 c), HUD получает `c4Timer` |
| Дождаться взрыва | урон в радиусе 40 studs, звук `C4_Explosion`, открытие `C4EscapeDoor` |
| Собрать все 3 записки | у `CursedHeart` появляется `Health=120`; выстрелы становятся возможны |

До трёх записок у сердца нет `Health`, поэтому `CombatService` не может нанести ему урон.
После уничтожения сердца атрибут `Destroyed=true` порождает событие `heart`, а
`EndingService` запускает концовку 3.

### 3.3 `EndingService`

| № | Концовка | Условие в текущей реализации |
|---|---|---|
| 1 | **Extraction** | `Exit_True` + документы команды (`hasDocs`) |
| 2 | **BuryTheTunnels** | C4 уже взорвал `blastDone`, затем игрок прошёл `Exit_True` |
| 3 | **BreakTheCurse** | три записки и выстрел, уничтоживший `CursedHeart` |
| 4 | **Betrayal** | `Exit_True` без документов и без завершённого C4 |
| 5 | **FalseExit** | касание `Exit_False`; включается `Scare_Ending5Stinger` |
| — | **Все погибли** | `endingId=0`, когда у команды не осталось жизней и живых персонажей |

У каждого игрока `lives = Config.STAGE5.endings.lives` (по умолчанию 2). Смерть уменьшает
счётчик; пока lives > 0, через `respawnDelay = 4.5` c персонаж возвращается к
поверхностному спавну и получает снаряжение заново. Статистика убийств, смертей и жизней
сохраняется в `PlayerState` и отправляется в экран результатов.

После концовки сервер останавливает ИИ, отправляет `TriggerEnding`, показывает результаты
на `resultsSeconds = 9` и возвращает команду в лобби. Кнопка **Вернуться в лобби**
отправляет `LobbyAction/{action="returnFromEnding"}`; `EndingService.skipResults()`
сокращает ожидание, не требуя ждать весь таймер.

Открытые концовки хранятся в DataStore `TunnelRats67_Endings_v1` под ключом `global`.
В Studio без включённого API DataStore ошибка сохранения перехватывается: прогресс
остаётся доступным в памяти текущей сессии. `GetUnlockedEndings` возвращает
`{ unlocked, count, total }` для доски и лобби.

---

## 4. Клиент: звук и интерфейс

### 4.1 `SoundManager`

`SoundManager` стоит над существующим `SoundController` и не дублирует его зоны:

| Сцена | Зона `SoundController` |
|---|---|
| `Lobby` | `Lobby` |
| `Jungle` / `Surface` | `Surface` |
| `Tunnel` / `Tunnels` / `Deep` | `Tunnels` |
| `Water` / `Underwater` | `Underwater` |
| `Ending` | `Tunnels` |

`duck(seconds)` приглушает группы мира до `duckFactor = 0.35`, не трогая `Jumpscares`;
`setUnderwater(true)` включает `EqualizerSoundEffect` через `SoundController.setMuffle`;
`heartbeat(intensity)` управляет петлёй `Heartbeat_Fast`; `mute(true)` глушит микс.
Параметры лежат в `Config.STAGE5.sound` (`maxVoices`, `duckFactor`, `duckSeconds`).

### 4.2 `PlayerHud`

HUD больше не создаёт второй независимый интерфейс поверх готовой карты. Он находит
`PlayerGui/HorrorHUD` и связывает:

- `StatusPanel`: `HealthBar`, `StaminaBar`, `OxygenBar` и их `Fill`/`Caption`;
- `AmmoPanel`: `AmmoLabel`, `BatteryLabel`, `BatteryBar`;
- `ObjectiveLabel`, `QuestRow/Slot_Map`, `Slot_Documents`, `Slot_C4`, `Slot_Notes`;
- `EscapeTimerLabel` для таймера C4, `InteractHint`, `SubtitleLabel`, `Crosshair`;
- `FearVignette`, `HealthVignette`, `UnderwaterOverlay`, `OldMapOverlay`, `WallMarkWheel`.

Если `HorrorHUD` отсутствует, создаётся минимальный fallback с теми же именами.
Данные по-прежнему приходят только из `Remotes/PlayerStats` через `LocalPlayerState`.

### 4.3 `EndingScreen`

Экран использует фактические дети `EndingScreenUI`:

- `EndingIndexLabel`, `EndingTitle`, `EndingDescription` — текст из `EndingsData`;
- `StatsFrame/Stat_Survivors`, `Stat_Time`, `Stat_Marks` — выжившие, время и статистика;
- `BadgeNotice/BadgeLabel` — плашка результата (это визуальная заготовка, не вызов
  BadgeService);
- `ProgressLabel` — `ОТКРЫТО КОНЦОВОК: N/5`;
- `ReturnToLobbyButton` — команда `returnFromEnding`.

Тексты не дублируются в клиентском коде. Если экран удалён, `EndingScreen` создаёт
запасной `EndingScreenUI` с теми же именами элементов.

---

## 5. Контракт Remote

### `TriggerJumpscare` (S→C)

Полный пакет для игрока, попавшего в триггер:

```lua
{
    kind = "scare",
    scareId = 1,
    scareType = "Scare_MonsterJumpscare",
    description = "...",
    sound = "Scare_1_MonsterJumpscare",
    image = "",                 -- rbxassetid или пусто для Placeholder
    position = Vector3,
    duration = 1.4,
    shake = 1.6,
    anchor = CFrame?,            -- JumpscareCamAnchor для ScareId 1
    vanishOnFlashlight = false,
    falseFootsteps = "Scare_FalseFootsteps"?,
}
```

Для соседа:

```lua
{ kind = "ambient", scareId = 1, sound = "...", position = Vector3, shake = 0.64 }
```

### `TriggerEnding` (S→C)

```lua
{
    kind = "ending",
    endingId = 1,               -- 0 означает поражение команды
    title = "Эвакуация",
    description = "...",
    reason = "exit:True",
    elapsed = 123,
    stats = {
        { name = "Игрок", kills = 2, deaths = 1, lives = 1, alive = true },
    },
    progress = "2/5",
    unlocked = { 1, 2 },
}
```

### `PickupItem` (S→C)

`{ kind = "note", index = 1, text = "...", notes = 1 }` для записки;
`{ kind = "map" | "docs" | "c4", text = "..." }` для остальных квестовых предметов.

`PlayerStats` дополнен полями `kills`, `deaths`, `lives`, `teamNotes`, `teamMap`,
`teamDocs`, `teamC4`, `objective`, `c4Timer` — клиент не должен запрашивать эти значения
отдельными доверенными командами.

---

## 6. Настройки и ассеты

Основные значения находятся в `studio/ReplicatedStorage/Shared/Config.luau`:

| Блок | Значения по умолчанию |
|---|---|
| `STAGE5.scares` | `enabled=true`, `playerCooldown=20`, `maxPerPlayerPerMatch=10` |
| `STAGE5.team` | `notesRequired=3`, `c4TimerFallback=45`, `c4Damage=55`, `c4DamageRadius=40` |
| `STAGE5.endings` | `lives=2`, `respawnDelay=4.5`, `resultsSeconds=9`, `saveUnlocked=true` |
| `STAGE5.sound` | `maxVoices=14`, `duckFactor=0.35`, `duckSeconds=3` |

Плейсхолдеры, которые нужно заполнить в Studio перед публикацией:

- все `SoundId` в `SoundService` (56 звуков) и `AnimationId` в `ReplicatedStorage/Animations`;
- `Config.STAGE5.scares.images[1..5]` — можно оставить пустыми: тогда `ScareFx`
  показывает процедурный `Placeholder`, шум и вспышки;
- `BadgeNotice/BadgeIcon` — визуальная плашка; настоящий BadgeService не вызывается
  текущим этапом.

---

## 7. Приёмка

Проверьте в Studio:

- [ ] При входе в каждый из пяти `ScareTrigger` срабатывает нужный сценарий; повторный
      вход в течение кулдауна не спамит оверлей.
- [ ] Сосед видит только направленный звук/тряску, а не чужой полноэкранный скример.
- [ ] Карта, документы, C4 и три записки меняют слоты `QuestRow` и строку цели.
- [ ] До трёх записок выстрел не наносит урон `CursedHeart`; после трёх — наносит.
- [ ] C4 показывает таймер, взрывается через 45 c, наносит урон в радиусе и открывает
      `C4EscapeDoor`.
- [ ] Смерть уменьшает жизни, респавн происходит через 4.5 c; при нуле жизней игрок
      больше не возраждается в этом матче.
- [ ] Каждый из пяти выходов/целей открывает правильную концовку и текст из `EndingsData`.
- [ ] Кнопка возврата в лобби работает сразу, а автоматический возврат происходит через 9 c.
- [ ] Прогресс `N/5` сохраняется после перезапуска, если DataStore API включён.

Локальные статические проверки проекта:

```bash
cd roblox-tunnel-horror
node /tmp/luaucheck/check.js studio   # 43 файла, 0 ошибок (luau-parser)
node tools/audit.mjs                  # 0 ошибок, 1 предупреждение, 36 ok
npx tsc --noEmit                      # 0 ошибок
npm run build                         # dist/index.html
```

`/tmp/luaucheck` — локальный инструмент проверки, он не является частью репозитория.
Для воспроизводимой проверки без него достаточно `node tools/audit.mjs` и `npx tsc --noEmit`.

---

**Дальше:** этап 6 — полировка: тест на четырёх игроках, `StreamingEnabled`,
мобильное управление, баланс батареи/монстра/таймера C4 и замена плейсхолдеров ассетов.
