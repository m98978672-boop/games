# Библиотекарь — полезная нагрузка установщика (PowerShell 5.1, встроен в один .bat).
# Скрипт сам скачивает и настраивает всё: Python, локальную модель (llama.cpp + GGUF),
# ставит программу в %LOCALAPPDATA%\Programs\Librarian и создаёт ярлык на рабочем столе.
#
# Флаги (передаются установщику): -Lite, -Full, -NoModel, -NoShortcut, -Start, -Repair

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch { }
try { $Host.UI.RawUI.WindowTitle = 'Библиотекарь — установка' } catch { }

$RawArgs = ""
try { $RawArgs = [string]$env:LIBRARIAN_SETUP_ARGS } catch { }
$Flag = { param($name) $RawArgs -match ('(?i)(^|\s)-' + $name + '(\s|$)') }
$Lite = & $Flag 'Lite'
$Full = & $Flag 'Full'
$NoModel = & $Flag 'NoModel'
$NoShortcut = & $Flag 'NoShortcut'
$StartNow = & $Flag 'Start'
$Repair = & $Flag 'Repair'

function Say($text, $color = 'Gray') { Write-Host $text -ForegroundColor $color }
function Step($n, $text) { Write-Host ''; Write-Host "[$n] $text" -ForegroundColor Cyan }
function Ok($text) { Write-Host ('    ' + $text) -ForegroundColor Green }
function Warn($text) { Write-Host ('    ' + $text) -ForegroundColor Yellow }
function Fail($text) {
    Write-Host ''
    Write-Host "ОШИБКА: $text" -ForegroundColor Red
    Write-Host 'Установку можно запустить повторно — уже скачанное заново не качается.'
    try { Read-Host 'Нажмите Enter, чтобы закрыть' } catch { }
    exit 1
}

function Write-Utf8NoBom($path, $text) {
    $encoding = New-Object System.Text.UTF8Encoding($false)
    [IO.File]::WriteAllText($path, $text, $encoding)
}

function BytesText($bytes) {
    if ($bytes -ge 1GB) { return ('{0:N2} ГБ' -f ($bytes / 1GB)) }
    if ($bytes -ge 1MB) { return ('{0:N0} МБ' -f ($bytes / 1MB)) }
    return ('{0:N0} КБ' -f ($bytes / 1KB))
}

function Get-File($url, $out) {
    $curl = Join-Path $env:SystemRoot 'System32\curl.exe'
    if (Test-Path $curl) {
        & $curl -L --fail --retry 3 --connect-timeout 25 -o $out $url 2>$null
        if ($LASTEXITCODE -eq 0 -and (Test-Path $out) -and ((Get-Item $out).Length -gt 0)) { return }
    }
    Invoke-WebRequest -Uri $url -OutFile $out -UseBasicParsing -TimeoutSec 900
}

function Test-ZipHas($zip, $pattern) {
    try {
        Add-Type -AssemblyName System.IO.Compression.FileSystem -ErrorAction SilentlyContinue
        $archive = [System.IO.Compression.ZipFile]::OpenRead($zip)
        try {
            foreach ($entry in $archive.Entries) {
                if ($entry.FullName -like $pattern) { return $true }
            }
            return $false
        } finally { $archive.Dispose() }
    } catch { return $false }
}

function Test-Gguf($path) {
    try {
        $stream = [IO.File]::OpenRead($path)
        try {
            $buffer = New-Object byte[] 4
            $read = $stream.Read($buffer, 0, 4)
            if ($read -lt 4) { return $false }
            return ([Text.Encoding]::ASCII.GetString($buffer) -eq 'GGUF')
        } finally { $stream.Close() }
    } catch { return $false }
}

# ------------------------------------------------------------------ пути
$Root = Join-Path $env:LOCALAPPDATA 'Programs\Librarian'
$Data = Join-Path $env:LOCALAPPDATA 'Librarian'
$AppDir = Join-Path $Root 'app'
$PyDir = Join-Path $Root 'runtime\python'
$LlamaDir = Join-Path $Root 'runtime\llama'
$ModelDir = Join-Path $Root 'models'
$TmpDir = Join-Path $env:TEMP 'librarian-setup'

Write-Host ''
Say '  ██  Библиотекарь — личный ИИ-агент' 'Magenta'
Say '      один файл: скачает, настроит и подстроит всё сам' 'DarkGray'
Say "      папка программы: $Root"
Say "      данные: $Data"

