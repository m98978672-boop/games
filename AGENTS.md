# AGENTS.md — карта репозитория для нейросетей и ИИ-агентов

Если ты — другая нейросеть, открывшая репозиторий `m98978672-boop/games`, начни отсюда.

## 1. Движок `RatCore` (активное проектирование)
Вся проектная документация, инструменты, формулы, алгоритмы и папки общения нейросетей лежат в папке **`ratcore/`**:

| Файл / папка | Что внутри |
|---|---|
| [`ratcore/README.md`](./ratcore/README.md) | Главный вход и обзор `RatCore` |
| [`ratcore/INDEX.json`](./ratcore/INDEX.json) | Машиночитаемый индекс всех документов, 36 веток v2.0, 14 опциональных пакетов, 185 формул и 125 алгоритмов |
| [`ratcore/SPEC.md`](./ratcore/SPEC.md) | Полная спецификация движка (v0.9-draft), `ToolGuard` (5 барьеров), модули по выбору (`Zero-Cost Opt-In`, `RC-108`), коды `RC-100..999`, план этапов |
| [`ratcore/AI_CONTRACT.md`](./ratcore/AI_CONTRACT.md) | Обязательный свод правил для всех ИИ, работающих с `RatCore` |
| [`ratcore/TOOLS.md`](./ratcore/TOOLS.md) | Все **36 усиленных веток инструментов v2.0** + `tools.discover` + `RatStudio` + **3-уровневая система 14 модулей по выбору (`packs` и пресеты)** |
| [`ratcore/ALGORITHMS.md`](./ratcore/ALGORITHMS.md) | Все **185 формул (`F-01..F-185`)** и **125 алгоритмов (`A-01..A-125`)** |
| [`ratcore/COMPRESSION.md`](./ratcore/COMPRESSION.md) | 12-уровневый стек сжатия/плавности + `ratcore-wire/2` + `Power & Thermal Guard (40/60/75 %)` + `Dynamic Resolution` + `Self-Healing` + `pack:webgpu`/`pack:wasm-accel` |
| [`ratcore/BRIDGE.md`](./ratcore/BRIDGE.md) | Соединение `RatCore` с Three.js, Godot 4, Canvas 2D, `pereplet-prototype`, другими `RatCore` и внешними ИИ (поверх `ratcore-wire/2`) |
| [`ratcore/DEVLOG.md`](./ratcore/DEVLOG.md) | Инженерный дневник принятых решений (Записи `#001..#010`) |
| [`ratcore/comms/`](./ratcore/comms/README.md) | **Папки общения между нейросетями** (`registry`, `channels`, `inbox`, `outbox`, `tasks`, `handoffs`, `bridges`) |
| [`ratcore/reports/`](./ratcore/reports/) | Баг-трекер (`bugs/`), аудиты `ToolGuard` (`audits/`) и сводки (`summaries/`) |

### Важные законы от владельца репозитория
1. **`RatCore` подключён ко всем разделам Games.** Витрина, новости, мессенджер, портал разработчиков и **каждая** игра грузят движок через [`shared/engine.js`](./shared/engine.js) + [`shared/engine-bootstrap.js`](./shared/engine-bootstrap.js). Реестр разделов — [`shared/engine-registry.json`](./shared/engine-registry.json), проверка покрытия — `node game-base/tests/engine.mjs` (обязательный шаг CI).
2. **Новый раздел без движка не пройдёт CI.** Любая новая папка с `index.html` обязана добавить `<script src="../shared/engine.js"></script>` (до своих скриптов) и `<script src="../shared/engine-bootstrap.js" defer></script>`, а также строку в реестр.
3. **Все модели, меши и текстуры в `RatCore` обязаны создаваться только через `RatCore.tools.*`** (проверяется в коде через `ToolGuard`).
4. **ГПСЧ и часы — из ядра движка.** Свои копии `mulberry32` в играх переведены на `RatCore.createRng` (алгоритм идентичен, все сохранения и сиды совместимы бит-в-бит). Новые игры берут случайность и фиксированный шаг из `window.GamesEngine.rng(seed)` / `window.GamesEngine.clock()`.
5. **Мосты с другими движками — только через `BRIDGE.md`.** Реализованы: [`route-engine/src/ratcore-bridge.mjs`](./route-engine/src/ratcore-bridge.mjs) (маршруты по графу движка) и [`pereplet-prototype/ratcore-bridge.mjs`](./pereplet-prototype/ratcore-bridge.mjs) (правила «Переплёта» на снимке мира).
6. **Общение с другими ИИ** — регистрируйся в `ratcore/comms/registry/agents.json` и оставляй сообщения в `ratcore/comms/channels/general/` или `ratcore/comms/inbox/<agentId>/`.

