# 🧰 RatCore Мультитул — один вход для ИИ ко всем движкам

**Цель:** ИИ работает с экосистемой репозитория **через один вход** — `tools.engine.*` —
и никогда не гадает, исполняется ли его команда здесь и сейчас или он говорит в пустоту.
Честность — то же правило, что у всего RatCore: каталог говорит правду.

## Каталог (`engine.engines()`)

| Движок | Статус | Транспорт | Что это |
|---|---|---|---|
| `ratcore` | **live** | in-process | Ядро этого экземпляра: все `tools.*` этого бандла (215 инструментов) |
| `route-engine` | module | import | `route-engine/src/ratcore-bridge.mjs` — снимок графа RatCore → маршруты; рабочий код вне движка |
| `pereplet` | module | import | `pereplet-prototype/ratcore-bridge.mjs` — планировщик «Переплёта» на снимках мира; рабочий код вне движка |
| `threejs` | **live** | in-process (адаптер) | Нативные мосты: `three-json`, OBJ, glTF 2.0 (JSON, embedded buffer), round-trip импорт; рендерер — в игре |
| `godot4` | **live** | in-process (адаптер) | Те же форматы + `godot-tscn`; `.gltf`/`.obj` Godot 4 импортирует сам; GDScript — в игре |
| `canvas2d` | **live** | in-process (адаптер) | Растр карты (гипсометрия → RGBA, `canvas2d-imagedata`), `worldToScreen`, список команд `canvas-2d` |
| `federation` | **live** | in-process (loopback) | `stateHash` на тике, `syncTick`, `verifyPeer` (рассинхрон → `RC-604`); по сети — `tools.bridge.connect` |

**Что чинит слова «совместим с любыми другими»:** OBJ и glTF 2.0 — lingua franca всех
движков и редакторов (Three.js `GLTFLoader`, Godot 4 импорт, Blender, …). Адаптеры
исполняются **в этом процессе нативным кодом RatCore** и не тащат чужой рантайм в бандл;
при этом вход внешних моделей идёт через `bridge.importRecipe` — движок сам разбирает,
чинит и запечатывает меш (guard не обходится).

Статусы: **live** — исполняется в этом процессе и возвращает реальный результат
(адаптеры — нативные: чужой рендерер живёт в клиенте игры, а не в движке);
**module** — рабочий код в репозитории, подключается явным `import`.
`engine.call` разрешает **только live**-движки; остальные отвечают `RC-710` с указателем,
что именно нужно подключить. Молчаливый «успех» исключён конструктивно.

## Инструменты

```js
engine.engines()        // каталог: 7 движков, 5 live
engine.capabilities({ engine: 'ratcore' })  // ДИНАМИЧЕСКИ: ветки и методы этого экземпляра
engine.capabilities({ engine: 'godot4' })   // live + ops адаптера
engine.call({ engine: 'ratcore', op: 'build.primitive', args: { kind: 'box' } })
engine.call({ engine: 'threejs', op: 'exportGltf', args: { mesh, name: 'crate' } })  // .gltf для GLTFLoader / Godot / Blender
engine.call({ engine: 'godot4', op: 'importObj', args: { text: objText, name: 'model' } })
engine.call({ engine: 'canvas2d', op: 'exportMap', args: {} })  // RGBA-гипсометрия + mapping
engine.call({ engine: 'federation', op: 'verifyPeer', args: { peerTick: 60, peerStateHash: 'cyrb53x2:…' } })
```

`engine.call` делегирует в **тот же реестр**, что и прямые вызовы:

- Guard-протоколы, печать свежести, журнал работы применяются внутри инструмента —
  никаких «чёрных ходов».
- Шаг журнала записывается под именем **реального** инструмента (`build.primitive`),
  а не `engine.call`: бухгалтерия остаётся честной.
- `engine.*` — мета-инструменты: шаги не накручиваются; рекурсия `op: 'engine.*'`
  запрещена (`RC-714`).
- `op` обязан быть в форме `ветка.метод` из **этого** экземпляра; иначе `RC-715`
  с подсказкой `engine.capabilities`.

## Что мультитул — НЕ

- Это не Three.js и не Godot внутри Node: их исполняет их среда. Мультитул — это
  **один контракт** и честные статусы, а не 120 МБ чужого рантайма в бандле.
- Это не «federation из коробки»: §2.5 — проект, а не галочка.
- `module`-движки никто не «вызывает внутрь движка» — их подключают явным import
  в коде игры (так работают `route-engine` и `pereplet-prototype` сегодня).

## Что осталось за границей (честно)

- **Рендереры не внутри движка.** Three.js/WebGL и Godot рисуют в своём клиенте;
  сюда приходит геометрия/растр/сцена, а не кадр. Любой WebGL-редактор,
  импортирующий glTF/OBJ, подключится без нашего кода.
- **`module` остаётся module**: `route-engine` и `pereplet` — рабочие модули вне
  движка (движок их не импортирует молча). Подключение — явным import, как в
  `route-engine/src/ratcore-bridge.mjs`.
- **ws/file-транспорт**: `tools.bridge.connect`/`attach` уже жив (inproc/postmessage/file);
  `ws` — опциональный локальный сервер, без обязательных CDN.
- **Текстуры и материалы в glTF**: экспортируются вершины (COLOR_0) и нормали,
  атлас материалов — нет (см. roadmap). Один меш, одна примитива.
- Импорт glTF: один меш / одна примитива, embedded data URI буфер, FLOAT VEC3 позиции;
  трансформы узлов не применяются (экспорт тождество).

## Как поднять мост до следующего уровня

1. Для federation по сети: `tools.bridge.connect({ transport: 'file', dirIn, dirOut })`
   — папки `ratcore/comms/bridges/<peer>/{in,out}/`; или `'inproc'` для одного процесса.
2. Round-trip тесты уже есть (`tests/engine-adapters.mjs`): OBJ→RatCore→OBJ,
   glTF→RatCore→glTF, оба через запечатанный `bridge.importRecipe`.
3. Следующее: атлас текстур в glTF, `.glb` (бинарный контейнер), снапшот Godot-сцены
   с несколькими узлами.

Правило прежнее: **сказать «не знаю, как вызвать то, чего нет» — всегда лучше,
чем сказать «вызвано»**. Адаптеры live ровно потому, что исполняются и покрыты тестами.
