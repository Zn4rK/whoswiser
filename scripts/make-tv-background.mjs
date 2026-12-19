// Regenerate the TV backdrop with node scripts/make-tv-background.mjs and FFmpeg with libx264.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";

const width = 480, height = 270, fps = 12, frames = 16 * fps;
const output = fileURLToPath(new URL("../apps/web/src/room/aurora.mp4", import.meta.url));
const encoder = spawn("ffmpeg", [
  "-loglevel", "error", "-y", "-f", "rawvideo", "-pixel_format", "rgb24",
  "-video_size", width + "x" + height, "-framerate", String(fps), "-i", "pipe:0",
  "-an", "-c:v", "libx264", "-preset", "slow", "-crf", "23", "-profile:v", "high",
  "-vf", "scale=out_color_matrix=bt709", "-colorspace", "bt709", "-pix_fmt", "yuv420p",
  "-g", String(frames), "-threads", "2", "-movflags", "+faststart", output,
], { stdio: ["pipe", "ignore", "inherit"] });
const done = once(encoder, "close");

// Each light makes one orbit. Every wave completes a whole number of cycles
// so the frame after the last sample is exactly the first, with no held frame.
function paint(t) {
  const image = Buffer.allocUnsafe(width * height * 3);
  const glowX = .4 + .32 * Math.sin(t);
  const glowY = .33 - .23 * Math.cos(t);
  const hue = Math.cos(t - .8);
  for (let i = 0; i < width; i++) {
    const x = i / width;
    const dx = (x - glowX) ** 2 * 4;
    const crest = .34 + .5 * x + .24 * Math.sin(4.4 * x - t) + .13 * Math.cos(t + .6);
    const ripple = .65 - .53 * x + .27 * Math.cos(4 * x + t + .8);
    for (let j = 0, k = i * 3; j < height; j++, k += width * 3) {
      const y = j / height;
      const halo = Math.exp(-dx - 2.4 * (y - glowY) ** 2);
      const wave = y - crest;
      const ribbon = Math.exp(-wave * wave * (wave > 0 ? 1250 : 20));
      const light = Math.exp(-125 * (y - ripple) ** 2);
      const base = (1 - x) * .55 + (1 - y) * .45;
      image[k]     = Math.round(47 + 28 * base + (30 + 8 * hue) * halo + 15 * ribbon + 5 * light);
      image[k + 1] = Math.round(18 + 24 * base + (26 - 5 * hue) * halo +  9 * ribbon + 9 * light);
      image[k + 2] = Math.min(255, Math.round(132 + 57 * base + 54 * halo + 15 * ribbon + 13 * light));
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
