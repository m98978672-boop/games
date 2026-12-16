#!/usr/bin/env bash
# Смоук-тест APK на эмуляторе Android.
#
#   emulator-test.sh <apk> <версия>
#
# 1. Ставит APK. Если в репозитории уже есть прошлый релиз — ставит его:
#    так проверяется настоящее обновление поверх старой версии.
# 2. Запускает приложение и ждёт, пока оно соберёт интерфейс.
# 3. Если версия устарела — ждёт диалог обновления, качает APK с GitHub,
#    подтверждает установку и проверяет, что версия сменилась. GitHub
#    ограничивает запросы к API (60 в час с одного адреса), поэтому при
#    отказе тест ждёт сброса лимита и запускает приложение заново.
# 4. Проверяет нативную часть новой версии: самопроверку логики, окно журнала,
#    все разделы, белый список, кнопку «Включить всё», открытие ссылки
#    системой, встроенный плеер.
# 5. Поворачивает экран и жмёт «Назад»: приложение не должно падать.
#
# Эмулятор на runner'е идёт без KVM (программно), поэтому все ожидания
# с запасом, а число попыток большое. При падении пишет подробный отчёт
# в $RUNNER_TEMP/smoke-report.txt и в лог: по нему видно, на каком шаге
# и что именно было на экране.

set -euo pipefail

APK="${1:?путь к APK}"
VERSION="${2:?версия}"
PKG="com.antiblock.app"
REPO="m98978672-boop/games"
TMP="${RUNNER_TEMP:-/tmp}"
STEPS="$TMP/smoke-steps.log"
APP_LOG="$TMP/smoke-app.log"
REPORT="$TMP/smoke-report.txt"
START="$(date +%s)"
LOGCAT_PID=""
ANR_APP=0

: > "$STEPS"

log() {
  local line="[test +$(( $(date +%s) - START ))с] $*"
  echo "$line"
  echo "$line" >> "$STEPS"
}

# Сообщение в аннотации GitHub Actions (перевод строки — %0A).
annotate() {
  local level="$1" title="$2" text="$3" pct='%25' nl='%0A'
  text="${text//%/$pct}"
  text="${text//$'\n'/$nl}"
  echo "::$level title=$title::$text"
}

app_log() { cat "$APP_LOG" 2>/dev/null || true; }

# Журнал приложения читаем из файла: один фоновый logcat вместо adb logcat -d
# каждую секунду (на программном эмуляторе это заметно).
start_app_logcat() {
  adb logcat -c || true
  : > "$APP_LOG"
  # stdbuf: без него adb копит вывод по 4 КБ и проверять журнал в реальном
  # времени нельзя — строки появлялись бы в файле с задержкой.
  if command -v stdbuf >/dev/null 2>&1; then
    stdbuf -oL adb logcat -s Antiblock:V AntiblockUpdate:V AntiblockPage:V AntiblockPlayer:V AntiblockVpn:V \
      >> "$APP_LOG" 2>&1 &
  else
    adb logcat -s Antiblock:V AntiblockUpdate:V AntiblockPage:V AntiblockPlayer:V AntiblockVpn:V \
      >> "$APP_LOG" 2>&1 &
  fi
  LOGCAT_PID=$!
}

# Чистим буфер и журнал: после перезапуска приложения ждать нужно новые
# строки, а не те, что остались от прошлого процесса.
reset_app_logcat() {
  stop_app_logcat
  start_app_logcat
}

stop_app_logcat() {
  if [ -n "$LOGCAT_PID" ]; then
    kill "$LOGCAT_PID" 2>/dev/null || true
    LOGCAT_PID=""
  fi
}

# ── Экран ─────────────────────────────────────────────────────────────────

# Таймаут: зависшее устройство иначе держит тест до конца задачи.
focus_window() {
  timeout 30 adb shell dumpsys window windows 2>/dev/null | grep -m1 'mCurrentFocus' | tr -d '\r' || true
}

# Дерево элементов экрана. uiautomator ждёт, пока интерфейс «успокоится»
# (до 10 с), и на программном эмуляторе с WebView это небыстро, поэтому
# снимок один на попытку, а не на каждый вариант подписи.
# Ошибку пишем в файл: ui_dump вызывается через подстановку команды, и
# переменная из неё наружу не выйдет.
ui_dump() {
  local xml="" msg=""
  : > /tmp/ui-dump.err
  adb shell rm -f /sdcard/ui.xml >/dev/null 2>&1 || true
  if ! timeout 45 adb shell uiautomator dump /sdcard/ui.xml > /tmp/ui-dump.out 2>&1; then
    msg="$(tr '\n' ' ' < /tmp/ui-dump.out | cut -c1-300)"
  fi
  xml="$(timeout 30 adb shell cat /sdcard/ui.xml 2>/dev/null || true)"
  case "$xml" in
    *"<hierarchy"*) ;;
    *) printf '%s' "${msg:-нет файла /sdcard/ui.xml} размер=${#xml}" > /tmp/ui-dump.err ;;
  esac
  printf '%s' "$xml"
}

# Ищет в снимке экрана первую кнопку из списка (регистр не важен: тема
# может выводить кнопки капсом) и печатает «x y подпись».
find_label() {
  python3 -c '
import html, re, sys

xml = sys.stdin.read()
wanted = [w.strip().lower() for w in sys.argv[1:] if w.strip()]
nodes = []
for m in re.finditer(r"<node\b[^>]*>", xml):
    tag = m.group(0)

    def attr(name):
        a = re.search(r"\b" + name + r"=\"([^\"]*)\"", tag)
        return html.unescape(a.group(1)).strip() if a else ""

    b = re.search(r"\bbounds=\"\[(\d+),(\d+)\]\[(\d+),(\d+)\]\"", tag)
    if not b:
        continue
    x1, y1, x2, y2 = (int(v) for v in b.groups())
    if x2 <= x1 or y2 <= y1:
        continue
    nodes.append({
        "text": attr("text").lower(),
        "desc": attr("content-desc").lower(),
        "raw": attr("text") or attr("content-desc"),
        "clickable": "clickable=\"true\"" in tag,
        "cx": (x1 + x2) // 2,
        "cy": (y1 + y2) // 2,
    })

# 1) точное совпадение текста или описания
for w in wanted:
    for n in nodes:
        if n["text"] == w or n["desc"] == w:
            print(n["cx"], n["cy"], n["raw"].replace(" ", "_"))
            sys.exit(0)
# 2) нажимаемая кнопка, подпись которой начинается с нужного слова
for w in wanted:
    if len(w) < 4:
        continue
    for n in nodes:
        label = n["text"] or n["desc"]
        if n["clickable"] and label.startswith(w) and len(label) <= len(w) + 14:
            print(n["cx"], n["cy"], n["raw"].replace(" ", "_"))
            sys.exit(0)
sys.exit(1)
' "$@"
}

