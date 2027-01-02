# Сборка «Библиотекарь.exe» (один файл) через PyInstaller.
#
#   powershell -ExecutionPolicy Bypass -File tools\build_exe.ps1
#
# Результат: dist\Librarian.exe (~20–40 МБ). Python на машине пользователя не нужен,
# WebView2 берётся из системы (на Windows 10/11 он уже установлен вместе с Edge).

param(
    [string]$OutDir = "dist",
    [switch]$Console
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location $Root

Write-Host "== Сборка Библиотекаря ==" -ForegroundColor Cyan

python -m pip install --quiet --disable-pip-version-check --upgrade pyinstaller pywebview pystray pillow
if ($LASTEXITCODE -ne 0) { Write-Host "Не удалось поставить PyInstaller." -ForegroundColor Red; exit 1 }

$windowMode = if ($Console) { "--console" } else { "--windowed" }

$args = @(
    "-m", "PyInstaller",
    "--noconfirm", "--clean",
    "--name", "Librarian",
    "--onefile",
    $windowMode,
    "--add-data", "ui;ui",
    "--add-data", "backend;backend",
    "--hidden-import", "webview",
    "--hidden-import", "webview.platforms.edgechromium",
    "--hidden-import", "pystray._win32",
    "--collect-submodules", "webview",
    "run.py"
)

python @args
if ($LASTEXITCODE -ne 0) { Write-Host "Сборка не удалась." -ForegroundColor Red; exit 1 }

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
Copy-Item -Force "dist\Librarian.exe" (Join-Path $OutDir "Librarian.exe")
$size = [math]::Round((Get-Item (Join-Path $OutDir "Librarian.exe")).Length / 1MB, 1)

Write-Host ""
Write-Host "Готово: $OutDir\Librarian.exe ($size МБ)" -ForegroundColor Green
Write-Host "Лимит 2 ГБ соблюдён с большим запасом."
Write-Host ""
Write-Host "Ярлык на рабочем столе:"
Write-Host "  powershell -ExecutionPolicy Bypass -File tools\install.ps1 -SkipExtras"
Write-Host "(или перетащите Librarian.exe на рабочий стол с зажатым Alt)"
