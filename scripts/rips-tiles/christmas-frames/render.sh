#!/bin/sh
# Renders the three Christmas tier frames (frames.html) to public/images/rips_tiles/christmas/.
# Needs Google Chrome. Output keeps the Doric 1254 px canvas, so DORIC_BOUNDS still applies.
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
OUT="$HERE/../../../public/images/rips_tiles/christmas"
CH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
mkdir -p "$OUT"
for t in 1 2 3; do
  case $t in 1) n=gold;; 2) n=silver;; 3) n=bronze;; esac
  "$CH" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
    --allow-file-access-from-files --default-background-color=00000000 --virtual-time-budget=3000 \
    --window-size=1254,1254 --screenshot="$OUT/$n-frame.png" "file://$HERE/frames.html?tier=$t" 2>/dev/null
done
ls -la "$OUT"
