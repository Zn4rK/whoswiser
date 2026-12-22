// Regenerate the TV backdrop with node scripts/make-tv-background.mjs and FFmpeg with libx264.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";

const width = 480, height = 270, fps = 16, frames = 16 * fps;
const output = fileURLToPath(new URL("../apps/web/src/room/aurora.mp4", import.meta.url));
const encoder = spawn("ffmpeg", [
  "-loglevel", "error", "-y", "-f", "rawvideo", "-pixel_format", "rgb24",
  "-video_size", width + "x" + height, "-framerate", String(fps), "-i", "pipe:0",
  "-an", "-c:v", "libx264", "-preset", "slow", "-crf", "22", "-profile:v", "main",
  "-vf", "scale=out_color_matrix=bt709", "-colorspace", "bt709", "-pix_fmt", "yuv420p",
  "-g", String(fps * 5), "-threads", "2", "-movflags", "+faststart", output,
], { stdio: ["pipe", "ignore", "inherit"] });
const done = once(encoder, "close");

// Match the apps' vertical game gradient and the lights in MirroredBackdrop / mirrorLight.
const radius = height * .72;
function weight(d) {
  if (d < .35) return 1 - .27 * d / .35;
  if (d < .70) return .73 - .51 * (d - .35) / .35;
  return .22 * (1 - d) / .30;
}

function paint(t) {
  const image = Buffer.allocUnsafe(width * height * 3);
  const x = Math.cos(t), y = Math.sin(t);
  const lights = [
    [0xffca84, .62, .04 + .06 * x, .40 + .38 * y],
    [0xd8b5f0, .55, .96 - .06 * y, .58 + .38 * x],
    [0xfffdf6, .84, .50 - .48 * x, .01],
    [0xfff7da, .76, .50 + .48 * y, .99],
  ].map(([rgb, alpha, cx, cy]) => ({
    r: rgb >> 16, g: (rgb >> 8) & 255, b: rgb & 255, alpha, x: cx * width, y: cy * height,
  }));
  for (let j = 0, k = 0; j < height; j++) {
    // #ffe9d9 → #fffaf5 → #f5e9f1, including when motion is disabled in CSS.
    const v = 2 * j / (height - 1) - 1;
    const red = 255 - 10 * Math.max(0, v);
    const green = 250 - 17 * Math.abs(v);
    const blue = 245 + (v < 0 ? 28 : -4) * v;
    for (const light of lights) light.dy = (j - light.y) ** 2;
    for (let i = 0; i < width; i++, k += 3) {
      let r = red, g = green, b = blue;
      for (const light of lights) {
        const d2 = (i - light.x) ** 2 + light.dy;
        if (d2 >= radius * radius) continue;
        const f = light.alpha * weight(Math.sqrt(d2) / radius);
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
