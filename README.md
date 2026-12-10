# MiniForge — игры, друзья и создание проектов

Главная страница MiniForge — адаптивный игровой портал по UI-макету: сверху поиск, уведомления и разделы «Магазин» (каталог), «Библиотека» (Steam-вид: список ваших игр слева и детали с кнопкой «Играть сейчас» справа), «Друзья», «Студия» и «Настройки»; ниже — активность друзей, каталог и блок «Продолжить игру». В каталоге сейчас **RoxTown Carnage** и **Zimnik** (`games.json`). Уведомления и список друзей пока демонстрационные. Избранное, настройки оформления и черновики проектов сохраняются локально в браузере; вкладка «Общение» встраивает RatMes.

«Студия» — отдельное место для создания проектов: в текущем прототипе есть форма локальных черновиков и секции для кода, алгоритмов и 3D-моделей. Полноценный редактор/движок, публикация пользовательских игр, аккаунты, синхронизация друзей и реальные уведомления требуют отдельного backend и ещё не реализованы. Сайт подготовлен к Telegram WebApp API, если его предоставляет Telegram; для прямого запуска как Mini App нужен опубликованный HTTPS-адрес и настроенный бот Telegram. Другие прежние игры и старая витрина сохранены в бэкап-теге `archive/full-games-2026-12-10` на предыдущем состоянии `main` (6742 файла, дерево хеш-в-хеш с ним) и в истории репозитория. Восстановить любой другой проект из архива можно одной командой:

```bash
git checkout archive/full-games-2026-12-10 -- путь/к/файлу <путь>   # один файл/папка
git checkout -b restore archive/full-games-2026-12-10                # всё целиком
```

## Что осталось в репозитории

- **MiniForge** — игровая витрина с друзьями, уведомлениями, поиском, разделом Studio, вкладкой «Библиотека» (Steam-вид) и Telegram sharing. `games.json` содержит RoxTown Carnage (`roxtown/`) и Zimnik (`zimnik-game/`).
- **AI-инструменты и программы** — нетронуты: `ratcore/`, `ai-modeller/`, `mesh-studio/`, `qwen-home/`, `frontline-command/`, `tools/`, `youtube-bot/`, `supabase/`, `antiblock/`, `vpn/`, `bridge/`, `cloud-play/`, `ratmes/`, `route-engine/`, `folder-os/`, `assets-vault/`, `docs/`, `deliverables/`.
- **AI-житель «Квени»** — тоже остался: `kvenya/`, `qwen-home/`, `sw.js` (переписан под витрину), workflows `kvenya-*`. Она часть AI-хозяйства, а не игры.
- **CI**: `validate.yml` очищен от тестов удалённых игр; убраны только workflows самих игр (auto-news, razlom-web, supertuxkart-*, voxel-survival, minecraft-classic, seams и т.п.).

## Что ушло в бэкап (архив-тег)

Витрина прежнего сайта (`site/`, `news/`, `developers/`, `torrent/`), остальные игры (`boris`, `razlom`, `polycity`, `country-atlas`, `road-tycoon`, `truck-showroom`, `shooter*`, `dead-district`, `warehouse-crew`, `kvenya`, `collection`, `game-base` и др.), игровые workflows и шаблоны issue/PR. RoxTown Carnage и Zimnik восстановлены отдельно в каталоге. Ничего не утеряно — архивный срез остаётся в теге.

## Как добавить игру в каталог

1. При необходимости восстановите проект из архива: `git checkout archive/full-games-2026-12-10 -- папка-игры`.
2. Положите обложку в `assets/covers/` или храните её в папке игры.
3. Добавьте в `games.json` запись с относительным URL запуска:

```json
{
  "id": "snake-3d",
  "title": "3D Snake",
  "genre": "arcade",
  "added": "2026-12",
  "status": "в каталоге",
  "cover": "assets/covers/snake-3d.png",
  "url": "snake-3d/",
  "tags": ["змейка", "3d"]
}
```

Больше ничего редактировать не нужно — карточка появится на витрине автоматически. Категории (`arcade`, `racing`, `truck`, `puzzle`, `shooter`, `strategy`, `adventure`, `survival`, `sports`, `sandbox`, `horror`, `multiplayer`) заданы в `app.js`.