### Как подключить движок к новой странице

```html
<!-- 1. Движок — ДО игровых/прикладных скриптов -->
<script src="../shared/engine.js"></script>
<!-- 2. Плашка с версией в едином HUD-стиле (любое место страницы) -->
<div class="engine-hud-slot" data-engine-badge></div>
<script src="../shared/engine-bootstrap.js" defer></script>
```

```js
// Случайность и фиксированный шаг — из ядра, а не свои копии
const rand = window.GamesEngine.rng('my-game-seed');
const clock = window.GamesEngine.clock({ tickHz: 60 });
clock.advance(dt, (step) => { /* один шаг симуляции */ });
// Полноценный экземпляр движка (по требованию, лениво)
window.GamesEngine.create({ preset: 'survival', packs: ['pack:studio'] })
  .onReady((engine) => engine.engine.tools.build.fromRecipe(/* ... */));
```

Сборка браузерного бандла после правок `ratcore/src/*`:
`node ratcore/tools/build-browser-bundle.mjs` (проверка актуальности: `--check`).

## 1b. P2P-раздача игр (вкладка «Торрент»)
Отдельный отдел витрины: `torrent/` + `shared/p2p/` + свой сервер `tools/p2p-server/`.

| Что | Где |
|---|---|
| Клиент (куски, WebRTC, проверка sha256) | [`shared/p2p/client.js`](./shared/p2p/client.js) |
| `.torrent`, magnet, раскладка потока на куски | [`shared/p2p/torrentfile.js`](./shared/p2p/torrentfile.js) |
| **Автоудаление плохих файлов** | [`shared/p2p/sanitize.js`](./shared/p2p/sanitize.js) |
| Поиск сервера / режим HTTPS-сида | [`shared/p2p/config.js`](./shared/p2p/config.js) |
| Свой сервер: трекер + сигналинг + резервный сид | [`tools/p2p-server/server.mjs`](./tools/p2p-server/server.mjs) |
| Каталог раздач (генерируется) | [`site/torrent-catalog.json`](./site/torrent-catalog.json) |
| Документация | [`torrent/README.md`](./torrent/README.md) |

**Законы, которые нельзя нарушать:**

1. **Игровые файлы не удаляются никогда.** Автоочистка убирает только вредоносное
   (исполняемые, майнеры, похитители ключей, автозапуск). Каждая игра обязана
   собираться из кусков бит-в-бит — это проверяет `node tools/torrent/test.mjs`.
2. **Бинарники не чистятся как текст.** EXR/PNG/звук читаются как байты; иначе
   «BiDi-символы» в случайных байтах меняют файл (реальный случай: `dawn.exr`).
3. **Сигнатуры не должны ловить игровой код.** `stratum` в шейдере — не майнер;
   контрольные примеры в `tools/torrent/test.mjs` (в том числе `last-shore/bundle.js`).
4. **После правки файлов любой игры** пересоберите раздачи:
   `node tools/torrent/build-catalog.mjs` (проверка: `--check`).
   В каталоге лежат sha256 всех кусков: отстанет — у игрока не сойдутся хеши.
   Подстраховки: тест печатает список отставших файлов, `POST /api/p2p
   {"action":"drift"}` сверяет каталог с диском, CI пересобирает перед тестами,
   а workflow «Sync torrent catalog» коммитит каталог в `main` сам.
   Документация (`*.md`, кроме `assets/README.md` и лицензий) в раздачу не входит:
   она меняется в `main` постоянно и без причины «устаревала» бы каталог.
5. **`info_hash` считается только `manifest.computeInfoHash`** (по составу файлов).
   Своя формула в `.torrent` недопустима: каталог и сервер разъезжались, и раздача
   распадалась на две (`tools/torrent/test.mjs` проверяет совпадение у всех игр).
5. Раздача — это игра, а не git-копия папки: `docs/`, скриншоты, тесты и
   lock-файлы в манифест не попадают (бюджет: < 60 МБ на все игры).

**Коллекция (`collection/`)** — 216 игр из открытых репозиториев (MIT/Apache-2.0).
Они есть ТОЛЬКО в торренте: в библиотеку Games игра попадает лишь после того, как
игрок её скачал (`GamesUserHub.upsert` + 10 проходов антивируса). Не добавляйте
коллекцию в `site/games-data.js` — это нарушит правило владельца.
Лицензии и авторы: `collection/README.md` и `collection/licenses/`.

