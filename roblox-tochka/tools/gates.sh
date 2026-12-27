#!/usr/bin/env bash
# Все проверки проекта одним прогоном. tools/gates.sh [путь к luau-compile]
# Пополнять здесь же, когда появляется новый проверщик.
cd "$(dirname "$0")/.." || exit 1
LUAU=${1:-/tmp/build/luau-0.751/build/release/luau-compile}
LUAU_RUN=${LUAU%-compile}
SIM=${SIM:-/tmp/build/simout/sim}
export PATH="${LUAU%/*}:$PATH"
fail=0

say() { printf '%-14s %s\n' "$1" "$2"; }

# 1. Компиляция всех скриптов
if [ -x "$LUAU" ]; then
	broken=0; total=0
	for f in $(find src tools -name '*.luau' ! -name '.head.luau'); do
		total=$((total + 1))
		if ! "$LUAU" "$f" >/dev/null 2>&1; then
			broken=$((broken + 1))
			echo "  не компилируется: $f"
		fi
	done
	say "luau" "файлов $total, сломанных $broken"
	[ "$broken" = 0 ] || fail=1
else
	say luau "пропущено: нет $LUAU"
fi

# 2. Формат, порядок, пути, схемы
for t in formatcheck order pathcheck dbcheck apicheck attrcheck netcheck timecheck loadtest; do
	if [ -f "tools/$t.py" ]; then
		out=$(python3 "tools/$t.py" 2>&1)
		code=$?
		say "$t" "$(echo "$out" | tail -1)"
		[ $code = 0 ] || { echo "$out" | head -12; fail=1; }
	fi
done

# 3. Карты и свет
if [ -x "$LUAU_RUN" ]; then
	for t in gatecheck phcheck; do
		out=$("$LUAU_RUN" "tools/$t.luau" 2>&1)
		say "$t" "$(echo "$out" | tail -1)"
		echo "$out" | grep -qiE 'проблемных [1-9]' && fail=1
	done
fi

# 4. Готовый плейс против исходников (если есть что сверять)
if [ -f ../deliverables/Tochka.rbxl ]; then
	out=$(python3 tools/peek.py ../deliverables/Tochka.rbxl --diff 2>&1)
	say "peek" "$(echo "$out" | tail -1)"
	echo "$out" | grep -qE 'совпало ([0-9]+) из \1' || say peek "внимание: плейс отстаёт от исходников"
fi

say "итог" "$([ $fail = 0 ] && echo 'все проверки чисты' || echo 'есть находки')"
exit $fail
