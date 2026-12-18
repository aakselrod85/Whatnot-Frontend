#!/usr/bin/env bash
# Rebuilds the background layers and renders the poster PNG at 2x (1560x2340).
# Run from anywhere; needs node_modules (sharp) installed in the repo and Google Chrome.
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$DIR/../.." && pwd)"
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
cd "$ROOT"
node "$DIR/build-scenery.cjs" "$TMP" 2
cp "$DIR/poster.html" "$TMP/poster.html"
"$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=2 \
  --window-size=780,1170 --virtual-time-budget=5000 \
  --screenshot="$DIR/rips-christmas-poster.png" "file://$TMP/poster.html" >/dev/null 2>&1
echo "wrote $DIR/rips-christmas-poster.png"
