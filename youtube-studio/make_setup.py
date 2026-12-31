"""Сборка установщика YouTubeStudio-Setup.exe (настоящий Windows-установщик, без консоли).

Что внутри: скомпилированный staб setup_stub.c (GUI-подсистема) + zip со студией,
дописанный в конец файла, + trailer (смещение, размер, магия). Установщик при запуске
сам себя распаковывает в %LOCALAPPDATA%\\Programs\\YouTubeStudio и открывает окно.

Сборка (Linux): тулчейн zig ставится из PyPI, Windows-бинарник получается кросс-компиляцией.
    python -m ziglang cc -target x86_64-windows-gnu -O2 -Wl,--subsystem,windows \
        -o build/setup_stub.exe youtube-studio/setup_stub.c
    python youtube-studio/make_setup.py --studio youtube-studio --out YouTubeStudio-Setup.exe \
        --stub build/setup_stub.exe

Использование:  python make_setup.py [--studio ..] [--out ../../YouTubeStudio-Setup.exe] [--stub путь]
                 [--zip путь]  (взять готовый zip вместо сборки из папки)
"""
from __future__ import annotations

import argparse
import shutil
import struct
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))

import make_zip  # noqa: E402

MAGIC = b"YSPAY001"
TRAILER = struct.Struct("<QQ8s")  # off, size, magic


def _version() -> str:
    return make_zip._version()


def build_stub(studio_dir: Path, out_stub: Path) -> Path:
    """Компилирует setup_stub.c кросс-компилятором zig (ставится из PyPI: pip install ziglang)."""
    src = studio_dir / "setup_stub.c"
    if not src.is_file():
        raise SystemExit(f"нет исходника установщика: {src}")
    out_stub.parent.mkdir(parents=True, exist_ok=True)
    zig = shutil.which("zig")
    cmd = [zig] if zig else [sys.executable, "-m", "ziglang"]
    if not zig:
        try:
            import ziglang  # noqa: F401
        except Exception:
            raise SystemExit("нет zig: установите `pip install ziglang` или передайте --stub")
    cmd += [
        "cc", "-target", "x86_64-windows-gnu", "-O2", "-Wl,--subsystem,windows",
        "-o", str(out_stub), str(src),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0 or not out_stub.is_file():
        raise SystemExit("не удалось собрать staб установщика:\n" + (proc.stderr or proc.stdout)[-2000:])
    return out_stub


def build_exe(stub: Path, payload: bytes, out: Path) -> bytes:
    """exe = staб + zip + trailer. Возвращает байты файла."""
    stub_bytes = Path(stub).read_bytes()
    if not stub_bytes.startswith(b"MZ"):
        raise SystemExit(f"это не Windows-исполняемый файл: {stub}")
    trailer = TRAILER.pack(len(stub_bytes), len(payload), MAGIC)
    data = stub_bytes + payload + trailer
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(data)
    return data


def read_payload(exe_path: str | Path) -> tuple[bytes, int, int]:
    """Достаёт вложенный zip из установщика: (zip_bytes, off, size). Бросает ValueError, если не установщик."""
    data = Path(exe_path).read_bytes()
    if len(data) < TRAILER.size:
        raise ValueError("файл слишком короткий")
    off, size, magic = TRAILER.unpack(data[-TRAILER.size:])
    if magic != MAGIC:
        raise ValueError("в файле нет данных установщика (магия не найдена)")
    if off + size + TRAILER.size != len(data):
        raise ValueError("размер вложения не совпадает с файлом")
    return data[off:off + size], off, size


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="сборка установщика YouTubeStudio-Setup.exe")
    ap.add_argument("--studio", default=str(ROOT))
    ap.add_argument("--out", default=str(ROOT.parent / "YouTubeStudio-Setup.exe"))
    ap.add_argument("--stub", default="", help="готовый setup_stub.exe (если не собирать)")
    ap.add_argument("--zip", default="", help="готовый zip вместо сборки из папки")
    ap.add_argument("--no-build-stub", action="store_true")
    a = ap.parse_args(argv)

    studio = Path(a.studio).resolve()
    if a.zip:
        payload = Path(a.zip).read_bytes()
        zip_name = Path(a.zip).name
    else:
        # ПЛОСКИЙ архив: установщик распаковывает его прямо в папку установки,
        # поэтому start.ps1 должен лежать в корне, а не в YouTube-Studio/
        payload = make_zip.build_zip(studio, flat=True)
        zip_name = f"YouTube-Studio-{_version()}.zip (плоский, без верхней папки)"

    stub = Path(a.stub) if a.stub else ROOT / "build" / "setup_stub.exe"
    if not stub.is_file() and not a.no_build_stub:
        print("собираю staб установщика (zig)...")
        build_stub(studio, stub)
    if not stub.is_file():
        raise SystemExit(f"нет staба: {stub} (соберите: pip install ziglang и запустите make_setup.py)")

    out = Path(a.out)
    build_exe(stub, payload, out)
    print(f"готово: {out} · {out.stat().st_size / 1024:.1f} КБ · внутри {zip_name} ({len(payload) / 1024:.1f} КБ)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())