# Tunnel Rats ’67 — Этап 1: лобби, телепорт ко входу, атмосфера

Полный рабочий код этапа лежит в папке [`studio/`](../studio). Здесь — структура Explorer,
список ассетов из Creator Store, порядок сборки и проверка.

> Стиль кода: Luau с `--!strict`, `task.wait`/`task.spawn`, только RemoteEvent/RemoteFunction,
> вся логика матча — на сервере, клиент отправляет лишь «намерение». Ни одного `-- здесь ваш код`.

---

## 0. Что уже создаёт builder.lua (не дублируем!)

Сначала один раз соберите карту: откройте `src/data/builder.lua` (это склейка `src/luau/0*.lua`),
вставьте целиком в **Command Bar** Studio и нажмите Enter. Через ~10 секунд в Workspace появятся:

| Что | Где | Зачем этапу 1 |
|---|---|---|
| `Map_Lobby` (пол, стены, `StartZone`, `ModeBoard`/`ModeGui`, `LobbySpawn_1..4`, `EndingsBoard`) | Workspace | комната ожидания, круг входа, доска режима |
| `Map_Surface` (`SurfaceSpawn_1..4`, `TunnelEntrance`, джунгли) | Workspace | точка высадки после старта матча |
| `Map_Tunnels`, `Map_Underwater`, `Map_Extraction`, `Traps`, `ScareTriggers`, `Waypoints` | Workspace | этапы 2–5 |
| `HorrorAtmosphere`, `NightSky`, `HorrorColorCorrection`, `HorrorBloom`, `HorrorBlur`, `HorrorDepthOfField`, `UnderwaterColorCorrection` | Lighting | профили света этапа 1 |
| группы `Ambience`, `SFX`, `Player`, `Enemies`, `Jumpscares`, `Underwater` + 56 `Sound` | SoundService | эмбиент лобби/джунглей/туннелей |
| 10 `Animation`-плейсхолдеров | ReplicatedStorage/Animations | этапы 2–4 |
| 16 `RemoteEvent`/`RemoteFunction` | ReplicatedStorage/Remotes | контракт, этап 1 использует 5 |

**Код этапа 1 ничего из этого не пересоздаёт** — он только настраивает и ищет по имени.
Если карты нет, сервер напечатает в Output, чего не хватает (`WorldService.describe()`), и
возьмёт безопасные запасные координаты — Place не сломается.

---

## 1. Структура Explorer после этапа 1

