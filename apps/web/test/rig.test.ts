import { afterEach, expect, it, vi } from "vitest";
import { fitRig, playOwl } from "../src/ui/owl";
import { makeRig, play, readMesh } from "../src/ui/rig";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function fixture(joints: number, clips = 1) {
  // A single triangle followed by 2 bytes of padding and the joint palette.
  const start = 32 + 3 * 48 + 8;
  const samples = 36 * clips;
  const data = new ArrayBuffer(start + samples * joints * 64);
  new Uint32Array(data, 0, 8).set([0x314c574f, 3, 3, 3, 3, joints, samples, 36]);
  new Uint16Array(data, 32 + 3 * 48, 3).set([0, 1, 2]);
  const matrices = new Float32Array(data, start);
  for (let frame = 0; frame < samples; frame++) {
    for (let j = 0; j < joints; j++) matrices[(frame * joints + j) * 16 + 12] = frame * 100 + j;
  }
  return data;
}

it("interpolates each piece's actual joints through the last sample", () => {
  for (const [model, joints] of [
    ["sofa", 2], ["duel", 5], ["trophy", 3], ["friends", 3], ["code", 2], ["topic", 4],
  ] as const) {
    const mesh = readMesh(model, fixture(joints));
    const out = new Float32Array(mesh.stride);
    expect(mesh.stride).toBe(16 * joints);
    expect([...mesh.indices]).toEqual([0, 1, 2]);
    for (const t of [0, .5, 1]) {
      mesh.sample(out, t);
      for (let j = 0; j < joints; j++) expect(out[16 * j + 12]).toBe(3500 * t + j);
    }
  }
});

it("retains the owl's individual gestures and rejects incompatible geometry", () => {
  const mesh = readMesh("owl", fixture(16, 7));
  const out = new Float32Array(mesh.stride);
  mesh.sample(out, 1, "spin");
  expect(out[12]).toBe(7100);
  mesh.sample(out, 0, "worry");
  expect(out[12]).toBe(21600);
  expect(() => readMesh("sofa", fixture(16, 7))).toThrow();
  expect(() => readMesh("duel", fixture(17))).toThrow();
  expect(() => readMesh("trophy", fixture(1).slice(0, -4))).toThrow();
});

it("keeps the poster without requesting geometry when WebGL is unavailable", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const canvas = { getContext: () => null };
  expect(await makeRig("sofa", canvas, () => true)).toBeUndefined();
  expect(fetch).not.toHaveBeenCalled();
});

it("fits the live buffer to physical pixels without resetting an active or sleeping owl", () => {
  const density = new EventTarget();
  const viewport = Object.assign(new EventTarget(), { devicePixelRatio: 2, matchMedia: () => density });
  let width = 481.4;
  vi.stubGlobal("window", viewport);
  vi.stubGlobal("ResizeObserver", undefined);
  vi.stubGlobal("getComputedStyle", () => ({ width: width + "px" }));
  const canvas = { width: 512, height: 512 } as HTMLCanvasElement;
  const draw = vi.fn(), release = vi.fn();
  const owl = fitRig(canvas, { draw, release }, "owl");
  expect([canvas.width, canvas.height]).toEqual([963, 963]);
  owl.draw(.6, "spin");
  viewport.devicePixelRatio = 3;
  density.dispatchEvent(new Event("change"));
  expect(canvas.width).toBe(1024);
  expect(draw).toHaveBeenLastCalledWith(.6, "spin");
  owl.draw(1, "sleep");
  width = 130;
  viewport.dispatchEvent(new Event("resize"));
  expect(canvas.width).toBe(512);
  expect(draw).toHaveBeenLastCalledWith(1, "sleep");
  draw.mockClear();
  viewport.dispatchEvent(new Event("resize"));
  owl.release();
  width = 300;
  density.dispatchEvent(new Event("change"));
  viewport.dispatchEvent(new Event("resize"));
  expect(draw).not.toHaveBeenCalled();
  expect(release).toHaveBeenCalledOnce();
});

function mockFrames() {
  vi.useFakeTimers({ now: 0 });
  vi.stubGlobal("window", { setTimeout });
  vi.stubGlobal("requestAnimationFrame", (frame: FrameRequestCallback) => setTimeout(() => frame(Date.now()), 20));
  vi.stubGlobal("cancelAnimationFrame", clearTimeout);
}

it("ignores taps throughout one spin, then accepts a fresh tap as soon as the owl lands", () => {
  mockFrames();
  const draw = vi.fn();
  const owl = playOwl(draw, true);
  vi.advanceTimersByTime(20);
  expect(draw).toHaveBeenLastCalledWith(0, "wave");
  owl.spin();
  owl.spin();
  vi.advanceTimersByTime(600);
  expect(draw).toHaveBeenLastCalledWith(.5, "spin");
  owl.spin();
  vi.advanceTimersByTime(560);
  owl.spin();
  vi.advanceTimersByTime(20);
  expect(draw).toHaveBeenLastCalledWith(1, "spin");
  expect(draw.mock.calls.filter(([t, pose]) => t === 0 && pose === "spin")).toHaveLength(1);
  owl.spin();
  vi.advanceTimersByTime(20);
  expect(draw).toHaveBeenLastCalledWith(0, "spin");
  owl.spin();
  vi.advanceTimersByTime(1160);
  expect(draw).toHaveBeenLastCalledWith(1, "spin");
  const landed = draw.mock.calls.length;
  vi.advanceTimersByTime(4400);
  expect(draw).toHaveBeenCalledTimes(landed);
  vi.advanceTimersByTime(20);
  expect(draw).toHaveBeenLastCalledWith(0, "peek");
  owl.stop();
  expect(vi.getTimerCount()).toBe(0);
});

it("cancels the turn on hide and starts with a wave when visible again", () => {
  mockFrames();
  const draw = vi.fn();
  const owl = playOwl(draw, true);
  owl.spin();
  vi.advanceTimersByTime(200);
  owl.stop();
  expect(vi.getTimerCount()).toBe(0);
  const restored = playOwl(draw, true);
  vi.advanceTimersByTime(20);
  expect(draw).toHaveBeenLastCalledWith(0, "wave");
  restored.spin();
  vi.advanceTimersByTime(20);
  expect(draw).toHaveBeenLastCalledWith(0, "spin");
  restored.stop();
  expect(vi.getTimerCount()).toBe(0);
});

it("staggered gestures stop drawing between loops and cancel when hidden", () => {
  mockFrames();
  const draw = vi.fn();
  const stop = play(draw, [{ duration: 1500, delay: 350 }], 7000);
  vi.advanceTimersByTime(350);
  expect(draw).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1520);
  expect(draw).toHaveBeenLastCalledWith(1, undefined);
  const first = draw.mock.calls.length;
  vi.advanceTimersByTime(7000);
  expect(draw).toHaveBeenCalledTimes(first);
  vi.advanceTimersByTime(20);
  expect(draw).toHaveBeenLastCalledWith(0, undefined);
  stop();
  vi.advanceTimersByTime(9000);
  expect(draw).toHaveBeenCalledTimes(first + 1);
  expect(vi.getTimerCount()).toBe(0);
});
