#!/usr/bin/env bash
# Печатает самое важное из лога в аннотации GitHub Actions.
# Аннотации видны через API даже там, где нет доступа к самим логам.
#
#   annotate-log.sh <лог> [заголовок]
set -uo pipefail

file="${1:?путь к логу}"
title="${2:-лог}"
tmp="${RUNNER_TEMP:-/tmp}"

if [ ! -f "$file" ]; then
  echo "::error title=$title::нет файла лога $file"
  exit 0
fi

{
  grep -n -i -E "what went wrong|error|exception|failed|failure|caused by" "$file" | head -n 40
  echo "----- последние строки -----"
  tail -n 40 "$file"
} > "$tmp/annot.txt" 2>/dev/null || true

python3 - "$title" "$tmp/annot.txt" <<'PY'
import sys

title, path = sys.argv[1], sys.argv[2]
try:
    text = open(path, encoding='utf-8', errors='replace').read().strip()
except OSError:
    text = ''
if not text:
    text = 'лог пуст'
chunks = [text[i:i + 1800] for i in range(0, len(text), 1800)][:9]
for i, chunk in enumerate(chunks, 1):
    message = chunk.replace('%', '%25').replace('\r', '').replace('\n', '%0A')
    print(f'::error title={title} ({i}/{len(chunks)})::{message}')
PY