```
Workspace
├── Map_Lobby                 ← из builder.lua
│   ├── StartZone             ← на неё вешается ProximityPrompt «Войти в лобби» (сервер, код)
│   ├── ModeBoard/ModeGui     ← FriendsButton / PublicButton: клиент вешает Activated
│   ├── LobbySpawn_1..4
│   └── EndingsBoard
├── Map_Surface               ← SurfaceSpawn_1..4, TunnelEntrance
├── Map_Tunnels, Map_Underwater, Map_Extraction, Traps, ScareTriggers, Waypoints
└── Terrain

ReplicatedStorage
├── Shared                    (Folder)
│   ├── Config                (ModuleScript)  ← все числа, имена, профили света
│   ├── Net                   (ModuleScript)  ← доступ к Remote по контракту
│   └── Util                  (ModuleScript)  ← твины, поиск по имени, формат таймера
├── Remotes                   (Folder)
│   ├── LobbyAction           (RemoteEvent)      этап 1: команды клиент→сервер + снимок сервер→клиент
│   ├── GetLobbyState         (RemoteFunction)   этап 1: первичный снимок
│   ├── StartGame             (RemoteEvent)      этап 1: затемнение / старт матча
│   ├── ZoneChanged           (RemoteEvent)      этап 1: смена звуковой зоны
│   ├── GetUnlockedEndings    (RemoteFunction)   этап 5
│   ├── FirePistol, ToggleFlashlight, CrouchState, PlaceWallMark, ToggleMap,
│   │   PickupItem, RequestTeamInventory         этап 2
│   ├── OxygenUpdate, TrapTriggered              этап 3
│   ├── MonsterEvent                             этап 4
│   └── TriggerJumpscare, TriggerEnding          этап 5
├── Animations                (Folder)        ← 10 Animation-плейсхолдеров (этапы 2–4)
├── Assets                    (Folder)        ← Tools, Pickups, WallMarks (этапы 2–3)
└── GameConfig                (ModuleScript)  ← из builder.lua

ServerScriptService
├── GameServer                (Script)        ← единственный серверный Script, порядок init
└── Services                  (Folder)        ← дочерняя папка GameServer (после этапа 2 модулей 12)
    ├── AntiExploit           (ModuleScript)  токен-бакет на игрока, санитайзер строк
    ├── WorldService          (ModuleScript)  поиск карты, спавны, ProximityPrompt
    ├── AtmosphereService     (ModuleScript)  Lighting/Atmosphere/CC/Bloom/Blur/DOF по зонам
    ├── MatchService          (ModuleScript)  телепорт, затемнение, старт/возврат матча
    ├── LobbyService          (ModuleScript)  режим, готовность, таймер 15 c, хост, старт
    └── PlayerService         (ModuleScript)  респавн вне матча в комнату ожидания

StarterPlayer
└── StarterPlayerScripts
    ├── ClientBootstrap       (LocalScript)   ← единственный клиентский LocalScript
    └── Modules               (Folder)        ← дочерняя папка ClientBootstrap
        ├── Ui                (ModuleScript)  весь GameUI кодом: панель, слоты, тост, затемнение
        ├── CameraFx          (ModuleScript)  fade + shake (тряска нужна этапам 2–5)
        ├── SoundController   (ModuleScript)  эмбиент по зонам, разовые звуки
        └── LobbyController   (ModuleScript)  запросы снимка, команды, таймер, доска режима

StarterGui
└── (пусто!)                  ← HUD строится кодом в PlayerGui.GameUI, руками ничего не собираем

Lighting                      ← значения задаёт AtmosphereService (кроме Technology, см. шаг 3)
SoundService                  ← группы и Sound из builder.lua
```

**Важно про вложенность скриптов.** В Roblox `Script`/`LocalScript` видят своих детей через
`script:WaitForChild(...)`. Поэтому папка `Services` должна быть **внутри** `GameServer`, а
`Modules` — **внутри** `ClientBootstrap` (именно так требует код). В `ReplicatedStorage`
модули лежат плоско в `Shared`.

---

## 2. Готовые ассеты из Creator Store (Toolbox)

Скачивать ничего не нужно — ищите по названию в **Toolbox → Creator Store**, вставляйте в Place,
переименовывайте **точно как в колонке «Имя в Explorer»** и кладите по указанному пути.
Скрипты этапа 1 привязки к ассетам не требуют (карта уже собрана), поэтому ассеты можно ставить
позже — но имена менять нельзя, иначе этапы 2–5 не найдут объект.

### 2.1 Модели

| Искать в Creator Store | Имя в Explorer (обязательно) | Куда положить | Что сохранить при замене |
|---|---|---|---|
| `M1911 pistol` / `Colt 1911` | `Pistol` | `ReplicatedStorage/Assets/Tools/Pistol` | деталь `Handle`, `MuzzleAttachment`, `MuzzleFlash` |
| `Flashlight` / `Tactical flashlight` | `Flashlight` | `ReplicatedStorage/Assets/Tools/Flashlight` | `Handle`, `LightEmitter` (+ `SpotLight`) |
| `Viet Cong soldier` / `Vietnam soldier rig` | `NPC_Vietcong` | `ServerStorage/Enemies/NPC_Vietcong` | R6-скелет: `HumanoidRootPart`, `Torso`, `Head`, `Humanoid`, Motor6D |
| `Horror monster` / `SCP 096` / `Wendigo` | `Monster_TunnelHorror` | `ServerStorage/Enemies/Monster_TunnelHorror` | `HumanoidRootPart`, `JumpscareCamAnchor` |
| `Bamboo tunnel` / `Vietnam tunnel kit` | внутрь моделей `C01..C21` | `Workspace/Map_Tunnels/Corridors/*` | `PrimaryPart`, габариты 6×6 (лаз 3.5×3.2) |
| `Wooden support beam` / `Bamboo pole` | `Beam_Post_L`, `Beam_Post_R`, `Beam_Top` | внутрь моделей коридоров | не менять имена частей |
| `Jungle tree` / `Bamboo clump` / `Fern` | `Tree_1..N`, `Bamboo_1..N`, `Bush_1..N` | `Workspace/Map_Surface` | тег `Foliage` |
| `UH-1 Huey` | `Helicopter_UH1` | `Workspace/Map_Extraction` | `MainRotor`, `TailRotor`, `Seat_1..6`, `BoardZone` |
| `PRC-25 radio` / `Field radio` | `ExtractionRadio`, `Radio_HQ` | `Map_Extraction`, `Rooms/Room_HQ_Props` | `ProximityPrompt` |
| `Punji sticks trap` | `Trap_PunjiPit_1`, `Trap_PunjiPit_2` | `Workspace/Traps` | `Lid`, `DamageZone`, `PunjiSpike` |

