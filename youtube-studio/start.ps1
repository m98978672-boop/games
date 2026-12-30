# YouTube Studio — автоматический запуск на Windows.
# Если Python 3 не установлен, скрипт ставит его сам: сначала пробует winget
# (Windows 10/11), потом скачивает официальный установщик с python.org и ставит тихо.
# Затем открывает окно установки: python -m youtube_studio gui

param([Parameter(ValueFromRemainingArguments = $true)]$Rest)

$ErrorActionPreference = "Continue"
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch { }

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location -LiteralPath $root

function Refresh-Path {
    $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" +
                 [Environment]::GetEnvironmentVariable("Path", "User")
}

function Test-Py([string]$exe, [string[]]$pre) {
    $found = $null
    try { $found = Get-Command $exe -ErrorAction SilentlyContinue } catch { $found = $null }
    if (-not $found -and -not (Test-Path -LiteralPath $exe)) { return $null }
    try {
        $ver = (& $exe @pre --version 2>$null) -join " "
    } catch { return $null }
    if ($ver -match 'Python\s+(\d+)\.(\d+)') {
        $maj = [int]$Matches[1]
        $min = [int]$Matches[2]
        # проекту нужен Python 3.10+
        if ($maj -eq 3 -and $min -ge 10) {
            return @{ exe = $exe; pre = @($pre); ver = $ver.Trim() }
        }
    }
    return $null
}

function Find-Python {
    $cands = @()
    $cands += ,@("py", @("-3"))
    $cands += ,@("python", @())
    $cands += ,@("python3", @())
    $paths = @(
        "$env:LOCALAPPDATA\Programs\Python\Python314\python.exe",
        "$env:LOCALAPPDATA\Programs\Python\Python313\python.exe",
        "$env:LOCALAPPDATA\Programs\Python\Python312\python.exe",
        "$env:LOCALAPPDATA\Programs\Python\Python311\python.exe",
        "$env:LOCALAPPDATA\Programs\Python\Python310\python.exe",
        "C:\Python314\python.exe", "C:\Python313\python.exe", "C:\Python312\python.exe",
        "C:\Python311\python.exe", "C:\Python310\python.exe",
        "$env:ProgramFiles\Python314\python.exe", "$env:ProgramFiles\Python313\python.exe",
        "$env:ProgramFiles\Python312\python.exe", "$env:ProgramFiles\Python311\python.exe"
    )
    foreach ($p in $paths) { if (Test-Path -LiteralPath $p) { $cands += ,@($p, @()) } }
    foreach ($c in $cands) {
        $r = Test-Py $c[0] $c[1]
        if ($r) { return $r }
    }
    return $null
}

function Install-Python {
    Write-Host "Python 3 не найден — ставлю его сам (это один раз, 1–3 минуты)..."
    Refresh-Path

    if (Get-Command winget -ErrorAction SilentlyContinue) {
        Write-Host "  пробую winget: Python 3.12 (официальный пакет) ..."
        try {
            winget install --id Python.Python.3.12 -e --source winget --accept-package-agreements --accept-source-agreements --silent | Out-Null
        } catch { }
        Refresh-Path
        if (Find-Python) { return }
    }

    $url = "https://www.python.org/ftp/python/3.12.10/python-3.12.10-amd64.exe"
    $exe = Join-Path $env:TEMP "python-3.12.10-amd64.exe"
    Write-Host "  скачиваю официальный установщик с python.org ..."
    try {
        $ProgressPreference = "SilentlyContinue"
        Invoke-WebRequest -Uri $url -OutFile $exe -UseBasicParsing -TimeoutSec 600
        if (Test-Path -LiteralPath $exe) {
            Write-Host "  устанавливаю Python 3.12 (тихо, без окон и без прав администратора)..."
            $p = Start-Process -FilePath $exe -Wait -PassThru -ArgumentList @(
                "/quiet", "InstallAllUsers=0", "PrependPath=1", "Include_test=0",
                "Include_launcher=1", "Shortcuts=0", "AssociateFiles=0"
            )
            Write-Host ("  код установщика: " + $p.ExitCode)
        }
    } catch {
        Write-Host ("  не получилось скачать установщик: " + $_.Exception.Message)
    }
    Refresh-Path
}

Write-Host "YouTube Studio — запуск"
Write-Host ("  папка: " + $root)

if (-not (Test-Path -LiteralPath (Join-Path $root "youtube_studio\__init__.py"))) {
    Write-Host "  ! архив распакован не полностью: рядом с start.bat нет папки youtube_studio."
    Write-Host "    Распакуйте ZIP целиком в обычную папку и запустите start.bat оттуда."
    Read-Host "Нажмите Enter, чтобы закрыть" | Out-Null
    exit 1
}

$py = Find-Python
if (-not $py) {
    Install-Python
    $py = Find-Python
}
if (-not $py) {
    Write-Host "Не удалось найти или поставить Python 3."
    Write-Host "Поставьте вручную: https://www.python.org/downloads/ (галочка «Add python.exe to PATH»)"
    Write-Host "и запустите start.bat ещё раз."
    Read-Host "Нажмите Enter, чтобы закрыть" | Out-Null
    exit 1
}

Write-Host ("  Python: " + $py.ver + "  (" + $py.exe + ")")
Write-Host "  открываю окно установки YouTube Studio..."

$cmd = @("-m", "youtube_studio", "gui")
if ($Rest) { $cmd = @($cmd) + @($Rest) }
$argList = @($py.pre) + @($cmd)
& $py.exe @argList
$code = $LASTEXITCODE
if ($code -ne 0) {
    Write-Host ("YouTube Studio завершилась с кодом " + $code)
    Read-Host "Нажмите Enter, чтобы закрыть" | Out-Null
}
exit $code