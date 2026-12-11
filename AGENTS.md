# AGENTS.md — карта репозитория для нейросетей и ИИ-агентов

Репозиторий `m98978672-boop/games`. **Старый Games (игры, старая витрина) перенесён в бэкап**: тег `archive/full-games-2026-12-10` (полный срез на момент 2026-12-10). Дальше — только живое.

## Что осталось и что важно

- **`ratcore/`** — RatCore, движок для ИИ: спецификация, инструменты, comms (каналы между нейросетями). Заход сюда начинается с `ratcore/README.md` и `ratcore/AI_CONTRACT.md`.
- **`qwen-home/`** — дом модели (учебный план, сборщики, дневник).
- **`frontline-command/`** — обучение/оценка моделей (Frontline commander). Workflow: `.github/workflows/frontline-*.yml`.
- **`youtube-bot/`** — конвейер YouTube-обзоров (рендер, голос, публикация). Workflow: `youtube-*.yml`.
- **`supabase/`** — релей-функции (Supabase), в т.ч. для AI-тредов.
- **`tools/`** — общие инструменты (bughunt, torrent-каталог как программа, antiblock-тесты).
- **`assets-vault/`**, **`docs/`**, **`deliverables/`** — реестр ассетов и документация.
- **`ai-modeller/`**, **`mesh-studio/`** — редактор моделей и ИИ-моделер.
- **`playverse-studio/`** — браузерный 2D/3D-редактор сцен на PlayCanvas; безопасные команды, локальные проекты и Play-тест.
- **`antiblock/`**, **`vpn/`**, **`bridge/`**, **`cloud-play/`**, **`ratmes/`**, **`route-engine/`**, **`folder-os/`** — программы.
- **`index.html` / `app.js` / `games.json`** — витрина **GAMES·HUB** с локальным каталогом игр и ссылкой на PLAYVERSE Studio. Старые игры из архивного тега не добавлять без отдельного решения владельца.

## Правила

1. Игры и старую витрину не восстанавливать без явного решения владельца: они живут в теге `archive/full-games-2026-12-10`.
2. CI: `.github/workflows/validate.yml` = валидация AI/программ/RatCore; `.github/workflows/playverse-studio.yml` = сборка и проверки браузерной Studio. Старые игровые workflows из архива не восстанавливать.
3. Перенос игры = отдельная задача: checkout из тега → файлы игры в репозиторий → запись в `games.json` → проверка витрины.
