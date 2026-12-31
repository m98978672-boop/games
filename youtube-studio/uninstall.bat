@echo off
rem ============================================================
rem  YouTube Studio - full uninstall
rem  Removes: shortcuts, the "Programs and Features" entry, the studio
rem  folder with everything it downloaded (venv, packages, ffmpeg,
rem  espeak-ng, voices, data, videos), the espeak-ng copy in
rem  C:\Users\Public, temporary files, and the Python that the
rem  studio installed itself (if it did).
rem ============================================================
setlocal
echo Removing YouTube Studio and everything it downloaded...
echo.

set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"

rem 1) "Programs and Features" entry and shortcuts
reg delete "HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\YouTubeStudio" /f >nul 2>nul
del "%USERPROFILE%\Desktop\YouTube Studio.lnk" >nul 2>nul
rmdir /s /q "%APPDATA%\Microsoft\Windows\Start Menu\Programs\YouTube Studio" >nul 2>nul

rem 2) espeak-ng copy (ASCII path) and temporary files
if defined PUBLIC rmdir /s /q "%PUBLIC%\YouTubeStudio" >nul 2>nul
del "%TEMP%\youtube-studio-setup.log" >nul 2>nul
del "%TEMP%\youtube-studio-payload.zip" >nul 2>nul
del "%TEMP%\python-3.12.10-amd64.exe" >nul 2>nul

rem 3) Python that the studio installed itself (only if our marker exists)
if exist "%ROOT%\python-by-studio.txt" (
    echo Removing Python installed by the studio...
    winget uninstall --id Python.Python.3.12 -e --silent --disable-interactivity >nul 2>nul
    if exist "%LOCALAPPDATA%\Programs\Python\Python312\uninstall.exe" (
        start /wait "" "%LOCALAPPDATA%\Programs\Python\Python312\uninstall.exe" /quiet >nul 2>nul
    )
)

rem 4) the studio folder itself: venv, packages, ffmpeg, espeak-ng, voices, data, videos
cd /d "%TEMP%"
rmdir /s /q "%ROOT%"

echo.
echo Done. YouTube Studio and everything it downloaded were removed.
pause
goto :eof
