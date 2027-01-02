# Библиотекарь — установка на Windows
#
# Запуск (правый клик → «Выполнить с помощью PowerShell» либо в консоли):
#   powershell -ExecutionPolicy Bypass -File tools\install.ps1
#
# Скрипт:
#   1) проверяет Python 3.11+;
#   2) копирует программу в %LOCALAPPDATA%\Programs\Librarian;
#   3) при желании ставит необязательные пакеты (pywebview, pystray, pillow);
#   4) создаёт ярлык «Библиотекарь» на рабочем столе.
#
# Ничего не пишет в C:\Windows, не трогает реестр автозапуска и не требует прав администратора.

param(
    [switch]$SkipExtras,
    [switch]$NoShortcut,
    [string]$InstallDir = "$env:LOCALAPPDATA\Programs\Librarian"
)

$ErrorActionPreference = "Stop"
$SourceDir = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)

Write-Host "== Библиотекарь: установка ==" -ForegroundColor Cyan
Write-Host "Источник: $SourceDir"
Write-Host "Назначение: $InstallDir"

# ---------- 1. Python ----------
$python = $null
foreach ($candidate in @("python", "py")) {
    try {
        $version = & $candidate --version 2>$null
        if ($version -match "Python (\d+)\.(\d+)") {
            $major = [int]$Matches[1]; $minor = [int]$Matches[2]
            if ($major -eq 3 -and $minor -ge 11) { $python = $candidate; break }
        }
    } catch { }
}
if (-not $python) {
    Write-Host ""
    Write-Host "Нужен Python 3.11 или новее." -ForegroundColor Yellow
    Write-Host "Скачайте с https://www.python.org/downloads/windows/ и при установке"
    Write-Host "отметьте галочку «Add python.exe to PATH», затем запустите этот скрипт снова."
    exit 1
}
Write-Host "Python найден: $(& $python --version)"

# ---------- 2. Копирование ----------
$targets = @("run.py", "README.md", "core", "ui", "backend", "tools")
New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
foreach ($item in $targets) {
    $from = Join-Path $SourceDir $item
    if (Test-Path $from) {
        Copy-Item -Recurse -Force $from (Join-Path $InstallDir $item)
    }
}

# ---------- 3. Необязательные пакеты ----------
if (-not $SkipExtras) {
    Write-Host "Ставлю необязательные пакеты (окно WebView2 и трей)…"
    try {
        & $python -m pip install --quiet --disable-pip-version-check pywebview pystray pillow
        Write-Host "Пакеты установлены." -ForegroundColor Green
    } catch {
        Write-Host "Не удалось поставить пакеты — окно откроется в браузере. Это не мешает работе." -ForegroundColor Yellow
    }
}

# ---------- 4. Обёртка запуска ----------
$launcher = Join-Path $InstallDir "Librarian.cmd"
@"
@echo off
cd /d "%~dp0"
start "" pythonw run.py
"@ | Set-Content -Path $launcher -Encoding ASCII

# ---------- 5. Ярлык ----------
if (-not $NoShortcut) {
    $desktop = [Environment]::GetFolderPath("Desktop")
    $lnk = Join-Path $desktop "Библиотекарь.lnk"
    $shell = New-Object -ComObject WScript.Shell
    $shortcut = $shell.CreateShortcut($lnk)
    $shortcut.TargetPath = $launcher
    $shortcut.WorkingDirectory = $InstallDir
    $shortcut.Description = "Библиотекарь — личный ИИ-агент"
    $shortcut.WindowStyle = 7
    $shortcut.Save()
    Write-Host "Ярлык на рабочем столе: $lnk" -ForegroundColor Green
}

Write-Host ""
Write-Host "Готово. Двойной клик по «Библиотекарь» на рабочем столе открывает окно чата." -ForegroundColor Cyan
Write-Host "Данные (каталог памяти, настройки, журнал): $env:LOCALAPPDATA\Librarian"
Write-Host "Тел страниц на диске нет: память живёт в облаке."
Write-Host ""
Write-Host "Дальше по желанию:"
Write-Host "  • LibreHardwareMonitor — реальные градусы CPU/GPU (порт 8085)"
Write-Host "  • адрес облачной библиотеки и токен — вкладка «Настройки»"
Write-Host "  • ключ модели — там же, для полноценного диалога"