screen_texts() {
  ui_dump | python3 -c '
import html, re, sys

xml = sys.stdin.read()
for m in re.finditer(r"<node\b[^>]*>", xml):
    tag = m.group(0)

    def attr(name):
        a = re.search(r"\b" + name + r"=\"([^\"]*)\"", tag)
        return html.unescape(a.group(1)).strip() if a else ""

    text, desc, rid = attr("text"), attr("content-desc"), attr("resource-id")
    if not text and not desc:
        continue
    b = re.search(r"\bbounds=\"\[(\d+),(\d+)\]\[(\d+),(\d+)\]\"", tag)
    mark = "*" if "clickable=\"true\"" in tag else " "
    line = mark + "\"" + (text or desc) + "\""
    if desc and text:
        line += " desc=\"" + desc + "\""
    if rid:
        line += " id=" + rid.rsplit("/", 1)[-1]
    if b:
        line += " " + b.group(0)
    print(line)
' || true
}

# Один снимок экрана и нажатие, если кнопка нашлась.
tap_once() {
  local xml="" coords="" cx="" cy="" matched="" err=""
  xml="$(ui_dump)"
  coords="$(printf '%s' "$xml" | find_label "$@" || true)"
  if [ -z "$coords" ]; then
    err="$(cat /tmp/ui-dump.err 2>/dev/null || true)"
    log "нет на экране: $* (снимок: ${#xml} симв., ${err:-ок})"
    return 1
  fi
  read -r cx cy matched <<< "$coords" || true
  log "нажимаю «${matched//_/ }» ($cx, $cy)"
  timeout 30 adb shell input tap "$cx" "$cy" || log "нажатие не отправилось"
}

# Нажимает на первую найденную кнопку из списка, повторяя попытки.
tap_any() {
  local timeout="${TAP_TIMEOUT:-120}" deadline
  deadline=$(( $(date +%s) + timeout ))
  while [ "$(date +%s)" -lt "$deadline" ]; do
    clear_anr
    if tap_once "$@"; then return 0; fi
    sleep 2
  done
  log "не нашёл на экране: $*"
  return 1
}

# Кнопка «Wait» в системном диалоге «не отвечает». Снимок экрана на
# программном эмуляторе часто не получается, поэтому жмём по рамке окна.
# В Material-теме кнопки делят ширину с учётом своей: при двух кнопках
# «Wait» занимает левую половину, при трёх (Android 9 добавляет «Report»)
# — середину; 30% ширины попадает в неё в обоих случаях, а 48dp выше
# нижнего края — в ряд кнопок.
tap_anr_wait() {
  local frames frame l t r b density x y
  frames="$(timeout 30 adb shell dumpsys window windows 2>/dev/null \
    | window_frame 'Application Not Responding' || true)"
  frame="$(printf '%s\n' "$frames" | smallest_frame 1 || true)"
  if [ -z "$frame" ]; then return 1; fi
  read -r l t r b <<< "$frame" || true
  density="$(adb shell wm density 2>/dev/null | tail -n 1 | grep -o -E '[0-9]+' | head -n 1 || true)"
  [ -n "$density" ] || density=420
  x=$(( l + (r - l) * 3 / 10 ))
  y=$(( b - 48 * density / 160 ))
  log "окно «не отвечает» [$l,$t - $r,$b], плотность $density: нажимаю «Wait» ($x, $y)"
  timeout 30 adb shell input tap "$x" "$y" || true
}

# На программном эмуляторе System UI иногда не успевает ответить системе:
# поверх всего появляется диалог «System UI isn't responding» и перехватывает
# нажатия. Пока он на экране, до приложения не достучаться — закрываем его.
# Диалог самого приложения — тревожный признак: отмечаем его в шагах.
# «Close app» не нажимаем никогда: закрытие System UI на программном
# эмуляторе роняет системный сервер, и тест идёт дальше по мёртвому
# устройству. Не закрылся за восемь попыток — падаем с понятной причиной.
clear_anr() {
  local focus tries=0 who
  while :; do
    focus="$(focus_window)"
    case "$focus" in
      *"Application Not Responding"*) ;;
      *) return 0 ;;
    esac
    tries=$((tries + 1))
    [ "$tries" -le 8 ] || fail "системный диалог «не отвечает» не закрывается: $focus"
    who="$(printf '%s' "$focus" | sed -n 's/.*Not Responding: //p' | tr -d '}' | cut -c1-60)"
    case "$focus" in
      *"$PKG"*)
        if [ "$ANR_APP" = 0 ]; then
          log "ВНИМАНИЕ: приложение не отвечало на запросы системы ($who)"
          ANR_APP=1
        fi
        ;;
    esac
    log "на экране диалог «не отвечает»: $who — нажимаю «Wait»"
    # Первые попытки — по рамке окна (быстро и без снимка экрана); если не
    # помогло — пробуем снимок экрана, он точнее.
    if [ "$tries" -le 3 ]; then
      tap_anr_wait || tap_once "Wait" "Подождать" \
        || log "кнопки «Wait» нет — жду и пробую снова"
    else
      tap_once "Wait" "Подождать" || tap_anr_wait \
        || log "кнопки «Wait» нет — жду и пробую снова"
    fi
    sleep 4
  done
}

