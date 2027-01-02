#!/usr/bin/env python3
"""Точка входа «Библиотекаря».

    python3 run.py               # окно чата (WebView2 или Edge в режиме приложения)
    python3 run.py --browser     # принудительно обычный браузер
    python3 run.py --no-window   # только сервер, ссылка в консоли
    python3 run.py --tray        # свернуть в трей
    python3 run.py --print-demo  # быстрый неинтерактивный самотест без окна
"""

from __future__ import annotations

import argparse
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from core import __version__  # noqa: E402
from core import app as app_module  # noqa: E402


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Библиотекарь — личный ИИ-агент с памятью в облаке")
    parser.add_argument("--version", action="version", version=f"Библиотекарь {__version__}")
    parser.add_argument("--no-window", action="store_true", help="не открывать окно чата")
    parser.add_argument("--browser", action="store_true", help="открыть в системном браузере")
    parser.add_argument("--tray", action="store_true", help="иконка в трее")
    parser.add_argument("--data-dir", default="", help="каталог данных (по умолчанию %%LOCALAPPDATA%%\\Librarian)")
    parser.add_argument("--host", default="127.0.0.1", help="адрес прослушивания UI-сервера")
    parser.add_argument("--port", type=int, default=0, help="порт UI-сервера (0 — свободный)")
    parser.add_argument("--print-demo", action="store_true", help="прогнать демо-диалог и выйти")
    args = parser.parse_args(argv)

    data_dir = Path(args.data_dir) if args.data_dir else None

    if args.print_demo:
        ctx = app_module.build_context(data_dir, host=args.host, port=args.port)
        for message in (
            "запомни: я пью чай без сахара и предпочитаю тёмную тему",
            "что ты знаешь про чай?",
            "какая температура?",
            "покажи журнал действий",
        ):
            reply = ctx.agent.handle(message)
            print(">", message)
            print(reply["text"])
            print("-" * 60)
        return 0

    if args.browser:
        from core.desktop import open_app_window, open_in_default_browser, start_tray

        ctx = app_module.build_context(data_dir, host=args.host, port=args.port)
        ctx.server.start()
        url = ctx.server.url
        print("Библиотекарь:", url)
        if args.tray:
            start_tray(url, ctx.server.shutdown)
        open_in_default_browser(url)
        try:
            while not ctx.server.stopped:
                time.sleep(0.5)
                ctx.governor.plan()
        except KeyboardInterrupt:
            pass
        ctx.brain.stop()
        ctx.server.shutdown()
        return 0

    return app_module.run(
        headless=args.no_window,
        open_window=not args.no_window,
        tray=args.tray,
        data_dir=data_dir,
        host=args.host,
        port=args.port,
    )


if __name__ == "__main__":
    raise SystemExit(main())
