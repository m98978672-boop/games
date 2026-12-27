#!/bin/sh
# Прогон матчей через симулятор по списку «карта режим [флаг]» — построчно.
# Вывод: одна строка на прогон + все предупреждения и ошибки.
#   sh tools/sweep.sh tools/sweep.list /tmp/sweep 2
sim=/tmp/build/simout/sim
list=${1:-tools/sweep.list}
out=${2:-/tmp/sweep}
jobs=${3:-2}
mkdir -p "$out"
run() {
  map=$1; mode=$2; flag=$3; seed=$4
  [ "$flag" = "none" ] && flag=""
  log="$out/$map-$mode-${flag:-plain}.log"
  # фронта на два ядра хватает за час виртуального времени: 400 секунд не было
  timeout 900 "$sim" /tmp/build/simout tools/sim/run.luau "$map" "$mode" 1 '' "${seed:-7}" '' "$flag" >"$log" 2>&1
  line=$(grep -E "^ИТОГ" "$log" | head -1)
  echo "== $map $mode ${flag:-} ${line:-ПРОГОН ОБОРВАЛСЯ}"
  grep -E "предупреждение|ОШИБКА|НЕ ПЕРЕВЕДЕНО|^  x[0-9]" "$log" | sed 's/^/   /'
}
n=0
while read -r map mode flag seed; do
  [ -z "$map" ] && continue
  run "$map" "$mode" "$flag" "$seed" &
  n=$((n + 1))
  [ "$n" -ge "$jobs" ] && { wait; n=0; }
done <"$list"
wait
echo "готово: $out"
