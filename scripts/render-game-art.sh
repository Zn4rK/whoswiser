#!/bin/sh
# Legacy mode illustrations only. The apps use play-* and the 3D model posters.
set -eu
cd "$(dirname "$0")/../brand"
for icon in duel trophy sofa; do
  rsvg-convert -w 384 "$icon.svg" -o "$icon.png"
  cwebp -quiet -lossless "$icon.png" -o "$icon.webp"
done
