import { afterEach, expect, it, vi } from "vitest";
import { tvWakeLock } from "../src/room/awake";

const backdrop = vi.hoisted(() => ({ show: vi.fn(), dispose: vi.fn() }));
vi.mock("../src/room/backdrop", () => ({ tvBackdrop: () => backdrop }));

function sentinel() {
  const lock = Object.assign(new EventTarget(), {
    released: false,
    release: vi.fn(async () => {
      lock.released = true;
      lock.dispatchEvent(new Event("release"));
    }),
  });
  return lock;
}

function tv(request?: () => Promise<ReturnType<typeof sentinel>>) {
  vi.useFakeTimers();
  vi.stubGlobal("window", Object.assign(new EventTarget(), { setTimeout, clearTimeout }));
  vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "visible" }));
  vi.stubGlobal("navigator", request ? { wakeLock: { request } } : {});
  return tvWakeLock({} as HTMLElement);
}

afterEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("recovers a revoked screen lock without waiting for another question", async () => {
  const first = sentinel(), second = sentinel();
  const request = vi.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(second);
  const screen = tv(request);
  screen.activity();
  screen.activity();
  await vi.advanceTimersByTimeAsync(0);
  expect(request).toHaveBeenCalledTimes(1);
  await first.release();
  await vi.advanceTimersByTimeAsync(1000);
  expect(request).toHaveBeenCalledTimes(2);
  screen.stop();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(second.release).toHaveBeenCalledOnce();
  expect(request).toHaveBeenCalledTimes(2);
});

it("releases a late grant after the receiver closes without restarting the screen", async () => {
  const lock = sentinel();
  const request = vi.fn().mockResolvedValue(lock);
  const screen = tv(request);
  screen.activity();
  screen.dispose();
  await vi.advanceTimersByTimeAsync(0);
  window.dispatchEvent(new Event("pageshow"));
  expect(lock.release).toHaveBeenCalledOnce();
  expect(request).toHaveBeenCalledOnce();
  expect(backdrop.dispose).toHaveBeenCalledOnce();
});

it("limits retries after denial, pauses in standby and allows another attempt when shown", async () => {
  const request = vi.fn().mockRejectedValue(new Error("NotAllowedError"));
  const screen = tv(request);
  screen.activity();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(request).toHaveBeenCalledTimes(5);
  screen.castVisibility(false);
  screen.activity();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(request).toHaveBeenCalledTimes(5);
  expect(backdrop.show).toHaveBeenLastCalledWith(false);
  screen.castVisibility(true);
  expect(request).toHaveBeenCalledTimes(6);
  screen.stop();
});

it("runs without a wake lock API, and releases the display after five quiet minutes", async () => {
  const screen = tv();
  screen.activity();
  await vi.advanceTimersByTimeAsync(250_000);
  screen.activity();
  await vi.advanceTimersByTimeAsync(299_999);
  expect(backdrop.show).toHaveBeenLastCalledWith(true);
  await vi.advanceTimersByTimeAsync(1);
  expect(backdrop.show).toHaveBeenLastCalledWith(false);
  screen.dispose();
});
