"""Сборка архива YouTube-Studio-1.0.0.zip (внутри — файл «Запуск ПО.bat»).

Архив детерминированный: фиксированные даты в zip, одинаковый код → одинаковые байты.
Используется и локально, и в GitHub Actions (workflow youtube-studio-release.yml).

Использование:  python make_zip.py [--studio ..] [--out ../../YouTube-Studio-1.0.0.zip]
"""
from __future__ import annotations

import argparse
import io
import re
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
TOP = "YouTube-Studio"
LAUNCH_NAME = "Запуск ПО.bat"  # имя файла, который пользователь видит и жмёт
FIXED_TIME = (2026, 1, 1, 0, 0, 0)


def _version() -> str:
    text = (ROOT / "youtube_studio" / "__init__.py").read_text(encoding="utf-8")
    m = re.search(r'__version__\s*=\s*["\']([^"\']+)["\']', text)
    return m.group(1) if m else "0.0.0"


OUT_DEFAULT = ROOT.parent / f"{TOP}-{_version()}.zip"

README_TXT = """YouTube Studio — как запустить (ничего скачивать руками не нужно)

1. Распакуйте архив в обычную папку целиком (например C:\\YouTube-Studio).
   Не запускайте файлы прямо из окна архива — только из распакованной папки.
2. Windows: двойной клик по «Запуск ПО.bat».   macOS / Linux: ./start.sh в папке.

Python ставить не обязательно: двойной клик по «Запуск ПО.bat» СРАЗУ открывает окно
(консоль прячется). В нём видно, как студия ищет Python 3.10+, а если его нет — ставит его
сама (winget или официальный установщик python.org) с прогресс-баром и живым логом.
Потом откроется ОКНО УСТАНОВКИ (как в обычных программах): шаги, прогресс-бар, живой лог
и отчёт «что установлено · сколько заняло · куда легло». Нажмите «Установить и запустить» —
всё произойдёт само: .venv, пакеты, ffmpeg, espeak-ng, русские голоса Piper; потом студия
запустится, а панель откроется в браузере.

Если tkinter в системе нет (Linux без python3-tk) — тот же сценарий идёт в консоли, без окна.

В панели: вкладка «Каталоги» — выбрать тему, «Настройки» — подключить YouTube,
«Проверка на баги» — кнопка «Проверить всё».

Обновления: студия сама проверяет GitHub при запуске и раз в 6 часов, скачивает новый
архив, устанавливает его и перезапускается — без вашего участия (в панели есть кнопка
«Обновить сейчас»).
"""


def build_zip(studio_dir: Path, setup_exe: Path | None = None, flat: bool = False) -> bytes:
    """Байты архива (детерминированные).

    setup_exe — если указан, кладём установщик YouTubeStudio-Setup.exe внутрь архива
    (он собирается из архива БЕЗ себя, поэтому рекурсии нет).
    flat — файлы без папки YouTube-Studio/ верхнего уровня. Такой архив кладётся
    внутрь установщика: он распаковывает его прямо в папку установки, поэтому
    start.ps1 оказывается рядом с ней, а не в лишнем подкаталоге.
    """
    studio_dir = Path(studio_dir)
    files: list[tuple[str, bytes]] = []

    def add(rel: str, data: bytes) -> None:
        files.append((rel if flat else f"{TOP}/{rel}", data))

    # файл запуска с русским именем + те же файлы с латинскими именами
    bat = (studio_dir / "start.bat").read_bytes()
    add(LAUNCH_NAME, bat)
    for name in ("start.bat", "start.ps1", "start.sh", "uninstall.bat", "requirements.txt", "README_RU.md"):
        p = studio_dir / name
        if p.is_file():
            add(name, p.read_bytes())
    add("ЧИТАЙ-МЕНЯ.txt", README_TXT.encode("utf-8"))

    if setup_exe:
        exe = Path(setup_exe)
        if exe.is_file():
            add(exe.name, exe.read_bytes())

    pkg = studio_dir / "youtube_studio"
    if pkg.is_dir():
        # НЕ только *.py: панель читает youtube_studio/panel_ui.html — без него
        # главная страница падала с FileNotFoundError (так было в 1.0.9)
        for f in sorted(pkg.rglob("*")):
            if not f.is_file() or "__pycache__" in f.parts or f.suffix == ".pyc":
                continue
            add(f.relative_to(studio_dir).as_posix(), f.read_bytes())

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        if not flat:
            # папка верхнего уровня отдельной записью — как это делают виндовые архиваторы;
            # без неё старые распаковщики Windows иногда ругаются «сжатая папка недействительна»
            d = zipfile.ZipInfo(TOP + "/", date_time=FIXED_TIME)
            d.create_system = 0          # FAT, как у Windows
            d.external_attr = 0x10       # атрибут «каталог» (DOS)
            z.writestr(d, b"")
        for name, data in files:
            info = zipfile.ZipInfo(name, date_time=FIXED_TIME)
            info.compress_type = zipfile.ZIP_DEFLATED
            if name.endswith(".sh"):
                info.create_system = 3            # unix: нужен бит «исполняемый»
                info.external_attr = 0o755 << 16
            else:
                info.create_system = 0            # FAT: обычный файл, атрибут «архивный»
                info.external_attr = 0x20
            z.writestr(info, data)
    return buf.getvalue()


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="собрать архив YouTube-Studio-1.0.0.zip")
    ap.add_argument("--studio", default=str(ROOT), help="папка youtube-studio")
    ap.add_argument("--out", default=str(OUT_DEFAULT), help="куда положить zip")
    ap.add_argument("--with-setup", default="", help="положить внутрь архива собранный YouTubeStudio-Setup.exe")
    ap.add_argument("--flat", action="store_true", help="без папки YouTube-Studio/ (для установщика)")
    a = ap.parse_args(argv)
    data = build_zip(Path(a.studio), Path(a.with_setup) if a.with_setup else None, flat=a.flat)
    out = Path(a.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(data)
    z = zipfile.ZipFile(io.BytesIO(data))
    print(f"готово: {out} · {len(data) / 1024:.1f} КБ · файлов: {len(z.namelist())}")
    print("  файл запуска:", [n for n in z.namelist() if LAUNCH_NAME in n] or "НЕТ!")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())