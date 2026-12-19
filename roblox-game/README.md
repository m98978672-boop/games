# Подключение Roblox Studio через Rojo

Этот проект позволяет мне (AI-агенту в репозитории) писать и править Luau-скрипты в реальном времени, а тебе — видеть эти изменения прямо в Roblox Studio. Схема работы:

```
Я правлю файлы в папке src/  →  rojo serve у тебя на ПК  →  плагин Rojo в Studio  →  изменения появляются в игре
```

## Ссылки

| Что | Ссылка |
| --- | --- |
| Скачать Rojo 7 (Windows/macOS/Linux) | https://github.com/rojo-rbx/rojo/releases |
| Инструкция по установке Rojo | https://rojo.space/docs/v7/getting-started/installation/ |
| Плагин Rojo 7 для Studio | https://www.roblox.com/library/13916111004/Rojo |
| Документация Rojo | https://rojo.space/docs/v7/ |
| Инструмент управления версиями Rokit (опционально) | https://github.com/rojo-rbx/rokit#installation |

## Полная инструкция (по шагам)

### Шаг 1. Скачать Rojo CLI

1. Открой https://github.com/rojo-rbx/rojo/releases
2. Скачай файл для своей системы:
   - **Windows:** `rojo-7.x.x-windows-x86_64.zip`
   - **macOS:** `rojo-7.x.x-macos-x86_64.zip` (или `aarch64` для Apple Silicon)
   - **Linux:** `rojo-7.x.x-linux-x86_64.zip`
3. Распакуй архив и положи файл `rojo` (`rojo.exe` на Windows) в любую постоянную папку.
4. Добавь эту папку в **PATH** (чтобы работала команда `rojo` из любого места):
   - **Windows:** Параметры системы → Переменные среды → Переменные пользователя → Path → Новый → путь к папке.
   - **macOS/Linux:** добавь строку в `~/.bashrc` или `~/.zshrc`, например:
     ```bash
     export PATH="$HOME/rojo-tools:$PATH"
     ```
5. Проверь в терминале:
   ```bash
   rojo --version
   ```

> **Альтернатива:** установи **Rokit** (менеджер инструментов от авторов Rojo) — https://github.com/rojo-rbx/rokit#installation — и просто выполни `rokit add rojo-rbx/rojo && rokit install`. Тогда файл `rokit.toml` в этой папке сам позаботится о версии.

### Шаг 2. Установить плагин Rojo в Studio

Выбери любой способ:

- **Через CLI (самый простой):** выполни в терминале
  ```bash
  rojo plugin install
  ```
- **Вручную:** открой в Studio вкладку **Plugins** → **Plugins Folder** → положи туда скачанный с https://www.roblox.com/library/13916111004/Rojo файл `Rojo7.rbxm`.
- Через **Creator Store** в Studio: найди «Rojo 7» и нажми Install.

### Шаг 3. Собрать игру из проекта (первый запуск)

1. Открой терминал и перейди в папку проекта:
   ```bash
   cd путь/к/репозиторию/roblox-game
   ```
2. Собери файл игры:
   ```bash
   rojo build -o MyGame.rbxl
   ```
3. Открой `MyGame.rbxl` двойным кликом — он откроется в Roblox Studio.

### Шаг 4. Запустить синхронизацию

1. В терминале в папке `roblox-game`:
   ```bash
   rojo serve
   ```
2. В Studio открой панель плагина Rojo (вкладка **Plugins** → **Rojo**).
3. Нажми **Connect**.
4. Готово! Теперь изменения в файлах `src/` появляются в Studio автоматически.

### Шаг 5. Работа со мной

- Проси меня менять/добавлять скрипты в папку `src/` этого проекта.
- Я правлю файлы → ты просто смотришь, как они обновляются в Studio (при открытом `rojo serve`).
- Если синхронизация не обновилась, в панели Rojo нажми **Sync**.

## Структура проекта

```
roblox-game/
├── default.project.json     # карта файлов → места в Studio (ServerScriptService и т.д.)
├── rokit.toml               # версия Rojo (если используешь Rokit)
└── src/
    ├── server/Main.server.lua   # серверные скрипты
    ├── server/Coins.server.lua  # монеты и лидерборд
    ├── client/Main.client.lua   # клиентские скрипты
    ├── client/Hud.client.lua    # интерфейс: счётчик монет
    └── shared/Config.lua        # общий модуль (ReplicatedStorage)
```

`default.project.json` определяет, в какой сервис Studio попадает каждый файл. Например, чтобы добавить папку для моделей, скажи мне — я дополню проект.

## Частые вопросы

- **Изменения не появляются в Studio.** Проверь: запущен ли `rojo serve`, нажат ли Connect в плагине, не закрылось ли окно терминала. Иногда помогает переподключение.
- **Конфликт с моими правками.** Не редактируй те же скрипты одновременно в Studio и файлах — приоритет у того, кто пишет последним. Правь через меня или через файлы.
- **Хочу подключить своё уже существующее место.** Скажи мне — я научу тебя использовать `rojo syncback` (импорт существующей игры в файлы) или составлю `default.project.json` под твою структуру.