if ([Environment]::Is64BitOperatingSystem -eq $false) { Fail 'Нужна 64-битная Windows 10 или 11.' }

foreach ($dir in @($Root, $Data, $AppDir, $PyDir, $LlamaDir, $ModelDir, $TmpDir)) {
    if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
}

$free = 0
try { $free = (Get-PSDrive -Name ($env:SystemDrive.TrimEnd(':'))).Free } catch { }
if ($free -gt 0 -and $free -lt 2.5GB) {
    Warn ("Свободно {0:N1} ГБ — этого может не хватить (нужно ~2 ГБ)." -f ($free / 1GB))
}

# ------------------------------------------------------------------ 1. код программы
Step 1 'Распаковываю сам агент'
$b64 = @'
__APP_ZIP_B64__
'@
$b64 = ($b64 -replace '\s', '')
if ($b64.Length -lt 100) { Fail 'В установщике нет кода программы (сломанный файл).' }
$zipPath = Join-Path $TmpDir 'librarian-app.zip'
[IO.File]::WriteAllBytes($zipPath, [Convert]::FromBase64String($b64))
if (Test-Path $AppDir) { Remove-Item -Recurse -Force $AppDir }
New-Item -ItemType Directory -Force -Path $AppDir | Out-Null
Expand-Archive -Path $zipPath -DestinationPath $AppDir -Force
if (-not (Test-Path (Join-Path $AppDir 'run.py'))) { Fail 'Не удалось распаковать код агента.' }
Ok 'код агента на месте'

# ------------------------------------------------------------------ 2. Python
Step 2 'Проверяю Python (встроенный, ставить ничего не нужно)'
$PyExe = Join-Path $PyDir 'python.exe'
$PyW = Join-Path $PyDir 'pythonw.exe'
$pyOk = $false
if (Test-Path $PyExe) {
    try {
        $version = & $PyExe -c "import sys;print(sys.version.split()[0])" 2>$null
        if ($LASTEXITCODE -eq 0 -and $version) { $pyOk = $true; Ok "Python $version уже стоит" }
    } catch { }
}
if (-not $pyOk) {
    $pyVersions = @('3.12.8', '3.12.7', '3.11.9', '3.12.6', '3.11.8')
    $got = $false
    foreach ($v in $pyVersions) {
        $pyZip = Join-Path $TmpDir 'python-embed.zip'
        $url = "https://www.python.org/ftp/python/$v/python-$v-embed-amd64.zip"
        try {
            Say "    качаю Python $v…"
            Get-File $url $pyZip
            if (-not (Test-ZipHas $pyZip '*python.exe')) { throw 'в архиве нет python.exe' }
            Get-ChildItem -Path $PyDir -Force | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
            Expand-Archive -Path $pyZip -DestinationPath $PyDir -Force
            if (Test-Path $PyExe) {
                $version = & $PyExe -c "import sys;print(sys.version.split()[0])"
                if ($LASTEXITCODE -eq 0) { $pyOk = $true; $got = $true; Ok "Python $version готов"; break }
            }
        } catch { Warn "Python $v не подошёл: $($_.Exception.Message)" }
    }
    if (-not $pyOk) {
        if (Get-Command py -ErrorAction SilentlyContinue) {
            Warn 'Скачать встроенный Python не вышло — использую установленный в системе Python.'
            $PyExe = (Get-Command py).Source
            $PyW = $PyExe
            $pyOk = $true
        } else { Fail 'Не удалось скачать Python. Проверьте интернет и запустите установщик снова.' }
    }
}
if (-not (Test-Path $PyW)) { $PyW = $PyExe }

