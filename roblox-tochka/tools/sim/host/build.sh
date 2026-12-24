#!/bin/sh
# Собирает замену Lune. Нужны исходники Luau и rbx-dom:
#   https://codeload.github.com/luau-lang/luau/tar.gz/refs/tags/0.751
#   https://codeload.github.com/rojo-rbx/rbx-dom/tar.gz/refs/heads/master
# build.sh <папка Luau> <папка rbx-dom> <куда>; потом из roblox-tochka: <куда>/sim <куда> tools/sim/run.luau Yard Bomb 2
set -e
here=$(dirname "$0")
mkdir -p "$3"
make -C "$1" config=release luau >/dev/null
g++ -O2 -std=c++17 -I"$1"/VM/include -I"$1"/Compiler/include -I"$1"/Common/include "$here"/host.cpp \
	"$1"/build/release/libluaucompiler.a "$1"/build/release/libluaubytecode.a "$1"/build/release/libluauast.a "$1"/build/release/libluauvm.a "$1"/build/release/libluaucommon.a -lpthread -o "$3"/sim
python3 "$here"/db.py "$2"/rbx_dom_lua/src/database.json > "$3"/db.luau
cp "$here"/lune.luau "$3"/lune.luau
