# Tunnel Rats ’67 — Этап 3: затопленные туннели, кислород, ловушки, вид от первого лица

Код лежит в [`studio/`](../studio). Предыдущие этапы: [`STAGE-1.md`](./STAGE-1.md) (лобби,
телепорт, атмосфера) и [`STAGE-2.md`](./STAGE-2.md) (пистолет на 7 патронов, фонарь,
ползание, стамина, HUD).

> Требование этапа: «подводные туннели (запас кислорода, эффекты воды) и три ловушки
> вьетнамцев на CollectionService». Всё это ниже — плюс вид от первого лица, который
> просил отдельно, и он уже включён по умолчанию.

---

## 1. Как играть от первого лица (короткий ответ)

1. Открываешь место в Studio → **Play** (F5). Всё, вид от первого лица уже включён:
   `Player.CameraMode = LockFirstPerson` ставят и сервер (`PlayerService`), и клиент
   (`FirstPersonController`), а `CameraMinZoomDistance = CameraMaxZoomDistance = 0.5`
   не даёт колесом мыши «выпрыгнуть» в третий вид.
2. Управление как в обычном шутере от первого лица: **WASD + мышь**, `ЛКМ` — выстрел,
   `F` — фонарь, `R` — перезарядка, `C` — ползти, `Ctrl` — присесть, `Shift` — бежать,
   `E` — подобрать/обезвредить, `1`/`2` — пистолет/фонарь.
3. Хочешь, чтобы первый вид включался ещё до скриптов (например, для теста без кода):
   выбери в Explorer `StarterPlayer` → Properties →
   `CameraMode = LockFirstPerson`, `CameraMinZoomDistance = 0.5`, `CameraMaxZoomDistance = 0.5`.
   Значения дублируют `Config.CAMERA`, поэтому ничего не сломается.
4. Проверить мультиплеер в Studio: **Test → Clients and Servers → 2 players** → Play.
   Каждый клиент видит свой первый вид, свои патроны и свой кислород.
5. Хочешь третий вид для отладки карты: в `Config.CAMERA` поставь `firstPerson = false`
   (или в консоли `Players.LocalPlayer.CameraMode = Enum.CameraMode.Classic`).

Что ещё делает первый вид, кроме фиксации камеры: FOV 70 → 76 на беге → 63 под водой
(плавно, `Config.CAMERA`), голова и шляпы локального персонажа гасятся, чтобы не
перекрывать обзор, а покачивание камеры и наклон в приседе/ползании остаются из этапа 2.

---

## 2. Что нового в Explorer

```
ServerScriptService/GameServer/Services     ← +2 модуля
├── OxygenService   (ModuleScript)  вода, кислород, воздушные карманы, утопление
└── TrapService     (ModuleScript)  пунджи, растяжка с гранатой, нора с пауками

ReplicatedStorage/Remotes                   ← +2 RemoteEvent (их создаст Scaffold)
├── OxygenUpdate    (S→C)  «погрузился / всплыл / воздуха 35 % / нет воздуха / утонул»
└── TrapTriggered   (S→C)  «сработали пунджи / растяжка / нора / растяжку обезвредили»

StarterPlayer/StarterPlayerScripts/ClientBootstrap/Modules   ← +3 модуля
├── FirstPersonController (ModuleScript)  LockFirstPerson, FOV, скрытие головы
├── UnderwaterController  (ModuleScript)  муть, пузыри, приглушение звука, предупреждения
└── TrapController        (ModuleScript)  тряска камеры, звук из точки, вспышка, тосты
```

Ничего дорисовывать в карте не нужно: вода, воздушный карман и все шесть ловушек уже есть
в `Map_Underwater` и `Workspace/Traps` (их создал `builder.lua`), вместе с тегами и атрибутами.

---

## 3. Вода и кислород

| Объект (Explorer) | Тег | Что делает |
|---|---|---|
| `Workspace/Map_Underwater/WaterVolumes/Water_FloodedHall` (72×8×8) | `WaterVolume` | затопленный зал, поверхность на `SurfaceY = -38` |
| `Water_SlopeDown`, `Water_SlopeUp`, `Water_SecretCrawl` | `WaterVolume` | наклонные проходы и секретный лаз под водой |
| `Workspace/Map_Underwater/AirPocket` | `AirPocketModel` | карман воздуха: внутри кислород восстанавливается |
| `Workspace/Map_Tunnels/Corridors/*_Crawl/CrawlZone` | `CrawlZone` (`ForceCrawl = true`) | низкий лаз: клиент сам укладывает игрока ползком |

