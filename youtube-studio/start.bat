@echo off
rem ============================================================
rem  YouTube Studio - one-click launcher (Windows)
rem  1) finds Python 3 (or installs it automatically via start.ps1)
rem  2) opens the install window (steps, progress, log, report)
rem  3) starts the studio and opens the panel in the browser
rem  Nothing to download by hand: just double-click this file.
rem ============================================================
setlocal
cd /d "%~dp0"
chcp 65001 >nul

if not exist "youtube_studio\__init__.py" goto unpacked_wrong

set "PY="
where py >nul 2>nul
if errorlevel 1 goto try_python
py -3 --version >nul 2>nul
if errorlevel 1 goto try_python
set "PY=py -3"
goto run_gui

:try_python
where python >nul 2>nul
if errorlevel 1 goto no_python
python --version >nul 2>nul
if errorlevel 1 goto no_python
set "PY=python"
goto run_gui

:run_gui
rem Any arguments are passed to the studio: start.bat --port 8781 --demo
%PY% -m youtube_studio gui %*
if not errorlevel 1 goto :eof
echo.
echo YouTube Studio did not start. Trying the automatic setup (it can also install Python)...
goto need_python

:no_python
echo Python 3 is not installed. Starting the automatic setup - no manual downloads needed...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start.ps1" %*
if not errorlevel 1 goto :eof
echo.
echo The automatic setup failed. Install Python 3.9+ from https://www.python.org/downloads/
echo During setup tick "Add python.exe to PATH", then run start.bat again.
pause
goto :eof

:need_python
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start.ps1" %*
goto :eof

:unpacked_wrong
echo The archive is not fully unpacked: the folder "youtube_studio" is missing next to start.bat.
echo Unpack the whole ZIP into a normal folder, then run start.bat from there.
pause
