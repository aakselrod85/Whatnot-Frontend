#!/bin/sh
# Renders the three Christmas tier frames (frames.html) to public/images/rips_tiles/christmas/.
# Needs Google Chrome. Renders on the Doric 1254 px canvas with the Doric padding, then bakes onto the
# board's shared 600 px box and rebuilds the gold gleam mask (scripts/rips-tiles/doric/bake-frames.cjs).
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
cd "$HERE/../../.."
node scripts/rips-tiles/doric/bake-frames.cjs public/images/rips_tiles/christmas \
  gold-frame.png=8,8,1246,1238 silver-frame.png=12,16,1242,1220 bronze-frame.png=5,4,1248,1242
ls -la "$OUT"
