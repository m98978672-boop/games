# Точка: исходники плейса

- `src/shared`, `src/server`, `src/client` — код игры на Luau.
- `tools/maps.luau` — восемь карт и лобби, `tools/build.luau` собирает из них модели.
- `tools/sim` — симулятор: прогоняет сервер, клиент и ботов без Roblox Studio.
- `build/Tochka.rbxl` — готовый плейс.

Пересборка (нужны [Rojo](https://rojo.space) 7.8+ и [Lune](https://lune-org.github.io/docs) 0.11+), из этой папки:

    lune run tools/build.luau
    rojo build default.project.json -o build/Tochka.rbxl

Проверка матча без Studio (карта, режим, число раундов):

    lune run tools/sim/run.luau Harbor Bomb 3

Проверка механик (возврат покупки, перевязка, переноска, щит, ползком, стекло, сдача):

    lune run tools/sim/run.luau Yard Elim 1 "" 7 "" care

Поиск непереведённого текста: последним аргументом идёт язык, например `... Yard Hold 2 "" 7 "" "" en`.
Переводы лежат в `src/shared/LangXx.luau`; ключ — русская строка из кода.