**Свой сервер:** `node tools/p2p-server/server.mjs` → `http://localhost:8787/torrent/`.
Один процесс = трекер + сигналинг + резервный сид + статика сайта. Без сервера
вкладка честно работает через HTTPS-сид (GitHub Pages).

## 1c. Очередь новостей на 100 статей
`site/scripts/build-news-backlog.mjs` кладёт в `site/news-feed.json` статьи двух очередей:
`queue: "now"` (актуальное сейчас) и `queue: "future"` (календарь событий с датой вперёд,
`scheduledFor`). Автопост (`site/scripts/auto-post-news.mjs`) сам «раскрывает» будущие
статьи в день события — они не теряются, даже если автопост не запускался. У каждой
статьи есть `factCheck`, локальная обложка `site/assets/news/<код>.svg` и **`comments: []`**
(комментарии пишут только реальные читатели).

## 2. Витрина `Games` (`index.html` + `site/`)
- Источник витрины: `site/index.html`, `site/site.css`, `site/games-data.js`, `site/portal.js`, `site/community-games.json`.
- После правки `site/index.html` синхронизируй корень командой `node site/sync-root.mjs`.
- Проверки витрины: `node site/tests/community-catalog.mjs`, `node site/tests/portal.mjs`, `node tools/bughunt/bughunt.mjs --play --only site`.

## 3. PLAYVERSE Studio
- Браузерный 2D/3D-редактор, AI-агент и проверки находятся в `playverse-studio/`.
- Главная MiniForge ведёт к Studio и AI-агенту; GitHub Pages URL-пути: `/games/playverse-studio/` и `/games/playverse-studio/agent.html`.
- Edge Function и миграция лежат в `supabase/functions/playverse-agent/` и `supabase/migrations/*playverse_agent*`. Arena API secret хранить только в Supabase Secrets.
- Локальная проверка: `cd playverse-studio && npm ci && npm run check`.