# Рамки окон из вывода dumpsys window windows, по одной на окно. Формат
# зависит от версии Android: mFrame=[l,t][r,b] или mFrame=Rect(l, t - r, b).
#   window_frame <шаблон заголовка окна>
window_frame() {
  python3 -c '
import re, sys

title = re.compile(sys.argv[1])
on = False
for line in sys.stdin:
    if "Window{" in line:
        on = bool(title.search(line))
        continue
    if re.match(r"\s*Window #", line):
        on = False
        continue
    if not on:
        continue
    m = re.match(r"\s*mFrame=(?:Rect\((-?\d+), (-?\d+) - (-?\d+), (-?\d+)\)|\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\])", line)
    if not m:
        continue
    l, t, r, b = (int(v) for v in m.groups() if v is not None)
    if r - l > 0 and b - t > 0:
        print(l, t, r, b)
' "$@"
}

# Самое маленькое из окон: диалог всегда меньше активности под ним.
#   smallest_frame <сколько окон должно быть>
smallest_frame() {
  local need="$1" best="" best_area=0 n=0 l t r b area
  while read -r l t r b; do
    [ -n "${l:-}" ] || continue
    n=$((n + 1))
    area=$(( (r - l) * (b - t) ))
    if [ "$best_area" = 0 ] || [ "$area" -lt "$best_area" ]; then
      best_area=$area
      best="$l $t $r $b"
    fi
  done
  [ "$n" -ge "$need" ] || return 1
  printf '%s' "$best"
}

# Кнопка в правой нижней части окна с двумя кнопками. Положительная кнопка
# справа; её центр — примерно на 70% ширины окна и на 48dp выше нижнего края
# (проверено на диалоге обновления: кнопка на (704, 1711) в окне
# [28,433 - 1052,1841] при плотности 420).
tap_corner() {
  local frame="$1" what="$2" l t r b density x y
  if [ -z "$frame" ]; then
    log "не нашёл окно: $what"
    return 1
  fi
  read -r l t r b <<< "$frame" || true
  density="$(adb shell wm density 2>/dev/null | tail -n 1 | grep -o -E '[0-9]+' | head -n 1 || true)"
  [ -n "$density" ] || density=420
  x=$(( l + (r - l) * 7 / 10 ))
  y=$(( b - 48 * density / 160 ))
  log "окно «$what» [$l,$t - $r,$b], плотность $density: нажимаю ($x, $y)"
  timeout 30 adb shell input tap "$x" "$y" || true
}

# Запасной способ нажать кнопку диалога обновления: снимок экрана не
# получился, поэтому берём рамку окна диалога приложения (оно уже экрана,
# окно активности — во весь экран) и жмём в правую нижнюю часть: там
# положительная кнопка «Скачать и установить».
tap_dialog_corner() {
  local frames frame
  frames="$(adb shell dumpsys window windows 2>/dev/null \
    | window_frame 'com\.antiblock\.app/com\.antiblock\.app\.MainActivity' || true)"
  # Диалог — второе окно приложения поверх активности.
  frame="$(printf '%s\n' "$frames" | smallest_frame 2 || true)"
  if [ -z "$frame" ]; then
    log "не нашёл окно диалога приложения (окна: $(printf '%s' "$frames" | tr '\n' ' ' | cut -c1-200))"
    return 1
  fi
  tap_corner "$frame" "диалог обновления"
}

# ── Ожидания ──────────────────────────────────────────────────────────────

# Ждёт строку в журнале приложения; по таймауту возвращает 1 (без fail).
wait_log_opt() {
  local pattern="$1" seconds="$2" what="${3:-}" i=0
  while [ "$i" -lt "$seconds" ]; do
    if grep -q -- "$pattern" "$APP_LOG" 2>/dev/null; then return 0; fi
    if [ "$i" -gt 0 ] && [ $((i % 10)) -eq 9 ]; then
      if [ -n "$what" ] && [ $((i % 30)) -eq 29 ]; then log "жду: $what ($i с)"; fi
      clear_anr
    fi
    sleep 1
    i=$((i + 1))
  done
  return 1
}

wait_log() {
  local pattern="$1" seconds="$2" what="$3"
  wait_log_opt "$pattern" "$seconds" "$what" || fail "не дождались: $what"
}

# Ждёт, пока в журнале появится ещё одна строка с этим текстом: после
# «Назад» страница загружается заново, а старая строка в журнале уже есть.
wait_log_more() {
  local pattern="$1" before="$2" seconds="$3" what="$4" i=0 now
  while [ "$i" -lt "$seconds" ]; do
    now="$(grep -c -- "$pattern" "$APP_LOG" 2>/dev/null || true)"
    if [ "${now:-0}" -gt "$before" ]; then return 0; fi
    if [ "$i" -gt 0 ] && [ $((i % 10)) -eq 9 ]; then
      if [ $((i % 30)) -eq 29 ]; then log "жду: $what ($i с)"; fi
      clear_anr
    fi
    sleep 1
    i=$((i + 1))
  done
  fail "не дождались: $what"
}

# То же, но сдаётся сразу, если в журнале появилась строка об ошибке
# (ждать полные 300 с, когда приложение уже сказало «не получилось», незачем).
wait_log_unless() {
  local pattern="$1" bad="$2" seconds="$3" what="$4" i=0
  while [ "$i" -lt "$seconds" ]; do
    if grep -q -- "$pattern" "$APP_LOG" 2>/dev/null; then return 0; fi
    if grep -E -q -- "$bad" "$APP_LOG" 2>/dev/null; then
      fail "приложение сообщило об ошибке вместо «$what»"
    fi
    if [ "$i" -gt 0 ] && [ $((i % 10)) -eq 9 ]; then
      if [ $((i % 30)) -eq 29 ]; then log "жду: $what ($i с)"; fi
      clear_anr
    fi
    sleep 1
    i=$((i + 1))
  done
  fail "не дождались: $what"
}

# ── Отчёт ─────────────────────────────────────────────────────────────────

