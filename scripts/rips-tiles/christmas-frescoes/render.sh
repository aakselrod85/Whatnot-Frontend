#!/bin/sh
# Renders the Christmas frescoes to public/images/rips_board/FlippedArtChristmas/XmasFrescoNN.png
# Usage: sh render.sh [n ...]   (default: 1..15)
set -e
DIR="$(cd "$(dirname "$0")" && pwd)"
OUT="$DIR/../../../public/images/rips_board/FlippedArtChristmas"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
mkdir -p "$OUT"
LIST="$*"; [ -z "$LIST" ] && LIST="1 2 3 4 5 6 7 8 9 10 11 12 13 14 15"
for n in $LIST; do
  NN=$(printf "%02d" "$n")
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
    --window-size=1460,365 --screenshot="$OUT/XmasFresco$NN.png" "file://$DIR/fresco.html?n=$n" >/dev/null 2>&1
  echo "XmasFresco$NN.png"
done
