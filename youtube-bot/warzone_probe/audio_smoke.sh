#!/usr/bin/env bash
# Private disposable desktop and null audio sink, no model, credentials, or upload.
set -euo pipefail
export HOME="$RUNNER_TEMP/warzone-audio-home"
mkdir -p "$HOME" "$RUNNER_TEMP/warzone-audio"
export DISPLAY=:91
pulseaudio --start --exit-idle-time=-1 --log-target=stderr
sink=$(pactl load-module module-null-sink sink_name=warzone_test)
pactl set-default-sink warzone_test
Xvfb :91 -screen 0 800x600x24 -nolisten tcp &
xvfb_pid=$!
game_pid=''
cleanup() {
  if [[ -n "$game_pid" ]]; then kill "$game_pid" 2>/dev/null || true; fi
  kill "$xvfb_pid" 2>/dev/null || true
  pactl unload-module "$sink" >/dev/null 2>&1 || true
  pulseaudio --kill >/dev/null 2>&1 || true
}
trap cleanup EXIT
sleep 2
/usr/games/warzone2100.real --fullscreen --resolution=800x600 --sound > "$RUNNER_TEMP/warzone-audio/game.log" 2>&1 &
game_pid=$!
sleep 15
kill -0 "$game_pid"
# Record from null-sink monitor rather than a physical audio device. The game
# can play silently: presence of a stream is not proof of meaningful sound.
ffmpeg -nostdin -v error -f x11grab -framerate 20 -video_size 800x600 -i :91.0 \
       -f pulse -i warzone_test.monitor -t 15 -c:v libx264 -preset ultrafast -c:a aac \
       -y "$RUNNER_TEMP/warzone-audio/private-audio-test.mp4"
ffprobe -v error -show_entries stream=codec_type -of json "$RUNNER_TEMP/warzone-audio/private-audio-test.mp4"
ffmpeg -nostdin -hide_banner -i "$RUNNER_TEMP/warzone-audio/private-audio-test.mp4" \
       -af volumedetect -f null - 2> "$RUNNER_TEMP/warzone-audio/volume.txt"
python - <<'PY'
from pathlib import Path
import os, re
text = (Path(os.environ['RUNNER_TEMP']) / 'warzone-audio' / 'volume.txt').read_text()
match = re.search(r'mean_volume: ([^ ]+) dB', text)
if not match:
    raise SystemExit('Audio level could not be measured')
print(f'::notice::Private Warzone audio test: mean_volume={match.group(1)} dB; stream presence is not proof of useful game sound')
PY
