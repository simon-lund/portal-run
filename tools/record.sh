#!/usr/bin/env bash
# Plays the demo with ?autoplay=1 in Chrome on a virtual X display (nothing shows on your
# screen) and records it with ffmpeg. Also used as the end-to-end check: the page logs
# "AUTOPLAY: done {...ok...}" to Chrome's stderr log.
# Usage: tools/record.sh <out_dir> [seconds] [url]
set -euo pipefail
OUT=${1:?out dir}; SECS=${2:-90}; URL=${3:-http://127.0.0.1:8000/?autoplay=1}
mkdir -p "$OUT"
DISP=:77
Xvfb $DISP -screen 0 1280x720x24 >/dev/null 2>&1 & XPID=$!
trap 'kill $CPID $XPID 2>/dev/null || true' EXIT
sleep 1
env -u WAYLAND_DISPLAY -u XDG_SESSION_TYPE DISPLAY=$DISP google-chrome --ozone-platform=x11 --disable-sync --disable-background-networking --disable-component-update --hide-scrollbars --disable-features=Translate --lang=en-US --user-data-dir="$OUT/chrome-profile" --no-first-run --no-default-browser-check \
  --disable-infobars --kiosk --window-position=0,0 --window-size=1280,720 \
  --use-angle=swiftshader --enable-unsafe-swiftshader --autoplay-policy=no-user-gesture-required \
  --enable-logging=stderr --v=0 "$URL" > "$OUT/chrome.log" 2>&1 & CPID=$!
sleep 1
ffmpeg -loglevel error -y -f x11grab -video_size 1280x720 -framerate 30 -draw_mouse 0 -i $DISP -t "$SECS" \
  -c:v libx264 -preset veryfast -pix_fmt yuv420p -crf 23 "$OUT/raw.mp4"
grep -o 'AUTOPLAY:[^"]*' "$OUT/chrome.log" || true
