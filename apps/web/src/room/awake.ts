/** Keep a visible TV awake during play. This is separate from the Cast session
 * idle timeout. A TV can decline the request or revoke it at any time. */
export function tvWakeLock() {
  let lock: WakeLockSentinel | undefined;
  let asking = false;
  let active = false;
  let idle = 0;

  function release() {
    const previous = lock;
    lock = undefined;
    if (previous && !previous.released) void previous.release().catch(() => {});
  }

  async function sync() {
    if (!active || document.visibilityState !== "visible") return release();
    if (asking || (lock && !lock.released) || !navigator.wakeLock) return;
    asking = true;
    try {
      lock = await navigator.wakeLock.request("screen");
      if (!active || document.visibilityState !== "visible") release();
    } catch {
      // Some receivers have no wake lock permission. Retry on the next game event.
    } finally {
      asking = false;
    }
  }

  function stop() {
    active = false;
    clearTimeout(idle);
    release();
  }

  document.addEventListener("visibilitychange", sync);
  window.addEventListener("pagehide", release);
  window.addEventListener("pageshow", sync);
  return {
    activity() {
      active = true;
      clearTimeout(idle);
      // Let a forgotten lobby or a long break return to the TV's normal settings.
      idle = window.setTimeout(stop, 5 * 60_000);
      void sync();
    },
    stop,
  };
}
