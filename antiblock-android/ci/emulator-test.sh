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
# 4. Поворачивает экран и жмёт «Назад»: приложение не должно падать.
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
tap_text() {
  local text="$1" i=0 xml bounds cx cy
  while [ "$i" -lt 25 ]; do
    adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
    xml="$(adb shell cat /sdcard/ui.xml 2>/dev/null || true)"
    bounds="$(printf '%s' "$xml" | grep -o "text=\"$text\"[^>]*bounds=\"[^\"]*\"" | head -n 1 | grep -o 'bounds="[^"]*"' || true)"
    if [ -n "$bounds" ]; then
      cx="$(printf '%s' "$bounds" | sed -E 's/.*\[([0-9]+),([0-9]+)\]\[([0-9]+),([0-9]+)\].*/\1 \3/' | awk '{print int(($1 + $2) / 2)}')"
      cy="$(printf '%s' "$bounds" | sed -E 's/.*\[([0-9]+),([0-9]+)\]\[([0-9]+),([0-9]+)\].*/\2 \4/' | awk '{print int(($1 + $2) / 2)}')"
      log "нажимаю «$text» ($cx, $cy)"
      adb shell input tap "$cx" "$cy"
      return 0
    fi
    sleep 1
    i=$((i + 1))
  done
  return 1
}

installed_code() {
  adb shell dumpsys package "$PKG" 2>/dev/null | grep -m1 -o 'versionCode=[0-9]*' | cut -d= -f2 | tr -d '\r' || true
}

code_of() {
  local major minor patch
  IFS=. read -r major minor patch <<< "$1"
  echo $((major * 10000 + minor * 100 + patch))
}

adb wait-for-device
adb shell input keyevent 82 >/dev/null 2>&1 || true
adb logcat -c || true

# ── Что ставим: прошлый релиз (если есть) или текущую сборку ──────────────
PREV_VER=""
PREV_URL=""
if [ -n "${GH_TOKEN:-}" ]; then
  info="$(gh api "repos/$REPO/releases?per_page=30" 2>/dev/null | python3 -c '
import json, sys

cur = sys.argv[1]

def key(v):
    out = []
    for part in v.split("."):
        digits = "".join(ch for ch in part if ch.isdigit())
        out.append(int(digits or 0))
    return tuple(out)

best = None
try:
    releases = json.load(sys.stdin)
except Exception:
    sys.exit(0)
for rel in releases:
    if rel.get("draft") or rel.get("prerelease"):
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
  adb install -r /tmp/prev.apk >/dev/null || fail "не установился прошлый релиз"
else
  log "прошлого релиза нет — проверяем текущую сборку $VERSION"
  adb install -r "$APK" >/dev/null || fail "не установился APK"
fi

# Разрешаем приложению ставить обновления (иначе оно откроет настройки).
adb shell appops set "$PKG" REQUEST_INSTALL_PACKAGES allow >/dev/null 2>&1 || true

# ── Запуск и страница ─────────────────────────────────────────────────────
adb shell am start -W -n "$PKG/.MainActivity" >/dev/null || fail "приложение не запустилось"
wait_log "page loaded" 60 "страница загрузилась"
wait_log "page state" 15 "состояние страницы"
app_log | grep -q "appassets.androidplatform.net/assets/antiblock/index.html" || fail "открылась не та страница"
app_log | grep -q "next=1" || fail "на странице нет панели «что нажать дальше»"
log "страница на месте"

# ── Обновление ────────────────────────────────────────────────────────────
if [ -n "$PREV_VER" ]; then
  wait_log "update dialog shown" 60 "диалог обновления"
  tap_text "Скачать и установить" || fail "нет кнопки «Скачать и установить»"
  wait_log "download started" 15 "начало загрузки"
  wait_log "download complete" 120 "загрузка обновления"
  wait_log "install prompt launched" 20 "запуск установщика"
  tap_text "Install" || tap_text "Установить" || tap_text "Update" || tap_text "Обновить" \
    || fail "в установщике нет кнопки установки"

  want="$(code_of "$VERSION")"
  got=""
  i=0
  while [ "$i" -lt 90 ]; do
    got="$(installed_code)"
    if [ "$got" = "$want" ]; then break; fi
    sleep 1
    i=$((i + 1))
  done
  [ "$got" = "$want" ] || fail "версия не обновилась: в системе $got, ждали $want"
  log "обновление $PREV_VER → $VERSION установлено"

  adb logcat -c || true
  adb shell am start -W -n "$PKG/.MainActivity" >/dev/null || fail "новая версия не запустилась"
  wait_log "page loaded" 60 "страница в новой версии"
else
  wait_log "update check: installed=" 60 "проверка обновлений"
  if app_log | grep -q "update dialog shown"; then
    fail "приложение просит обновление, хотя стоит последняя версия"
  fi
  log "обновлений нет — так и должно быть"
fi

# ── Новое окно: window.open('about:blank') не должен сносить страницу ─────
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
adb logcat -c || true
adb shell am start -W -n "$PKG/.MainActivity" --es apkcheck popup >/dev/null || fail "не запустилось для проверки окна"
wait_log 'selfcheck: "popup=object' 60 "window.open вернул окно"
app_log | grep -q 'next=1"' || fail "страница пропала после window.open"
log "window.open возвращает окно, страница на месте"

# ── Поворот экрана и «Назад» ──────────────────────────────────────────────
adb shell settings put system accelerometer_rotation 0 >/dev/null 2>&1 || true
adb shell settings put system user_rotation 1 >/dev/null 2>&1 || true
sleep 3
adb shell settings put system user_rotation 0 >/dev/null 2>&1 || true
sleep 2
adb shell pidof "$PKG" >/dev/null 2>&1 || fail "приложение упало после поворота экрана"
log "поворот экрана пережили"

i=0
while [ "$i" -lt 6 ]; do
  adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1 || true
  sleep 2
  if ! adb shell pidof "$PKG" >/dev/null 2>&1; then break; fi
  i=$((i + 1))
done
if adb shell pidof "$PKG" >/dev/null 2>&1; then
  fail "приложение не закрылось по кнопке «Назад»"
fi
log "«Назад» закрывает приложение"

if adb logcat -d -b crash 2>/dev/null | grep -q "$PKG"; then
  fail "в журнале есть падение приложения"
fi
log "падений нет"
echo "[test] OK"
