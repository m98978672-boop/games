# Kenney Car Kit 1.4

- Автор и правообладатель: Kenney, https://kenney.nl/assets/car-kit
- Лицензия: CC0 1.0; оригинальный `LICENSE.txt` включён рядом.
- Получены файлы OBJ и MTL из публичного зеркала
  `https://github.com/ETdoFresh/kenney.nl/tree/45df48c4d45f8716216b1a9e22df0b69cd9f5932/carkit_v1.4/Models/OBJ%20format`.
- Использованы модели `sedan`, `taxi`, `police`, `sedanSports`, `suv`.
- SHA-256 оригинальных OBJ: sedan `ee8a9efc3534ae1eca838e2868c02d1642803bf840a3d90ec6aceb3cc39ba25b`, taxi `f1322d234e83ff2ae95aa68abda3d67fe1fc515acc8b30f18c2f1a669b660130`, police `37cbf005037db625180936200b68ef0dc44af105847eaecdb770348bf85d5164`, sedanSports `a45fbcf8bcf6e78755a772e8e6d0cfeaf4ea41359b2110833cfdf39a8f4b49e8`, suv `767400f6aaa1a938e5623d599dd1d08a1b477e6561d72dd5473312cd155ffb95`.
- SHA-256 MTL: sedan `9ad709029c9b8ece8572c8f84d398eed681c17b658134fd042658c12b6278dfe`, taxi `5010d743e99bb0fac031844713253233c79d3de6769daceb69cb2e4d4c0e1334`, police `e49af4d8cd042f62088b03145e157411fa74ba35c377d6427d1f053484127a35`, sedanSports `d50b03820bfb65cfa45697336f1a3605c9de51dfded8ea9bbab827f6c7e987ad`, suv `92e3f502f149ca00cdb9964ffc60a70cd0ffff1f99cfc889ca28edd0b9ea8d09`.

Преобразование: `node polycity/tools/convert-kenney-cars.mjs <папка с OBJ/MTL>`.
Скрипт переводит грани и цвета материалов в `kenney-car-data.js`, удаляет
исходные грани нулевой площади: 8, 8, 19, 9 и 6 соответственно. При сборке
`kenney-cars.js` меняет масштаб, отражает ось и разворот граней, затемняет
стекло и перекрашивает кузова. Все меши создаются через `RatCore.tools.build`.
Исходные оригинальные модели GTA с GTA Stuff в эту игру не включены: лицензия
на их распространение в составе игры не установлена.

## Дополнительный набор городского потока

`model-pack/` содержит 20 моделей кузовов автомобилей из того же набора
Car Kit 1.4. Источник: вышеуказанный публичный снимок; пары `.obj`/`.mtl`
преобразованы `polycity/tools/build-cc0-traffic-pack.mjs` в рецепты RatCore.
Размер нормализован для игрового трафика, материалы `window` затемнены под
используемую в игре палитру. Колёса уже включены в эти 20 моделей; отдельные
модели колёс не входят в пакет. Это не модели Rockstar и не весь каталог GTA.
CC0 применяется к ассетам Kenney, а не к оригиналам GTA.