# ------------------------------------------------------------------ 3. мозги: llama.cpp
Step 3 'Ставлю движок модели (llama.cpp, ~40 МБ)'
$ServerExe = $null
if (Test-Path $LlamaDir) { $ServerExe = Get-ChildItem -Path $LlamaDir -Filter 'llama-server.exe' -Recurse -File -ErrorAction SilentlyContinue | Select-Object -First 1 }
if ($ServerExe -and -not $Repair) {
    Ok "движок уже стоит: $($ServerExe.FullName)"
} else {
    $arch = 'x64'
    if ($env:PROCESSOR_ARCHITECTURE -match 'ARM') { $arch = 'arm64' }
    $pattern = "llama-*-bin-win-cpu-$arch.zip"
    $assets = @()
    try {
        $headers = @{ 'User-Agent' = 'LibrarianSetup'; 'Accept' = 'application/vnd.github+json' }
        $releases = Invoke-RestMethod -Uri 'https://api.github.com/repos/ggml-org/llama.cpp/releases?per_page=15' -Headers $headers -TimeoutSec 40
        foreach ($release in $releases) {
            foreach ($asset in $release.assets) {
                if ($asset.name -like $pattern) { $assets += $asset.browser_download_url }
            }
            if ($assets.Count -ge 3) { break }
        }
    } catch { Warn 'Список релизов GitHub недоступен, использую запасную ссылку.' }
    if ($assets.Count -eq 0) {
        $assets = @("https://github.com/ggml-org/llama.cpp/releases/download/b13918/llama-b13918-bin-win-cpu-$arch.zip")
    }
    $downloaded = $false
    foreach ($assetUrl in $assets) {
        try {
            $zip = Join-Path $TmpDir 'llama.zip'
            Say '    качаю llama.cpp…'
            Get-File $assetUrl $zip
            if (-not (Test-ZipHas $zip '*llama-server.exe')) { throw 'в архиве нет llama-server.exe' }
            if (Test-Path $LlamaDir) { Remove-Item -Recurse -Force $LlamaDir }
            New-Item -ItemType Directory -Force -Path $LlamaDir | Out-Null
            Expand-Archive -Path $zip -DestinationPath $LlamaDir -Force
            $ServerExe = Get-ChildItem -Path $LlamaDir -Filter 'llama-server.exe' -Recurse -File | Select-Object -First 1
            if ($ServerExe) { $downloaded = $true; Ok 'движок установлен'; break }
        } catch { Warn "не получилось: $($_.Exception.Message)" }
    }
    if (-not $downloaded) { Fail 'Не удалось скачать llama.cpp. Агент запустится в демо-режиме, но модель не поставить — повторите установку позже.' }
}

# проверка, что движок запускается на этом процессоре (нужен AVX2)
$engineOk = $false
try {
    & $ServerExe.FullName --version *> $null
    if ($LASTEXITCODE -eq 0) { $engineOk = $true }
} catch { }
if (-not $engineOk) {
    Warn 'Движок не запустился: возможно, процессор старше 2013 года (нет AVX2).'
    Warn 'Агент всё равно установится и будет работать на демо-разуме или облачной модели.'
}

# ------------------------------------------------------------------ 4. мозги: модель
Step 4 'Скачиваю модель (крутые мозги, локально, без интернета после установки)'
$ramGb = 0
try { $ramGb = [math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1GB, 1) } catch { }
if ($ramGb -gt 0) { Say "    оперативной памяти: $ramGb ГБ" }

