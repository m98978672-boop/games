@echo off
rem =====================================================================
rem  NexCoin bootstrap installer (Windows)
rem  1) detect Minecraft version + folder
rem  2) self-download the mod pack from the site
rem  3) build the .jar (if Java 25+ (build-toolchain, compile target — 21) is present)
rem  4) install into .minecraft\mods
rem =====================================================================
setlocal EnableDelayedExpansion

set "SITE=%NEXCOIN_SITE%"
if "%SITE%"=="" set "SITE=__NEXCOIN_SITE__"
if "%SITE%"=="__NEXCOIN_SITE__" set "SITE="

rem --- 1. find Minecraft folder ---
if defined NEXCOIN_MC_DIR if exist "%NEXCOIN_MC_DIR%" (
  set "MC_DIR=%NEXCOIN_MC_DIR%"
  goto :found_mc
)
set "MC_DIR=%APPDATA%\.minecraft"
if not exist "%MC_DIR%" set "MC_DIR=%USERPROFILE%\.minecraft"
if not exist "%MC_DIR%" (
  echo [ERROR] Папка Minecraft (.minecraft) не найдена.
  echo         Сначала установи Minecraft с Fabric: https://fabricmc.net/
  exit /b 1
)

:found_mc
echo [INFO] Minecraft: %MC_DIR%

rem --- 1b. detect version ---
set "VERSIONS="
if exist "%MC_DIR%\versions" (
  for /d %%v in ("%MC_DIR%\versions\*") do (
    set "VERSIONS=!VERSIONS! %%~nxv"
  )
)
echo [INFO] Версии Minecraft:!VERSIONS!

rem предупреждение: мод собран под 1.21.1
set "LATEST="
for /d %%v in ("%MC_DIR%\versions\*") do set "LATEST=%%~nxv"
if defined LATEST (
  echo [INFO] Текущее: !LATEST!
  echo         Если у тебя не 1.21.1 - мод может не заработать.
)

set "MODS_DIR=%MC_DIR%\mods"
if not exist "%MODS_DIR%" mkdir "%MODS_DIR%"

rem --- 2. download mod pack from the site ---
if "%SITE%"=="" (
  echo [WARN] NEXCOIN_SITE не задан - скачивание пропущено.
  echo         Открой сайт: вкладка Мод - ⚡ Автоустановка (в один клик).
  exit /b 1
)
echo [INFO] Скачиваю комплект с сайта: %SITE%
set "ZIP_PATH=%TEMP%\nexcoin-pack.zip"
curl -fsSL "%SITE%/downloads/nexcoin-client-mod.zip" -o "%ZIP_PATH%"
if errorlevel 1 (
  echo [ERROR] Скачивание не удалось: %SITE%
  exit /b 1
)
echo [INFO] Скачано: %ZIP_PATH%
echo [INFO] Распаковка...
powershell -NoProfile -Command "Expand-Archive -Force -Path \"%ZIP_PATH%\" -DestinationPath \"%TEMP%\nexcoin-pack\""
if errorlevel 1 (
  echo [ERROR] Не удалось распаковать архив.
  exit /b 1
)

rem --- 3. build ---
where java >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Java (JDK 25+) не найден.
  echo         Установи Java 25+ (build-toolchain, compile target — 21) и запусти снова.
  echo         cd "%TEMP%\nexcoin-pack\client-mod" ^&^& gradlew.bat build
  exit /b 2
)
cd /d "%TEMP%\nexcoin-pack\client-mod"
echo [INFO] Сборка мода (1-3 минуты)...
gradlew.bat build --no-daemon -q
if errorlevel 1 (
  echo [ERROR] Сборка не удалась. Обычно проблема в Fabric-зависимости (fabricmc.net).
  echo         Сначала: https://fabricmc.net/ — Download Client.
  exit /b 4
)

rem --- 4. install ---
set "JAR="
for /f "delims=" %%j in ('dir /b /s "%TEMP%\nexcoin-pack\client-mod\build\libs\nexcoin-client-mod-*.jar" 2^>nul') do set "JAR=%%j"
if "!JAR!"=="" (
  echo [ERROR] В build\libs нет .jar - проверь вывод сборки выше.
  exit /b 5
)
copy /y "!JAR!" "%MODS_DIR%\nexcoin-client-mod.jar" >nul
echo [OK] Мод установлен: %MODS_DIR%\nexcoin-client-mod.jar
echo.
echo Готово! Запусти Minecraft - нажми B - меню NexCoin
exit /b 0
