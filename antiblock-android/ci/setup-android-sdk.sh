#!/usr/bin/env bash
# Готовит Android SDK на runner'е: находит уже установленный или скачивает
# command line tools, принимает лицензии и ставит переданные компоненты.
#
#   setup-android-sdk.sh "platforms;android-34" "build-tools;34.0.0" ...
set -euo pipefail

tmp="${RUNNER_TEMP:-/tmp}"

sdk_dir="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Android/Sdk}}"
if [ -x "$sdk_dir/cmdline-tools/latest/bin/sdkmanager" ]; then
  echo "Android SDK уже установлен: $sdk_dir"
elif command -v sdkmanager >/dev/null 2>&1; then
  sdk_dir="$(cd "$(dirname "$(command -v sdkmanager)")/../../../.." && pwd)"
  echo "sdkmanager найден в PATH, SDK: $sdk_dir"
else
  echo "Android SDK не найден — скачиваю command line tools"
  sdk_dir="$HOME/Android/Sdk"
  mkdir -p "$sdk_dir/cmdline-tools"
  curl -fsSL -o "$tmp/cmdline-tools.zip" \
    https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip
  unzip -q -o "$tmp/cmdline-tools.zip" -d "$tmp/cmdline-tools"
  rm -rf "$sdk_dir/cmdline-tools/latest"
  mv "$tmp/cmdline-tools/cmdline-tools" "$sdk_dir/cmdline-tools/latest"
fi

export ANDROID_HOME="$sdk_dir"
export ANDROID_SDK_ROOT="$sdk_dir"
export PATH="$sdk_dir/cmdline-tools/latest/bin:$sdk_dir/platform-tools:$sdk_dir/emulator:$PATH"

if [ -n "${GITHUB_ENV:-}" ]; then
  echo "ANDROID_HOME=$sdk_dir" >> "$GITHUB_ENV"
  echo "ANDROID_SDK_ROOT=$sdk_dir" >> "$GITHUB_ENV"
  echo "$sdk_dir/cmdline-tools/latest/bin" >> "$GITHUB_PATH"
  echo "$sdk_dir/platform-tools" >> "$GITHUB_PATH"
  echo "$sdk_dir/emulator" >> "$GITHUB_PATH"
fi

# Хвост журнала sdkmanager без полос прогресса: иначе одна строка с \r
# занимает весь лог и вытесняет из аннотаций всё остальное.
sdk_tail() {
  tr '\r' '\n' < "$1" \
    | grep -v -E '^[[:space:]]*\[=*[[:space:]]*\][[:space:]]*[0-9]+%' \
    | tail -n "${2:-6}" || true
}

sdkmanager --version
yes | sdkmanager --licenses >/dev/null 2>&1 || true

if [ "$#" -gt 0 ]; then
  if ! sdkmanager "$@" > "$tmp/sdkmanager.log" 2>&1; then
    echo "sdkmanager не смог поставить: $*"
    sdk_tail "$tmp/sdkmanager.log" 60
    exit 1
  fi
  sdk_tail "$tmp/sdkmanager.log" 6
fi
