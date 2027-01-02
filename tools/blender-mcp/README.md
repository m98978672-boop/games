# Blender MCP

MCP-сервер, который даёт ИИ-клиенту управление Blender. Blender работает
headless внутри процесса через модуль `bpy` из PyPI. Сцена сохраняется между
вызовами, пока сервер запущен.

## Состав

| Файл | Назначение |
|---|---|
| `server.py` | MCP-сервер (FastMCP), инструменты Blender |
| `run.sh` | Запуск: подключает заглушки библиотек и вызывает Python из `.venv` |
| `stubs/` | Заглушки системных библиотек X11/GL, которых нет в песочнице |
| `test_client.py` | Проверочный клиент: поднимает сервер и вызывает все инструменты |
| `requirements.txt` | `bpy==4.2.0`, `mcp<2` |

## Инструменты

- `blender_execute_code(code)`: выполнить Python с `bpy` (основной способ строить сцену)
- `blender_scene_info()`: объекты, материалы, камера, настройки рендера
- `blender_render(filename, width, height, samples, engine)`: PNG в `output/`
- `blender_save_blend(filename)` / `blender_open_blend(filename)`: `.blend` в `output/`
- `blender_reset_scene()`: очистить сцену
- `blender_list_output()`: файлы в `output/`

## Установка

Ничего ставить вручную не нужно. `run.sh` сам вызывает `setup.sh`, если окружения
нет или `bpy` не грузится. `setup.sh` создаёт `.venv` (нужен `python3.11`) и ставит
`bpy==4.2.0` и `mcp` из PyPI. Переменная `BLENDER_MCP_VENV` меняет путь к окружению.

## Запуск

```bash
.venv/bin/python tools/blender-mcp/test_client.py   # самопроверка
tools/blender-mcp/run.sh                            # stdio-сервер для MCP-клиента
tools/blender-mcp/run.sh --http                     # streamable-http на :8000 (/mcp)
```

Подключение stdio-сервера к клиенту, поддерживающему MCP (например, Claude Desktop):

```json
{
  "mcpServers": {
    "blender": {
      "command": "bash",
      "args": ["/полный/путь/tools/blender-mcp/run.sh"]
    }
  }
}
```

## Ограничения и «костыли»

- **Заглушки библиотек.** В песочнице нет `libXrender`, `libGL`, `libxkbcommon` и др.
  `stubs/build_stubs.sh` собирает `.so` с теми же именами, где функции возвращают 0.
  Они нужны только для загрузки `bpy`. Работают `--background`, Python-код и Cycles на CPU.
  EEVEE (нужен GL) и всё, что открывает окно, здесь не работает.
  На машине с нормальными системными библиотеками заглушки не нужны.
- **stdout.** Blender пишет в stdout на уровне C. В stdio-режиме это бы сломало MCP,
  поэтому на время вызовов fd 1 перенаправляется в stderr.
- **Потокобезопасность.** Все вызовы bpy идут через один lock.
- **Безопасность.** `blender_execute_code` выполняет произвольный Python без песочницы.
  Используйте только с доверенными клиентами.
- **Версия.** `mcp` 2.x переименовал `FastMCP`, поэтому зафиксирован `mcp<2`.

## Работа через CLI (HTTP)

Сцена живёт, пока работает сервер, поэтому для последовательных команд
используется HTTP-режим:

```bash
tools/blender-mcp/run.sh --http &                       # сервер на 127.0.0.1:8000
.venv/bin/python tools/blender-mcp/cli.py list          # список инструментов
.venv/bin/python tools/blender-mcp/cli.py exec tools/blender-mcp/scenes/demo_colored_cubes.py
.venv/bin/python tools/blender-mcp/cli.py render demo.png 640 360 48
.venv/bin/python tools/blender-mcp/cli.py scene
```

Готовые сцены лежат в `scenes/`.

## Куда сохраняется результат

Всё пишется внутри репозитория и коммитится в Git:
- `models/`: `.blend` и `.glb` (`blender_save_blend`, `blender_export_glb`)
- `renders/`: PNG (`blender_render`)

## Лаунчер

```bash
tools/blender-mcp/start.sh            # поднять сервер (окружение ставится само)
tools/blender-mcp/start.sh --build    # то же + построить дом из scenes/build_house.py
tools/blender-mcp/start.sh --stdio    # режим для MCP-клиента по stdio
```

Примеры моделей: `scenes/build_house.py` → `models/house.blend`, `models/house.glb`, `renders/house.png`.
