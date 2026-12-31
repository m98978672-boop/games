# YouTube Studio — запуск на Windows: НАСТОЯЩЕЕ ОКНО с прогрессом с первой секунды.
#
# Что происходит при двойном клике:
#   1) открывается окно (WinForms, тёмное, в стиле панели) — консоль прячется;
#   2) ищем Python 3.10+; если его нет — ставим сами (winget → официальный установщик
#      python.org), прогресс и лог идут в окно;
#   3) закрываем своё окно и открываем окно установки студии (python -m youtube_studio gui);
#   4) если что-то сломалось — сообщение остаётся в окне с кнопкой «Закрыть».
#
# Скрипт на PowerShell 5.1 (есть в Windows 10/11), файл в UTF-8 с BOM.

param([Parameter(ValueFromRemainingArguments = $true)]$Rest)

$ErrorActionPreference = "Continue"
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch { }

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location -LiteralPath $root

$script:form = $null
$script:lbl = $null
$script:bar = $null
$script:log = $null
$script:btn = $null
$script:ui = $false

# ------------------------------------------------------------------ окно
function Hide-Console {
    # Прячем чёрное консольное окно, из которого запущен start.bat
    try {
        Add-Type -Namespace StudioNative -Name Console -MemberDefinition @'
[DllImport("kernel32.dll")] public static extern IntPtr GetConsoleWindow();
[DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
'@ -ErrorAction Stop
        $h = [StudioNative.Console]::GetConsoleWindow()
        if ($h -ne [IntPtr]::Zero) { [void][StudioNative.Console]::ShowWindow($h, 0) }
    } catch { }
}

function Init-Window {
    $script:ui = $false
    try {
        [void](Add-Type -AssemblyName System.Windows.Forms -ErrorAction Stop)
        [void](Add-Type -AssemblyName System.Drawing -ErrorAction Stop)
        [void][System.Windows.Forms.Application]::EnableVisualStyles()
    } catch {
        return
    }
    try {
        $dark = [System.Drawing.Color]::FromArgb(0, 0, 0)
        $card = [System.Drawing.Color]::FromArgb(16, 16, 16)
        $line = [System.Drawing.Color]::FromArgb(46, 46, 46)
        $text = [System.Drawing.Color]::FromArgb(241, 241, 241)
        $muted = [System.Drawing.Color]::FromArgb(154, 160, 166)
        $accent = [System.Drawing.Color]::FromArgb(204, 0, 0)

        $f = New-Object System.Windows.Forms.Form
        $f.Text = "YouTube Studio — установка"
        $f.ClientSize = New-Object System.Drawing.Size(780, 480)
        $f.StartPosition = "CenterScreen"
        $f.FormBorderStyle = "FixedSingle"
        $f.MaximizeBox = $false
        $f.ControlBox = $false
        $f.BackColor = $dark
        $f.ForeColor = $text
        try { $f.Font = New-Object System.Drawing.Font("Segoe UI", 10) } catch { }

        $head = New-Object System.Windows.Forms.Label
        $head.Text = "  YouTube Studio"
        $head.BackColor = $accent
        $head.ForeColor = [System.Drawing.Color]::White
        $head.Font = New-Object System.Drawing.Font("Segoe UI", 15, [System.Drawing.FontStyle]::Bold)
        $head.AutoSize = $false
        $head.Size = New-Object System.Drawing.Size(780, 48)
        $head.TextAlign = "MiddleLeft"

        $status = New-Object System.Windows.Forms.Label
        $status.Text = "Готовлюсь к запуску…"
        $status.AutoSize = $false
        $status.Size = New-Object System.Drawing.Size(740, 34)
        $status.Location = New-Object System.Drawing.Point(20, 64)
        $status.Font = New-Object System.Drawing.Font("Segoe UI", 12, [System.Drawing.FontStyle]::Bold)
        $status.ForeColor = $text
        $status.BackColor = $dark

        $bar = New-Object System.Windows.Forms.ProgressBar
        $bar.Location = New-Object System.Drawing.Point(20, 104)
        $bar.Size = New-Object System.Drawing.Size(740, 14)
        $bar.Style = [System.Windows.Forms.ProgressBarStyle]::Marquee
        $bar.MarqueeAnimationSpeed = 30

        $log = New-Object System.Windows.Forms.TextBox
        $log.Location = New-Object System.Drawing.Point(20, 132)
        $log.Size = New-Object System.Drawing.Size(740, 290)
        $log.Multiline = $true
        $log.ReadOnly = $true
        $log.ScrollBars = "Vertical"
        $log.BackColor = $card
        $log.ForeColor = $muted
        $log.BorderStyle = "FixedSingle"
        try { $log.Font = New-Object System.Drawing.Font("Consolas", 9.5) } catch { }

        $btn = New-Object System.Windows.Forms.Button
        $btn.Text = "Закрыть"
        $btn.Size = New-Object System.Drawing.Size(120, 32)
        $btn.Location = New-Object System.Drawing.Point(640, 432)
        $btn.Visible = $false
        $btn.BackColor = $card
        $btn.ForeColor = $text
        $btn.FlatStyle = "Flat"
        $btn.FlatAppearance.BorderColor = $accent
        $btn.Add_Click({ $script:form.Close() })

        $f.Controls.Add($head)
        $f.Controls.Add($status)
        $f.Controls.Add($bar)
        $f.Controls.Add($log)
        $f.Controls.Add($btn)

        $script:form = $f
        $script:lbl = $status
        $script:bar = $bar
        $script:log = $log
        $script:btn = $btn
        $script:ui = $true
    } catch {
        $script:ui = $false
    }
}

function Pump {
    if ($script:ui) {
        try {
            if ($script:form.IsDisposed) { $script:ui = $false }
            else { [void][System.Windows.Forms.Application]::DoEvents() }
        } catch { $script:ui = $false }
    }
    Start-Sleep -Milliseconds 25
}

function Set-Status([string]$Text) {
    Write-Host ("  " + $Text)
    if ($script:ui) { try { $script:lbl.Text = $Text } catch { } }
    Pump
}

function Set-Progress([int]$Percent) {
    if (-not $script:ui) { return }
    try {
        if ($Percent -lt 0) {
            $script:bar.Style = [System.Windows.Forms.ProgressBarStyle]::Marquee
        } else {
            $script:bar.Style = [System.Windows.Forms.ProgressBarStyle]::Continuous
            $script:bar.Value = [Math]::Max(0, [Math]::Min(100, $Percent))
        }
    } catch { }
    Pump
}

function Add-Log([string]$Text) {
    if ($script:ui) {
        try {
            $script:log.AppendText($Text + [Environment]::NewLine)
            $script:log.SelectionStart = $script:log.TextLength
            $script:log.ScrollToCaret()
        } catch { }
    } else {
        Write-Host ("    " + $Text)
    }
    Pump
}

function Show-Fatal([string]$Text) {
    Write-Host ("  " + $Text)
    if ($script:ui) {
        try {
            $script:lbl.Text = $Text
            $script:lbl.ForeColor = [System.Drawing.Color]::FromArgb(255, 138, 128)
            $script:btn.Visible = $true
            $script:form.ControlBox = $true
            try { $script:form.Show() | Out-Null } catch { }
            # окно уже показано, поэтому ждём закрытия вручную (ShowDialog на видимой форме — ошибка)
            while ($script:form.Visible) {
                [void][System.Windows.Forms.Application]::DoEvents()
                Start-Sleep -Milliseconds 100
            }
        } catch { }
        return
    }
    Read-Host "Нажмите Enter, чтобы закрыть" | Out-Null
}

# ------------------------------------------------------------------ Python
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

function Invoke-Download([string]$Url, [string]$Out) {
    $req = [System.Net.HttpWebRequest]::Create($Url)
    $req.UserAgent = "youtube-studio/1.0"
    $req.Timeout = 30000
    $req.ReadWriteTimeout = 120000
    $resp = $req.GetResponse()
    $total = 0
    try { $total = [int]$resp.ContentLength } catch { $total = 0 }
    $in = $resp.GetResponseStream()
    $out = [System.IO.File]::Create($Out)
    $buf = New-Object byte[] 65536
    $done = 0
    try {
        while ($true) {
            $n = $in.Read($buf, 0, $buf.Length)
            if ($n -le 0) { break }
            $out.Write($buf, 0, $n)
            $done += $n
            if ($total -gt 0) { Set-Progress ([int](100.0 * $done / $total)) }
            Pump
        }
    } finally {
        try { $out.Close() } catch { }
        try { $in.Close() } catch { }
        try { $resp.Close() } catch { }
    }
    Set-Progress 100
}

function Install-Python {
    Set-Status "Ставлю Python 3.12 — это один раз, 1–3 минуты"
    Add-Log "Python не найден — ставлю его сам, скачивать руками ничего не нужно."
    Refresh-Path

    if (Get-Command winget -ErrorAction SilentlyContinue) {
        Add-Log "пробую winget: Python.Python.3.12 (официальный пакет)"
        Set-Progress -1
        try {
            $p = Start-Process -FilePath "winget" -PassThru -WindowStyle Hidden -ArgumentList @(
                "install", "--id", "Python.Python.3.12", "-e", "--source", "winget",
                "--accept-package-agreements", "--accept-source-agreements",
                "--silent", "--disable-interactivity"
            )
            while (-not $p.HasExited) { Pump; Start-Sleep -Milliseconds 200 }
            Add-Log ("winget завершился, код " + $p.ExitCode)
        } catch {
            Add-Log ("winget не сработал: " + $_.Exception.Message)
        }
        Refresh-Path
        if (Find-Python) { return }
    }

    $url = "https://www.python.org/ftp/python/3.12.10/python-3.12.10-amd64.exe"
    $exe = Join-Path $env:TEMP "python-3.12.10-amd64.exe"
    Add-Log "скачиваю официальный установщик с python.org (это ~25 МБ)…"
    Set-Status "Скачиваю Python 3.12 с python.org"
    try {
        $old = $ProgressPreference
        $ProgressPreference = "SilentlyContinue"
        Invoke-Download $url $exe
        $ProgressPreference = $old
    } catch {
        Add-Log ("не получилось скачать установщик: " + $_.Exception.Message)
    }

    if (Test-Path -LiteralPath $exe) {
        Set-Status "Устанавливаю Python 3.12 (тихо, без прав администратора)"
        Add-Log "запускаю установщик…"
        try {
            $p = Start-Process -FilePath $exe -PassThru -Wait -ArgumentList @(
                "/quiet", "InstallAllUsers=0", "PrependPath=1", "Include_test=0",
                "Include_launcher=1", "Shortcuts=0", "AssociateFiles=0"
            )
            Add-Log ("установщик завершился, код " + $p.ExitCode)
        } catch {
            Add-Log ("не удалось запустить установщик: " + $_.Exception.Message)
        }
    } else {
        Add-Log "установщик не скачался — пробую winget ещё раз"
        if (Get-Command winget -ErrorAction SilentlyContinue) {
            try {
                $p = Start-Process -FilePath "winget" -PassThru -WindowStyle Hidden -ArgumentList @(
                    "install", "--id", "Python.Python.3.12", "-e", "--source", "winget",
                    "--accept-package-agreements", "--accept-source-agreements", "--silent"
                )
                while (-not $p.HasExited) { Pump; Start-Sleep -Milliseconds 200 }
            } catch { }
        }
    }
    Refresh-Path
    # Python только что поставила студия — запомним это: удаление студии уберёт и его.
    $pyNow = Find-Python
    if ($pyNow) {
        try { Set-Content -LiteralPath (Join-Path $root "python-by-studio.txt") -Value $pyNow.exe -Encoding ASCII } catch { }
    }
}

# ------------------------------------------------------------------ установка в систему
function Install-Shortcuts([string]$Root) {
    # Ярлыки (рабочий стол + меню «Пуск») и запись в «Программы и компоненты».
    # Всё в try/catch: не получилось — просто запускаем студию, ничего не ломается.
    $marker = Join-Path $Root ".installed"
    if (Test-Path -LiteralPath $marker) { return }
    try {
        $ws = New-Object -ComObject WScript.Shell
        $bat = Join-Path $Root "start.bat"
        $desktop = [Environment]::GetFolderPath("Desktop")
        if ($desktop) {
            $s = $ws.CreateShortcut((Join-Path $desktop "YouTube Studio.lnk"))
            $s.TargetPath = $bat
            $s.WorkingDirectory = $Root
            $s.WindowStyle = 7
            $s.Description = "YouTube Studio"
            $s.Save()
        }
        $programs = [Environment]::GetFolderPath("Programs")
        if ($programs) {
            $dir = Join-Path $programs "YouTube Studio"
            New-Item -ItemType Directory -Force -Path $dir | Out-Null
            $s2 = $ws.CreateShortcut((Join-Path $dir "YouTube Studio.lnk"))
            $s2.TargetPath = $bat
            $s2.WorkingDirectory = $Root
            $s2.WindowStyle = 7
            $s2.Description = "YouTube Studio"
            $s2.Save()
        }
        $reg = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\YouTubeStudio"
        New-Item -Path $reg -Force | Out-Null
        $ver = ""
        try {
            $init = Get-Content -LiteralPath (Join-Path $Root "youtube_studio\__init__.py") -Raw
            $m = [regex]::Match($init, '__version__\s*=\s*"([^"]+)"')
            if ($m.Success) { $ver = $m.Groups[1].Value }
        } catch { }
        New-ItemProperty -Path $reg -Name DisplayName -Value "YouTube Studio" -PropertyType String -Force | Out-Null
        New-ItemProperty -Path $reg -Name DisplayVersion -Value $ver -PropertyType String -Force | Out-Null
        New-ItemProperty -Path $reg -Name InstallLocation -Value $Root -PropertyType String -Force | Out-Null
        New-ItemProperty -Path $reg -Name UninstallString -Value ('"' + (Join-Path $Root "uninstall.bat") + '"') -PropertyType String -Force | Out-Null
        New-ItemProperty -Path $reg -Name NoModify -Value 1 -PropertyType DWord -Force | Out-Null
        New-ItemProperty -Path $reg -Name NoRepair -Value 1 -PropertyType DWord -Force | Out-Null
        Set-Content -LiteralPath $marker -Value "1" -Encoding ASCII
    } catch { }
}

function Quote-Args([string[]]$Items) {
    $out = @()
    foreach ($i in $Items) {
        $s = [string]$i
        if ($s -match '\s') { $out += ('"' + $s + '"') } else { $out += $s }
    }
    return $out
}

function Start-Gui($py, $rest) {
    $exe = [string]$py.exe
    $pre = @($py.pre)
    $dir = Split-Path -Parent $exe
    $name = [System.IO.Path]::GetFileNameWithoutExtension($exe)
    $target = $exe
    # без чёрного окна консоли: pythonw / pyw, если лежат рядом
    if ($name -ieq "python") {
        $cand = Join-Path $dir "pythonw.exe"
        if (Test-Path -LiteralPath $cand) { $target = $cand }
    } elseif ($name -ieq "py") {
        $cand = Join-Path $dir "pyw.exe"
        if (Test-Path -LiteralPath $cand) { $target = $cand }
    }
    $argList = @($pre) + @("-m", "youtube_studio", "gui") + @($rest)
    $quoted = Quote-Args $argList
    try {
        return (Start-Process -FilePath $target -ArgumentList $quoted -WorkingDirectory $root -PassThru)
    } catch {
        try {
            return (Start-Process -FilePath $exe -ArgumentList $quoted -WorkingDirectory $root -PassThru)
        } catch {
            return $null
        }
    }
}

# ------------------------------------------------------------------ запуск
try {
    $rest = @()
    if ($Rest) { $rest = @($Rest) }

    Init-Window
    if ($script:ui) {
        Hide-Console
        try { $script:form.Show() | Out-Null } catch { }
        Pump
    }

    Write-Host "YouTube Studio — запуск"
    Add-Log ("папка: " + $root)

    if (-not (Test-Path -LiteralPath (Join-Path $root "youtube_studio\__init__.py"))) {
        Show-Fatal "Архив распакован не полностью: рядом с запуском нет папки youtube_studio. Распакуйте ZIP целиком в обычную папку и запустите снова."
        exit 1
    }

    Set-Status "Ищу Python 3…"
    $py = Find-Python
    if (-not $py) {
        Install-Python
        Set-Status "Проверяю, что Python установился…"
        $py = Find-Python
    }
    if (-not $py) {
        Show-Fatal "Не удалось найти или поставить Python 3. Поставьте его вручную с python.org (галочка «Add python.exe to PATH») и запустите снова."
        exit 1
    }

    Add-Log ("Python: " + $py.ver + "  (" + $py.exe + ")")
    Install-Shortcuts $root
    Set-Status "Открываю окно установки YouTube Studio…"
    Set-Progress 100
    Pump

    $proc = $null
    try { $proc = Start-Gui $py $rest } catch { $proc = $null }
    if (-not $proc) {
        Show-Fatal ("Не удалось открыть окно установки. Запустите вручную: " + $py.exe + " -m youtube_studio gui")
        exit 1
    }

    # Прячем своё окно и ждём пару секунд: если окно установки умерло сразу (например, нет tkinter),
    # показываем причину и перезапускаем с консолью, а не оставляем пустой экран.
    try { if ($script:form) { $script:form.Hide() } } catch { }
    Start-Sleep -Seconds 6
    $dead = $false
    try { $dead = $proc.HasExited } catch { $dead = $false }
    if ($dead) {
        try {
            $quoted2 = Quote-Args (@($py.pre) + @("-m", "youtube_studio", "gui") + @($rest))
            Start-Process -FilePath ([string]$py.exe) -ArgumentList $quoted2 -WorkingDirectory $root | Out-Null
        } catch { }
        Show-Fatal ("Окно установки закрылось сразу (код " + $proc.ExitCode + "). Причина — в консоли, которая сейчас откроется.")
        exit 1
    }

    try { if ($script:form) { $script:form.Close() } } catch { }
    exit 0
} catch {
    # если что-то пошло не так — сообщение остаётся в окне, а не пропадает вместе с консолью
    Show-Fatal ("Ошибка запуска: " + $_.Exception.Message)
    exit 1
}
