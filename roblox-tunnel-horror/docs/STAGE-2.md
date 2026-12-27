# Tunnel Rats ’67 — Этап 2: игрок, камера, фонарик, пистолет, выносливость

Код лежит в [`studio/`](../studio), этап 1 — в [`STAGE-1.md`](./STAGE-1.md). Ничего из
этапа 1 не сломано: файлы только дополнены (см. «Что изменилось в файлах этапа 1»).

> Требование этапа: «при старте выдаются ровно 2 предмета — старый пистолет на 7 патронов
> без запаса и фонарик на 2–3 минуты; приседание/ползание; выносливость». Всё это ниже,
> плюс серверная защита: патроны, батарея и попадания считаются **только на сервере**.

---

## 1. Что нового в Explorer

```
ServerScriptService/GameServer/Services          ← +6 модулей
├── PlayerState        (ModuleScript)  патроны/батарея/стамина/стойка + пакеты PlayerStats
├── LoadoutService     (ModuleScript)  ровно 2 Tool на старте матча, анти-чит по Backpack
├── SurvivalService    (ModuleScript)  стойки, спринт, выносливость, хитбокс ползания
├── CombatService      (ModuleScript)  выстрел, перезарядка, урон, отдача через CombatFx
├── FlashlightService  (ModuleScript)  заряд фонаря, мерцание, автоотключение
└── PickupService      (ModuleScript)  патроны/батарейки/аптечки, лут-точки (LootSpawn)

ReplicatedStorage/Remotes                        ← +2 RemoteEvent
├── PlayerStats        (RemoteEvent, S→C)  аммо, магазин, запас, батарея, flicker, стамина,
│                                          стойка, спринт, кровотечение, HP, inMatch
└── CombatFx           (RemoteEvent, S→C)  shot / empty / reload / reloaded / hitmarker / flashlight

StarterPlayer/StarterPlayerScripts/ClientBootstrap/Modules   ← +6 модулей
├── LocalPlayerState     (ModuleScript)  последний пакет PlayerStats
├── PlayerHud            (ModuleScript)  HP, стамина, стойка, 7 точек патронов, батарея, хитмаркер
├── PlayerController     (ModuleScript)  C/Ctrl/Shift, камера (bobbing), шаги, дыхание
├── AnimationController  (ModuleScript)  ползание, удержание пистолета/фонаря, отдача
├── FlashlightController (ModuleScript)  SpotLight в Handle, мерцание, щелчок
└── WeaponController     (ModuleScript)  ЛКМ, отдача камеры, вспышка, трассер, R — перезарядка
```

Используются уже существующие Remote из контракта builder.lua:
`FirePistol` (C→S: `{action = "fire" | "reload", direction = Vector3}`),
`ToggleFlashlight` (C→S: `boolean`), `CrouchState` (C→S: `{stance, sprint}`).

---

## 2. Ассеты для этапа 2 (Creator Store → точные имена)

### 2.1 Инструменты (без них ничего не стреляет и не светит)

| Искать | Имя | Куда | Обязательно внутри |
|---|---|---|---|
| `M1911` / `Colt 1911 pistol` | `Pistol` | `ReplicatedStorage/Assets/Tools/Pistol` (Tool) | `Handle` (BasePart, **RequiresHandle = true**), опционально `MuzzleAttachment`, `ParticleEmitter` с именем `MuzzleFlash` и `MuzzleSmoke` в Handle |
| `Flashlight` / `Tactical flashlight` | `Flashlight` | `ReplicatedStorage/Assets/Tools/Flashlight` (Tool) | `Handle` |

Ничего дополнительно вставлять не нужно: клиент сам создаёт `PointLight MuzzleLight`
в Handle пистолета и `SpotLight FlashlightBeam` + `PointLight FlashlightSpill` в Handle
фонарика (и убирает их, когда предмет убран из рук).

### 2.2 Анимации (в `ReplicatedStorage/Animations`, уже созданы builder.lua)

| Animation | Что ставить | Где используется |
|---|---|---|
| `Player_Crawl` | `crawl animation R15` (Toolbox) | ползание по лазу |
| `Player_PistolHold` | `pistol idle R15` | когда пистолет в руках |
| `Player_PistolFire` | `pistol shoot recoil` | каждый выстрел |
| `Player_FlashlightHold` | `hold flashlight idle` | когда фонарик в руках |

Пустой `AnimationId` — не ошибка: модуль предупредит в Output и продолжит работу
(шаги, камера, оружие и свет от анимаций не зависят).

### 2.3 Звуки (уже созданы builder.lua в `SoundService`, менять только `SoundId`)

`Pistol_Fire`, `Pistol_EmptyClick`, `Flashlight_Click`, `Flashlight_Flicker`,
`Footstep_Dirt`, `Crawl_Loop`, `Breath_Heavy`, `Item_Pickup`.

---

## 3. Обновление проекта (если этап 1 уже собран)

1. **Remote.** Запустите `studio/tools/Scaffold.luau` в Command Bar ещё раз — он добавит
   только недостающие `PlayerStats` и `CombatFx` (существующие не тронет).
