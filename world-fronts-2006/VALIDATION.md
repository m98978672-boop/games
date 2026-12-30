# VALIDATION — World Fronts: 2006

Отчёт о фактически выполненных проверках. Все команды воспроизводимы из корня проекта.

## 1. Синтаксис Luau (все 45 файлов)

Инструмент: официальный компилятор Luau (`luau` 0.641, собран из исходников
`luau-lang/luau`). Каждый файл из `Source/` компилируется через `loadstring`
(полный разбор + компиляция байткода, без исполнения).

```
COMPILED=45 ERRORS=0 TOTAL=45
```

Дополнительно: `luau-analyze` (парсер + линтер) по каждому файлу —
0 синтаксических ошибок, 0 предупреждений линтера после очистки
(`ImportUnused`/`LocalUnused`/`Shadow` устранены или помечены).

| Группа файлов | Кол-во | Результат |
|---|---|---|
| `ReplicatedStorage/Shared` | 6 | компилируется |
| `ServerScriptService/ServerModules` | 20 | компилируется |
| `ServerScriptService/ServerScripts` | 7 | компилируется |
| `StarterPlayer/StarterPlayerScripts` | 12 | компилируется |
| **Итого** | **45** | **0 ошибок** |

## 2. Структура `.rbxlx`

Инструмент: `python3 tools/verify.py`.

```
== verify.rbxlx ==
  · RemoteEvents: 18 (client 14 + server 4)
  · ServerModules: 20
  · ServerScripts: 7 Script instances
  · StarterPlayerScripts: 12 instances
  · StarterGui: ScreenGui with 12 children
  · Source .lua files: 45; XML script instances: 45
  · RemoteEvent names used in code: 4

OK: structure valid, no errors
```

Проверяется: наличие DataModel-сервисов `Workspace`, `ReplicatedStorage`,
`ServerScriptService`, `ServerStorage`, `StarterGui`, `StarterPlayer`, `Lighting`;
наличие `World/Continents|Territories|Infrastructure|Roads|Decor`, `Units`, `Effects`;
все 20 серверных модулей, 7 серверных скриптов, 12 клиентских скриптов/модулей;
все 18 RemoteEvent; контейнеры HUD (`TopBar`, `TabBar`, `HintBar`), 8 панелей UI
(`Panel_map|territory|army|build|diplo|proposals|advisor|log`) и `MainMenu`
(у панелей есть `Header` и `Body`);
совпадение количества `.lua` файлов и `Script/LocalScript/ModuleScript` в XML
(45 = 45); отсутствие пустых `Source`.

## 3. Логика: оффлайн-симуляция серверных модулей

Инструмент: `python3 tools/sim/run_sim.py` (`tools/sim/`).
Настоящие Luau-модули из `Source/` исполняются против заглушек Roblox API
(`Instance`, `Vector3`, `CFrame`, `Color3`, `Enum`, `task`, `game`, `DataStoreService`
без доступа → проверяется fallback). Прогоняется полный boot `Main.server.lua`,
вход игрока, экономика, стройка, армия, бой и захват, дипломатия, предложения,
Advisor, AI, сохранение, снапшоты, `InternalChecks`.

```
=== SIM RESULT: 46 passed, 0 failed ===
SIM_STATUS=OK
```

Внутри симуляции также запускается игровой набор проверок:

```
PASS  internal_checks_all_pass     14 passed / 0 failed
```

Ключевые подтверждённые сценарии:

| Сценарий | Результат |
|---|---|
| Boot сервера: 40 территорий, 5 континентов, 10 регионов, 10 типов | OK |
| Граф карты полностью связен (40/40 достижимы) | OK |
| 6 AI-государств с равными условиями (2 территории, 6 юнитов) | OK |
| Игрок: 2 территории, 6 юнитов, стартовые 1200 Gold (армия бесплатна) | OK |
| Экономика: 10 тиков, нет отрицательных ресурсов, отчёт по тику | OK |
| Равный стартовый доход у всех государств (68 Gold/тик) | OK |
| Стройка Road: оплата, 2 тика, здание появилось | OK |
| Стройка без Gold отклонена | OK |
| Найм армии: оплата 120 Gold за 2 Infantry | OK |
| Приказ Attack по суше, захват нейтральной территории | OK |
| Отказ приказа на несуществующую цель | OK |
| Осада: вторая армия не может начать параллельную осаду | OK |
| Война: DeclareWar, блокировка союза во время войны | OK |
| Передача ресурсов только дружественному/союзному государству | OK |
| Предложения: генерация, рекомендация Advisor, запрет повторного выбора | OK |
| AI: за 12 шагов меняет территории/армию/стройку | OK |
| Сохранение (Studio fallback): запись, чтение, восстановление 2 территорий | OK |
| Повторный вход: государство переиспользуется, дубликат не создаётся | OK |
| Снапшот: 40 территорий, изменение копии не влияет на сервер | OK |
| RemoteEvents: 18 созданы сервером | OK |

## 4. Найденные и исправленные дефекты (по результатам проверок)

| # | Дефект | Где | Исправление |
|---|---|---|---|
| 1 | `table.freeze` на таблице, в которую потом писались ключи → runtime-ошибка | `Shared/Remotes.lua` | заморозка вынесена в `return table.freeze(Remotes)` |
| 2 | `ArmyService` не был подключён в `CombatService.onArrival` (глобал `nil`) | `CombatService.lua` | добавлен `require`, параметры переименованы |
| 3 | `WorldService.winnerId: number? = nil` — недопустимый синтаксис | `WorldService.lua` | `= nil :: number?` |
| 4 | `... and ... else nil` — недопустимое выражение | `UIController.client.lua` | `if ... then ... else nil` |
| 5 | Континенты не были связаны маршрутами (граф из 5 компонент) | `MapService.buildGraph` | морские маршруты ≤ 90 studs + гарантия связности |
| 6 | Стартовые зоны пересекались, часть государств получала 1 территорию | `TerritoryService.assignStartTerritories`, `DataService.claimStartSlot` | детерминированный выбор свободного слота с 2 территориями |
| 7 | Стартовая армия оплачивалась из стартовых ресурсов (неравные условия) | `ArmyService.recruitStartArmy` | бесплатная выдача только на старте |
| 8 | Повторный вход создавал дубликат государства и терял территории | `PlayerLifecycle.setupPlayer` | поиск существующего NationState по UserId |
| 9 | `restoreNation` мог вернуть государство без территорий | `SaveService.restoreNation` | fallback на свободный слот, армии переносятся на свою землю |
| 10 | Союз можно было заключить во время войны | `DiplomacyService.handleAction` | запрет `ProposeAlliance`/`AcceptAlliance` при `AtWar` |
| 11 | Осада перезаписывалась второй армией | `TerritoryService.setBesieged` | возвращает `false` при чужой активной осаде |
| 12 | `InternalChecks` проверял предложение без ресурсов и Advisor по Gold | `InternalChecks.lua` | корректные предусловия проверок |

## 5. Что НЕ проверялось в этой среде

- Реальный рендер Roblox Studio (нет Studio и GPU): интерфейс и карта
  проверены статически (парсер/линтер) и по структуре `.rbxlx`.
- DataStore в облаке (нет API-доступа и publish-credentials):
  проверен только fallback-режим, который по ТЗ обязателен.
- Публикация place и создание `.rbxl` (Studio CLI недоступен).
