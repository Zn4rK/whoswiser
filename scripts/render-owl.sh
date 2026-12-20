#!/bin/sh
# Export a single animated mesh. Only the fallback poster needs a still render.
set -eu
cd "$(dirname "$0")/.."
work=${1:-"$(mktemp -d)"}
mkdir -p "$work"
"${PYTHON:-python3}" scripts/owl.py "$work" --rig
cp "$work/owl.bin" brand/owl.bin
if [ "${2:-}" != "--rig-only" ]; then
  "${PYTHON:-python3}" scripts/owl.py "$work"
  cp "$work/Owl.glb" brand/owl.glb
  cp "$work/Owl.blend" brand/owl.blend
  cp "$work/still.png" brand/owl.png
  cwebp -quiet -q 90 -resize 640 640 brand/owl.png -o brand/owl.webp
fi
