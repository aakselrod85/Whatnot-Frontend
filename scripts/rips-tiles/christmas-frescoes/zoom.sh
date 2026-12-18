#!/bin/sh
# debug: sh zoom.sh N x,y,w,h out.png  (renders a region of fresco N at 2x-ish)
DIR="$(cd "$(dirname "$0")" && pwd)"
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 --window-size=900,600 --screenshot="$3" "file://$DIR/fresco.html?n=$1&vb=$2" >/dev/null 2>&1
