# Этап 6 — хаб на 30, отряд на 4, солдаты, NPC и ловушки

## Модели: Toolbox не нужен

Все новые модели полностью процедурные. Для них не требуется искать меши или аксессуары Toolbox:

- `ServerStorage/PlayerModels/Soldier_1_Lead` — командир / Tunnel Rat: каска, бинокль, карта;
- `ServerStorage/PlayerModels/Soldier_2_Medic` — медицинская сумка, крест, повязка;
- `ServerStorage/PlayerModels/Soldier_3_RTO` — рация, антенна, гарнитура;
- `ServerStorage/PlayerModels/Soldier_4_Heavy` — большой ранец, гранаты, патронташ;
- `ServerStorage/Enemies/NPC_Vietcong_Scout` — `Nón lá`, АК-47;
- `ServerStorage/Enemies/NPC_Vietcong_Guard` — `Mũ cối`, СКС;
- `ServerStorage/Enemies/NPC_Vietcong_Sapper` — повязка, `Khăn rằn`, мачете и ТТ.

Модели собираются из `BasePart`, `Motor6D` и `WeldConstraint`; у NPC сохраняются отдельные хитбоксы
`Head`, `Torso`, `Left Arm`, `Right Arm`, `Left Leg`, `Right Leg`. Если позже хочется заменить procedural-модель
на authored-меш, ищите в Toolboxkeywords: `R6 character`, `Vietnam soldier low poly`, `Vietcong NPC`,
`AK-47 low poly`, `SKS rifle`, `TT pistol`, `machete`, `non la hat`, `boonie cap`.
Замена необязательна: пустые заготовки не оставляются.

Текстуры soldiers используют встроенный texture asset с `ResampleMode = Enum.ResampleMode.Pixelated`
и дополнительную геометрическую грязь. Это не требует внешнего Texture ID; authored textured-меш можно
подставить в шаблон в Studio без изменения роли или мультиплеерного кода.

## Установка в Studio

1. Выполните `src/data/builder.lua` в Command Bar (карта и старые пять концовок сохраняются).
2. Вставьте `studio/tools/Scaffold.luau` в Command Bar. Он создаёт `ServerScriptService/Systems`,
   `ServerStorage/PlayerModels`, `ServerStorage/Enemies` и `Workspace/Traps`.
3. Скопируйте ModuleScripts из `studio/ServerScriptService/Systems/` в `ServerScriptService/Systems`.
4. Скопируйте остальные ModuleScripts из `studio/` поexisting путям этапов 1–5.
   `GameServer.server.luau` должен остаться Script с дочерней папкой `Services`.
5. Перезапустите Play. `GameServer` сам вызывает `VietnamNpcModels.install()`,
   `SoldierMorphSystem.init(MatchService)` и `TrapService.init(MatchService)`.

Не инициализируйте одновременно старый `LobbyService`/`TrapService` и новые системы: они являются
facade к `Systems/LobbyManager` и `Systems/TrapSystem`.

## Лобби и мультиплеер

- `Workspace/Map_Lobby` содержит 30 точек `LobbySpawn_1..30` (сетка 5×6), свободную камеру `Classic`.
- Отряд ограничен 4 игроками; роли `Боец 1..4`, готовность, кик, выход и хостовая кнопка
  `Начать высадку` проверяются на сервере.
- `ServerBrowserFrame` обновляется при создании, вступлении, выходе, кике и смене режима.
- Режимы `Публичное` и `Только для друзей`; друзья проверяются через `Player:IsFriendsWithAsync`.
  Пароль — ровно четыре цифры. В Studio при недоступном Friends API разрешён локальный тест режимa.
- `GameConfig.MatchPlaceId = 0`, `UsePlaceTeleport = false`: Studio и текущий плейс используют
  `MapGenerator:GenerateDungeon()` и `Map_Surface`.
- Для production укажите ID плейса и включите `UsePlaceTeleport`. Сервер вызывает
  `TeleportService:ReserveServer` + `TeleportOptions` и `TeleportToPrivateServer` с `TeleportData`
  (`roleList` и `roles`). В приватном сервере комната и роли восстанавливаются заново.

