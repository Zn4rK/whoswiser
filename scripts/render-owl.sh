#!/bin/sh
# Regenerate offline with Blender's bpy, FFmpeg and cwebp. The clients only play renders.
set -eu
cd "$(dirname "$0")/.."
work=${1:-"$(mktemp -d)"}
mkdir -p "$work"
if [ "${2:-}" != "--pack-only" ]; then
  "${PYTHON:-python3}" scripts/owl.py "$work"
fi

for name in wave spin peek; do
  start=1
  if [ "$name" = spin ]; then start=37; fi
  if [ "$name" = peek ]; then start=73; fi
  ffmpeg -y -v error -start_number "$start" -i "$work/frame%02d.png" \
      -vf 'scale=320:320:flags=lanczos,format=rgba,tile=6x6' -frames:v 1 "$work/$name.png"
  cwebp -quiet -q 87 -m 5 -alpha_q 95 "$work/$name.png" -o "brand/owl_$name.webp"
done
cp "$work/Owl.glb" brand/owl.glb
cp "$work/Owl.blend" brand/owl.blend
cp "$work/still.png" brand/owl.png
cwebp -quiet -q 90 -resize 640 640 brand/owl.png -o brand/owl.webp
echo "Editable scene, animated GLB and source frames are in $work"
