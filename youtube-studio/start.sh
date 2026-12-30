#!/usr/bin/env bash
# YouTube Studio — запуск одной командой: ./start.sh
# Открывает окно установки (если в Python есть tkinter) или ставит всё в консоли,
# затем запускает студию и показывает ссылки панели.
set -e
cd "$(dirname "$0")"

PY=""
for c in python3 python; do
  if command -v "$c" >/dev/null 2>&1; then PY="$c"; break; fi
done
if [ -z "$PY" ]; then
  echo "Не найден Python 3. Установите Python 3.9+ с https://www.python.org/downloads/ и повторите запуск."
  exit 1
fi

exec "$PY" -m youtube_studio gui "$@"
