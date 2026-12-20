#!/bin/sh
# Shared app illustrations. Run from anywhere with librsvg and the WebP tools installed.
set -eu
cd "$(dirname "$0")/../brand"
for icon in duel trophy sofa friends code; do
  rsvg-convert -w 384 "$icon.svg" -o "$icon.png"
  case "$icon" in
    duel|trophy|sofa) cwebp -quiet -lossless "$icon.png" -o "$icon.webp" ;;
  esac
done