### 2.2 Звуки (вставлять в уже существующие `Sound`, менять только `SoundId`)

Все `Sound` уже созданы builder.lua с правильными именами в группах `SoundService`.
Откройте нужный `Sound` → свойство `SoundId` → вставьте id из Toolbox (поиск: Audio → Creator Store).

| Sound (уже в Explorer) | Что искать |
|---|---|
| `Amb_JungleNight` | `night jungle crickets ambience` |
| `Amb_DistantArtillery` | `distant artillery thunder` |
| `Amb_TunnelDrone` | `dark cave drone` / `underground hum` |
| `Amb_WaterDrips` | `cave water drips echo` |
| `Amb_LobbyRadioStatic` | `radio static loop` |
| `Pistol_Fire` | `m1911 gunshot` |
| `Pistol_EmptyClick` | `gun empty click` |
| `Flashlight_Click` | `flashlight switch click` |
| `Hatch_Open` | `wooden hatch creak` |
| `Footstep_Dirt` | `footsteps dirt` |
| `Crawl_Loop` | `crawl cloth dirt loop` |
| `Breath_Heavy` | `heavy breathing loop` |
| `Water_Splash`, `Water_Bubbles`, `Water_SwimLoop`, `Water_Drowning` | `water splash`, `underwater bubbles loop`, `swimming loop`, `drowning gargle` |
| `Trap_PunjiFall`, `Trap_TripwireSnap`, `Trap_GrenadeExplosion` | `wood snap`, `tripwire snap`, `grenade explosion` |
| `VC_Shout_1`, `VC_Shout_2`, `VC_Alert` | `vietnamese shouting` |
| `Monster_Growl`, `Monster_Screech`, `Monster_Crawl` | `monster growl`, `horror screech`, `claws on dirt` |
| `Scare_1_MonsterJumpscare` … `Scare_5_LightsFlicker` | `horror jumpscare sting`, `whisper sting`, `ambush scream`, `underwater growl`, `electric flicker` |

### 2.3 Анимации (10 плейсхолдеров в `ReplicatedStorage/Animations`)

| Animation | Что искать / как получить |
|---|---|
| `Player_Crawl` | Toolbox `crawl animation R15` (или создать в Animation Editor: ползание по-пластунски) |
| `Player_PistolHold` | пакет `Default pistol idle` / Roblox `R15 Tool Animations` |
| `Player_PistolFire` | `pistol shoot recoil R15` |
| `Player_FlashlightHold` | `hold flashlight idle` |
| `Player_ReadMap`, `Player_DrawMark` | `read map two hands`, `draw on wall` |
| `Vietcong_Walk`, `Vietcong_Shoot` | `rifle walk R6`, `rifle shoot R6` |
| `Monster_Crawl`, `Monster_Jumpscare` | `monster crawl`, `jumpscare reach camera` |

Анимации используются с этапа 2 — на этапе 1 их можно оставить пустыми (в коде этапа 1 обращений к ним нет).

---

## 3. Настройки Place (одноразово, руками в свойствах)

