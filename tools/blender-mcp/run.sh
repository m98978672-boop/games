#!/usr/bin/env bash
# Запуск MCP-сервера Blender. Аргументы передаются в server.py (например --http).
# Если окружения нет или bpy не грузится, сначала запускается setup.sh.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"
VENV="${BLENDER_MCP_VENV:-$REPO/.venv}"
PY="${BLENDER_MCP_PYTHON:-$VENV/bin/python}"
STUBS="$HERE/stubs/build"

if [ ! -x "$PY" ] || ! "$PY" -c "import bpy, mcp" >/dev/null 2>&1; then
  echo "Blender (bpy) не найден, ставлю через setup.sh..." >&2
  BLENDER_MCP_VENV="$VENV" "$HERE/setup.sh" >&2
fi

[ -f "$STUBS/libGL.so.1" ] || "$HERE/stubs/build_stubs.sh" >&2
# Заглушки X11/GL нужны только в песочнице без системных библиотек.
export LD_LIBRARY_PATH="$STUBS${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
exec "$PY" "$HERE/server.py" "$@"
