#!/usr/bin/env bash
# NexCoin — bootstrap установщик мода (Linux / macOS / WSL)
#
# Что делает автоматически:
#   1) определяет твою версию Minecraft и папку Minecraft
#   2) скачивает комплект мода с сайта NexCoin
#   3) пробует собрать .jar (если есть Java 25+ (build-toolchain, compile target — 21) и Fabric)
#   4) ставит мод в .minecraft/mods
#   5) печатает точные шаги, если чего-то не хватает
#
# Переменные:
#   NEXCOIN_SITE — адрес сайта (например https://example.com).
#                  Если не задан — установка через сайт будет пропущена.
#   NEXCOIN_MC_VERSION — принудительная версия игры (опционально)
#
# Опционально переопределить путь к папке Minecraft:
#   NEXCOIN_MC_DIR=/путь/до/.minecraft

set -uo pipefail

SITE="${NEXCOIN_SITE:-__NEXCOIN_SITE__}"
[[ "$SITE" == "__NEXCOIN_SITE__" || -z "$SITE" ]] && SITE=""

# --- 1. папка Minecraft ---
if [ -n "${NEXCOIN_MC_DIR:-}" ] && [ -d "$NEXCOIN_MC_DIR" ]; then
  MC_DIR="$NEXCOIN_MC_DIR"
  echo "📁 Minecraft задан вручную: $MC_DIR"
elif [ "$(uname -s)" = "Darwin" ] && [ -d "$HOME/Library/Application Support/minecraft" ]; then
  MC_DIR="$HOME/Library/Application Support/minecraft"
  echo "📁 Minecraft (macOS): $MC_DIR"
elif [ -d "$HOME/.minecraft" ]; then
  MC_DIR="$HOME/.minecraft"
  echo "📁 Minecraft: $MC_DIR"
elif [ -d "$HOME/AppData/Roaming/.minecraft" ]; then
  MC_DIR="$HOME/AppData/Roaming/.minecraft"
  echo "📁 Minecraft (Windows-in-WSL): $MC_DIR"
else
  echo "❌ Папка Minecraft (.minecraft) не найдена."
  echo "   Сначала установи Minecraft с Fabric: https://fabricmc.net/"
  exit 1
fi

# --- 1b. версия Minecraft ---
detect_versions() {
  if [ -d "$MC_DIR/versions" ]; then
    for d in "$MC_DIR/versions"/*/; do
      [ -d "$d" ] || continue
      basename "$d"
    done | sort -V
  fi
}

VERSIONS="$(detect_versions)"
DETECTED="$(echo "$VERSIONS" | tail -n 1)"
if [ -z "$DETECTED" ]; then
  echo "⚠️  Версию Minecraft не смог распознать (папка versions/ пуста)."
  echo "   Мод собран под 1.21.1. Убедись, что у тебя 1.21.1, иначе мод может не заработать."
else
  echo "🎮 Обнаруженные версии Minecraft: $(echo "$VERSIONS" | tr '\n' ' ')"
  echo "   Версия: $DETECTED"
  case "$DETECTED" in
    1.21.1) ;;  # идеальный вариант
    1.21.*|1.21)
      echo "⚠️  Мод собран под 1.21.1, у тебя: $DETECTED"
      echo "   Версия 1.21.1 — настоятельно рекомендуется. Мод может не заработать."
      echo "   Установи Fabric 1.21.1 или пересоберись под свою версию:"
      echo "   sed -i 's/minecraft_version=.*/minecraft_version=$DETECTED/' client-mod/gradle.properties && cd client-mod && ./gradlew build"
      ;;
    *)
      echo "⚠️  Мод предназначен для 1.21.1, у тебя: $DETECTED"
      echo "   Мод с большой вероятностью не заработает. Установи Fabric 1.21.1 или пересоберись:"
      echo "   sed -i 's/minecraft_version=.*/minecraft_version=$DETECTED/' client-mod/gradle.properties && cd client-mod && ./gradlew build"
      ;;
  esac
fi

MODS_DIR="$MC_DIR/mods"
mkdir -p "$MODS_DIR"

