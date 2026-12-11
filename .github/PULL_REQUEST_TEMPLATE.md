## Что изменено?

<!-- Кратко опиши игру или улучшение. Для новой игры укажи slug папки. -->

## Уведомление автора витрины

- [ ] Запросил(а) ревью у `@m98978672-boop`, чтобы владелец репозитория получил уведомление.

## Проверки

- [ ] `node site/tests/community-catalog.mjs`
- [ ] `node site/scripts/scan-submission-antivirus.mjs`
- [ ] `node site/scripts/check-game-health.mjs` (launch page and local runtime assets must load over HTTP)
- [ ] `node game-base/tests/smoke.mjs`
- [ ] `node game-base/tests/logic.mjs`
- [ ] `npm test --prefix cloud-play` (если менялся PLAYBRIDGE/backend)

## Для новой игры

Автоматические проверки отклонят PR, если ClamAV/антивирус блокирует изменённые материалы, страница запуска или нужный локальный ресурс отвечает ошибкой, либо каталог ссылается на внешний/непроверяемый запуск.

- [ ] Код и материалы мои или лицензированы для размещения; автор указан.
- [ ] Добавлена папка игры с `index.html`, `cover.svg`, `README.md` и лицензией/разрешением.
- [ ] Добавлена запись в `site/community-games.json`.
- [ ] Игра проверена на телефоне и компьютере.
- [ ] В коде нет секретов, трекеров или неописанных внешних сервисов.