| Место | Свойство | Значение | Почему |
|---|---|---|---|
| `Lighting` | `Technology` | **Future** | из скрипта менять нельзя (NotScriptable), а без Future фонарь не даёт теней |
| `Lighting` | `GlobalShadows` | `true` | код включает сам, но проверьте |
| `Workspace` | `StreamingEnabled` | **false** | клиент ищет `ModeBoard`, звуки и части карты по имени — при стриминге их может не быть в памяти |
| `Players` | `MaxPlayers` | **4** | лобби всё равно режет состав до `Config.MAX_PLAYERS = 4` |
| `Players` | `CharacterAutoLoads` | `true` | спавн персонажа, дальше его переставляет `PlayerService` |
| `SoundService` | `RespectFilteringEnabled` | `true` | звуки играет каждый клиент сам |
| `StarterPlayer` | `CameraMode` | `Classic` | свободная камера нужна этапам 2–5 |
| `StarterPlayer` | `EnableMouseLockOption` | любое | не влияет |

---

## 4. Пошаговая сборка (10 минут)

1. **Карта.** Вставьте `src/data/builder.lua` в Command Bar → Enter. Дождитесь печати
   `[BuildTunnelHorrorTemplate] готово: 4623 instances, 2108 parts…`. Отмена — `Ctrl+Z`.
2. **Place.** Проверьте таблицу из шага 3 (`Lighting.Technology = Future`, `StreamingEnabled = false`, `MaxPlayers = 4`).
3. **Scaffold.** Откройте `studio/tools/Scaffold.luau`, скопируйте целиком в Command Bar → Enter.
   Он создаст папки `Shared`, `Remotes`, `Services`, `Modules` и все Remote-объекты и напишет,
   чего не хватает.
4. **ReplicatedStorage/Shared.** Создайте 3 `ModuleScript` с именами `Config`, `Net`, `Util`
   и вставьте в них содержимое файлов:
   - `studio/ReplicatedStorage/Shared/Config.luau`
   - `studio/ReplicatedStorage/Shared/Net.luau`
   - `studio/ReplicatedStorage/Shared/Util.luau`

   *(ModuleScript → имя задаётся в свойстве `Name`, а не в коде.)*
5. **ServerScriptService.** Создайте `Script` с именем `GameServer`, вставьте
   `studio/ServerScriptService/GameServer.server.luau`. Внутрь `GameServer` положите папку
   `Services` (Folder) и в ней 6 `ModuleScript`: `AntiExploit`, `WorldService`,
   `AtmosphereService`, `MatchService`, `LobbyService`, `PlayerService` — содержимое из
   одноимённых файлов `studio/ServerScriptService/Services/*.luau`.
6. **StarterPlayerScripts.** Создайте `LocalScript` с именем `ClientBootstrap`, вставьте
   `studio/StarterPlayer/StarterPlayerScripts/ClientBootstrap.client.luau`. Внутрь положите папку
   `Modules` и в ней 4 `ModuleScript`: `Ui`, `CameraFx`, `SoundController`, `LobbyController`.
7. **Запуск.** `Play` (F5). В Output должно появиться:
   ```
   ========== Tunnel Rats '67 — сервер этапа 1 ==========
   Максимум игроков в лобби: 4 | таймер готовности: 15 c
     • стартовая зона «StartZone»: ок
     • вход в туннель «TunnelEntrance»: ок
     • спавн лобби «LobbySpawn_1»: ок   … и так далее
   [LobbyService] готов: режим Public, максимум 4 игроков
   [Ui] интерфейс собран: GameUI (LobbyPanel, Toast, Hint, Fade)
   ```
   Экран плавно проявляется из чёрного, снизу — панель «КОМНАТА ОЖИДАНИЯ».
8. **Проверка мультиплеера.** `Test → Players: 2` (или Team Test с 2–4 клиентами).

---

## 5. Контракт Remote (этап 1)

Все пакеты — таблицы с полем `kind`, поэтому один Remote обслуживает несколько событий
(меньше трафика и меньше сущностей в Explorer).

**Клиент → сервер: `Remotes/LobbyAction` (FireServer)**