report() {
  local why="${1:-}" pid="" dump=""
  {
    echo "===== смоук-тест: отчёт ====="
    if [ -n "$why" ]; then echo "FAIL: $why"; fi
    echo "--- шаги"
    tail -n 25 "$STEPS" 2>/dev/null || true
    # Сначала самое нужное: что приложение сказало про обновление и загрузку,
    # последние строки журнала и окна. Аннотации GitHub показывают только
    # начало отчёта — до полного logcat дело не доходит.
    echo "--- журнал приложения: обновление и загрузка"
    app_log | grep -E "AntiblockUpdate" | tail -n 16 | cut -c1-230 || true
    echo "--- журнал приложения"
    tail -n 14 "$APP_LOG" 2>/dev/null | cut -c1-230 || true
    echo "--- окна"
    dump="$(timeout 30 adb shell dumpsys window windows 2>/dev/null | tr -d '\r' || true)"
    printf '%s\n' "$dump" | grep -E 'Window #|mFrame=|mCurrentFocus' | head -n 24 | cut -c1-170 || true
    echo "--- System UI (pid)"
    timeout 30 adb shell pidof com.android.systemui 2>/dev/null | tr -d '\r' || true
    echo "--- что на экране (* — нажимаемое)"
    screen_texts
    echo "--- окно на переднем плане"
    focus_window
    adb shell dumpsys activity activities 2>/dev/null | grep -E 'topActivity|ResumedActivity' | head -n 3 || true
    echo "--- поток main приложения"
    pid="$(adb shell pidof "$PKG" 2>/dev/null | tr -d '\r' | awk '{print $1}' || true)"
    if [ -n "$pid" ]; then
      adb shell kill -3 "$pid" >/dev/null 2>&1 || true
      sleep 6
      adb shell cat /data/anr/traces.txt 2>/dev/null | awk -v p="$pid" '
        $0 ~ "^----- pid " p " at " { on = 1 }
        on && /^----- end / { on = 0 }
        on && /"main" prio=/ { main = 1 }
        main { print; n++ }
        main && n >= 24 { exit }
      ' | cut -c1-200 || true
    fi
    echo "--- запуск и состояние пакета"
    adb shell cmd package resolve-activity --brief "$PKG/.MainActivity" 2>&1 | tr -d '\r' | head -n 3 || true
    adb shell pm list packages -d 2>/dev/null | grep "$PKG" | tr -d '\r' || true
    adb shell dumpsys package "$PKG" 2>/dev/null \
      | grep -E 'stopped=|enabled=|hidden=|installerPackageName|User 0:' | head -n 6 | cut -c1-160 || true
    echo "--- logcat: предупреждения и ошибки"
    adb logcat -d -t 4000 2>/dev/null \
      | grep -E ' [WEF] | [IWEF] (Antiblock|AntiblockUpdate|AntiblockPage|PackageInstaller|PackageManager|DownloadManager|DownloadThread|DownloadProvider|ActivityManager|ActivityTaskManager|WindowManager|WebView|WebViewFactory|AndroidRuntime|InstallStart|InstallFailed)' \
      | grep -v -E 'GnssLocationProvider|WakeLock|memtrack|android\.os\.Debug|storaged|DnsTlsSocket' \
      | tail -n 45 | cut -c1-200 || true
    echo "--- пакет"
    adb shell dumpsys package "$PKG" 2>/dev/null \
      | grep -E 'version(Code|Name)=|firstInstallTime|lastUpdateTime|installerPackageName' | head -n 6 || true
    echo "--- загрузки"
    adb shell dumpsys download 2>/dev/null \
      | grep -i -E 'antiblock|status|reason|uri|total_bytes|bytes_downloaded' | head -n 15 | cut -c1-200 || true
    echo "--- падения"
    adb logcat -d -b crash 2>/dev/null | tail -n 20 | cut -c1-200 || true
  } > "$REPORT" 2>&1 || true
  cat "$REPORT" 2>/dev/null || true
}

fail() {
  log "FAIL: $*"
  report "$*"
  stop_app_logcat
  annotate error "Смоук-тест" "$(printf 'FAIL: %s\n%s' "$*" "$(tail -n 25 "$STEPS" 2>/dev/null || true)")"
  exit 1
}

# ── Приложение ────────────────────────────────────────────────────────────

app_running() {
  timeout 30 adb shell pidof "$PKG" >/dev/null 2>&1 || return 1
  # Процесс может остаться в кэше после закрытия окна — смотрим, жива ли активность.
  timeout 30 adb shell dumpsys activity activities 2>/dev/null | grep -q "$PKG/.MainActivity"
}

installed_code() {
  timeout 30 adb shell dumpsys package "$PKG" 2>/dev/null | grep -m1 -o 'versionCode=[0-9]*' | cut -d= -f2 | tr -d '\r' || true
}

code_of() {
  local major minor patch
  IFS=. read -r major minor patch <<< "$1"
  echo $((major * 10000 + minor * 100 + patch))
}

# Ставит APK, повторяя попытки: сразу после загрузки менеджер пакетов может ещё отваливаться.
install_apk() {
  local file="$1" what="$2" i=0
  while [ "$i" -lt 6 ]; do
    if adb install -r "$file" >/dev/null 2>&1; then return 0; fi
    log "установка $what не удалась (попытка $((i + 1)) из 6), жду и повторяю"
    sleep 10
    i=$((i + 1))
  done
  fail "не установился $what"
}

# Запуск приложения. am start может напечатать ошибку и всё равно вернуть 0,
# поэтому его ответ не выбрасываем, а показываем в шагах.
start_app() {
  local out=""
  out="$(timeout 180 adb shell am start -W -n "$PKG/.MainActivity" "$@" 2>&1 | tr -d '\r' \
    | grep -v -E '^(Starting:|Activity:|LaunchState:|TotalTime:|WaitTime:|Complete|Status: ok|$)' \
    | head -n 6 || true)"
  if [ -n "$out" ]; then log "am start: $out"; fi
}

