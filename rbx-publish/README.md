# RBX Publish — превью и публикация на Roblox с телефона

Инструмент раздела Games: открыть файл места Roblox (`.rbxl`, `.rbxlx`,
`.rbxm`) на телефоне, увидеть карту в 3D и **опубликовать её на Roblox
через официальный Open Cloud API** — без ПК и без Roblox Studio.

## Что умеет

- **Превью карты.** Файл разбирается прямо в браузере (бинарный и
  XML-форматы), части, клины, меш-части и спавны рисуются в 3D:
  палец/мышь — поворот, щипок/колесо — зум, два пальца — панорама,
  тап по детали — имя, класс, позиция и размер.
- **Публикация.** Кнопка отправляет файл на
  `apis.roblox.com/universes/v1/{universeId}/places/{placeId}/versions`
  с твоим API-ключом: режим **Published** (увидят игроки) или **Saved**
  (просто сохранить версию).
- **Запасные пути.** Если браузер заблокирует прямой запрос (CORS),
  страница предложит локальный прокси `proxy.py` или готовую команду
  `curl`.

## Быстрый старт

```bash
# 1. Поднять страницу у себя (Python 3.8+, без зависимостей)
cd rbx-publish
python3 proxy.py            # → http://localhost:8791/rbx-publish/

# 2. Открыть адрес в браузере (на телефоне — Termux: termux-open http://localhost:8791/rbx-publish/)
# 3. «Выбрать файл» → превью → заполнить поля публикации → «Опубликовать»
```

Без прокси страница работает и как обычная статика
(`python3 -m http.server`), но кнопка публикации тогда может
упереться в CORS — см. ниже.

## API-ключ и ID игры (делается один раз, с телефона в браузере)

1. Создай опыт на [Creator Dashboard](https://create.roblox.com/creations)
   (кнопка Create). Он уже существует — API только обновляет его место.
2. Открой [create.roblox.com/credentials](https://create.roblox.com/credentials)
   → **Create API Key**.
3. В *Access Permissions* добавь систему **universe-places**, выбери свою
   игру и операцию **Write**. (Для режима публикации подойдёт и
   `universe: publish` у Assets API.)
4. **Security**: IP-ограничение не ставь — у телефона IP меняется,
   и публикация начнёт падать.
5. Скопируй ключ в поле на странице. **Ключ не публикуй и не
   отправляй никому**: страница отдаёт его только `apis.roblox.com`,
   прокси — только по адресу из этого же домена.
6. Universe ID — в адресе игры на Creator Dashboard; Place ID — во
   вкладке Places у нужного места (адрес вида
   `.../experiences/<universeId>/places/<placeId>/configure`).

## Ограничения (честно)

- **Превью — не запуск игры.** Скрипты и физика здесь не выполняются,
  показана геометрия карты. По-настоящему запустить место на телефоне
  нельзя: для этого есть вкладка **Build** в приложении Roblox (AI-создание
  и публикация прямо с телефона) или обычный клиент Roblox.
- **API не обновляет** `EditableImage`, `EditableMesh`, `PartOperation`,
  `SurfaceAppearance`, `BaseWrap` — такие объекты пересохраняй через
  Studio ([документация](https://create.roblox.com/docs/cloud/guides/usage-place-publishing)).
- API обновляет **существующее** место: новый опыт сначала создаётся
  на Creator Dashboard (п. 1 выше).
- Террейн, свет, GUI и скрипты в превью не рисуются; из хранилищ
  (`ServerStorage`, `ReplicatedStorage`, `StarterGui` и т.п.) части
  не показываются, чтобы не задваивать карту.

## CORS: почему публикация иногда не проходит из браузера

Roblox не всегда отдаёт заголовки `Access-Control-Allow-Origin`, и
браузер блокирует ответ на прямой POST. Тогда:

1. **Прокси (рекомендуется).** `python3 proxy.py` → открой
   `http://localhost:8791/rbx-publish/` → кнопка сама пойдёт через `/publish`.
2. **curl.** В блоке ошибки появляется готовая команда — скопируй и
   выполни на любой машине с интернетом.

## Разработка

```bash
# Тесты парсеров (бинарный .rbxl/.rbxm + XML .rbxlx, фикстуры в tests/fixtures)
npm install --prefix rbx-publish --no-save --no-package-lock jsdom
node rbx-publish/tests/parse.mjs

# Проверки репозитория, которые обязаны пройти
node game-base/tests/engine.mjs
node tools/tests/finale-coverage.mjs
node tools/tests/hidden-attribute.mjs rbx-publish
```

Структура:

| Файл | Назначение |
|---|---|
| `lib/rbxl.js` | парсер бинарного формата (LZ4 + чанки INST/PROP/PRNT/…) |
| `lib/rbxlx.js` | парсер XML-формата (DOMParser/jsdom) |
| `lib/collect.js` | общий слой: инстансы → части карты + статистика |
| `lib/parse.js` | диспетчер форматов |
| `app.js` | страница: three.js-превью, орбит-контроль, публикация |
| `proxy.py` | локальная статика + прокси `/publish` (обход CORS) |
| `samples/sample.rbxlx` | демо-карта для кнопки «Открыть демо» |
| `tests/parse.mjs` | тесты парсеров (в т.ч. на настоящем месте Crossroads) |

Тестовые файлы `tests/fixtures/*` — из проекта
[rbx-binary-format](https://github.com/Dekkonot/rbx-binary-format) (MIT).
