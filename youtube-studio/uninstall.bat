@echo off
rem ============================================================
rem  YouTube Studio - uninstall
rem  Removes shortcuts, the "Programs and Features" entry and
rem  the studio folder (including its data/videos).
rem ============================================================
setlocal
echo Removing YouTube Studio...
echo.

reg delete "HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\YouTubeStudio" /f >nul 2>nul
del "%USERPROFILE%\Desktop\YouTube Studio.lnk" >nul 2>nul
rmdir /s /q "%APPDATA%\Microsoft\Windows\Start Menu\Programs\YouTube Studio" >nul 2>nul

cd /d "%TEMP%"
rmdir /s /q "%~dp0"

echo Done. The studio folder (with videos and settings) was removed.
pause
goto :eof