# Приложение должно появиться в списке процессов. Если нет — пробуем ещё раз
# и, если снова пусто, сразу падаем с отчётом, а не ждём 300 секунд.
wait_app_up() {
  local tries=0 i
  while [ "$tries" -lt 2 ]; do
    i=0
    while [ "$i" -lt 20 ]; do
      if adb shell pidof "$PKG" >/dev/null 2>&1; then return 0; fi
      sleep 1
      i=$((i + 1))
    done
    tries=$((tries + 1))
    if [ "$tries" -lt 2 ]; then
      log "приложение не запустилось — пробую ещё раз"
      start_app "$@"
    fi
  done
  fail "приложение не запустилось: $PKG"
}

adb wait-for-device
adb shell settings put global window_animation_scale 0 >/dev/null 2>&1 || true
adb shell settings put global transition_animation_scale 0 >/dev/null 2>&1 || true
adb shell settings put global animator_duration_scale 0 >/dev/null 2>&1 || true
adb shell svc power stayon true >/dev/null 2>&1 || true
adb shell input keyevent 82 >/dev/null 2>&1 || true
adb shell wm dismiss-keyguard >/dev/null 2>&1 || true
start_app_logcat

# ── Что ставим: прошлый релиз (если есть) или текущую сборку ──────────────
PREV_VER=""
PREV_URL=""
if [ -n "${GH_TOKEN:-}" ]; then
  # В репозитории много чужих релизов, поэтому листаем страницы, а не только первую.
  info="$(for page in 1 2 3; do
    gh api "repos/$REPO/releases?per_page=100&page=$page" 2>/dev/null || true
  done | python3 -c '
import json, sys

cur = sys.argv[1]

def key(v):
    out = []
    for part in v.split("."):
        digits = "".join(ch for ch in part if ch.isdigit())
        out.append(int(digits or 0))
    return tuple(out)

# На входе несколько JSON-массивов подряд (страницы) — склеиваем их.
dec = json.JSONDecoder()
text = sys.stdin.read()
pos = 0
releases = []
while True:
    while pos < len(text) and text[pos].isspace():
        pos += 1
    if pos >= len(text):
        break
    try:
        val, pos = dec.raw_decode(text, pos)
    except ValueError:
        break
    if not isinstance(val, list):
        break
    releases.extend(val)

best = None
for rel in releases:
    if not isinstance(rel, dict) or rel.get("draft") or rel.get("prerelease"):
        continue
    tag = rel.get("tag_name", "")
    if not tag.startswith("apk-v"):
        continue
    ver = tag[len("apk-v"):]
    if ver == cur or key(ver) >= key(cur):
        continue
    for asset in rel.get("assets", []):
        name = asset.get("name", "")
        if name.startswith("antiblock-") and name.endswith(".apk"):
            if best is None or key(ver) > key(best[0]):
                best = (ver, asset.get("browser_download_url", ""))
print(best[0] + " " + best[1] if best else "")
' "$VERSION" || true)"
  if [ -n "$info" ]; then
    PREV_VER="${info%% *}"
    PREV_URL="${info#* }"
  fi
fi

if [ -n "$PREV_URL" ]; then
  log "есть прошлый релиз $PREV_VER — проверяем обновление поверх него"
  curl -fsSL -o "$TMP/prev.apk" "$PREV_URL" || fail "не скачался прошлый релиз"
  install_apk "$TMP/prev.apk" "прошлый релиз"
else
  log "прошлого релиза нет — проверяем текущую сборку $VERSION"
  install_apk "$APK" "APK"
fi
log "установлено: versionCode=$(installed_code)"

# Разрешаем приложению ставить обновления (иначе оно откроет настройки).
adb shell appops set "$PKG" REQUEST_INSTALL_PACKAGES allow >/dev/null 2>&1 || true
log "право ставить обновления: $(adb shell appops get "$PKG" REQUEST_INSTALL_PACKAGES 2>/dev/null | tr -d '\r' || true)"

# ── Запуск ────────────────────────────────────────────────────────────────
# Новая версия пишет «ui ready», прошлая (WebView-оболочка) — «page loaded».
wait_startup() {
  local what="${1:-приложение запустилось}" i=0
  while [ "$i" -lt 300 ]; do
    if grep -q -E "ui ready|page loaded" "$APP_LOG" 2>/dev/null; then return 0; fi
    if [ $((i % 30)) -eq 29 ]; then
      log "жду: $what ($i с)"
      clear_anr
    fi
    sleep 1
    i=$((i + 1))
  done
  fail "не дождались: $what"
}

start_app
wait_app_up
wait_startup "приложение запустилось"
if grep -q "ui ready" "$APP_LOG" 2>/dev/null; then
  log "нативный интерфейс на месте"
else
  log "запущена прошлая версия (WebView-оболочка) — ждём обновление"
fi

# ── Обновление ────────────────────────────────────────────────────────────

# Сколько секунд ждать, пока GitHub снова разрешит запросы к API. Печатает
# число секунд; если лимит исчерпан, а сброс дальше, чем мы готовы ждать —
# возвращает ошибку. Адрес runner'а общий, поэтому лимит может кончиться
# из-за чужих задач, и прошлый релиз (он умеет только API) обновления не найдёт.
rate_limit_wait() {
  local cap=600 body remaining reset now secs
  body="$(curl -fsS --max-time 20 -A "AntiblockSmoke/1.0" https://api.github.com/rate_limit 2>/dev/null || true)"
  if [ -z "$body" ]; then
    echo 60
    return 0
  fi
  read -r remaining reset <<< "$(printf '%s' "$body" | python3 -c '
import json, sys
try:
    d = json.load(sys.stdin)
    r = d.get("rate") or d.get("resources", {}).get("core") or {}
    print(int(r.get("remaining", -1)), int(r.get("reset", 0)))
except Exception:
    print(-1, 0)
' || true)" || true
  if [ -z "${remaining:-}" ] || [ -z "${reset:-}" ] || [ "$remaining" -lt 0 ] || [ "$reset" -le 0 ]; then
    echo 60
    return 0
  fi
  if [ "$remaining" -gt 0 ]; then
    # Лимит не исчерпан: сбой был случайным, хватит короткой паузы.
    echo 60
    return 0
  fi
  now="$(date +%s)"
  secs=$(( reset - now + 15 ))
  [ "$secs" -ge 15 ] || secs=15
  [ "$secs" -le "$cap" ] || return 1
  echo "$secs"
}

