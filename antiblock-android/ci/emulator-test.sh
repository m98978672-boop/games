#!/usr/bin/env bash
# Смоук-тест APK на эмуляторе Android.
#
#   emulator-test.sh <apk> <версия>
#
# 1. Ставит APK. Если в репозитории уже есть прошлый релиз — ставит его:
#    так проверяется настоящее обновление поверх старой версии.
# 2. Запускает приложение и ждёт, пока страница из APK загрузится.
# 3. Если версия устарела — ждёт диалог обновления, качает APK с GitHub,
#    подтверждает установку и проверяет, что версия сменилась.
# 4. Проверяет, что window.open не сносит страницу.
# 5. Поворачивает экран и жмёт «Назад»: приложение не должно падать.
#
# Эмулятор на runner'е идёт без KVM (программно), поэтому все ожидания
# с запасом, а число попыток большое.
set -euo pipefail

APK="${1:?путь к APK}"
VERSION="${2:?версия}"
PKG="com.antiblock.app"
REPO="m98978672-boop/games"

log() { echo "[test] $*"; }

fail() {
  echo "[test] FAIL: $*"
  echo "----- logcat -----"
  adb logcat -d -t 500 || true
  exit 1
}

app_log() { adb logcat -d -s Antiblock:I AntiblockUpdate:I 2>/dev/null || true; }

wait_log() {
  local pattern="$1" seconds="$2" what="$3" i=0
  while [ "$i" -lt "$seconds" ]; do
    if app_log | grep -q -- "$pattern"; then return 0; fi
    sleep 1
    i=$((i + 1))
  done
  fail "не дождались: $what"
}

