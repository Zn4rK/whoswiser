import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { PNG } from "pngjs";

// All clients share the same little-endian resource, including two optional
// triangle ranges for the owl's wearables. Check the shipped models.
const taxonomy = JSON.parse(readFileSync(new URL("../questions/taxonomy.json", import.meta.url), "utf8"));
const models = { owl: 16, trophy: 7, duel: 5, sofa: 2, friends: 3, code: 2 };
const gestures = ["wave", "spin", "peek", "sleep", "cheer", "shy", "worry"];
for (const id of [...taxonomy.categories.map(c => c.id), "mixed", "unknown"]) models[`topics/${id}`] = null;

test("the native catalog contains just the current full-color category poses", () => {
  const dir = new URL("../brand/Categories.xcassets/", import.meta.url);
  const ids = [...taxonomy.categories.map(c => c.id), "mixed", "unknown"].sort();
  assert.deepEqual(readdirSync(dir).filter(name => name.endsWith(".imageset")).sort(),
    ids.map(id => id + ".imageset"));
  for (const id of ids) {
    const set = new URL(id + ".imageset/", dir);
    const filename = id + ".png";
    assert.deepEqual(readdirSync(set).filter(file => !file.startsWith(".")).sort(), ["Contents.json", filename], id);
    const { images } = JSON.parse(readFileSync(new URL("Contents.json", set), "utf8"));
    assert.deepEqual(images, [{ filename, idiom: "universal" }], id);
    const { width, height, data } = PNG.sync.read(readFileSync(new URL(filename, set)));
    assert.deepEqual([width, height], [192, 192], id);
    const alpha = data.filter((_, i) => i % 4 === 3);
    assert.ok(alpha.includes(0) && alpha.includes(255) && alpha.some(a => a > 0 && a < 255), id);
  }
});