Логика (сервер, `OxygenService`, 5 тиков/с):
1. Если **голова** персонажа внутри объёма воды ниже `SurfaceY` — игрок под водой.
2. Кислород тает `1 c` в секунду; на поверхности и в воздушном кармане возвращается
   со скоростью 26 ед/с (~3 секунды до полного).
3. На 60 %, 35 % и 15 % остатка сервер шлёт предупреждение (`OxygenUpdate kind="warn"`),
   клиент показывает тост и звук «Water_Drowning».
4. На нуле — 11 HP/с, каждые 4 c напоминание «Нет воздуха! Всплывай!».
5. Под водой скорость ходьбы ×0.72 (`Config.STAGE3.envSpeedMultiplier`), прыжок остаётся —
   выбраться из затопленного зала можно.

Клиент (`UnderwaterController`, только у этого игрока):
- туман подводится к `Config.ATMOSPHERE.Underwater` (FogEnd 18), добавляется
  `ColorCorrectionEffect UnderwaterTint` + `BlurEffect UnderwaterBlur`;
- на все `SoundGroup` вешается `EqualizerSoundEffect UnderwaterLowpass` — весь мир глухой;
- играют `Water_Splash` / `Water_Submerge` / `Water_SwimLoop` / `Water_Emerge`;
- у головы появляются пузыри (`ParticleEmitter WaterBubbles`, живут только локально).

HUD: в левой панели появляется строка **ВОЗ** (видна, когда ты под водой или баллон не полон),
ниже 25 % — краснеет.

---

## 4. Три ловушки вьетнамцев (`CollectionService`)

Все ловушки — модели с тегом и атрибутом `Armed`; сервер слушает `Touched` на их
`TouchTrigger`, срабатывает только на **живого участника матча**, бьёт по своим атрибутам
`Damage` / `BlastRadius`, перезаряжается и рассылает `TrapTriggered` клиентам.

| Ловушка | Тег / объект | Что происходит | Перезарядка |
|---|---|---|---|
| **Пунджи** | `Trap_PunjiPit` (`Trap_PunjiPit_1/_2`) | крышка (`Lid`) проваливается, 60 HP, **кровотечение 30 c** (−1.2 HP/с, снимает аптечка) | 40 c |
| **Растяжка с гранатой** | `Trap_Tripwire` (`Trap_Tripwire_1/_2`) | щелчок проволоки (`Trap_TripwireSnap`), взрыв: урон 80 в центре и до 45% на краю радиуса 10, вспышка `PointLight` | 75 c |
| **Нора с пауками** | `Trap_SpiderHole` (`Trap_SpiderHole_1/_2`) | крышка (`HatchLid`) откидывается, 25 HP, тряска и звук `Trap_SpiderHoleOpen`, шёпот `Monster_Crawl` | 50 c |

**Обезвредить растяжку** — единственный «мирный» путь: у гранаты (`Grenade_Body`, тег
`DefusePoint`) есть `ProximityPrompt` «Обезвредить растяжку» (`E`, держать 1.6 c).
После этого ловушка молчит до конца матча, а провод становится полупрозрачным.
На старте нового матча `TrapService.resetAll()` возвращает все ловушки в исходное состояние
(крышки, провода, `Armed = true`, `Defused = false`).

Клиент (`TrapController`): тряска камеры (сильнее, если ты в радиусе), звук из точки,
вспышка в глазах через `ColorCorrectionEffect TrapFlash`, хитмаркер и тост жертве.

---

## 5. Обновление проекта (если этапы 1–2 уже собраны)

1. **Remote.** Запусти `studio/tools/Scaffold.luau` в Command Bar — он добавит `OxygenUpdate`
   и `TrapTriggered`, не трогая существующие.
2. **Config / Net** замени на новые версии (в них `Config.CAMERA`, `Config.STAGE3`,
   новые поля пакета `PlayerStats` и два Remote).
