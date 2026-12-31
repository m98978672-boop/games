@echo off
rem ============================================================
rem  YouTube Studio - full uninstall
rem  Removes: shortcuts, "Programs and Features" entry, the studio
rem  folder with everything it downloaded (venv, packages, ffmpeg,
rem  espeak-ng, voices, data, videos), the espeak-ng copy in
rem  C:\Users\Public, temporary files, and the Python that the studio
rem  installed itself (only if our marker file exists).
rem
rem  The script copies itself to %TEMP% and restarts from there:
rem  Windows does not allow deleting a running .bat or python.exe, so
rem  the studio processes are stopped first and the folder removal is
rem  retried a few times.
rem ============================================================
setlocal EnableDelayedExpansion
set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"
set "SELF=%TEMP%\yt-studio-uninstall.bat"

rem --- 1) restart from TEMP so the program folder can be deleted
if /i not "%~f0"=="%SELF%" (
    copy /y "%~f0" "%SELF%" >nul 2>nul
    start "" /min cmd /c "%SELF%" "%ROOT%"
    exit /b
)
if not "%~1"=="" set "ROOT=%~1"
cd /d "%TEMP%"

rem --- 2) "Programs and Features" entry and shortcuts
reg delete "HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\YouTubeStudio" /f >nul 2>nul
del "%USERPROFILE%\Desktop\YouTube Studio.lnk" >nul 2>nul
rmdir /s /q "%APPDATA%\Microsoft\Windows\Start Menu\Programs\YouTube Studio" >nul 2>nul

rem --- 3) espeak-ng copy (ASCII path) and installer temp files
if defined PUBLIC rmdir /s /q "%PUBLIC%\YouTubeStudio" >nul 2>nul
del "%TEMP%\youtube-studio-setup.log" >nul 2>nul
del "%TEMP%\youtube-studio-payload.zip" >nul 2>nul
del "%TEMP%\python-3.12.10-amd64.exe" >nul 2>nul

rem --- 4) Python installed by the studio itself (only if marker exists)
if exist "%ROOT%\python-by-studio.txt" (
    winget uninstall --id Python.Python.3.12 -e --silent --disable-interactivity >nul 2>nul
    if exist "%LOCALAPPDATA%\Programs\Python\Python312\uninstall.exe" start /wait "" "%LOCALAPPDATA%\Programs\Python\Python312\uninstall.exe" /quiet >nul 2>nul
)

rem --- 5) stop studio processes: they hold python.exe and the files
powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -and $_.CommandLine -like '*YouTubeStudio*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" >nul 2>nul
timeout /t 2 /nobreak >nul 2>nul

rem --- 6) the program folder itself; retry if files are still locked
for /l %%i in (1,1,6) do (
    rmdir /s /q "%ROOT%" >nul 2>nul
    if not exist "%ROOT%" goto done
    timeout /t 2 /nobreak >nul 2>nul
)
:done

echo.
echo Done. YouTube Studio and everything it downloaded were removed.
if exist "%ROOT%" echo WARNING: some files are still locked, restart the PC and delete that folder manually.
start "" /min cmd /c del "%SELF%" >nul 2>nul
pause
goto :eof
