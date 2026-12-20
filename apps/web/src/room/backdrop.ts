import aurora from "./aurora.mp4?url";

/** One silent background for the entire TV session. Never move the QR code or text. */
export function tvBackdrop(root: HTMLElement) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const video = document.createElement("video");
  video.className = "sofa-aurora";
  video.setAttribute("aria-hidden", "true");
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  video.disablePictureInPicture = true;
  let visible = false;
  let requested = false;
  let disposed = false;
  let url: string | undefined;

  // Some receivers stall without raising a media error. Keep the CSS lights
  // running unless we have evidence that the video clock is advancing.
  let stall = 0;
  let lastTime = -1;
  function fallback() {
    window.clearTimeout(stall);
    root.classList.remove("sofa-playing");
  }
  video.onwaiting = fallback;
  video.ontimeupdate = () => {
    if (disposed || !visible || reduced.matches || video.paused || video.error || video.currentTime === lastTime) return;
    lastTime = video.currentTime;
    video.hidden = false;
    root.classList.add("sofa-playing");
    window.clearTimeout(stall);
    stall = window.setTimeout(fallback, 2200);
  };
  video.onpause = video.onerror = () => {
    if (!video.paused && !video.error) return;
    fallback();
    video.hidden = true;
  };

  async function sync() {
    const moving = visible && !reduced.matches && !disposed;
    root.classList.toggle("sofa-lit", moving);
    if (!moving) {
      fallback();
      video.pause();
      video.hidden = true;
      return;
    }
    // Load once into memory so looping or replaying never starts another request.
    // Older receivers can keep the animated CSS gradient if decoding is unavailable.
    if (!requested) {
      requested = true;
      try {
        const response = await fetch(aurora);
        if (!response.ok) return;
        const blob = await response.blob();
        if (disposed) return;
        url = URL.createObjectURL(blob);
        video.src = url;
        root.prepend(video);
      } catch { return; }
    }
    if (!url || disposed || !visible || reduced.matches) return;
    video.hidden = false;
    try { await video.play(); } catch {
      if (video.paused) {
        fallback();
        video.hidden = true;
      }
    }
  }

  reduced.addEventListener?.("change", sync);
  return {
    show(on: boolean) {
      if (visible === on && !(on && url && video.paused)) return;
      visible = on;
      void sync();
    },
    dispose() {
      disposed = true;
      reduced.removeEventListener?.("change", sync);
      void sync();
      video.remove();
      if (url) URL.revokeObjectURL(url);
    },
  };
}
