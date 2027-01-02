#!/usr/bin/env bash
# Запуск MCP-сервера Blender. Аргументы передаются в server.py (например --http).
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"
PY="${BLENDER_MCP_PYTHON:-$REPO/.venv/bin/python}"
STUBS="$HERE/stubs/build"
[ -f "$STUBS/libGL.so.1" ] || "$HERE/stubs/build_stubs.sh"
# Заглушки X11/GL нужны, потому что в песочнице нет этих системных библиотек.
# Если они установлены в системе, можно не задавать LD_LIBRARY_PATH.
export LD_LIBRARY_PATH="$STUBS${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
exec "$PY" "$HERE/server.py" "$@"