# Ждём диалог обновления. Если приложение не смогло проверить обновление
# (GitHub отказал), один раз ждём и запускаем приложение заново: без данных
# приложение проверяет обновление сразу, не через шесть часов. Вторая
# неудача подряд — уже не случайность, дальше ждать нечего.
wait_update_dialog() {
  local i=0 secs reason attempt=0
  while :; do
    i=0
    while [ "$i" -lt 300 ]; do
      if grep -q "update dialog shown" "$APP_LOG" 2>/dev/null; then return 0; fi
      if grep -q "update check failed" "$APP_LOG" 2>/dev/null; then break; fi
      if [ $((i % 30)) -eq 29 ]; then
        log "жду: диалог обновления ($i с)"
        clear_anr
      fi
      sleep 1
      i=$((i + 1))
    done
    if grep -q "update dialog shown" "$APP_LOG" 2>/dev/null; then return 0; fi
    attempt=$((attempt + 1))
    reason="$(app_log | grep -o 'update check failed: .*' | tail -n 1 || true)"
    log "обновление не проверено: ${reason:-причина неизвестна}"
    if [ "$attempt" -gt 1 ]; then
      fail "не дождались: диалог обновления — после повторной проверки: ${reason:-причина неизвестна}"
    fi
    if ! app_log | grep -q "update check failed"; then
      fail "не дождались: диалог обновления"
    fi
    if ! secs="$(rate_limit_wait)"; then
      fail "не дождались: диалог обновления — ${reason:-GitHub не ответил}; лимит API сбросится позже, чем мы готовы ждать"
    fi
    log "жду $secs с и запускаю приложение заново"
    sleep "$secs"
    adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
    adb shell pm clear "$PKG" >/dev/null 2>&1 || true
    adb shell appops set "$PKG" REQUEST_INSTALL_PACKAGES allow >/dev/null 2>&1 || true
    reset_app_logcat
    start_app
    wait_app_up
    wait_startup "приложение запустилось заново"
  done
}

# Ждём, пока окно приложения окажется в фокусе и поверх него не будет
# системного диалога «не отвечает». Пустой ответ dumpsys — не «всё чисто»,
# а «не знаю»: на занятом устройстве он молчит, и нажимать вслепую нельзя.
wait_app_focus() {
  local limit="${1:-90}" i=0 dump focus anr
  while [ "$i" -lt "$limit" ]; do
    dump="$(timeout 30 adb shell dumpsys window windows 2>/dev/null | tr -d '\r' || true)"
    focus="$(printf '%s\n' "$dump" | grep -m1 'mCurrentFocus' || true)"
    anr="$(printf '%s\n' "$dump" | window_frame 'Application Not Responding' || true)"
    if [ -n "$anr" ]; then
      # Диалог «не отвечает» на экране. Если он уже в фокусе — закрывает его
      # clear_anr; если ещё не успел забрать фокус — жмём «Wait» по рамке.
      case "$focus" in
        *"Application Not Responding"*) clear_anr ;;
        *) tap_anr_wait || true ;;
      esac
    elif [ -n "$focus" ]; then
      case "$focus" in
        *"$PKG"*) return 0 ;;
        *) if [ $((i % 10)) -eq 0 ]; then
             log "в фокусе не приложение: $(printf '%s' "$focus" | cut -c1-90)"
           fi ;;
      esac
    elif [ $((i % 10)) -eq 0 ]; then
      log "устройство не ответило на dumpsys window ($i с)"
    fi
    sleep 1
    i=$((i + 1))
  done
  return 1
}