# Нажимает на кнопку с таким текстом (диалоги приложения и установщика).
# Регистр не важен: тема может выводить кнопки капсом.
tap_text() {
  local text="$1" i=0 xml coords cx cy
  while [ "$i" -lt 40 ]; do
    adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
    xml="$(adb shell cat /sdcard/ui.xml 2>/dev/null || true)"
    coords="$(printf '%s' "$xml" | python3 -c '
import html, re, sys

xml = sys.stdin.read()
want = sys.argv[1].strip().lower()
for m in re.finditer(r"<node\b[^>]*>", xml):
    tag = m.group(0)
    t = re.search(r"\btext=\"([^\"]*)\"", tag)
    b = re.search(r"\bbounds=\"\[(\d+),(\d+)\]\[(\d+),(\d+)\]\"", tag)
    if not t or not b:
        continue
    if html.unescape(t.group(1)).strip().lower() != want:
        continue
    x1, y1, x2, y2 = (int(v) for v in b.groups())
    print((x1 + x2) // 2, (y1 + y2) // 2)
    break
' "$text" || true)"
    if [ -n "$coords" ]; then
      cx="${coords%% *}"
      cy="${coords##* }"
      log "нажимаю «$text» ($cx, $cy)"
      adb shell input tap "$cx" "$cy"
      return 0
    fi
    sleep 1
    i=$((i + 1))
  done
  return 1
}

app_running() {
  adb shell pidof "$PKG" >/dev/null 2>&1 || return 1
  # Процесс может остаться в кэше после закрытия окна — смотрим, жива ли активность.
  adb shell dumpsys activity activities 2>/dev/null | grep -q "$PKG/.MainActivity"
}

installed_code() {
  adb shell dumpsys package "$PKG" 2>/dev/null | grep -m1 -o 'versionCode=[0-9]*' | cut -d= -f2 | tr -d '\r' || true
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

# Запуск приложения: ошибку am start не считаем фатальной — решает журнал.
start_app() {
  adb shell am start -W -n "$PKG/.MainActivity" "$@" >/dev/null 2>&1 \
    || log "am start ответил ошибкой — смотрим журнал"
}

adb wait-for-device
adb shell settings put global window_animation_scale 0 >/dev/null 2>&1 || true
adb shell settings put global transition_animation_scale 0 >/dev/null 2>&1 || true
adb shell settings put global animator_duration_scale 0 >/dev/null 2>&1 || true
adb shell svc power stayon true >/dev/null 2>&1 || true
adb shell input keyevent 82 >/dev/null 2>&1 || true
adb shell wm dismiss-keyguard >/dev/null 2>&1 || true
adb shell dumpsys webviewupdate 2>/dev/null | grep -m1 -i "current webview package" || true
adb logcat -c || true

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
  curl -fsSL -o /tmp/prev.apk "$PREV_URL" || fail "не скачался прошлый релиз"
  install_apk /tmp/prev.apk "прошлый релиз"
else
  log "прошлого релиза нет — проверяем текущую сборку $VERSION"
  install_apk "$APK" "APK"
fi

# Разрешаем приложению ставить обновления (иначе оно откроет настройки).
adb shell appops set "$PKG" REQUEST_INSTALL_PACKAGES allow >/dev/null 2>&1 || true
log "право ставить обновления: $(adb shell appops get "$PKG" REQUEST_INSTALL_PACKAGES 2>/dev/null | tr -d '\r' || true)"

# ── Запуск и страница ─────────────────────────────────────────────────────
start_app
wait_log "page loaded" 300 "страница загрузилась"
wait_log "page state" 60 "состояние страницы"
app_log | grep -q "appassets.androidplatform.net/assets/antiblock/index.html" || fail "открылась не та страница"
app_log | grep -q "next=1" || fail "на странице нет панели «что нажать дальше»"
log "страница на месте"

# ── Обновление ────────────────────────────────────────────────────────────
if [ -n "$PREV_VER" ]; then
  wait_log "update dialog shown" 300 "диалог обновления"
  tap_text "Скачать и установить" || fail "нет кнопки «Скачать и установить»"
  wait_log "download started" 60 "начало загрузки"
  wait_log "download complete" 300 "загрузка обновления"
  wait_log "install prompt launched" 120 "запуск установщика"
  tap_text "Install" || tap_text "Установить" || tap_text "Update" || tap_text "Обновить" \
    || tap_text "Install anyway" || tap_text "Установить всё равно" \
    || tap_text "Continue" || tap_text "Продолжить" || tap_text "OK" || tap_text "ОК" \
    || fail "в установщике нет кнопки установки"

  want="$(code_of "$VERSION")"
  got=""
  i=0
  while [ "$i" -lt 180 ]; do
    got="$(installed_code)"
    if [ "$got" = "$want" ]; then break; fi
    sleep 1
    i=$((i + 1))
  done
  [ "$got" = "$want" ] || fail "версия не обновилась: в системе $got, ждали $want"
  log "обновление $PREV_VER → $VERSION установлено"

  adb logcat -c || true
  start_app
  wait_log "page loaded" 300 "страница в новой версии"
else
  wait_log "update check: installed=" 300 "проверка обновлений"
  if app_log | grep -q "update dialog shown"; then
    fail "приложение просит обновление, хотя стоит последняя версия"
  fi
  log "обновлений нет — так и должно быть"
fi

# ── Новое окно: window.open('about:blank') не должен сносить страницу ─────
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
adb logcat -c || true
start_app --es apkcheck popup
wait_log 'selfcheck: "popup=object' 300 "window.open вернул окно"
app_log | grep -q 'next=1"' || fail "страница пропала после window.open"
log "window.open возвращает окно, страница на месте"

# ── Поворот экрана и «Назад» ──────────────────────────────────────────────
adb shell settings put system accelerometer_rotation 0 >/dev/null 2>&1 || true
adb shell settings put system user_rotation 1 >/dev/null 2>&1 || true
sleep 5
adb shell settings put system user_rotation 0 >/dev/null 2>&1 || true
sleep 5
app_running || fail "приложение упало после поворота экрана"
log "поворот экрана пережили"

i=0
while [ "$i" -lt 6 ]; do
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
echo "[test] OK"
