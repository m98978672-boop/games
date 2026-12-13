#!/usr/bin/env bash
# Копирует страницу «Антиблок» и общие токены в app/src/main/assets:
# приложение открывает их из APK, без сети.
#
#   ci/stage-assets.sh
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
dst="$here/app/src/main/assets"

rm -rf "$dst/antiblock" "$dst/shared"
mkdir -p "$dst/antiblock" "$dst/shared"
cp -R "$here/../antiblock/." "$dst/antiblock/"
cp -R "$here/../shared/." "$dst/shared/"
# README.md есть и там, и там — сборщик ассетов такие дубликаты не принимает.
rm -f "$dst/antiblock/README.md" "$dst/shared/README.md"

for f in antiblock/index.html antiblock/app.js antiblock/style.css \
         antiblock/vendor/hls.min.js shared/tokens.css shared/engine.js; do
  if [ ! -s "$dst/$f" ]; then
    echo "::error::не скопирован $f"
    exit 1
  fi
done
echo "страница скопирована в assets: $(find "$dst" -type f | wc -l) файлов"