```lua
{ action = "join" }                  -- войти в лобби
{ action = "leave" }                 -- выйти
{ action = "toggleReady" }           -- Готов / Не готов (если не в лобби — сначала войдёт)
{ action = "startNow" }              -- «Старт сейчас», только хост
{ action = "setMode", value = "Friends" | "Public" }  -- только хост
{ action = "state" }                 -- попросить актуальный снимок
```

**Сервер → клиент: `Remotes/LobbyAction` (FireClient/FireAllClients)**, `Remotes/StartGame`, `Remotes/ZoneChanged`

```lua
{ kind = "state",  snapshot = Config.Snapshot }   -- состав, режим, фаза, countdownEndsAt
{ kind = "notice", text = "…", tone = "info" | "warn" | "error" }
{ kind = "fadeOut", text = "Спуск в туннели…" }   -- StartGame
{ kind = "fadeIn" }                               -- StartGame
"Surface" | "Tunnels" | "Underwater" | "Lobby"    -- ZoneChanged (просто строка)
```

`Remotes/GetLobbyState` (`RemoteFunction`) возвращает тот же `Snapshot` — клиент вызывает
её один раз при входе и после респавна, дальше живёт на пакетах `kind = "state"`.

`Snapshot` (`Config.Snapshot`):

```lua
{
  phase = "Idle" | "Waiting" | "Countdown" | "Loading" | "InMatch" | "Results",
  mode = "Friends" | "Public",
  hostUserId = number?,
  members = { { userId, name, displayName, ready, isHost, slot } },
  countdownEndsAt = number?,   -- сравнивать с workspace:GetServerTimeNow() на клиенте
  serverTime = number,
  maxPlayers = 4,
  minPlayers = 1,
  canStartNow = boolean,
}
```

---

## 6. Как работает лобби (последовательность)

```
Игрок вошёл на сервер
   └─ PlayerService: через 0.15 c персонаж ставится на LobbySpawn_N
Игрок нажал E на StartZone  ── ProximityPrompt.Triggered (сервер!)
   └─ LobbyService.join → members+, host если первый, всем notify + пакет state
Игрок нажал «Готов»
   └─ LobbyService.setReady → reevaluateCountdown
Все готовы и состав ≥ 1
   └─ startCountdown: countdownEndsAt = now + 15, клиенты рисуют цифры
   ├─ кто-то снял «Готов» / вышел → cancelCountdown, таймер гаснет
   └─ 15 c истекли или хост нажал «Старт сейчас»
        └─ LobbyService.startMatch → phase = Loading
             └─ MatchService.start:
                  fadeOut → PivotTo(SurfaceSpawn_N) для каждого → AtmosphereService «Surface»
                  → SoundController: эмбиент джунглей → fadeIn → phase = InMatch
```

Смена хоста: при выходе хоста `leave()` передаёт роль первому в очереди и пишет об этом в тост.
Режим `Friends` проверяет `Player:IsFriendsWith(hostUserId)`; в Studio проверка отключена
(`RunService:IsStudio()`), иначе режим «Только друзья» не протестировать.

---

## 7. Чек-лист приёмки этапа 1

| Проверка | Ожидание |
|---|---|
| `Play`, один игрок | панель снизу, персонаж стоит в комнате ожидания, в Output все ориентиры «ок» |
| «Готов» в одиночку | таймер 15 → 14 → … → матч начинается, экран темнеет, игрок на поверхности у люка |
| «Старт сейчас» (хост) | матч начинается сразу, без ожидания таймера |
| Двое игроков, готов только один | таймера нет, второй слот «не готов» |
| Двое игроков, готовы оба | таймер идёт; если один снял «Готов» — таймер гаснет |
| Выход хоста | через ~1 c в панели новый ★ хост |
| Пятый игрок | сервер отвечает тостом «Лобби заполнено (4/4)» |
| Смерть в лобби | респавн на `LobbySpawn_N`, панель на месте (не пропала) |
| Спам кнопкой | не больше ~5 команд в секунду доходит до сервера (`AntiExploit`), ошибок в Output нет |
| Звук | в лобби — радио-помехи, после старта — сверчки и далёкая артиллерия, без щелчков |
| Свет | лобби тёплое, поверхность — холодная ночь с туманом; переход плавный за ~2 c |