2. **Сервер.** Положите в `ServerScriptService/GameServer/Services` шесть новых
   `ModuleScript`: `PlayerState`, `LoadoutService`, `SurvivalService`, `CombatService`,
   `FlashlightService`, `PickupService` (содержимое — из `studio/ServerScriptService/Services/*.luau`).
3. **`GameServer`** замените на новую версию: он теперь инициализирует 12 модулей в правильном
   порядке (см. шапку файла).
4. **`MatchService`** замените на новую версию: появились `onMatchStart`/`onMatchEnd`
   и сброс `PlayerState` на старте/возврате матча.
5. **`Config`** и **`Net`** замените на новые версии (`Config.STAGE2`, новые Remote).
6. **Клиент.** В `StarterPlayerScripts/ClientBootstrap/Modules` добавьте шесть модулей
   из `studio/StarterPlayer/StarterPlayerScripts/Modules/`:
   `LocalPlayerState`, `PlayerHud`, `PlayerController`, `AnimationController`,
   `FlashlightController`, `WeaponController`; `Ui`, `SoundController` и сам
   `ClientBootstrap` тоже замените на новые версии.
7. **Инструменты.** Убедитесь, что `ReplicatedStorage/Assets/Tools/Pistol` и `…/Flashlight`
   существуют и являются `Tool` с `Handle`. В лобби предметы не выдаются — только в матче.

Запуск: `Play`, дождаться печати в Output:

```
[PlayerState] готов: патроны 7, батарея 150 c, стамина 100
[LoadoutService] готов: 2 предмета на старте (Pistol, Flashlight)
[SurvivalService] готов: стойки Stand/Crouch/Crawl, спринт с 12 стамины
[CombatService] готов: магазин 7 патронов, кулдаун 0.42 c, урон 34
[FlashlightService] готов: заряд 150 c, мерцание ниже 20%
[PickupService] готов: патроны/батарейки/аптечки на ProximityPrompt, лут-точки роллятся на матч
```

---

## 4. Управление

| Клавиша | Действие |
|---|---|
| `C` | ползти / встать (скорость 5.5, хитбокс 2×1.2×2, прыжок запрещён) |
| `LeftCtrl` | присесть / встать (скорость 8) |
| `LeftShift` | бежать, удерживать (24 studs/s, тратит 18 стамины/с) |
| `F` | фонарик вкл/выкл (только если фонарь в руках) |
| `ЛКМ` | выстрел (только если пистолет в руках) |
| `R` | перезарядка из запаса |
| `1` / `2` | выбрать пистолет / фонарик (стандартные слоты Roblox) |
| `E` | подсказки: вход в лобби, подбор патронов/батареек/аптечек |

---

## 5. Баланс (`Config.STAGE2`, менять только там)

| Параметр | Значение | Смысл |
|---|---|---|
| `magazine` | 7 | ровно 7 патронов, как в задании |
| `reserveStart` / `reserveMax` | 0 / 14 | на старте запаса нет; больше 14 не набрать |
| `ammoPickupAmount` | 3 | сколько даёт один ящик патронов |
| `reloadTime` / `fireCooldown` | 1.15 / 0.42 | перезарядка и темп стрельбы |
| `damage` / `headMultiplier` | 34 / ×3 | тело 3 выстрела, голова 1 выстрел (у NPC 100 HP) |
| `range` | 120 | дальность Raycast, дальше туннель не «просвечивается» |
| `batterySeconds` / `batteryMax` | 150 / 240 | 2.5 минуты света, батарейки добирают заряд |
| `batteryPickupSeconds` | 60 | +1 минута света с батарейки |
| `flickerBelow` | 0.2 | ниже 20% (48 c) фонарь мерцает |
| `stamina` / `sprintDrainPerSecond` | 100 / 18 | ~5.5 c непрерывного бега |
| `regenPerSecond` / `regenDelay` | 12 / 1.2 | восстановление через 1.2 c после бега |
| `speeds` | 16 / 8 / 5.5 / 24 | стоя / присед / ползком / бег |

---

## 6. Что именно считает сервер (античит)

| Действие клиента | Проверка на сервере |
|---|---|
| `FirePistol {action="fire"}` | в матче, жив, пистолет **в руках**, не перезаряжается, `lastShotAt + fireCooldown`, `ammo > 0`; начало луча — из головы персонажа, длина — из Config, свои не получают урон |
| `FirePistol {action="reload"}` | в матче, жив, есть запас, магазин не полон → `reloadEndsAt` |
| `ToggleFlashlight` | в матче, фонарь в руках, `battery > 0` |
| `CrouchState {stance, sprint}` | допустимые стойки, спринт только стоя и при стамине > 12 |
| всё вместе | `AntiExploit.consume` — 12 запросов с refill 5/с на канал, лишнее отбрасывается |

Плюс: `LoadoutService` уничтожает любой `Tool`, которого нет в разрешённом списке, а
`PickupService` работает только через `ProximityPrompt.Triggered` (серверное событие), поэтому
подобрать предмет «издалека» нельзя.

---

## 7. Чек-лист приёмки этапа 2

