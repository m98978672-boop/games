#!/usr/bin/env bash
# Печатает самое важное из лога в аннотации GitHub Actions.
# Аннотации видны через API даже там, где нет доступа к самим логам.
#
#   annotate-log.sh <лог> [заголовок] [сколько аннотаций] [error|notice] [tail|head]
#
# Размер одной аннотации — $ANNOT_CHUNK символов (по умолчанию 1800).
set -uo pipefail

file="${1:?путь к лога}"
title="${2:-лог}"
max="${3:-9}"
level="${4:-error}"
mode="${5:-tail}"
tmp="${RUNNER_TEMP:-/tmp}"

if [ ! -f "$file" ]; then
  echo "::$level title=$title::нет файла лога $file"
  exit 0
fi

# Полосы прогресса sdkmanager и эмулятора занимают почти весь лог, а нужные
# строки лежат в самом конце. Поэтому выкидываем их и показываем хвост первым:
# раньше из-за лимита аннотаций до конца лога дело просто не доходило.
clean="$tmp/annot-clean.log"
tr '\r' '\n' < "$file" \
  | grep -v -E '^[[:space:]]*\[=*[[:space:]]*\][[:space:]]*[0-9]+%([[:space:]]|$)|Unzipping\.\.\.|Downloading |^Loading (local repository|package information)|^Fetch remote repository|^Computing updates' \
  > "$clean" 2>/dev/null || true

{
  if [ "$mode" = "head" ]; then
    # Отчёт смоук-теста: причина и шаги лежат в начале.
    head -n 400 "$clean"
  else
    echo "----- последние строки -----"
    tail -n 70 "$clean"
    echo "----- строки с ошибками -----"
    grep -n -i -E "what went wrong|error|exception|failed|failure|caused by" "$clean" | tail -n 25
  fi
} > "$tmp/annot.txt" 2>/dev/null || true

python3 - "$title" "$tmp/annot.txt" "$max" "$level" "${ANNOT_CHUNK:-1800}" <<'PY'
import sys

title, path, limit, level = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4]
size = max(200, int(sys.argv[5] or 1800))
try:
    text = open(path, encoding='utf-8', errors='replace').read().strip()
except OSError:
    text = ''
if not text:
    text = 'лог пуст'
chunks = [text[i:i + size] for i in range(0, len(text), size)][:limit]
for i, chunk in enumerate(chunks, 1):
    message = chunk.replace('%', '%25').replace('\r', '').replace('\n', '%0A')
    print(f'::{level} title={title} ({i}/{len(chunks)})::{message}')
PY
