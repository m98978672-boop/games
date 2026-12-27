#!/bin/bash
# Пайплайн проверки сборщика:
#   1) склеивает src/luau/0*.lua в один скрипт src/data/builder.lua (его и вставляют в Command Bar);
#   2) исполняет его в Luau VM на мок-окружении Roblox (tools/mock.lua) и выгружает
#      получившееся дерево инстансов в src/data/scene.json (из него строится 3D-сцена на сайте);
#   3) сверяет все использованные классы, свойства и Enum с API-дампом Roblox (tools/validate.mjs).
set -e
cd "$(dirname "$0")/.."
if [ ! -x tools/bin/luau ]; then
  mkdir -p tools/bin
  (cd tools/bin && curl -sLO https://github.com/luau-lang/luau/releases/latest/download/luau-ubuntu.zip && unzip -oq luau-ubuntu.zip && rm luau-ubuntu.zip)
fi
[ -f tools/api.json ] || curl -sL -o tools/api.json https://raw.githubusercontent.com/MaximumADHD/Roblox-Client-Tracker/roblox/Mini-API-Dump.json
cat src/luau/0*.lua > src/data/builder.lua
cat tools/mock.lua src/data/builder.lua tools/export.lua > tools/run.lua
./tools/bin/luau tools/run.lua > src/data/scene.json
./tools/bin/luau-compile --null src/data/builder.lua 2>&1 | head -5 || true
node tools/validate.mjs
rm -f tools/run.lua
wc -l src/data/builder.lua
