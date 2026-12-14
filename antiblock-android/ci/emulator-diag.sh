#!/usr/bin/env bash
# Собирает сведения об AVD и эмуляторе в файл, который потом попадает
# в аннотации GitHub Actions.
#
#   emulator-diag.sh <файл> [журнал эмулятора]
set -uo pipefail

out="${1:?куда писать}"
emu_log="${2:-/tmp/emulator.log}"
avd_home="${ANDROID_AVD_HOME:-$HOME/.android/avd}"

{
  echo "ANDROID_AVD_HOME=$avd_home"
  echo "XDG_CONFIG_HOME=${XDG_CONFIG_HOME:-не задана}"
  echo "--- emulator -list-avds"
  emulator -list-avds 2>&1 || true
  echo "--- $avd_home"
  ls -la "$avd_home" 2>&1 || true
  echo "--- $avd_home/test.avd"
  ls -la "$avd_home/test.avd" 2>&1 | head -n 20 || true
  echo "--- avdmanager list avd"
  avdmanager list avd 2>&1 | tr '\r' '\n' \
    | grep -v -E '^[[:space:]]*\[=*[[:space:]]*\][[:space:]]*[0-9]+%|^Loading |^Fetch |^Computing ' || true
  if [ -f "$emu_log" ]; then
    echo "--- $emu_log (хвост)"
    tail -n 40 "$emu_log" 2>&1 || true
  fi
  echo "--- adb devices"
  adb devices 2>&1 || true
  echo "--- sys.boot_completed"
  adb shell getprop sys.boot_completed 2>&1 | tr -d '\r' || true
} > "$out" 2>&1