if [ -n "$PREV_VER" ]; then
  wait_update_dialog
  # Нажимаем кнопку диалога обновления. Слепое нажатие опасно: если в этот
  # миг поверх диалога окажется системный диалог «не отвечает» (а dumpsys
  # при занятом оконном менеджере может не ответить и диалог не заметить),
  # нажатие попадёт по «Close app» и убьёт System UI. Поэтому сначала ждём,
  # пока окно приложения действительно в фокусе и чужих диалогов нет, а
  # после нажатия проверяем, началась ли загрузка, и пробуем другие способы.
  started=0
  for attempt in 1 2 3; do
    if ! wait_app_focus 90; then
      focus_now="$(focus_window)"
      if [ -z "$focus_now" ]; then
        fail "устройство не отвечает на dumpsys window — не нажать кнопку диалога обновления"
      fi
      fail "окно приложения не в фокусе: $(printf '%s' "$focus_now" | cut -c1-100)"
    fi
    failed_before="$(grep -c "download failed" "$APP_LOG" 2>/dev/null || true)"
    case "$attempt" in
      1)
        # Новые версии сами пишут координаты своей кнопки — снимок экрана не нужен.
        # В прошлых релизах этого нет: тогда жмём в правый нижний угол окна диалога.
        if wait_log_opt "update dialog button at" 10; then
          sleep 2
          xy="$(grep -o 'update dialog button at [0-9]*,[0-9]*' "$APP_LOG" | tail -n 1 | grep -o '[0-9]*,[0-9]*' || true)"
          if [ -n "$xy" ]; then
            log "нажимаю кнопку диалога (${xy%,*}, ${xy#*,})"
            timeout 30 adb shell input tap "${xy%,*}" "${xy#*,}" || true
          else
            log "не удалось разобрать координаты кнопки диалога — жму по рамке окна"
            tap_dialog_corner || true
          fi
        else
          tap_dialog_corner || true
        fi
        ;;
      2)
        tap_dialog_corner || true
        ;;
      3)
        TAP_TIMEOUT=60 tap_any "Скачать и установить" "Установить" || true
        ;;
    esac
    i=0
    while [ "$i" -lt 25 ]; do
      if grep -q -E "download started|download already in progress" "$APP_LOG" 2>/dev/null; then
        started=1
        break
      fi
      # Новая строка «download failed» — приложение уже попробовало и не смогло.
      failed_now="$(grep -c "download failed" "$APP_LOG" 2>/dev/null || true)"
      if [ "${failed_now:-0}" -gt "${failed_before:-0}" ]; then
        fail "загрузка обновления не началась: $(app_log | grep -o 'download failed.*' | tail -n 1 || true)"
      fi
      if [ $((i % 5)) -eq 4 ]; then
        case "$(focus_window)" in
          *"Application Not Responding"*) clear_anr ;;
        esac
      fi
      sleep 1
      i=$((i + 1))
    done
    if [ "$started" = 1 ]; then break; fi
    log "загрузка не началась после нажатия (попытка $attempt из 3)"
  done
  if [ "$started" != 1 ]; then
    fail "нет кнопки «Скачать и установить»: $(app_log | grep -o -E 'update (check|dialog).*|download .*' | tail -n 1 || true)"
  fi
  wait_log_unless "download complete" "download failed" 300 "загрузка обновления"
  wait_log_unless "install prompt launched" "install failed" 120 "запуск установщика"
  # В установщике снимок экрана берётся надёжно (это обычное приложение,
  # без WebView), поэтому запасного нажатия наугад здесь нет: промах мог бы
  # попасть по «Отмена».
  TAP_TIMEOUT=240 tap_any "Install" "Установить" "Update" "Обновить" "Install anyway" "Установить всё равно" \
      "Continue" "Продолжить" "OK" "ОК" || fail "в установщике нет кнопки установки"

  want="$(code_of "$VERSION")"
  got=""
  i=0
  while [ "$i" -lt 180 ]; do
    got="$(installed_code)"
    if [ "$got" = "$want" ]; then break; fi
    if [ $((i % 10)) -eq 9 ]; then clear_anr; fi
    sleep 1
    i=$((i + 1))
  done
  [ "$got" = "$want" ] || fail "версия не обновилась: в системе $got, ждали $want"
  log "обновление $PREV_VER → $VERSION установлено"

  # Установщик показывает «Приложение установлено»: жмём «Открыть» — так
  # приложение запускает сам установщик, как у человека. Сразу после замены
  # пакета am start может не сработать: система ещё дочищает старую версию.
  reset_app_logcat
  clear_anr
  if ! tap_any "Open" "Открыть"; then
    log "кнопки «Открыть» нет — запускаю через am start"
    start_app
  fi
  wait_app_up
  wait_startup "приложение в новой версии"
else
  wait_log "update check: installed=" 300 "проверка обновлений"
  if app_log | grep -q "update dialog shown"; then
    fail "приложение просит обновление, хотя стоит последняя версия"
  fi
  log "обновлений нет — так и должно быть"
fi

# ── Нативный интерфейс ────────────────────────────────────────────────────
app_log | grep -q "ui ready sections=11" || fail "приложение не собрало разделы (нет «ui ready sections=11»)"
app_log | grep -q "tab shown start" || fail "нет вкладки «Включить» (нет «tab shown start»)"
wait_log "data ready" 180 "списки инстансов и прокси загружены"
log "списки: $(app_log | grep -o 'data ready.*' | tail -n 1 || true)"

# ── Самопроверка логики ───────────────────────────────────────────────────
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 2
reset_app_logcat
start_app --es apkcheck 1
wait_app_up --es apkcheck 1
wait_log "ui ready" 300 "приложение запустилось"
wait_log_unless "selfcheck ok" "selfcheck failed" 300 "самопроверка логики"
log "самопроверка логики пройдена"

# ── Окно журнала ──────────────────────────────────────────────────────────
start_app --es apkcheck log
wait_log "log window shown" 60 "окно журнала открылось"
app_running || fail "приложение упало в окне журнала"
clear_anr
adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1 || true
wait_log "log window closed" 60 "окно журнала закрылось"
app_running || fail "приложение не вернулось из окна журнала"
log "окно журнала открывается и закрывается"

# ── Разделы ───────────────────────────────────────────────────────────────
for section in tunnel link player mirrors subs whitelist diag tools settings about; do
  clear_anr
  start_app --es section "$section"
  wait_log "section shown $section" 60 "раздел $section"
  app_running || fail "приложение упало на разделе $section"
done
log "все разделы открываются"

# ── Встроенный VPN ────────────────────────────────────────────────────────
# Кнопка «Включить обход»: система показывает диалог согласия — подтверждаем
# его и ждём либо рабочий узел, либо «не нашёл». С эмулятора узлы могут быть
# недоступны, поэтому отсутствие рабочего узла ошибкой не считаем: падение
# приложения или молчание кнопки — считаем.
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 2
reset_app_logcat
start_app --es apkcheck tunnel
wait_app_up --es apkcheck tunnel
wait_log "ui ready" 300 "приложение запустилось"
i=0
while [ "$i" -lt 45 ]; do
  if app_log | grep -q -E "tunnel consent requested|tunnel started"; then break; fi
  clear_anr
  sleep 2
  i=$((i + 1))
done
app_log | grep -q -E "tunnel consent requested|tunnel started" \
  || fail "кнопка «Включить обход» ничего не сделала"
if app_log | grep -q "tunnel consent requested"; then
  log "система спросила согласие на VPN — подтверждаю"
  clear_anr
  # На Android 9 у диалога есть галочка «I trust this application»: без неё OK неактивна.
  j=0
  while [ "$j" -lt 15 ]; do
    if screen_texts | grep -q -i -E "trust this application|доверяю этому"; then
      tap_once "I trust this application" "Я доверяю этому приложению" || true
      sleep 1
      break
    fi
    if screen_texts | grep -q -i -E '"(ok|ок|allow|разрешить)"'; then break; fi
    clear_anr
    sleep 2
    j=$((j + 1))
  done
  tap_any "OK" "ОК" "Allow" "Разрешить" || log "диалог согласия не найден"
