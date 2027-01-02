#!/usr/bin/env bash
# Лаунчер Blender MCP: всё в одном месте.
#   ./start.sh            поднять HTTP-сервер на 127.0.0.1:8000 (ставит окружение сам, если нужно)
#   ./start.sh --build    то же, но после запуска построить модель из scenes/ и сохранить в репозиторий
#   ./start.sh --stdio    запуск для MCP-клиента по stdio
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
export BLENDER_MCP_HOST="${BLENDER_MCP_HOST:-127.0.0.1}"
export BLENDER_MCP_PORT="${BLENDER_MCP_PORT:-8000}"
CLI="$HERE/cli.py"
REPO="$(cd "$HERE/../.." && pwd)"
PY="${BLENDER_MCP_PYTHON:-$REPO/.venv/bin/python}"

if [ "${1:-}" = "--stdio" ]; then
  exec "$HERE/run.sh"
fi

if ! curl -sf -o /dev/null "http://127.0.0.1:$BLENDER_MCP_PORT/mcp" 2>/dev/null; then
  echo "Запускаю сервер на 127.0.0.1:$BLENDER_MCP_PORT ..."
  "$HERE/run.sh" --http > "$HERE/server.log" 2>&1 &
  for _ in $(seq 1 60); do
    sleep 1
    curl -s -o /dev/null -w '' "http://127.0.0.1:$BLENDER_MCP_PORT/mcp" && break
  done
fi
echo "Сервер: http://127.0.0.1:$BLENDER_MCP_PORT/mcp (лог: tools/blender-mcp/server.log)"

if [ "${1:-}" = "--build" ]; then
  "$PY" "$CLI" exec "$HERE/scenes/build_house.py"
  "$PY" "$CLI" call blender_save_blend '{"filename": "house.blend"}'
  "$PY" "$CLI" call blender_export_glb '{"filename": "house.glb"}'
  "$PY" "$CLI" render house.png 960 540 64
fi
