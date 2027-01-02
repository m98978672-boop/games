#!/usr/bin/env python3
"""Собирает ОДИН файл «Библиотекарь-Установка.bat».

Внутри файла: заголовок для cmd, маркер, PowerShell-нагрузка и base64-ZIP с кодом
агента. Пользователь запускает один файл — тот сам скачивает Python, локальную
модель и движок, всё настраивает и ставит ярлык на рабочий стол.

    python3 tools/make_bootstrap.py                  # в корень librarian/
    python3 tools/make_bootstrap.py --out /tmp/x.bat
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import io
import sys
import zipfile
from pathlib import Path

LIB_DIR = Path(__file__).resolve().parent.parent
PAYLOAD = LIB_DIR / "tools" / "bootstrap_payload.ps1"
DEFAULT_OUT = LIB_DIR / "Библиотекарь-Установка.bat"
MARKER = "#__PS_START__#"
PLACEHOLDER = "__APP_ZIP_B64__"
FIXED_DATE = (2020, 1, 1, 0, 0, 0)

# что попадает в установщик (тесты и служебные скрипты — нет)
INCLUDE = ("run.py", "README.md", "core", "ui", "backend")
SKIP_SUFFIXES = (".pyc", ".pyo", ".gguf", ".zip", ".lnk")

HEADER = """@echo off
setlocal EnableExtensions
chcp 65001 >nul
title Librarian setup
set "SELF=%~f0"
set "LIBRARIAN_SETUP_ARGS=%*"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$m=[char]35+'__PS_START__#';$s=[IO.File]::ReadAllText($env:SELF);$i=$s.IndexOf($m);if($i -lt 0){exit 2};Invoke-Expression $s.Substring($i)"
exit /b %ERRORLEVEL%
"""


def collect_files(base: Path = LIB_DIR) -> list[Path]:
    files: list[Path] = []
    for name in INCLUDE:
        target = base / name
        if target.is_file():
            files.append(target)
        elif target.is_dir():
            for item in sorted(target.rglob("*")):
                if not item.is_file():
                    continue
                if "__pycache__" in item.parts:
                    continue
                if item.suffix.lower() in SKIP_SUFFIXES:
                    continue
                files.append(item)
    return files


def build_zip(base: Path = LIB_DIR) -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for path in collect_files(base):
            arcname = path.relative_to(base).as_posix()
            info = zipfile.ZipInfo(arcname, date_time=FIXED_DATE)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            archive.writestr(info, path.read_bytes())
    return buffer.getvalue()


def wrap_base64(data: bytes, width: int = 120) -> str:
    encoded = base64.b64encode(data).decode("ascii")
    return "\n".join(encoded[i : i + width] for i in range(0, len(encoded), width))


def build_bootstrap(base: Path = LIB_DIR, out: Path | None = None) -> Path:
    payload = PAYLOAD.read_text(encoding="utf-8")
    if payload.count(MARKER) > 0:
        raise ValueError("в нагрузке не должно быть маркера " + MARKER)
    if PLACEHOLDER not in payload:
        raise ValueError("в нагрузке нет места под код: " + PLACEHOLDER)

    archive = build_zip(base)
    payload = payload.replace(PLACEHOLDER, wrap_base64(archive))

    header = HEADER.replace("%MARKER%", MARKER)
    document = header + MARKER + "\n" + payload
    document = document.replace("\r\n", "\n").replace("\n", "\r\n")

    target = Path(out) if out else DEFAULT_OUT
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(document.encode("utf-8"))

    digest = hashlib.sha256(target.read_bytes()).hexdigest()[:16]
    print(f"установщик: {target}")
    print(f"  код агента (zip): {len(archive) / 1024:.1f} КБ, base64: {len(document) / 1024:.1f} КБ")
    print(f"  sha256 (16): {digest}")
    return target


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Сборка одного файла установки «Библиотекарь»")
    parser.add_argument("--out", default="", help="куда сохранить .bat")
    args = parser.parse_args(argv)
    build_bootstrap(out=Path(args.out) if args.out else None)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