fi
if wait_log_opt "tunnel started" 60 "запуск туннеля"; then
  i=0
  while [ "$i" -lt 170 ]; do
    if app_log | grep -q -E "tunnel node|tunnel failed"; then break; fi
    if [ $((i % 10)) -eq 9 ]; then log "жду узел ($((i * 2)) с): $(app_log | grep -o 'tunnel probe.*' | tail -n 1 || true)"; fi
    clear_anr
    sleep 2
    i=$((i + 1))
  done
  if app_log | grep -q "tunnel node"; then
    log "встроенный VPN: $(app_log | grep -o 'tunnel node.*' | tail -n 1)"
    sleep 6
    tun="$(timeout 30 adb shell ip addr show tun0 2>/dev/null | tr -d '\r' || true)"
    case "$tun" in
      *"10.111.222.1"*) log "туннель поднят: $(printf '%s' "$tun" | grep -o 'inet [0-9./]*' | head -n 1)" ;;
      *) log "ВНИМАНИЕ: в tun0 нет адреса туннеля: ${tun:-пусто}" ;;
    esac
    if timeout 60 adb shell ping -c 2 -W 5 ya.ru >/dev/null 2>&1; then
      log "DNS и трафик через туннель работают (ping ya.ru)"
    else
      log "ping ya.ru через туннель не прошёл — с эмулятора узел может быть недоступен"
    fi
  else
    log "встроенный VPN: $(app_log | grep -o -E 'tunnel (failed|probe).*' | tail -n 1 || echo 'нет ответа')"
  fi
  # Выключаем туннель, чтобы он не мешал остальным проверкам.
  if ! app_log | grep -q -E "tunnel failed|tunnel stopped"; then
    start_app --es apkcheck tunnel
    wait_log_opt "tunnel stopped" 90 "остановка туннеля" || log "туннель не выключился по кнопке"
  fi
else
  log "туннель не запустился: согласие не подтверждено — идём дальше"
fi
app_running || fail "приложение упало на встроенном VPN"
# На случай, если туннель остался включённым: без него следующие шаги не пройдут.
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 2
log "встроенный VPN проверен"

# ── Белый список и узлы VPN ───────────────────────────────────────────────
start_app --es apkcheck whitelist
wait_log_unless "whitelist done" "whitelist failed" 400 "проверка белого списка и узлов VPN"
log "белый список: $(app_log | grep -o 'whitelist done.*' | tail -n 1 || true)"
app_running || fail "приложение упало на проверке белого списка"

# ── Одна кнопка «Включить всё» ────────────────────────────────────────────
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 2
reset_app_logcat
start_app --es apkcheck onetap
wait_app_up --es apkcheck onetap
wait_log "ui ready" 300 "приложение запустилось"
wait_log_unless "onetap done" "onetap failed" 600 "кнопка «Включить всё»"
log "одна кнопка: $(app_log | grep -o 'onetap done.*' | tail -n 1 || true)"
app_running || fail "приложение упало на кнопке «Включить всё»"
# Кнопка могла открыть страницу VPN-клиента (на эмуляторе клиента нет —
# откроется браузер): возвращаемся в приложение.
clear_anr
start_app --es section vpn
wait_app_up
wait_log "section shown vpn" 60 "возврат в приложение"
app_running || fail "приложение не вернулось после кнопки «Включить всё»"

# ── Открытие ссылки системой ──────────────────────────────────────────────
resolver="$(adb shell cmd package resolve-activity --brief -a android.intent.action.VIEW -d https://example.com 2>/dev/null \
  | tr -d '\r' | grep -v '^$' | tail -n 1 || true)"
log "чем откроется https://example.com: ${resolver:-никто}"
start_app --es apkcheck open --es url https://example.com
if [ -n "$resolver" ] && [ "${resolver#No activity}" = "$resolver" ]; then
  wait_log "apkcheck open ok" 60 "ссылка открылась системой"
else
  wait_log "apkcheck open failed" 60 "отказ открыть ссылку (нет браузера)"
fi
sleep 3
clear_anr
start_app --es section vpn
wait_app_up
wait_log "section shown vpn" 60 "возврат в приложение"
app_running || fail "приложение не вернулось после открытия ссылки"

# ── Встроенный плеер ──────────────────────────────────────────────────────
reset_app_logcat
start_app --es apkcheck player --es id dQw4w9WgXcQ
wait_log "player ready" 120 "плеер открыт"
wait_log "player result" 180 "плеер получил ответ от клиентов"
log "плеер: $(app_log | grep -o 'player result.*' | tail -n 1 || true)"
# Потоков может не быть (клиенты не отвечают с этой сети) — тогда плеер
# показывает запасные способы открыть видео.
wait_log "player fallback" 90 "запасные способы открыть видео"
log "запасные способы: $(app_log | grep -o 'player fallback.*' | tail -n 1 || true)"
app_running || fail "приложение упало в плеере"
clear_anr
adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1 || true
sleep 3
app_running || fail "приложение не вернулось из плеера"
log "плеер закрывается, приложение на месте"

# ── Поворот экрана и «Назад» ──────────────────────────────────────────────
clear_anr
adb shell settings put system accelerometer_rotation 0 >/dev/null 2>&1 || true
adb shell settings put system user_rotation 1 >/dev/null 2>&1 || true
sleep 5
adb shell settings put system user_rotation 0 >/dev/null 2>&1 || true
sleep 5
app_running || fail "приложение упало после поворота экрана"
log "поворот экрана пережили"

i=0
while [ "$i" -lt 6 ]; do
  clear_anr
  adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1 || true
  sleep 3
  if ! app_running; then break; fi
  i=$((i + 1))
done
if app_running; then
  fail "приложение не закрылось по кнопке «Назад»"
fi
log "«Назад» закрывает приложение"

if adb logcat -d -b crash 2>/dev/null | grep -q "$PKG"; then
  fail "в журнале есть падение приложения"
fi
log "падений нет"
stop_app_logcat
annotate notice "Смоук-тест" "$(tail -n 40 "$STEPS" 2>/dev/null || true)"
echo "[test] OK"