---

## 8. Что уже готово под этапы 2–5 (крючки)

- `Config.PLAYER` — скорости, HP, прыжок; `Config.ATMOSPHERE.Tunnels/Underwater` — профили света.
- `AtmosphereService.applyZone("Tunnels" | "Underwater")` — один вызов из зоны/воды.
- `SoundController.play("Pistol_Fire")` — разовый звук (сам клонирует петли).
- `CameraFx.shake(1.2, 0.35)` — тряска камеры для выстрела/взрыва/скримера.
- `MatchService.returnToLobby(roster)` и `LobbyService.returnToLobby()` — возврат после смерти/концовки.
- `Net` уже знает все 17 Remote, `AntiExploit.consume(player, "pistol")` — готовый лимитер
  (например, не больше 3 выстрелов в секунду).
- `WorldService.getLandmark("Room_HQ")` — поиск любой детали карты по имени.

## 9. Исправленные баги (из приёмки шаблона)

| Баг | Где | Исправление |
|---|---|---|
| `Ground_W` вырожденная деталь `Size = [0, 4, 100]` (проём прижат к краю плиты) | `src/luau/02_constructors.lua` | `slab()` пропускает плиты ≤ 0.05 и предупреждает, `PrimaryPart` — первая реально созданная плита |
| `PrimaryPart` модели `Ground` указывал на несуществующую деталь на `Map_Extraction` | `src/data/scene.json` | переназначен на `Ground_E` (после пересборки `tools/build.sh` получится так же) |
| 34 тега сцены не были описаны в манифесте | `src/data/manifest.ts` | добавлены в `TAG_NOTES` (теперь описаны все 119) |
| `game/index.html` в корне репозитория ронял обязательный тест движка | `shared/engine-registry.json` | раздел задокументирован в `excluded` |

---

## 10. Как проверить синтаксис кода без Studio

```bash
cd roblox-tunnel-horror
npm i --no-save luau-parser
node -e "const{parse}=require('luau-parser'),fs=require('fs'),path=require('path');
(function walk(d){for(const e of fs.readdirSync(d,{withFileTypes:true})){const f=path.join(d,e.name);
if(e.isDirectory())walk(f);else if(f.endsWith('.luau')){parse(fs.readFileSync(f,'utf8'));console.log('ok',f);}}})('studio');"
```

Все 16 файлов `studio/` проходят этот разбор (`luau-parser` — парсер Luau LSP, понимает
типизацию, `continue`, интерполяцию). Это проверка **синтаксиса**, а не типов: строгий
анализ типов делает Studio (`Script Analysis` → `--!strict` подчёркивает ошибки в редакторе).

---

## 11. Что добавил Этап 2

Этап 1 не переписан, только дополнен:

- `Config.STAGE2` — патроны/батарея/стамина/скорости/клавиши.
- `Net` — два новых RemoteEvent в контракте: `PlayerStats` (сервер→клиент) и
  `CombatFx` (сервер→клиент); доступ: `Net.playerStats()`, `Net.combatFx()`,
  `Net.firePistol()`, `Net.toggleFlashlight()`, `Net.crouchState()`.
- `MatchService` — `onMatchStart(cb)` / `onMatchEnd(cb)` и сброс `PlayerState`
  на старте и на возврате в лобби.
- `GameServer` — инициализирует 12 модулей (6 из этапа 1 + 6 из этапа 2).
- `Scaffold.luau` — создаёт `PlayerStats` и `CombatFx`, если их ещё нет.
- `Ui` — подсказка в матче теперь про этап 2 (`C`, `Ctrl`, `Shift`, `F`, ЛКМ, `R`).

Подробности, ассеты, баланс и чек-лист — в [`STAGE-2.md`](./STAGE-2.md) (и [`STAGE-3.md`](./STAGE-3.md)
для воды, кислорода и ловушек).

---

**Дальше:** команда «Следующий этап» → Этап 3 (подводные туннели с кислородом и ловушки
вьетнамцев), затем этапы 4–5.