3. **Сервер.** В `ServerScriptService/GameServer/Services` добавь `OxygenService` и `TrapService`;
   замени `GameServer`, `PlayerState`, `SurvivalService`, `PickupService`, `PlayerService`
   (в `PlayerState` появились кислород/кровотечение, в `SurvivalService` — замедление в воде,
   урон от кровотечения и корректный хитбокс ползания для R6, в `PickupService` аптечка
   останавливает кровотечение, `PlayerService` включает первый вид).
4. **Клиент.** В `ClientBootstrap/Modules` добавь `FirstPersonController`,
   `UnderwaterController`, `TrapController`; замени `ClientBootstrap`, `SoundController`
   (`playAt`, `setMuffle`), `PlayerHud` (строка ВОЗ), `PlayerController` (низкие лазы),
   `WeaponController`, `Ui`.
5. Запусти Play. В Output должно появиться:

```
[OxygenService] готов: 4 объёмов воды, 1 воздушных карманов, кислород 78 c, утопление 11 HP/с
[TrapService] готов: пунджи 2, растяжки 2, норы 2 (перезарядка 40/75/50 c)
[FirstPersonController] готов: вид от первого лица, FOV 70 (76 бег, 63 вода)
[UnderwaterController] готов: муть, пузыри, приглушение звука, предупреждения о воздухе
[TrapController] готов: пунджи, растяжка, нора с пауками (тряска, звук, вспышка)
```

6. (Не обязательно, но полезно) `StarterPlayer.CameraMode = LockFirstPerson`,
   `CameraMaxZoomDistance = 0.5` — чтобы первый вид был даже до инициализации скриптов.

---

## 6. Баланс (`Config.STAGE3` и `Config.CAMERA`)

| Параметр | Значение | Смысл |
|---|---|---|
| `oxygenMax` | 78 | полный баллон (чуть больше минуты под водой) |
| `refillPerSecond` | 26 | восстановление на поверхности |
| `drownDamagePerSecond` | 11 | урон без воздуха (≈9 c до смерти) |
| `warnThresholds` | 0.6 / 0.35 / 0.15 | когда сервер предупреждает |
| `envSpeedMultiplier` | 0.72 | замедление в воде |
| `traps.punji.damage` / `bleedSeconds` | 60 / 30 | пунджи и кровотечение |
| `traps.tripwire.damage` / `radius` | 80 / 10 | взрыв растяжки |
| `traps.spiderhole.damage` | 25 | нора с пауками |
| `bleedDamagePerSecond` | 1.2 | кровопотеря |
| `defuseHoldTime` | 1.6 | сколько держать E на растяжке |
| `CAMERA.fov` / `sprintFov` / `underwaterFov` | 70 / 76 / 63 | поле зрения |

---

## 7. Что считает сервер (античит)

| Событие | Где решается |
|---|---|
| Погружение | сервер: позиция головы внутри объёма `WaterVolume` |
| Кислород, урон, смерть | сервер (`OxygenService`), клиент получает только числа |
| Урон ловушек | сервер: `Touched` на `TouchTrigger`, `Damage` берётся из атрибута модели |
| Обезвреживание | сервер: `ProximityPrompt.Triggered` (нельзя вызвать из эксплойта «издалека» без подсказки) |
| Скорость в воде | сервер: `PlayerState.envSpeedMult` → `SurvivalService.applyStance` |
| Первый вид | камера клиента, но урон/патроны/кислород всё равно серверные |

Клиент не может: «выключить» кислород, отменить урон ловушки, подобрать предмет на
расстоянии, разогнаться под водой — все эти значения приходят с сервера.

---

## 8. Чек-лист приёмки этапа 3