Проверка кооператива: `Test → Clients and Servers → 2 players` (и 4 для полной проверки ролей).
Проверьте, что каждый видит свой R6-морф, роли не смешиваются, готовность/кик работают, а после
возврата из любой из пяти концовок команда возвращается в хаб.

## Ловушки в `Workspace/Traps`

`TrapModels.ensureModels()` идемпотентно создаёт недостающие модели и не стирает authored-карту.
`TrapSystem` слушает теги и server-side `Touched`; урон и статус-effects не доверяются клиенту.

| Модель | Механика |
|---|---|
| `Trap_PunjiPit` | 35 урона, кровотечение и замедление 8 c, prompt «Вылезти / вытащить напарника» |
| `Trap_BambooWhip` | 40 урона, ползание 8 c, обезвреживание |
| `Trap_SpikedPendulum` | 50 урона, CameraShake; присед/ползание даёт уклонение |
| `Trap_TripwireGrenade` | фуз 1,2 c, радиус взрыва, оповещение врагов и Монстра, обезвреживание |
| `Trap_CartridgeSpike` | 30 урона, выстрел в ногу, хромота 8 c, одноразовая |
| `Trap_SpiderHole` | засада врага или ложная пугалка |
| `Trap_BambooViper` | яд 15 c, зелёный blur/ColorCorrection; Медик нейтрализует яд и лечит быстрее |
| `Trap_FalseCollapse` | обвал и временное перекрытие прохода |

Legacy `Trap_Tripwire`, `Trap_PunjiPit_*` и `Trap_SpiderHole_*` из этапа 3 продолжают работать.
`FirstPersonController` оставляет `Classic` в хабе и включает `LockFirstPerson` только в матче;
голова/каска и torso/руки скрываются локально через `LocalTransparencyModifier = 1` после морфа.

## Настройки, локализация и быстрый чат

### Тонкая настройка (`Shared/Settings.luau`)
Клиентская панель настроек (шестерёнка в левом верхнем углу) с slider-ами и переключателями:
громкости (master/ambience/sfx/jumpscare), FOV камеры, подсказки, подписи/тосты,
трёшка камеры, подсветка ролей в лобби. Настройки хранятся в `UserSettings`
(`Config.SETTINGS.storageKey`) — навсегда, и применяются сразу к живым системам:
`SoundManager.applySettings`, `FirstPersonController.applySettings`,
`Ui.setHintsVisible` / `setSubtitlesVisible` / `setLobbyHighlights`,
`CameraFx.setShakeEnabled`. Сервер настроек не читает — баланс остаётся в `Config`.

### Локализация (`Shared/Localization.luau`)
При заходе в игру появляется экран выбора языка (ru / en / uk). Выбор сохраняется
навсегда в `UserSettings` (`Config.LOCALIZATION.storageKey`). Словари интерфейса и
фраз быстрого чата живут в одном модуле; сервер всегда отправляет текст на
серверном языке, а клиент переключает его на свой через `Localization.t(key)`.

### Быстрый чат (`Modules/QuickChat.luau` + `Services/ChatService.luau`)
Функция для игроков с заблокированным чатом. Клиент отправляет **только индекс
фразы** (`Remotes/QuickChat`), сервер валидирует его, считает антиспам и раздаёт
всем пакет `{ userId, name, key }` — каждый клиент переводит текст на свой язык
и показывает в собственном окне чата (`GameUI/QuickChatWindow`), которое видно
даже при полном отключении встроенного чата. Фразы из `Config.QUICK_CHAT.phrases`.

### Антиспам (`Config.RATE_LIMIT.chat`)
- token bucket: `capacity` токенов, `refillPerSecond` в секунду;
- минимальный интервал между сообщениями: `cooldown` секунд;
- страйки: после `maxStrikes` быстрый чат блокируется на `muteSeconds`
  (сообщение «Быстрый чат временно заблокирован за спам» на языке игрока).

