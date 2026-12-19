import type { RoomView } from "@whoswiser/shared";

// Short, locally synthesized mallet tones. Only the Cast receiver creates a context.
export function castSounds() {
  let audio: AudioContext | undefined;
  let enabled = true;
  let lastSecond = 0;
  let lastJoin = -Infinity;

  function prepare() {
    if (!enabled || document.hidden || !window.AudioContext) return;
    try {
      audio ??= new AudioContext();
      if (audio.state === "suspended") void audio.resume().catch(() => {});
    } catch { /* Audio is optional on receivers that cannot create a context. */ }
  }
  // Some TVs only grant audio after an interaction with the remote.
  window.addEventListener("keydown", prepare);
  window.addEventListener("pointerdown", prepare);
  document.addEventListener("visibilitychange", prepare);
  function play(notes: number[], duration = 0.26, step = 0.085, volume = 0.105) {
    const ctx = audio;
    if (!enabled || !ctx || ctx.state !== "running" || document.hidden) return;
    const now = ctx.currentTime;
    notes.forEach((note, i) => {
      const start = now + step * i;
      const hz = 440 * 2 ** ((note - 69) / 12);
      for (const harmonic of [1, 2]) {
        const osc = ctx.createOscillator();
        const amp = ctx.createGain();
        const end = start + duration / harmonic;
        osc.frequency.setValueAtTime(hz * harmonic, start);
        amp.gain.setValueAtTime(0, start);
        amp.gain.linearRampToValueAtTime(volume / (harmonic ** 3), start + .006);
        amp.gain.exponentialRampToValueAtTime(.0001, end);
        osc.connect(amp).connect(ctx.destination);
        osc.start(start);
        osc.stop(end);
      }
    });
  }
  return {
    setEnabled(on: boolean) {
      enabled = on;
      if (on) prepare();
      else if (audio) {
        void audio.close().catch(() => {});
        audio = undefined;
      }
    },
    update(view: RoomView, previous?: RoomView) {
      if (view.phase === "lobby" && previous) {
        if (view.players.length > previous.players.length && performance.now() - lastJoin > 450) {
          lastJoin = performance.now();
          play([76, 81], .18, .065, .075);
        }
        return;
      }
      if (previous?.phase === view.phase && previous.index === view.index) return;
      lastSecond = 0;
      switch (view.phase) {
        case "lobby": play([69, 76]); break;
        case "question": play([62, 69, 74]); break;
        case "reveal": play([74, 78, 81], .36, .065); break;
        case "finished": play([62, 66, 69, 74, 73, 76, 81], .52, .12); break;
      }
    },
    tick(seconds: number) {
      if (seconds === lastSecond) return;
      lastSecond = seconds;
      if (seconds > 0 && seconds <= 3) play([seconds === 1 ? 81 : 74], .12, 0, .068);
    },
  };
}