| Проверка | Ожидание |
|---|---|
| Запуск | сразу вид от первого лица, колесо мыши не отдаляет |
| Вход в затопленный зал | звук всплеска, муть и синева, пузыри у лица, мир глухой, строка ВОЗ появилась |
| Кислород | падает примерно 1 ед/с, на 60/35/15 % — тосты и звук |
| Ноль кислорода | «Нет воздуха! Всплывай!», HP тает, экран трясёт |
| Выход из воды | муть и глухость уходят за ~0.7 c, играет `Water_Emerge`, ВОЗ восстанавливается |
| Воздушный карман | внутри `AirPocket` кислород растёт, тост «Воздушный карман — можно дышать» |
| Низкий лаз | при входе в `CrawlZone` персонаж сам ложится, встать внутри нельзя (снова уложит) |
| Пунджи | крышка проваливается, 60 HP, кровь тикает, аптечка останавливает кровь |
| Растяжка | щелчок → взрыв, вспышка, тряска, урон зависит от расстояния |
| Обезвреживание | `E` на гранате 1.6 c → «Растяжка обезврежена», больше не срабатывает |
| Нора с пауками | крышка откидывается, 25 HP, шёпот и тряска |
| Два игрока | у каждого свой кислород и своя вода; взрыв растяжки слышит и трясёт обоих |
| Возврат в лобби | вода/муть исчезают, HUD скрыт, ловушки перезаряжены на новый матч |
| Спам ловушек | перезарядка не даёт убить одного игрока бесконечно, Output чист |

---

## 9. Тонкости, если что-то выглядит не так

| Симптом | Причина / лечение |
|---|---|
| Не видно воды | части `WaterVolume` были `Transparency = 1`, их «одевает» `OxygenService`; проверь, что модуль инициализирован и есть тег `WaterVolume` |
| Кислород не тратится | голова выше `SurfaceY` (-38) — ты стоишь «по грудь»; или в модели `AirPocket` |
| Вода видна, но не влияет | у части нет атрибута `DrainsOxygen = true` (или он `false`) |
| Муть осталась после всплытия | `UnderwaterController` не инициализирован в `ClientBootstrap`, либо `OxygenUpdate` не создан (запусти Scaffold) |
| Ловушка не срабатывает | нет тега `Trap_PunjiPit` / `Trap_Tripwire` / `Trap_SpiderHole` или нет `TouchTrigger` внутри модели (см. предупреждения `TrapService` в Output) |
| Ловушка бьёт «в лобби» | не должно: `canTriggerFor` требует `inMatch`; проверь, что матч действительно начался |
| Растяжка не обезвреживается | у `Grenade_Body` нет тега `DefusePoint` (промпт вешается именно на него) |
| Камера всё равно отдаляется | кто-то поставил `CameraMode` в Classic на клиенте: проверь `Config.CAMERA.firstPerson` и `StarterPlayer.CameraMode` |
| Смерть в матче возвращает в лобби | респавн «по матчу» (на входе в туннель, со счётом смертей) — задача этапа 5; пока Roblox использует обычный `SpawnLocation` |
| Под водой слишком темно | `Config.ATMOSPHERE.Underwater.brightness`/`blurSize`, профиль применяется клиентом из того же конфига |

---

## 10. Крючки для этапа 4

- `OxygenService.wetAt(position)` — готовая проверка «в воде ли точка» (пригодится монстру и призраку).
- `TrapService.resetAll()` и `onMatchStart` — так же будут спавниться вьетнамцы и монстр.
- `Net.combatFx` уже умеет `shot` — вьетнамцы будут стрелять теми же пакетами, что и игрок.
- `PlayerState.bleeding` / `oxygen` / `underwater` уже в пакете `PlayerStats` — ИИ сможет
  реагировать на «раненый игрок», «игрок под водой», «игрок со включённым фонарём».
- `Config.NAMES.ambience.Underwater` и `SoundController.setMuffle` — звук под водой для ИИ-сцен.

## 11. Что добавил Этап 4

Этап 3 не переписан, только дополнен:

- `Config.STAGE4` — параметры вьетнамцев (`vc`) и Монстра (`monster`).
- `Net` — Remote `MonsterEvent`; `CombatService.onShot` — событие выстрела, которое слушает ИИ.
- `PlayerState` — `forcedFlicker` (Монстр рядом заставляет фонарь мерцать; в пакете это
  то же поле `flicker`, поэтому HUD и фонарик рисуют мерцание без доработок).
- Новые модули: `NpcFactory`, `EnemyService`, `MonsterService` (сервер) и `EnemyController`
  (клиент — трассеры, вспышки, шаги, сердцебиение, гул).

Подробности — в [`STAGE-4.md`](./STAGE-4.md).

---

**Дальше:** команда «Следующий этап» → Этап 5: минимум 5 скримеров на готовых `ScareTrigger`,
звуковой менеджер, финальный HUD и концовки.
