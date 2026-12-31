"""Точка входа `python -m youtube_studio …`.

`gui` и `install` работают на чистом Python (только стандартная библиотека) — с них
начинается установка, поэтому сюда не тянем тяжёлые модули (fastapi, PIL, …): они
появятся только после того, как пакеты поставлены в .venv.
"""
import sys

if __name__ == "__main__":
    argv = sys.argv[1:]
    if argv and argv[0] == "desktop":
        from .desktop import main as desktop_main

        raise SystemExit(desktop_main(argv[1:]))
    if argv and argv[0] in ("gui", "install"):
        from .gui import main as light_main

        raise SystemExit(light_main(argv))
    from .cli import main

    raise SystemExit(main())
