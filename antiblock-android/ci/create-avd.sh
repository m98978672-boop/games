#!/usr/bin/env bash
# Создаёт виртуальное устройство так, чтобы avdmanager и эмулятор смотрели
# в один и тот же каталог.
#
#   create-avd.sh <имя> <образ> [устройство]
#
# Новые cmdline-tools при заданном XDG_CONFIG_HOME (так настроены runner'ы
# GitHub) кладут AVD в $XDG_CONFIG_HOME/.android/avd, а эмулятор туда не
# заглядывает и падает с «Unknown AVD name». Поэтому каталог создаётся
# заранее, XDG_CONFIG_HOME на время создания убирается, а результат
# проверяется по файлу <имя>.ini.
set -euo pipefail

name="${1:?имя AVD}"
image="${2:?образ, например system-images;android-28;default;x86_64}"
device="${3:-pixel_5}"

avd_home="${ANDROID_AVD_HOME:-$HOME/.android/avd}"
mkdir -p "$avd_home"
export ANDROID_AVD_HOME="$avd_home"

# Ответ «no» держим в файле: с каналом при pipefail сломанная труба дала бы
# ошибку, даже когда avdmanager отработал нормально.
answer="$(mktemp)"
echo no > "$answer"
env -u XDG_CONFIG_HOME avdmanager create avd -n "$name" -k "$image" \
  --device "$device" --force < "$answer"
rm -f "$answer"

if [ ! -f "$avd_home/$name.ini" ]; then
  # avdmanager мог выбрать другой каталог — берём путь из его же списка.
  real="$(avdmanager list avd \
    | sed -n "s|^[[:space:]]*Path: \(.*\)/$name\.avd[[:space:]]*\$|\1|p" | head -n 1 || true)"
  if [ -n "$real" ] && [ -f "$real/$name.ini" ]; then
    avd_home="$real"
    export ANDROID_AVD_HOME="$avd_home"
    echo "avdmanager создал AVD в $avd_home"
  fi
fi

if [ ! -f "$avd_home/$name.ini" ]; then
  echo "::error::avdmanager не создал $name.ini в $avd_home"
  avdmanager list avd || true
  find "$HOME" -name "$name.ini" 2>/dev/null || true
  exit 1
fi

if [ -n "${GITHUB_ENV:-}" ]; then
  echo "ANDROID_AVD_HOME=$avd_home" >> "$GITHUB_ENV"
fi

echo "AVD $name: $avd_home"
ls -la "$avd_home"
echo "--- emulator -list-avds"
emulator -list-avds
