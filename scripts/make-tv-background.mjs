// Regenerate the TV backdrop with node scripts/make-tv-background.mjs and FFmpeg with libx264.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";

const width = 480, height = 270, fps = 16, frames = 20 * fps;
const output = fileURLToPath(new URL("../apps/web/src/room/aurora.mp4", import.meta.url));
const encoder = spawn("ffmpeg", [
  "-loglevel", "error", "-y", "-f", "rawvideo", "-pixel_format", "rgb24",
  "-video_size", width + "x" + height, "-framerate", String(fps), "-i", "pipe:0",
  "-an", "-c:v", "libx264", "-preset", "slow", "-crf", "22", "-profile:v", "main",
  "-vf", "scale=out_color_matrix=bt709", "-colorspace", "bt709", "-pix_fmt", "yuv420p",
  "-g", String(fps * 5), "-threads", "2", "-movflags", "+faststart", output,
], { stdio: ["pipe", "ignore", "inherit"] });
const done = once(encoder, "close");

// A slow orbit of broad pastel pools leaves the centre close to the warm
// paper colour. All coordinates are periodic so the loop has no jump cut.
function paint(t) {
  const image = Buffer.allocUnsafe(width * height * 3);
  const lights = [
    [213, 201, 255], // lilac
    [255, 224, 159], // butter
    [164, 238, 224], // mint
    [255, 200, 190], // peach
  ].map(([r, g, b], i) => {
    const angle = t + i * Math.PI / 2;
    return {
      r, g, b,
      x: .5 + .54 * Math.cos(angle),
      y: .5 + .56 * Math.sin(angle),
      spread: 5.2 + 1.2 * Math.cos(2 * angle + t),
    };
  });
  for (let j = 0, k = 0; j < height; j++) {
    for (const light of lights) light.dy = (j / height - light.y) ** 2 * light.spread;
    for (let i = 0; i < width; i++, k += 3) {
      let r = 255, g = 249, b = 239;
      for (const light of lights) {
        const d = (i / width - light.x) ** 2 * 1.35 * light.spread + light.dy;
        const f = .92 * Math.exp(-d);
        r += (light.r - r) * f;
        g += (light.g - g) * f;
        b += (light.b - b) * f;
      }
      image[k] = Math.round(r);
      image[k + 1] = Math.round(g);
      image[k + 2] = Math.round(b);
    }
  }
  return image;
}

for (let frame = 0; frame < frames; frame++) {
  if (!encoder.stdin.write(paint(frame * 2 * Math.PI / frames))) await once(encoder.stdin, "drain");
}
encoder.stdin.end();
const [exitCode] = await done;
if (exitCode !== 0) throw new Error("FFmpeg failed with exit code " + exitCode);
