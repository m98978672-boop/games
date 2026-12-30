#!/usr/bin/env bash
# Запуск YouTube Studio одной командой: ./start.sh
# Скрипт сам создаст .venv, поставит недостающие Python-пакеты (один раз),
# запустит панель и покажет QR-код для управления с телефона.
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

# Виртуальное окружение проекта (чтобы pip работал даже на Ubuntu/Debian с PEP 668)
if [ ! -x ".venv/bin/python" ]; then
  echo "Создаю виртуальное окружение .venv (один раз)…"
  "$PY" -m venv .venv 2>/dev/null || true
fi
if [ -x ".venv/bin/python" ]; then
  PY=".venv/bin/python"
fi

# Сначала показываем, что и куда установлено (один раз), потом запускаем студию
"$PY" -m youtube_studio install --data-dir "${STUDIO_DATA_DIR:-data}" || true

exec "$PY" -m youtube_studio run "$@"