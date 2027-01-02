# Библиотекарь — установка ИЗ ПАПКИ (для разработки).
#
# Обычному пользователю это не нужно: запустите один файл «Библиотекарь-Установка.bat» —
# он сам скачает Python, движок и модель, всё настроит и поставит ярлык.
#
# Этот скрипт ставит уже имеющуюся папку с кодом (например, клонированную из git),
# использует системный Python и не скачивает модель:
#
#   powershell -ExecutionPolicy Bypass -File tools\install.ps1
#   powershell -ExecutionPolicy Bypass -File tools\install.ps1 -NoShortcut -Run

param(
    [switch]$NoShortcut,
    [switch]$Run,
    [string]$InstallDir = "$env:LOCALAPPDATA\Programs\Librarian"
)

$ErrorActionPreference = "Stop"
$SourceDir = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)

Write-Host "== Библиотекарь: установка из папки ==" -ForegroundColor Cyan
Write-Host "Источник: $SourceDir"
Write-Host "Назначение: $InstallDir"

# ---------- Python ----------
$python = $null
foreach ($candidate in @("python", "py")) {
    try {
        $version = & $candidate --version 2>$null
        if ($version -match "Python (\d+)\.(\d+)") {
            if ([int]$Matches[1] -eq 3 -and [int]$Matches[2] -ge 11) { $python = $candidate; break }
        }
    } catch { }
}
if (-not $python) {
    Write-Host ""
    Write-Host "Нужен Python 3.11+." -ForegroundColor Yellow
    Write-Host "Проще всего: закройте этот скрипт и запустите «Библиотекарь-Установка.bat» —"
    Write-Host "он скачает встроенный Python сам, без установки чего-либо в систему."
    exit 1
}
Write-Host "Python: $(& $python --version)"

# ---------- копирование кода ----------
$appDir = Join-Path $InstallDir "app"
foreach ($dir in @($InstallDir, $appDir, (Join-Path $InstallDir "runtime"), (Join-Path $InstallDir "models"))) {
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
}
foreach ($item in @("run.py", "README.md", "core", "ui", "backend")) {
    $from = Join-Path $SourceDir $item
    if (Test-Path $from) { Copy-Item -Recurse -Force $from (Join-Path $appDir $item) }
}

$dataDir = Join-Path $env:LOCALAPPDATA "Librarian"
New-Item -ItemType Directory -Force -Path $dataDir | Out-Null

# маркер установки: без него кнопка «Удалить программу» откажется что-либо удалять
@{
    install_dir = $InstallDir
    data_dir    = $dataDir
    created     = (Get-Date).ToUniversalTime().ToString("s") + "Z"
    setup       = "folder"
} | ConvertTo-Json | Set-Content -Path (Join-Path $dataDir "install.json") -Encoding UTF8

# ---------- запуск и ярлык ----------
$launcher = Join-Path $InstallDir "Librarian.cmd"
@"
@echo off
set LIBRARIAN_HOME=%~dp0
cd /d "%~dp0"
start "" $python "%~dp0app\run.py" %*
"@ | Set-Content -Path $launcher -Encoding ASCII

if (-not $NoShortcut) {
    $lnk = Join-Path ([Environment]::GetFolderPath("Desktop")) "Библиотекарь.lnk"
    $shell = New-Object -ComObject WScript.Shell
    $shortcut = $shell.CreateShortcut($lnk)
    $shortcut.TargetPath = $launcher
    $shortcut.WorkingDirectory = $InstallDir
    $shortcut.Description = "Библиотекарь — личный ИИ-агент"
    $shortcut.WindowStyle = 7
    $shortcut.Save()
    Write-Host "Ярлык: $lnk" -ForegroundColor Green
}

Write-Host ""
Write-Host "Готово." -ForegroundColor Cyan
Write-Host "Мозги: если в $InstallDir\models лежит .gguf, агент подхватит его сам."
Write-Host "Иначе — демо-разум или своя модель в настройках."
Write-Host "Удалить всё: меню программы → «Удалить программу»."

if ($Run) { Start-Process -FilePath $launcher }
