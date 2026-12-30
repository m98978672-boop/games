@echo off
rem ============================================================
rem  YouTube Studio - one-click launcher (Windows)
rem  Opens an install window (like other software): steps,
rem  progress, log, then starts the studio and opens the panel.
rem  Nothing to download by hand: just double-click this file.
rem ============================================================
setlocal
cd /d "%~dp0"

set "PY="
where py >nul 2>nul
if not errorlevel 1 set "PY=py -3"
if not defined PY goto find_python
goto run_gui

:find_python
where python >nul 2>nul
if not errorlevel 1 set "PY=python"
if not defined PY goto no_python

:run_gui
rem Any arguments are passed to the studio: start.bat --port 8781 --demo
%PY% -m youtube_studio gui %*
if not errorlevel 1 goto :eof
echo.
echo First try failed. Trying "python" if it is available...
python -m youtube_studio gui %*
if not errorlevel 1 goto :eof
echo.
echo Could not start YouTube Studio. Check that Python 3 is installed: https://www.python.org/downloads/
pause
goto :eof

:no_python
echo Python 3 was not found on this computer.
echo Install Python 3.9+ from https://www.python.org/downloads/
echo During setup tick "Add python.exe to PATH", then run start.bat again.
pause
