@echo off
rem NexCoin — автоустановщик клиентского мода (Windows)
rem Автоматически находит папку .minecraft и кладёт .jar в .minecraft\mods
setlocal EnableDelayedExpansion

set "ROOT=%~dp0..\""
set "ROOT=%ROOT:\=\""

echo ==== NexCoin — автоустановка мода (Windows) ====

rem --- 1. найти папку Minecraft ---
set "MC_DIR=%APPDATA%\.minecraft"
if not exist "%MC_DIR%" set "MC_DIR=%USERPROFILE%\.minecraft"
if not exist "%MC_DIR%" (
  echo [ERROR] Папка Minecraft (.minecraft) не найдена.
  echo         Сначала установи Minecraft с Fabric: https://fabricmc.net/
  echo         После установки запусти этот скрипт заново.
  exit /b 1
)
set "MODS_DIR=%MC_DIR%\mods"
if not exist "%MODS_DIR%" mkdir "%MODS_DIR%"
echo [INFO] Minecraft: %MC_DIR%

rem --- 2. найти готовый .jar ---
set "FOUND="
for /r "%ROOT%" %%f in (nexcoin-client-mod-*.jar) do (
  if not defined FOUND set "FOUND=%%f"
)
if not defined FOUND if exist "%MODS_DIR%\nexcoin-client-mod.jar" (
  set "FOUND=%MODS_DIR%\nexcoin-client-mod.jar"
)

if defined FOUND (
  copy /y "%FOUND%" "%MODS_DIR%\nexcoin-client-mod.jar" >nul
  echo [OK] Мод скопирован: %MODS_DIR%\nexcoin-client-mod.jar
  echo.
  echo Дальше:
  echo   1) Запусти Minecraft с Fabric
  echo   2) Нажми клавишу B — откроется меню NexCoin
  echo   3) нажми ⛏️ Клик! — майнинг, ➡️ Перейти — 1 клик
  exit /b 0
)

rem --- 3. .jar не найден ---
echo [WARN] Файл nexcoin-client-mod-*.jar не найден.
echo.
echo Что нужно (окно сборки):
echo   A) Установить Fabric Loader: https://fabricmc.net/
echo   B) Собрать мод локально (нужен Java 25+ (build-toolchain, compile target — 21) и интернет):
echo      cd "%ROOT%"
echo      gradlew.bat build
echo.
echo После сборки в build\libs\ появится nexcoin-client-mod-*.jar —
echo снова запусти этот скрипт (install-mod.bat) и мод установится сам.
exit /b 2