if ($NoModel) {
    Warn 'модель пропущена по флагу -NoModel'
} else {
    $needLite = $Lite -or ($ramGb -gt 0 -and $ramGb -lt 7)
    if ($needLite) { Warn 'выбираю облегчённую модель (мало памяти или флаг -Lite)' }

    $candidates = @()
    if (-not $needLite -and -not $Full) {
        $candidates += @(
            @{ url = 'https://huggingface.co/Qwen/Qwen3-1.7B-GGUF/resolve/main/Qwen3-1.7B-Q4_K_M.gguf'; name = 'Qwen3-1.7B-Q4_K_M.gguf'; min = 700MB },
            @{ url = 'https://hf-mirror.com/Qwen/Qwen3-1.7B-GGUF/resolve/main/Qwen3-1.7B-Q4_K_M.gguf'; name = 'Qwen3-1.7B-Q4_K_M.gguf'; min = 700MB }
        )
    }
    $candidates += @(
        @{ url = 'https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_k_m.gguf'; name = 'Qwen2.5-1.5B-Instruct-Q4_K_M.gguf'; min = 600MB },
        @{ url = 'https://hf-mirror.com/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_k_m.gguf'; name = 'Qwen2.5-1.5B-Instruct-Q4_K_M.gguf'; min = 600MB },
        @{ url = 'https://huggingface.co/bartowski/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/Qwen2.5-1.5B-Instruct-Q4_K_M.gguf'; name = 'Qwen2.5-1.5B-Instruct-Q4_K_M.gguf'; min = 600MB }
    )
    $candidates += @(
        @{ url = 'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf'; name = 'Qwen2.5-0.5B-Instruct-Q4_K_M.gguf'; min = 200MB },
        @{ url = 'https://hf-mirror.com/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf'; name = 'Qwen2.5-0.5B-Instruct-Q4_K_M.gguf'; min = 200MB }
    )

    $existing = Get-ChildItem -Path $ModelDir -Filter '*.gguf' -File -ErrorAction SilentlyContinue | Sort-Object Length -Descending | Select-Object -First 1
    $modelPath = $null
    if ($existing -and -not $Repair) {
        $modelPath = $existing.FullName
        Ok ("модель уже стоит: $($existing.Name) ({0})" -f (BytesText $existing.Length))
    } else {
        foreach ($candidate in $candidates) {
            $target = Join-Path $ModelDir $candidate.name
            try {
                Say ("    качаю {0} (~{1})…" -f $candidate.name, (BytesText $candidate.min))
                if (Test-Path $target) { Remove-Item -Force $target }
                Get-File $candidate.url $target
                $size = (Get-Item $target).Length
                if (-not (Test-Gguf $target)) { throw 'файл не похож на GGUF' }
                if ($size -lt $candidate.min) { throw ("файл слишком мал: {0}" -f (BytesText $size)) }
                $modelPath = $target
                Ok ("модель готова: {0} ({1})" -f $candidate.name, (BytesText $size))
                break
            } catch {
                Warn ("не вышло: {0}" -f $_.Exception.Message)
                if (Test-Path $target) { Remove-Item -Force $target -ErrorAction SilentlyContinue }
            }
        }
    }
    if (-not $modelPath) {
        Warn 'Модель скачать не удалось (нет доступа к huggingface.co / hf-mirror.com).'
        Warn 'Агент установится и будет работать на демо-разуме. Модель можно докачать позже:'
        Warn 'запустите этот же установщик ещё раз (можно с флагом -Repair).'
    }
}

# ------------------------------------------------------------------ 5. настроить под ПК
Step 5 'Подстраиваю под ваш компьютер'
$cores = [Environment]::ProcessorCount
$threads = [math]::Max(1, [math]::Min(6, [math]::Floor($cores / 2)))
$targetTemp = 60
if ($env:PROCESSOR_ARCHITECTURE -match 'ARM') { $targetTemp = 60 }

$modelFile = Get-ChildItem -Path $ModelDir -Filter '*.gguf' -File -ErrorAction SilentlyContinue | Sort-Object Length -Descending | Select-Object -First 1
$config = [ordered]@{
    target_temp_c        = $targetTemp
    thermal_poll_s       = 2.0
    thermal_sensor       = 'auto'
    quiet_mode           = $true
    launch_at_startup    = $false
    priority_class       = 'below_normal'
    idle_learning        = $false
    confirm_destructive  = $true
    library_url          = ''
    library_token        = ''
    cache_max_bytes      = 2097152
    cache_ttl_s          = 300.0
    sync_catalog_on_start = $true
    llm_url              = 'http://127.0.0.1:8091/v1/chat/completions'
    llm_model            = if ($modelFile) { [IO.Path]::GetFileNameWithoutExtension($modelFile.Name) } else { '' }
    llm_api_key          = ''
    llm_timeout_s        = 60.0
    llm_local            = $true
    allow_fs_write       = $false
    allowed_write_roots  = @()
    window_width         = 1040
    window_height        = 720
    auto_shortcut        = $true
}
$configPath = Join-Path $Data 'config.json'
if ((Test-Path $configPath) -and -not $Repair) {
    Ok 'настройки уже есть — сохраняю ваши'
} else {
    Write-Utf8NoBom $configPath ($config | ConvertTo-Json -Depth 4)
    Ok ("настройки записаны: температура до {0} °C, потоков {1}" -f $targetTemp, $threads)
}

$marker = [ordered]@{
    install_dir = $Root
    data_dir    = $Data
    created     = (Get-Date).ToString('s') + 'Z'
    setup       = 'one-file'
}
Write-Utf8NoBom (Join-Path $Data 'install.json') ($marker | ConvertTo-Json)