for (const [model, joints] of Object.entries(models)) {
  const data = readFileSync(new URL(`../brand/${model}.bin`, import.meta.url));
  const [magic, count, body, crown, end, bones, poses, length] = new Uint32Array(data.buffer, data.byteOffset, 8);
  const vertices = new Float32Array(data.buffer, data.byteOffset + 32, count * 12);
  const triangles = new Uint16Array(data.buffer, vertices.byteOffset + vertices.byteLength, end);
  const start = (triangles.byteOffset + triangles.byteLength + 3) & ~3;
  const matrices = new Float32Array(data.buffer, start, poses * bones * 16);

  test(`${model} geometry agrees with the three renderers`, () => {
    assert.ok(bones >= 1 && bones <= 16);
    assert.deepEqual([magic, bones, poses, length], [0x314c574f, joints ?? bones, model === "owl" ? gestures.length * 36 : 36, 36]);
    assert.equal(start + matrices.byteLength, data.byteOffset + data.byteLength);
    assert.ok(count > 0 && count < 65536 && body > 0 && body <= crown && crown <= end);
    for (const limit of [body, crown, end]) assert.equal(limit % 3, 0);
    assert.ok(vertices.every(Number.isFinite) && matrices.every(Number.isFinite));
    assert.ok(triangles.every(i => i < count));
    for (let i = 0; i < vertices.length; i += 12) {
      const joint = vertices[i + 3];
      assert.ok(Number.isInteger(joint) && joint >= 0 && joint < bones);
      const normal = Math.hypot(vertices[i + 4], vertices[i + 5], vertices[i + 6]);
      assert.ok(Math.abs(normal - 1) < 1e-4, `Invalid normal at vertex ${i / 12}`);
    }
    // Rigid triangles must not stretch between joints or cross the material
    // branch in the fragment shaders as gloss is interpolated.
    for (let i = 0; i < triangles.length; i += 3) {
      const a = triangles[i] * 12;
      for (let j = 1; j <= 2; j++) {
        const b = triangles[i + j] * 12;
        assert.equal(vertices[a + 3], vertices[b + 3]);
        assert.equal(vertices[a + 7] < 0, vertices[b + 7] < 0);
      }
    }
    if (model === "owl") {
      assert.ok(body < crown && crown < end);
      assert.ok(triangles.subarray(body).every(i => vertices[i * 12 + 3] === 1), "Wearables follow the head");
    } else {
      assert.equal(body, end);
      assert.deepEqual(matrices.slice(0, bones * 16), matrices.slice(-bones * 16), "Loop returns to rest");
      for (let bone = 0; bone < bones; bone++) {
        const first = matrices.subarray(bone * 16, bone * 16 + 16);
        const moving = Array.from({ length }, (_, i) => (i * bones + bone) * 16)
          .some(offset => first.some((value, j) => Math.abs(matrices[offset+j] - value) > 0.01));
        assert.ok(moving, `Joint ${bone} moves`);
      }
    }
  });

  if (model === "owl") {
    const stride = bones * 16;
    test("the spin winds up, makes one airborne turn and rebounds after landing", () => {
      const start = gestures.indexOf("spin") * length * stride;
      const height = [], angle = [0];
      for (let frame = 0; frame < length; frame++) {
        const i = start + frame * stride;
        height.push(matrices[i + 14] - matrices[start + 14]);
        if (!frame) continue;
        // Measure the signed turn from consecutive body X axes. The first
        // and last transforms alone cannot distinguish a turn from standing still.
        const x = matrices[i - stride], y = matrices[i - stride + 1];
        const dx = matrices[i], dy = matrices[i + 1];
        const step = Math.atan2(x * dy - y * dx, x * dx + y * dy);
        assert.ok(Math.abs(step) < Math.PI / 4, "Too much rotation between samples");
        angle.push(angle[frame - 1] + step);
      }
      const peak = height.indexOf(Math.max(...height));
      const low = Math.min(...height.slice(peak));
      assert.ok(Math.min(...angle.slice(0, peak)) < -.25);
      assert.ok(Math.min(...height.slice(0, peak)) < -.1 && height[peak] > .35);
      assert.ok(Math.abs(angle[peak] - Math.PI) < .7 && Math.abs(angle.at(-1) - 2 * Math.PI) < .01);
      assert.ok(low < -.1 && Math.max(...height.slice(height.indexOf(low, peak))) > .05);
    });

    test("owl gestures start at rest and return there unless sleeping", () => {
      const rest = matrices.subarray(0, stride);
      gestures.forEach((name, clip) => {
        const first = clip * length;
        for (const frame of [first, first + length - 1]) {
          if (name === "sleep" && frame !== first) continue;
          // Hidden lids can face up or down at 0.001 scale. Allow that
          // difference and float roundoff from a complete turn.
          for (let i = 0; i < stride; i++) {
            assert.ok(Math.abs(matrices[frame * stride + i] - rest[i]) < 0.003,
              `${name} frame ${frame + 1}, joint ${Math.floor(i / 16)} jumps at rest`);
          }
        }
      });
    });

    test("owl blinks hand off from each eye to its lid without a gap", () => {
      // Interpolate matrix columns exactly as the clients do. Their lengths
      // give eye height (local Z) and lid width (local X) even during a spin.
      function scale(frame, joint, axis, t) {
        const offset = frame * stride + joint * 16 + axis * 4;
        const next = frame % length === length - 1 ? offset : offset + stride;
        const component = i => matrices[offset + i] * (1 - t) + matrices[next + i] * t;
        return Math.hypot(component(0), component(1), component(2));
      }
      for (let side = 0; side < 2; side++) {
        const eye = 8 + side, lid = 10 + side;
        assert.ok(scale(0, eye, 2, 0) > 0.9 && scale(0, lid, 0, 0) < 0.01, "Awake at rest");
        const asleep = (gestures.indexOf("sleep") + 1) * length - 1;
        assert.ok(scale(asleep, eye, 2, 0) < 0.01 && scale(asleep, lid, 0, 0) > 0.9, "Lids closed in sleep");
        for (let frame = 0; frame < poses; frame++) {
          for (const t of [0, 0.25, 0.5, 0.75]) {
            assert.ok(Math.max(scale(frame, eye, 2, t), scale(frame, lid, 0, t)) > 0.05,
              `Eye ${side + 1} disappears at frame ${frame + 1 + t}`);
          }
        }
      }
    });
  }

  test(`${model} gestures move and fit the camera, including all accessories`, () => {
    let extent = 0;
    for (let frame = 0; frame < poses; frame++) {
      const base = frame * bones * 16;
      if (frame % length === 0) {
        const first = matrices.subarray(base, base + bones * 16);
        const middle = base + (length / 2) * bones * 16;
        assert.ok(first.some((value, i) => Math.abs(value - matrices[middle + i]) > 0.01));
      }
      for (let v = 0; v < vertices.length; v += 12) {
        const x = vertices[v], y = vertices[v + 1], z = vertices[v + 2];
        const i = base + 16 * vertices[v + 3];
        const row = j => matrices[i+j]*x + matrices[i+j+4]*y + matrices[i+j+8]*z + matrices[i+j+12];
        // Orthographic projection shared by owl.vert and Owl.metal.
        extent = Math.max(extent, Math.abs(row(0) / 2.325), Math.abs((row(2) + .0225*row(1)) / 2.325),
          Math.abs(.22*row(1)));
      }
    }
    assert.ok(extent <= 1, `${model} is clipped at ${extent} in normalized device coordinates`);
  });
}
