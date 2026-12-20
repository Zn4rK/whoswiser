import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// All clients share the same little-endian resource, including two optional
// triangle ranges for the owl's wearables. Check the shipped models.
const taxonomy = JSON.parse(readFileSync(new URL("../questions/taxonomy.json", import.meta.url), "utf8"));
const models = { owl: 16, trophy: 7, duel: 5, sofa: 2, friends: 3, code: 2 };
for (const id of [...taxonomy.categories.map(c => c.id), "mixed", "unknown"]) models[`topics/${id}`] = null;

for (const [model, joints] of Object.entries(models)) {
  const data = readFileSync(new URL(`../brand/${model}.bin`, import.meta.url));
  const [magic, count, body, crown, end, bones, poses, length] = new Uint32Array(data.buffer, data.byteOffset, 8);
  const vertices = new Float32Array(data.buffer, data.byteOffset + 32, count * 12);
  const triangles = new Uint16Array(data.buffer, vertices.byteOffset + vertices.byteLength, end);
  const start = (triangles.byteOffset + triangles.byteLength + 3) & ~3;
  const matrices = new Float32Array(data.buffer, start, poses * bones * 16);

  test(`${model} geometry agrees with the three renderers`, () => {
    assert.ok(bones >= 1 && bones <= 16);
    assert.deepEqual([magic, bones, poses, length], [0x314c574f, joints ?? bones, model === "owl" ? 252 : 36, 36]);
    assert.equal(start + matrices.byteLength, data.byteOffset + data.byteLength);
    assert.ok(count > 0 && count < 65536 && body > 0 && body <= crown && crown <= end);
    for (const limit of [body, crown, end]) assert.equal(limit % 3, 0);
    assert.ok(vertices.every(Number.isFinite) && matrices.every(Number.isFinite));
    assert.ok(triangles.every(i => i < count));
    for (let i = 3; i < vertices.length; i += 12) {
      assert.ok(Number.isInteger(vertices[i]) && vertices[i] >= 0 && vertices[i] < bones);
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
