# Консоли — открытые эмуляторы PlayStation и Xbox

Раздел `consoles/` — справочник открытых проектов, которые запускают консольные игры,
и отдельный список бесплатных игр, которые уже лежат внутри проектов и распространяются
легально. Страница: `…/games/consoles/`.

## Что внутри

| Блок | Что показывает |
|---|---|
| Эмуляторы | PS1 (DuckStation), PS2 (PCSX2), PS3 (RPCS3), PS4 (shadPS4, fpPS4), PSP (PPSSPP), PS Vita (Vita3K), Xbox (xemu, Cxbx-Reloaded), Xbox 360 (Xenia Canary), а также Dolphin, RetroArch, EmulatorJS, melonDS, mGBA |
| Где игры уже есть | TIC-80, Homebrew Hub, PDRoms, itch.io Homebrew, Freedoom, OpenBOR, SGDK, MAME Free ROMs |
| Как начать | Четыре шага: эмулятор → образ со своего диска или homebrew → BIOS со своей консоли → геймпад |
| Права | Что можно и что нельзя, без «серых» формулировок |

Поиск, фильтры по платформам, избранное (`localStorage`), сортировка по звёздам/названию/
платформе и переключатель RU/EN работают без сборки и без сети — каталог лежит в
`consoles-data.js` и рендерится локально. Клавиша `/` ставит курсор в поиск, `Esc` очищает.

## Правило репозитория

**Раздел не раздаёт игры.** Здесь нет ссылок на пиратские ROM/ISO-сайты, magnet-ссылок на
образы коммерческих игр и самих файлов. Причина — закон об авторском праве и правило
владельца репозитория: витрина работает только с открытыми проектами и свободными играми.

Разрешено и описано на странице:

- скачивать и собирать эмуляторы из исходников (GPL/BSD/MPL);
- снимать образы со своих дисков, картриджей и прошивок;
- играть в homebrew, freeware и игры с открытой лицензией;
- скачивать прошивку PS3 с официального сайта Sony — это официальное обновление.

Запрещено: ссылки на скачивание коммерческих образов, BIOS и прошивок «на стороне»,
а также любые файлы игр в репозитории или в торрент-каталоге.

## Данные

`consoles-data.js` — единственный источник карточек. Поля эмулятора:

```js
{
  id: 'pcsx2', name: 'PCSX2', system: 'PS2', group: 'playstation', // group: playstation | xbox | other | browser
  repo: 'PCSX2/pcsx2', url: 'https://github.com/PCSX2/pcsx2',
  stars: 16279, language: 'C++', license: 'GPL-3.0',
  bios: 'bios',            // bios | firmware | optional | none
  systems: ['Windows', 'Linux', 'macOS'],
  desc: { ru: '…', en: '…' }
}
```

Цифры звёзд и лицензии сняты через GitHub API 2026‑12‑15. Обновление — вручную по API:

```bash
for r in PCSX2/pcsx2 RPCS3/rpcs3 shadps4-emu/shadPS4 xemu-project/xemu; do
  gh api "repos/$r" --jq '[.full_name,.stargazers_count,.license.spdx_id]|@tsv'
done
```

## Служебное

- Движок: `../shared/engine.js` подключается до прикладных скриптов, `../shared/engine-bootstrap.js`
  и плашка `[data-engine-badge]` — по закону №1 репозитория (см. `AGENTS.md`).
- Раздел зарегистрирован в `shared/engine-registry.json`.
- Стили: только `@import url("../shared/tokens.css")` первой строкой; полную
  `shared/theme.css` сюда не подключать — она ломает свою вёрстку.
- Проверки:

```bash
node consoles/tests.mjs        # форма данных, лицензии, запрет ROM-ссылок
node game-base/tests/engine.mjs # раздел подключён к движку
node --check consoles/app.js
```
