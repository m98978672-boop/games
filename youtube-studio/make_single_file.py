"""Сборка одного файла запуска YouTubeStudio.bat (самодостаточный, «нажал — открылось окно»).

Внутри bat зашит zip со студией (base64) и маленький PowerShell-скрипт (в -EncodedCommand):
  1) при первом запуске распаковывает студию в %LOCALAPPDATA%\\YouTubeStudio;
  2) запускает start.ps1 — тот находит Python (или ставит его сам: winget / python.org)
     и открывает окно установки `python -m youtube_studio gui`;
  3) при следующих запусках видит, что распаковано, и сразу открывает окно.

Ничего лишнего качать не нужно: один файл → двойной клик → окно установки.

Использование:  python make_single_file.py [--studio ..] [--out ../../YouTubeStudio.bat]
"""
from __future__ import annotations

import argparse
import base64
import io
import textwrap
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PAYLOAD_START = "===YS-B64-START==="
PAYLOAD_END = "===YS-B64-END==="

PS_SCRIPT = r'''$ErrorActionPreference = "Stop"
$self = ""
if ($args.Length -ge 1) { $self = [string]$args[0] }
if (-not $self -or -not (Test-Path -LiteralPath $self)) { Write-Host "Не найден сам файл запуска."; exit 1 }
$raw = [IO.File]::ReadAllText($self)
$m = [regex]::Match($raw, '(?s)===YS-B64-START===(.*?)===YS-B64-END===')
if (-not $m.Success) { Write-Host "Внутри файла нет данных программы."; exit 1 }
$bytes = [Convert]::FromBase64String(($m.Groups[1].Value -replace '\s', ''))
$dir = Join-Path $env:LOCALAPPDATA "YouTubeStudio"
$sha = [BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash($bytes)).Replace("-", "")
$hashFile = Join-Path $dir ".payload_hash"
$need = $true
if ((Test-Path -LiteralPath $hashFile) -and ((Get-Content -LiteralPath $hashFile -Raw).Trim() -eq $sha) -and (Test-Path -LiteralPath (Join-Path $dir "start.ps1"))) { $need = $false }
if ($need) {
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    $zip = Join-Path $env:TEMP "youtube-studio-payload.zip"
    [IO.File]::WriteAllBytes($zip, $bytes)
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    [IO.Compression.ZipFile]::ExtractToDirectory($zip, $dir)
    Remove-Item -LiteralPath $zip -ErrorAction SilentlyContinue
    Set-Content -LiteralPath $hashFile -Value $sha -Encoding ASCII
}
Set-Location -LiteralPath $dir
$rest = @()
if ($args.Length -gt 1) { $rest = @($args[1..($args.Length - 1)]) }
& (Join-Path $dir "start.ps1") @rest
'''

README_TXT = """YouTube Studio - one file, double-click, that is it

1. Put this file anywhere (Desktop is fine) and double-click it.
2. First run: the studio unpacks itself into %LOCALAPPDATA%\\YouTubeStudio
   (no questions asked) and a WINDOW opens at once (the console hides itself).
3. If Python 3 is missing, that same window shows the progress: the launcher
   installs Python by itself (winget or the official python.org installer).
4. Then the install window of the studio opens: steps, progress, live log.
4. In the window press "Установить и запустить" - the studio installs
   everything else and opens the panel in the browser.
"""

B64_WIDTH = 100


def encode_command(text: str) -> str:
    """Текст PowerShell -> base64 UTF-16LE (формат -EncodedCommand)."""
    return base64.b64encode(text.encode("utf-16-le")).decode("ascii")


def payload_zip(studio_dir: Path) -> bytes:
    """Zip со студией (без data/, __pycache__, .venv) — кладётся внутрь bat."""
    buf = io.BytesIO()
    files: list[tuple[str, bytes]] = []
    for name in ("start.bat", "start.ps1", "start.sh", "requirements.txt", "README_RU.md"):
        p = Path(studio_dir) / name
        if p.is_file():
            files.append((name, p.read_bytes()))
    pkg = Path(studio_dir) / "youtube_studio"
    if pkg.is_dir():
        # все файлы пакета, не только .py: панели нужен panel_ui.html
        for f in sorted(pkg.rglob("*")):
            if not f.is_file() or "__pycache__" in f.parts or f.suffix == ".pyc":
                continue
            files.append((f.relative_to(studio_dir).as_posix(), f.read_bytes()))
    files.append(("ЧИТАЙ-МЕНЯ.txt", README_TXT.encode("utf-8")))
    # фиксированные даты в zip: иначе один и тот же код даёт разные байты каждый запуск
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for name, data in files:
            info = zipfile.ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            z.writestr(info, data)
    return buf.getvalue()


def build_bat(studio_dir: Path) -> bytes:
    """Готовый YouTubeStudio.bat (ASCII + CRLF): шапка + EncodedCommand + base64-полезная нагрузка."""
    payload = base64.b64encode(payload_zip(Path(studio_dir))).decode("ascii")
    wrapped = "\n".join(textwrap.wrap(payload, B64_WIDTH))
    enc = encode_command(PS_SCRIPT)
    bat = "\n".join([
        "@echo off",
        "rem ============================================================",
        "rem  YouTube Studio - single file launcher (double-click)",
        "rem  Unpacks itself to %LOCALAPPDATA%\\YouTubeStudio and opens the",
        "rem  install window. Nothing else to download.",
        "rem ============================================================",
        "setlocal",
        'cd /d "%~dp0"',
        "chcp 65001 >nul",
        f'powershell -NoProfile -ExecutionPolicy Bypass -EncodedCommand {enc} "%~f0" %*',
        "if not errorlevel 1 goto :eof",
        "echo.",
        "echo Something went wrong. Check the messages above.",
        "pause",
        "goto :eof",
        "",
        PAYLOAD_START,
        wrapped,
        PAYLOAD_END,
        "",
    ])
    return bat.replace("\n", "\r\n").encode("ascii")


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="собрать один файл запуска YouTubeStudio.bat")
    ap.add_argument("--studio", default=str(ROOT), help="папка youtube-studio")
    ap.add_argument("--out", default=str(ROOT.parent / "YouTubeStudio.bat"), help="куда положить bat")
    a = ap.parse_args(argv)
    data = build_bat(Path(a.studio))
    out = Path(a.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(data)
    print(f"готово: {out} · {len(data) / 1024:.1f} КБ · ASCII+CRLF")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())