import { tvBackdrop } from "./backdrop";

interface SamsungAppCommon {
  AppCommonScreenSaverState: { SCREEN_SAVER_ON: number; SCREEN_SAVER_OFF: number };
  setScreenSaver(state: number): void;
}

// Only some TV runtimes expose Samsung's per-app control. Cast usually does not.
function samsungScreenSaver(enabled: boolean) {
  try {
    const api = (window as Window & { webapis?: { appcommon?: SamsungAppCommon } }).webapis?.appcommon;
    if (!api?.setScreenSaver) return;
    const state = api.AppCommonScreenSaverState;
    api.setScreenSaver(enabled ? state.SCREEN_SAVER_ON : state.SCREEN_SAVER_OFF);
  } catch { /* The TV may reserve this API for installed apps. */ }
}

/** Keep a visible game awake independently of the Cast connection timeout. */
export function tvWakeLock(root: HTMLElement) {
  const backdrop = tvBackdrop(root);
  let lock: WakeLockSentinel | undefined;
  let asking = false;
  let active = false;
  let pageVisible = true;
  let castVisible = true;
  let awake = false;
  let idle = 0;
  let retry = 0;
  let attempts = 0;

  function release() {
    const previous = lock;
    lock = undefined;
    if (previous && !previous.released) void previous.release().catch(() => {});
  }

  function retryLater() {
    if (!awake || retry || attempts >= 4) return;
    retry = window.setTimeout(() => {
      retry = 0;
      void request();
    }, 1000 * 2 ** attempts++);
  }

  async function request() {
    if (!awake || asking || retry || (lock && !lock.released) || !navigator.wakeLock) return;
    asking = true;
    try {
      const current = await navigator.wakeLock.request("screen");
      lock = current;
      if (!awake) return release();
      if (current.released) return retryLater();
      current.addEventListener("release", () => {
        if (lock !== current) return;
        lock = undefined;
        retryLater();
      }, { once: true });
    } catch {
      retryLater();
    } finally {
      asking = false;
    }
  }

  function sync() {
    const visible = active && pageVisible && castVisible && document.visibilityState === "visible";
    if (visible !== awake) {
      awake = visible;
      samsungScreenSaver(!awake);
      attempts = 0;
    }
    backdrop.show(awake);
    if (awake) return void request();
    window.clearTimeout(retry);
    retry = 0;
    release();
  }

  function stop() {
    active = false;
    clearTimeout(idle);
    sync();
  }

  const hide = () => { pageVisible = false; sync(); };
  const show = () => { pageVisible = true; sync(); };
  document.addEventListener("visibilitychange", sync);
  window.addEventListener("pagehide", hide);
  window.addEventListener("pageshow", show);
  return {
    activity() {
      active = true;
      attempts = 0;
      clearTimeout(idle);
      // Let a forgotten lobby or a long break return to the TV's normal settings.
      idle = window.setTimeout(stop, 5 * 60_000);
      sync();
    },
    castVisibility(visible: boolean) {
      castVisible = visible;
      sync();
    },
    dispose() {
      stop();
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", show);
      backdrop.dispose();
    },
    stop,
  };
}
