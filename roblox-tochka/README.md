# Точка: исходники плейса

- `src/shared`, `src/server`, `src/client` — код игры на Luau.
- `tools/maps.luau` — пять карт и лобби, `tools/build.luau` собирает из них модели.
- `tools/sim` — симулятор: прогоняет сервер, клиент и ботов без Roblox Studio.
- `build/Tochka.rbxl` — готовый плейс.

Пересборка (нужны [Rojo](https://rojo.space) 7.8+ и [Lune](https://lune-org.github.io/docs) 0.11+), из этой папки:

    lune run tools/build.luau
    rojo build default.project.json -o build/Tochka.rbxl

Проверка матча без Studio (карта, режим, число раундов):

    lune run tools/sim/run.luau Harbor Bomb 3
