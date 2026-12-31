@echo off
rem ============================================================
rem  YouTube Studio - one-click launcher (Windows)
rem  Double-click -> a WINDOW opens at once: the launcher finds
rem  Python 3 (or installs it by itself: winget / python.org),
rem  shows progress in the window, then opens the install window
rem  of the studio and starts it. Nothing to download by hand.
rem  All arguments are passed to the studio: start.bat --port 8781
rem ============================================================
setlocal
cd /d "%~dp0"
chcp 65001 >nul

if not exist "youtube_studio\__init__.py" goto unpacked_wrong

where powershell >nul 2>nul
if errorlevel 1 goto no_powershell

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start.ps1" %*
if not errorlevel 1 goto :eof

echo.
echo YouTube Studio did not start. Try again, or install Python 3.10+ from https://www.python.org/downloads/
pause
goto :eof

:no_powershell
echo Windows PowerShell not found. Install Python 3.10+ from https://www.python.org/downloads/
echo and run start.bat again.
pause
goto :eof

:unpacked_wrong
echo The archive is not fully unpacked: the folder "youtube_studio" is missing next to start.bat.
echo Unpack the whole ZIP into a normal folder, then run start.bat from there.
pause
goto :eof