# Точка: исходники плейса

- `src/shared`, `src/server`, `src/client` — код игры на Luau.
- `tools/maps.luau` — семь карт и лобби, `tools/places.luau` — карты по образцу настоящих мест (двор, заправка и три большие для режима 15 на 15), `tools/build.luau` собирает из них модели.
- `tools/mini.luau` — вид карт сверху для меню. После правки карт: `luau tools/mini.luau > src/shared/Mini.luau`.
- `src/shared/Skins.luau` — облики, форма и кейсы; `Config.Shop` — награды и цены; `Config.Drone` — FPV-дрон.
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

## Что включить при публикации

- Game Settings → Security → Enable Studio Access to API Services: без этого профили и аукцион в Studio не работают.
- Максимум игроков на сервере: 30, иначе режим 15 на 15 добирается ботами.
- Анкета возрастного рейтинга: кровь и оторванные конечности означают Restricted (18+).
- Жетоны за Robux не продавайте: тогда кейсы станут платными случайными предметами, у Roblox для них отдельные правила.
