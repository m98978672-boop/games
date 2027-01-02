#!/usr/bin/env bash
# Собирает заглушки недостающих системных библиотек (X11/GL/xkbcommon),
# которых нет в песочнице. bpy грузится, а для --background/CPU-рендера
# эти функции не вызываются. Результат: stubs/build/ (в .gitignore).
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
OUT="$HERE/build"
mkdir -p "$OUT"
{
  echo '#include <stddef.h>'
  while read -r s; do [ -n "$s" ] && echo "void *$s(void){return NULL;}"; done < "$HERE/symbols.txt"
} > "$OUT/stubs.c"
for n in libGL.so.1 libXrender.so.1 libXxf86vm.so.1 libXfixes.so.3 libXi.so.6 libxkbcommon.so.0 libSM.so.6 libICE.so.6; do
  gcc -shared -fPIC -O1 -Wl,-soname,"$n" -o "$OUT/$n" "$OUT/stubs.c"
done
echo "stubs built in $OUT"
