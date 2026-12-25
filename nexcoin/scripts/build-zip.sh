#!/usr/bin/env bash
# Собирает скачиваемый архив с клиентским модом (sources + установщики).
# Результат: downloads/nexcoin-client-mod.zip  (отдаётся по /downloads/nexcoin-client-mod.zip)
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT="$ROOT/downloads/nexcoin-client-mod.zip"
mkdir -p "$ROOT/downloads"
rm -f "$OUT"

# собираем временную папку пакета
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

mkdir -p "$TMP/client-mod"
cp -r "$ROOT/client-mod/src" "$TMP/client-mod/src"
cp "$ROOT/client-mod/build.gradle" "$TMP/client-mod/build.gradle"
cp "$ROOT/client-mod/settings.gradle" "$TMP/client-mod/settings.gradle"
cp "$ROOT/client-mod/gradle.properties" "$TMP/client-mod/gradle.properties"
cp "$ROOT/client-mod/gradlew" "$TMP/client-mod/gradlew"
cp "$ROOT/client-mod/gradlew.bat" "$TMP/client-mod/gradlew.bat"
mkdir -p "$TMP/client-mod/gradle/wrapper"
cp "$ROOT/client-mod/gradle/wrapper/gradle-wrapper.jar" "$TMP/client-mod/gradle/wrapper/gradle-wrapper.jar"
cp "$ROOT/client-mod/gradle/wrapper/gradle-wrapper.properties" "$TMP/client-mod/gradle/wrapper/gradle-wrapper.properties"
cp "$ROOT/client-mod/DROP-IN.md" "$TMP/client-mod/DROP-IN.md"
cp "$ROOT/client-mod/INSTALL.txt" "$TMP/client-mod/INSTALL.txt"
cp -r "$ROOT/client-mod/installer" "$TMP/client-mod/installer"
# chmod +x на всё, что исполняется
chmod +x "$TMP/client-mod/gradlew" "$TMP/client-mod/installer/bootstrap.sh" "$TMP/client-mod/installer/install-mod.sh" 2>/dev/null || true

cd "$TMP"
zip -r -q "$OUT" client-mod
echo "Собрано: $OUT"
unzip -l "$OUT" | tail -n 8