# --- 2. скачать комплект с сайта (автодогрузка) ---
ZIP_PATH="$(mktemp -d)/nexcoin-pack.zip"
SITE_URL=""
if [ -n "$SITE" ]; then
  echo ""
  echo "⬇️  Скачиваю комплект мода с сайта: $SITE"
  SITE_URL="${SITE%/}/downloads/nexcoin-client-mod.zip"
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL "$SITE_URL" -o "$ZIP_PATH" || { echo "❌ Скачивание не удалось: $SITE_URL"; rm -rf "$(dirname "$ZIP_PATH")"; exit 1; }
  elif command -v wget >/dev/null 2>&1; then
    wget -q "$SITE_URL" -O "$ZIP_PATH" || { echo "❌ Скачивание не удалось: $SITE_URL"; exit 1; }
  else
    echo "⚠️  curl/wget не найдено — скачай мод вручную: $SITE_URL"
    exit 1
  fi
  echo "   $(du -h "$ZIP_PATH" | cut -f1) загружено"
fi

# --- 3. собрать .jar ---
if [ -n "$SITE" ]; then
  PACK_DIR="$(mktemp -d)"
  if unzip -q "$ZIP_PATH" -d "$PACK_DIR" 2>/dev/null; then
    echo "📦 Комплект распакован: $PACK_DIR"
    cd "$PACK_DIR/client-mod" && ROOT="$PACK_DIR/client-mod"
  else
    echo "❌ Не удалось распаковать архив: $ZIP_PATH"; exit 1
  fi
  PACK_DIR_FOUND="$PACK_DIR"
else
  echo "⚠️  SITE не задан — npm bootstrap режет всё, открой сайт для установки в один клик."
  echo "   Или задай NEXCOIN_SITE и перезапусти скрипт."
  exit 1
fi

# Java для сборки
if ! command -v java >/dev/null 2>&1; then
  echo ""
  echo "❌ Java (JDK 25+) не найден!"
  echo "   Установи Java 25+ (build-toolchain, compile target — 21): https://adoptium.net/  или apt/brew/dnf"
  echo "   После установки:  rm -rf $PACK_DIR/client-mod/build && cd $PACK_DIR/client-mod && ./gradlew build"
  echo "   и положи build/libs/nexcoin-client-mod-*.jar в $MODS_DIR"
  exit 2
fi

JAVA_VER="$(java -version 2>&1 | head -n 1 | sed 's/.*version "\([0-9]*\).*/\1/')"
echo "☕ Java найдена: $JAVA_VER"
# loom 1.20 нужен JVM 25+ для сборки (compile target всё равно 21)
if [ "$JAVA_VER" -lt 25 ] 2>/dev/null; then
  echo "⚠️  Java $JAVA_VER — для сборки требуется Java 25+ (или скачай .jar с CI-артефакта)."
  echo "   Попробуем собрать всё равно…"
fi

cd "$PACK_DIR/client-mod" || { echo "❌ Нечего собирать: нет $PACK_DIR/client-mod"; exit 1; }

GRADLE="./gradlew"
if [ ! -f "$GRADLE" ]; then
  if command -v gradle >/dev/null 2>&1; then GRADLE="gradle";
  else
    echo "⚠️  Gradle wrapper не найден и gradle не установлен."
    echo "   Установи gradle (или открой сайт ⚡ Автоустановка)."
    echo "   После установки:  ./gradlew build   (Windows: gradlew.bat build)"
    exit 3
  fi
fi

chmod +x "$GRADLE" 2>/dev/null || true
echo ""
echo "🔨 Сборка мода (может занять 1-3 минуты)..."
if "$GRADLE" build --no-daemon -q 2>&1 | tail -n 20; then
  echo ""
  echo "✅ Сборка завершена"
else
  echo ""
  echo "❌ Сборка не удалась. Обычно проблема в Fabric-зависимости (fabricmc.net)."
  echo "   Сначала установи Fabric Loader: https://fabricmc.net/ → Download Client"
  echo "   потом:  cd $PACK_DIR/client-mod && ./gradlew build"
  exit 4
fi

# --- 4. установить .jar в mods ---
JAR="$(ls "$PACK_DIR/client-mod/build/libs/"*.jar 2>/dev/null | grep -v sources | head -n 1)"
if [ -n "$JAR" ] && [ -f "$JAR" ]; then
  cp "$JAR" "$MODS_DIR/nexcoin-client-mod.jar"
  echo ""
  echo "✅ Мод установлен: $MODS_DIR/nexcoin-client-mod.jar"
  echo ""
  echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
  echo "Открой Minecraft → нажми B → меню NexCoin"
  echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
  rm -rf "$PACK_DIR"
  exit 0
else
  echo ""
  echo "❌ В $PACK_DIR/client-mod/build/libs/ нет .jar"
  echo "   Проверь вывод сборки выше — там причина."
  exit 5
fi
