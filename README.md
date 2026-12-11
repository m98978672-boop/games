# MiniForge — игровые миры для Telegram

**MiniForge Worlds** — запускаемая в браузере и Telegram Web App 3D-игра: блочный аватар, живая площадь, паркур, остров, кристаллы, управление с клавиатуры и сенсорного экрана. Включи «Играть вместе», чтобы другие участники этой же комнаты видели движение твоего аватара. В режиме «Строить» можно создавать собственные острова, сохранять их локально и переносить между устройствами через экспорт/импорт файла мира. Доступ из каталога — карточка MiniForge Worlds в `games.json`, адрес страницы — `worlds/`.

Главная MiniForge также содержит каталог игр, карточки с описаниями и авторами, историю запусков и настройки. Игры каталога открываются отдельно. Mini App использует Telegram WebApp API; для запуска внутри Telegram страница должна быть опубликована по HTTPS и подключена к Telegram-боту. Созданные пользователем миры пока сохраняются в браузере; позиции игроков работают через отдельную временную таблицу MiniForge в Supabase.

Другие прежние игры и старая витрина сохранены в бэкап-теге `archive/full-games-2026-12-10` на предыдущем состоянии `main` (6742 файла, дерево хеш-в-хеш с ним) и в истории репозитория. Восстановить любой другой проект из архива можно одной командой:

```bash
git checkout archive/full-games-2026-12-10 -- путь/к/файлу <путь>   # один файл/папка
git checkout -b restore archive/full-games-2026-12-10                # всё целиком
```

## Что осталось в репозитории

- **MiniForge** — каталог с горизонтальными лентами друзей, игр и истории запусков; карточки игр показывают описание/авторов и запускаются в новой вкладке. «Создать проект» открывает `studio/`.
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