| Проверка | Ожидание |
|---|---|
| Старт матча | в хотбаре ровно 2 предмета: `Pistol` (7) и `Flashlight`; HUD внизу: HP/стамина слева, точки патронов и батарея справа |
| 7 выстрелов | каждая ЛКМ — выстрел, отдача камеры, вспышка, трассер, звук; на 8-й — щелчок и красный счётчик |
| Стрельба без патронов | `Pistol_EmptyClick`, надпись «Патронов нет — ищите ящики…», счётчик мигает |
| Ящик патронов (`AmmoBox_Storage`) | E → «+2 патрона в запас», ящик исчезает, `R` перезаряжает, точки заполняются |
| Фонарь | `F` → щелчок, конус света вперёд; `2` без фонаря в руках — «Фонарик не в руках» |
| Разряд | через 2.5 минуты света фонарь гаснет сам с сообщением; ниже 20% — мерцает и трещит |
| Батарейка | `BatteryPickup_Storage` → «+35 c заряда фонаря» |
| Ползание | `C` → камера опускается, скорость 5.5, в лаз 3.5×3.2 пролезаешь, прыжок не работает |
| Присед | `Ctrl` → камера ниже, скорость 8 |
| Спринт | `Shift` → 24 studs/s, стамина тает, при 0 — сообщение и переход на шаг; через 1.2 c восстанавливается |
| Двое игроков | каждый видит выстрелы другого (трассер + звук), урон по своим не проходит, патроны у каждого свои |
| Смерть в матче | после респавна снова выдаются 2 предмета, HUD обновился |
| Возврат в лобби | предметы исчезают, HUD скрыт, панель лобби на месте |
| Спам ЛКМ | сервер режет по `fireCooldown` и rate limit — в Output ни одной ошибки |

---

## 8. Тонкости, если что-то выглядит не так

| Симптом | Причина / лечение |
|---|---|
| Персонаж «проваливается» при ползании | хитбокс R6 не любит уменьшения `HumanoidRootPart`: поставьте `Config.STAGE2.crawlRootSize = Vector3.new(2, 2, 1)` и `crawlHipHeight = 1` |
| Фонарь светит не туда | у `Handle` фонарика ось `Front` смотрит не вперёд: поверните `Handle` в редакторе или поменяйте `Face` у `SpotLight FlashlightBeam` в `FlashlightController` |
| Нет вспышки у ствола | у `Pistol.Handle` нет `PointLight`/`ParticleEmitter` — клиент создаёт свет сам, частиц `MuzzleFlash` не будет |
| Анимации не играют | пустой `AnimationId`; смотрите Output (там предупреждение по каждому имени) |
| Свет виден только своему игроку | так и задумано (локальный `SpotLight`): ноль репликации и никакого «фонаря сквозь стены». Если нужен видимый всем — отдельная задача этапа 4 (фонарь как детектор монстра) |
| «Пистолет не в руках» при стрельбе | инструмент должен быть выбран в хотбаре (слот 1), а не лежать в Backpack |

---

## 9. Крючки для этапа 3

- `PlayerState.bleeding` уже есть в пакете — ловушки просто ставят флаг, а HUD сам рисует
  красную рамку.
- `PickupService` умеет выдавать любые предметы через атрибуты (`Amount`, `Charge`, `Heal`).
- `SurvivalService` держит стойку и хитбокс: `CrawlZone` (тег лаза) сможет принудительно
  включать ползание одной строкой.
- `MatchService.onMatchStart/onMatchEnd` — точка спавна врагов и ловушек на матч.
- `AtmosphereService.applyZone("Tunnels"|"Underwater")` и `SoundController.setZone` — включаются
  одной строкой при входе в воду (этап 3).

## 10. Что добавил Этап 3

Этап 2 не переписан, только дополнен:

- `Config.CAMERA` (первый вид, FOV) и `Config.STAGE3` (кислород, вода, три ловушки).
- `Net` — два Remote: `OxygenUpdate`, `TrapTriggered`; в пакет `PlayerStats` добавлены
  `oxygen`, `oxygenMax`, `underwater`, `depth`.
- `PlayerState` — кислород, кровотечение (`bleedUntil`), `envSpeedMult`; `SurvivalService`
  умножает скорость на `envSpeedMult` (вода) и снимает HP при кровотечении, а хитбокс
  ползания теперь корректен и для R6 (R6 не поддерживает `HipHeight`).
- `PickupService` — аптечка заодно останавливает кровотечение.
- `PlayerHud` — строка **ВОЗ** (кислород), появляется под водой и при неполном баллоне.
- `PlayerController` — низкие лазы (`CrawlZone`, `ForceCrawl`) сами укладывают игрока ползком.
- `SoundController` — `playAt(name, position, volume)` и `setMuffle(on)`.

Подробности — в [`STAGE-3.md`](./STAGE-3.md).

---

**Дальше:** команда «Следующий этап» → Этап 4: ИИ вьетнамцев (PathfindingService + Raycast,
реакция на свет и выстрелы, 2–3 выстрела, 1 в голову) и редкий Монстр.
