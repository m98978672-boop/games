# GAMES · HUB — новый дом игр

Это новая, чистая витрина игр (пустая). Старый Games **не удалён**, а перенесён в бэкап: **тег `archive/full-games-2026-12-10`** на предыдущем состоянии `main` (6742 файла, дерево хеш-в-хеш с ним) + вся история репозитория. Восстановить что угодно из старого Games можно одной командой:

```bash
git checkout archive/full-games-2026-12-10 -- путь/к/файлу <путь>   # один файл/папка
git checkout -b restore archive/full-games-2026-12-10                # всё целиком
```

## Что осталось в репозитории

- **GAMES·HUB** — эта витрина: поиск, категории, избранное, каталог из `games.json` (пуст).
- **AI-инструменты и программы** — нетронуты: `ratcore/`, `ai-modeller/`, `mesh-studio/`, `qwen-home/`, `frontline-command/`, `tools/`, `youtube-bot/`, `supabase/`, `antiblock/`, `vpn/`, `bridge/`, `cloud-play/`, `ratmes/`, `route-engine/`, `folder-os/`, `assets-vault/`, `docs/`, `deliverables/`.
- **AI-житель «Квени»** — тоже остался: `kvenya/`, `qwen-home/`, `sw.js` (переписан под витрину), workflows `kvenya-*`. Она часть AI-хозяйства, а не игры.
- **CI**: `validate.yml` очищен от тестов удалённых игр; убраны только workflows самих игр (auto-news, razlom-web, supertuxkart-*, voxel-survival, minecraft-classic, seams и т.п.).

## Что ушло в бэкап (архив-тег)

Витрина старого сайта (`index.html`, `site/`, `news/`, `developers/`, `torrent/`), все игры (`boris`, `razlom`, `polycity`, `country-atlas`, `road-tycoon`, `truck-showroom`, `shooter*`, `dead-district`, `warehouse-crew`, `kvenya`, `roxtown`, `zimnik*`, `collection`, `game-base` и др.), игровые workflows и шаблоны issue/PR. Ничего не утеряно — всё лежит в теге.

## Как добавить игру (когда придёт время переезда)

1. Возьмите игру из архива: `git checkout archive/full-games-2026-12-10 -- папка-игры`.
2. Положите её обложку в `assets/covers/`.
3. Впишите запись в `games.json`:

```json
{
  "id": "snake-3d",
  "title": "3D Snake",
  "genre": "arcade",
  "added": "2026-12",
  "status": "в каталоге",
  "cover": "assets/covers/snake-3d.png",
  "tags": ["змейка", "3d"]
}
```

Больше ничего редактировать не нужно — карточка появится на витрине автоматически. Категории (`arcade`, `racing`, `truck`, `puzzle`, `shooter`, `strategy`, `adventure`, `survival`, `sports`, `sandbox`, `horror`, `multiplayer`) заданы в `app.js`.