# ------------------------------------------------------------------ 6. запуск и ярлык
Step 6 'Создаю запуск и ярлык'
$pyRun = $PyExe
$vbs = Join-Path $Root 'Librarian.vbs'
$vbsBody = @"
Set fso = CreateObject("Scripting.FileSystemObject")
root = fso.GetParentFolderName(WScript.ScriptFullName)
Set sh = CreateObject("WScript.Shell")
q = Chr(34)
sh.Environment("PROCESS")("LIBRARIAN_HOME") = root
sh.CurrentDirectory = root
exe = root & "\runtime\python\pythonw.exe"
script = root & "\app\run.py"
sh.Run q & exe & q & " " & q & script & q, 0, False
"@
if (-not (Test-Path (Join-Path $Root 'runtime\python\pythonw.exe'))) {
    $vbsBody = $vbsBody -replace 'pythonw\.exe', 'python.exe'
}
Set-Content -Path $vbs -Value $vbsBody -Encoding ASCII

$cmdLauncher = Join-Path $Root 'Librarian.cmd'
$cmdBody = @"
@echo off
set LIBRARIAN_HOME=%~dp0
cd /d "%~dp0"
start "" "$pyRun" "%~dp0app\run.py" %*
"@
Set-Content -Path $cmdLauncher -Value $cmdBody -Encoding ASCII

$uninstall = Join-Path $Root 'uninstall.cmd'
$uninstallBody = @"
@echo off
rem Removing Librarian completely
timeout /t 2 /nobreak >nul
taskkill /f /im llama-server.exe >nul 2>&1
rd /s /q "$Root"
rd /s /q "$Data"
del /f /q "%USERPROFILE%\Desktop\Библиотекарь.lnk" >nul 2>&1
del /f /q "%~f0"
"@
Set-Content -Path $uninstall -Value $uninstallBody -Encoding ASCII

$shortcutPath = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Библиотекарь.lnk'
if (-not $NoShortcut) {
    try {
        $shell = New-Object -ComObject WScript.Shell
        $shortcut = $shell.CreateShortcut($shortcutPath)
        $shortcut.TargetPath = $vbs
        $shortcut.WorkingDirectory = $Root
        $shortcut.Description = 'Библиотекарь — личный ИИ-агент с памятью в облаке'
        $shortcut.WindowStyle = 7
        $shortcut.Save()
        Ok "ярлык на рабочем столе: $shortcutPath"
    } catch { Warn "ярлык не создался: $($_.Exception.Message)" }
}

# ------------------------------------------------------------------ 7. проверка
Step 7 'Финальная проверка'
$sizeBrain = 0
foreach ($dir in @($LlamaDir, $ModelDir)) {
    if (Test-Path $dir) {
        $sizeBrain += (Get-ChildItem -Path $dir -Recurse -File -ErrorAction SilentlyContinue | Measure-Object -Sum Length).Sum
    }
}
$sizeApp = 0
foreach ($dir in @($AppDir, $PyDir)) {
    if (Test-Path $dir) {
        $sizeApp += (Get-ChildItem -Path $dir -Recurse -File -ErrorAction SilentlyContinue | Measure-Object -Sum Length).Sum
    }
}
$total = $sizeApp + $sizeBrain
Say ("    программа: {0} · мозги: {1} · всего: {2}" -f (BytesText $sizeApp), (BytesText $sizeBrain), (BytesText $total))
if ($total -gt 2GB) { Warn 'Итог больше 2 ГБ — так быть не должно, сообщите об этом.' }
else { Ok 'лимит 2 ГБ соблюдён' }

$brainState = 'демо-разум (модель не скачалась)'
if ($modelFile -and $engineOk) { $brainState = "локальная модель $($modelFile.Name)" }

Write-Host ''
Say '  Готово!' 'Green'
Say "  Мозги: $brainState"
Say "  Память: каталог на ПК, страницы — в облаке (адрес задаётся в настройках)"
Say '  Запуск: ярлык «Библиотекарь» на рабочем столе'
Say "  Удалить всё: кнопка в меню программы или $uninstall"
Write-Host ''
Say '  Необязательно позже:' 'DarkGray'
Say '   • LibreHardwareMonitor — точные градусы (127.0.0.1:8085)' 'DarkGray'
Say '   • адрес облачной библиотеки — вкладка «Ещё» в программе' 'DarkGray'
Write-Host ''

if ($StartNow) {
    Say 'Запускаю агента…' 'Cyan'
    Start-Process -FilePath $vbs
} else {
    try {
        $answer = Read-Host 'Запустить сейчас? (Enter — да, n — нет)'
        if ($answer -notmatch '^(n|н|no|нет)$') { Start-Process -FilePath $vbs }
    } catch { }
}
