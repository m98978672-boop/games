#!/usr/bin/env bash
# Ставит всё, что нужно серверу: venv, bpy и mcp из PyPI, заглушки библиотек при необходимости.
# Вызывается из run.sh автоматически, если окружения нет или bpy не грузится.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"
VENV="${BLENDER_MCP_VENV:-$REPO/.venv}"

if [ ! -x "$VENV/bin/python" ]; then
  PYBIN="$(command -v python3.11 || true)"
  if [ -z "$PYBIN" ]; then
    echo "Нужен Python 3.11 (bpy 4.2 под него собран). Установите python3.11 и повторите." >&2
    exit 1
  fi
  echo "Создаю окружение: $VENV"
  "$PYBIN" -m venv "$VENV"
fi

"$VENV/bin/pip" install -q --upgrade pip
"$VENV/bin/pip" install -q -r "$HERE/requirements.txt"
echo "Окружение готово: $VENV"
