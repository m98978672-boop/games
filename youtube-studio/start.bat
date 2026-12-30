@echo off
chcp 65001 >nul
rem Запуск YouTube Studio одной командой: двойной клик по start.bat
cd /d "%~dp0"

set "PY="
where py >nul 2>nul && set "PY=py -3"
if not defined PY (
  where python >nul 2>nul && set "PY=python"
)
if not defined PY (
  echo Не найден Python 3. Установите Python 3.9+ с https://www.python.org/downloads/
  echo При установке отметьте галочку "Add python.exe to PATH".
  pause
  exit /b 1
)

rem Виртуальное окружение проекта (один раз)
if not exist ".venv\Scripts\python.exe" (
  echo Создаю виртуальное окружение .venv (один раз)…
  %PY% -m venv .venv
)
rem Сначала отчёт «что установлено, сколько, куда» (один раз), потом запуск студии
if exist ".venv\Scripts\python.exe" (
  ".venv\Scripts\python.exe" -m youtube_studio install || echo (установка: см. сообщения выше)
  ".venv\Scripts\python.exe" -m youtube_studio run %*
) else (
  %PY% -m youtube_studio install || echo (установка: см. сообщения выше)
  %PY% -m youtube_studio run %*
)
pause