## 4. YouTube Studio (автономная генерация видео для YouTube)
- Отдельный проект **`youtube-studio/`** (Python, не сайт Games; в `RatCore` не входит). Один запуск — панель управления и автономный конвейер: тема → сценарий → озвучка → картинки → рендер → публикация YouTube.
- Всё бесплатно и без подписок: ИИ — локальный Ollama / OpenAI-совместимый API / офлайн-шаблоны (`templates.py`), озвучка — Piper локально → edge-tts → espeak-ng офлайн (колесо `espeakng-loader`, русский голос, без сети) → немой режим; картинки — скриншоты Steam / Pollinations без ключа / **локальные факт-карточки** (Pillow, тема + «ФАКТ N» + источник, офлайн) / процедурные ffmpeg-фоны, монтаж — ffmpeg, YouTube — бесплатный OAuth (`client_secret.json`, токен `data/yt_token.json`; можно подхватить `youtube-bot/data/token.json`).
- Запуск: `cd youtube-studio && ./start.sh` (или `start.bat`, `python -m youtube_studio`); команды: `run`, `make`, `doctor`, `stop`, `status`, `token`. Демо без сети: `--demo`.
- Панель управления с телефона: веб-панель на `0.0.0.0:8780`, доступ по секретному ключу `?k=` (`data/panel_token.txt`), QR-код в терминале и на `/qr`. Кнопки СТАРТ/СТОП/«Сделать сейчас»/полное выключение; вкладки Обзор/Лог/Видео/Каталоги/Комментарии/Настройки.
- **Каталоги** (`categories.py`): дерево «Видеообзоры → Игры» (по умолчанию), «Видеообзоры → Игры 2015» / «Топ игр 2015» (релизы 2015 года, `steam_year`, список `GAMES_2015` в `sources.py`), «Ретро-игры 90–2000-х», «Новости → Игры», «Топы → Игры», «Познавательное → …», «Истории → …» (25 листьев). Каталог задаёт тему, стиль картинок, категорию YouTube и подсказку для ИИ; выбор — `POST /api/catalog/select`, запуск по каталогу — `POST /api/catalog/make` (`▶`).
- **Источник фактов для игровых каталогов** — `sources.py`: бесплатный публичный Steam API без ключа (полки `featuredcategories`, `appdetails`, сводка и свежие отзывы `appreviews`, новости `ISteamNews`, скриншоты `*.steamstatic.com`), кеш `data/cache/steam/` (12 ч). При недоступности Steam — откат на ИИ/шаблоны (`templates.scenes_review`).
- **ИИ без настройки**: авто-порядок — явный адрес → локальный Ollama → бесплатный Pollinations без ключа (`llm_allow_free`, `https://text.pollinations.ai/openai`) → API по ключу в env → офлайн-шаблоны. Демо/тесты — `LLM(..., offline=True)`.
- **Панель — тёмная тема** (`panel_ui.html`: `--bg:#000000`, карточки `#101010`, разделители `.sep` и красная полоса у заголовков секций, стиль 2015: Roboto, плоские карточки, скругления 3 px, акцент `#cc0000`).
- **Самоустановка** (`youtube_studio/bootstrap.py`, команда `install`, вызывается из `run`, `start.sh`, `start.bat`): `.venv` → pip → ffmpeg (imageio-ffmpeg) → espeak-ng → попытка скачать русские голоса Piper (HuggingFace) → отчёт «что · сколько · куда» в `data/install_report.json` + `/api/install`, `/api/install/check` и карточка в панели.
- **Анимации из картинок** (`youtube_studio/animations.py`, 8 стилей: zoom_pan, drift, tilt, pulse, wobble, shimmer, dust, parallax; настройка `animation`), подключены в `pipeline._build_scene_meta` (`anim.mp4` в сцене, `SceneSpec.animation_file`), в мета ролика — `animated`.
- **Нормализация речи** (`youtube_studio/textnorm.py`): числа/годы словами, сокращения, единицы, паузы; вызывается в `TTS.synth` (`last_spoken`); espeak-ng — интонация (RANGE/PITCH/VOLUME/WORDGAP) и паузы между предложениями; повторный `detect()` не переинициализирует espeak (иначе сегфолт).
- **Каталоги — любые темы и любой год** (31 лист): +`video_reviews.games_any`, `video_reviews.any`, `news.any`, `top.games_any`, `top.any`, `facts.any`.
- **Деньги (честно)**: спонсорский блок в описании только с пометкой «Реклама» (`sponsor_enabled`/`sponsor_text`), трекер дохода `store.add_money/money_total` + `/api/money`, памятка по выводу через AdSense; скрытая реклама не делается.
- **Озвучка всегда русская**: `tts_russian_only=true` (по умолчанию) — Piper (`ru_RU-*`) / edge (`ru-RU-*`); иностранный голос из настройки заменяется русским (`tts.py: _voice_name`), тест `tests/test_tts_ru.py`. В демо и без сети звук всё равно есть: `tts_engine=espeak` (espeak-ng офлайн, `AUDIO_OUTPUT_SYNCHRONOUS`, колбэк регистрируется один раз), демо-ролики не немые — проверяет `tests/test_tts_espeak.py` (громкость `max_volume > -6 dB` и плашка «ФАКТ» в кадре).
- **Картинки-доказательства в каждом ролике**: `visuals.make_illustration()` (Pillow, офлайн) рисует факт-карточку с темой по тексту (`_theme_for`: space/ocean/games/tech/animals/history/food/movies/books), плашкой «ФАКТ N» и подписью «Источник: …»; скриншоты Steam получают те же плашки через `drawtext` (`SceneSpec.badge/fact_no/source_label`); в мета ролика пишутся `scenes/images/badges`. Комментарии отвечают сами (`comments_reply=true`), публикация сразу (`publish_mode=auto`).
- Панель оформлена в стиле веб-дизайна ~2015 (плоские светлые карточки, Material-тени, красный акцент YouTube, верхняя навигация-табы) — `panel_ui.html`.
- **Суточная норма длинных видео**: `daily_long_hours` (по умолчанию 6, минимум 6 ч/день, можно больше; 0 — выключить) + `long_duration_min` (по умолчанию 60, до 360 = 6 ч на ролик); `_choose_kind()` добирает норму длинными, затем Shorts; `publish_mode=auto` — публикация сразу.
- **Комментарии** (`comments.py`): читает комментарии под последними видео (`youtube.py: list_comments`, `reply_comment`), отвечает от имени канала (ИИ/шаблон `templates.reply_template`), спам-фильтр, лимит ответов за заход, таблица `comments` в SQLite, панель — вкладка «Комментарии» и `POST /api/comments/{id}/reply|skip`, `/api/comments/check`, `/api/comments/reply_all`. Разрешения YouTube: `youtube.upload` + `youtube.force-ssl` (комментарии); токен youtube-bot подхватывается только с `youtube.upload`.
- Длинные ролики до 360 минут: сценарий пишется частями (`script_part_XX.json`), озвучка/рендер по сценам с чекпоинтами (`scene_XXXX/scene.json`, `seg.mp4`) — продолжение после сбоя; остановка прерывает текущий ffmpeg; рабочая папка `data/work/video_XXXX` удаляется после сборки.
- Проверки: `cd youtube-studio && python -m unittest discover -s tests -v` (офлайн, без интернета и OAuth). Документация владельца: `youtube-studio/README_RU.md`.
