#!/usr/bin/env bash
# NexCoin — автоустановщик клиентского мода (Linux / macOS)
#
# Что делает:
#   1. находит папку Minecraft (.minecraft)
#   2. копирует готовый nexcoin-client-mod-*.jar в .minecraft/mods
#   3. если .jar ещё не собран — честно говорит как собрать (нужен JDK 25+ и Fabric)
#
# Не требует интернета (кроме сборки через gradlew, если нужно).
set -euo pipefail

MOD_JAR_GLOB="nexcoin-client-mod-*.jar"
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo "==== NexCoin — автоустановка мода ===="

# --- 1. найти папку Minecraft ---
detect_mc_dir() {
  if [ -d "$HOME/.minecraft" ]; then echo "$HOME/.minecraft"; return; fi
  if [ "$(uname -s)" = "Darwin" ] && [ -d "$HOME/Library/Application Support/minecraft" ]; then
    echo "$HOME/Library/Application Support/minecraft"; return
  fi
  # CurseForge / другие лаунчеры часто лежат в .minecraft под другим именем — пробуем commons
  if [ -d "$HOME/AppData/Roaming/.minecraft" ]; then echo "$HOME/AppData/Roaming/.minecraft"; return; fi
  echo ""
}

MC_DIR="$(detect_mc_dir)"
if [ -z "$MC_DIR" ]; then
  echo "❌ Папка Minecraft (.minecraft) не найдена."
  echo "   Сначала установи Minecraft с Fabric: https://fabricmc.net/"
  echo "   После установки запусти этот скрипт заново."
  exit 1
fi
MODS_DIR="$MC_DIR/mods"
mkdir -p "$MODS_DIR"
echo "🎮 Minecraft: $MC_DIR"

# --- 2. найти готовый .jar ---
JAR_SRC=""
# рядом со скриптом и в build/libs внутри пакета
JAR_SRC="$(find "$ROOT_DIR" -name "$MOD_JAR_GLOB" -type f ! -path "*/.gradle/*" 2>/dev/null | head -1)"
# и в .minecraft/mods (повторный запуск после сборки)
if [ -z "$JAR_SRC" ] && [ -f "$MODS_DIR/nexcoin-client-mod.jar" ]; then
  JAR_SRC="$MODS_DIR/nexcoin-client-mod.jar"
fi

if [ -n "$JAR_SRC" ] && [ -f "$JAR_SRC" ]; then
  cp "$JAR_SRC" "$MODS_DIR/nexcoin-client-mod.jar"
  echo "✅ Мод скопирован: $MODS_DIR/nexcoin-client-mod.jar"
  echo ""
  echo "Дальше:"
  echo "  1) запусти Minecraft с Fabric (предварительно установленный Fabric Loader)"
  echo "  2) нажми клавишу B — откроется меню NexCoin"
  echo "  3) нажми ⛏️ Клик! — майнинг, ➡️ Перейти — 1 клик, Обновить — перезагрузить данные"
  exit 0
fi

# --- 3. .jar не найден ---
cat <<EOF
⚠️  Файл nexcoin-client-mod-*.jar не найден.

Что нужно (одно из двух):
  A) Установить Fabric Loader (если ещё нет):
     https://fabricmc.net/  →  «Download client» →  ./forge-installer или клиентский лаунчер
  B) Собрать мод локально — нужны Java 25+ (build-toolchain, compile target — 21) и интернет:

     cd "$ROOT_DIR"
     ./gradlew build

     После сборки в build/libs/ появится nexcoin-client-mod-*.jar —
     этот скрипт сам его найдёт и скопирует при повторном запуске.

     Или скачай готовый .jar с CI:
     GitHub → Actions → NexCoin — Fabric mod build → артефакт nexcoin-client-mod.

После сборки: снова выполни этот скрипт (bash install-mod.sh).
EOF
exit 2
