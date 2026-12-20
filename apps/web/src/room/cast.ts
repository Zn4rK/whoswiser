import { RoomCodeSchema } from "@whoswiser/shared";

const CHANNEL = "urn:x-cast:com.whoswiser.room";

interface Receiver {
  addCustomMessageListener(namespace: string, handler: (event: { data: unknown }) => void): void;
  addEventListener(type: string, handler: (event: { senderId: string; reason: string }) => void): void;
  getSenders(): Array<{ id: string }>;
  getVisibilityState(): string;
  getStandbyState(): string;
  start(options: { disableIdleTimeout: boolean }): void;
  stop(): void;
}

type CastWindow = Window & {
  cast?: { framework: {
    CastReceiverContext?: { getInstance(): Receiver };
    system?: {
      EventType: {
        SENDER_CONNECTED: string; SENDER_DISCONNECTED: string; SHUTDOWN: string;
        VISIBILITY_CHANGED: string; STANDBY_CHANGED: string;
      };
      VisibilityState: { NOT_VISIBLE: string };
      StandbyState: { STANDBY: string };
      DisconnectReason: { REQUESTED_BY_SENDER: string };
    };
  } };
};

const browser = window as CastWindow;

function load(src: string, onload: () => void, onerror: () => void) {
  const script = document.createElement("script");
  script.src = src;
  script.onload = onload;
  script.onerror = onerror;
  document.head.append(script);
}

/** Keep the same receiver instance when changing rooms on a connected television. */
export function listenForRoom(onCode: (code: string, sound: boolean) => void, onClose: () => void,
  onError: () => void, onVisibility: (visible: boolean) => void) {
  load("https://www.gstatic.com/cast/sdk/libs/caf_receiver/v3/cast_receiver_framework.js", () => {
    const receiver = browser.cast?.framework.CastReceiverContext?.getInstance();
    const system = browser.cast?.framework.system;
    if (!receiver || !system) return onError();
    let closed = false;
    let activeCode: string | undefined;
    let sound = true;
    let grace = 0;
    const cancelStop = () => window.clearTimeout(grace);
    function close() {
      if (closed) return;
      closed = true;
      cancelStop();
      onClose();
    }
    const stop = () => {
      if (closed) return;
      close();
      receiver.stop();
    };
    receiver.addEventListener(system.EventType.SHUTDOWN, close);
    // On some TVs only Cast reports standby and HDMI input changes.
    const visibility = () => {
      if (!closed) onVisibility(receiver.getVisibilityState() !== system.VisibilityState.NOT_VISIBLE &&
        receiver.getStandbyState() !== system.StandbyState.STANDBY);
    };
    receiver.addEventListener(system.EventType.VISIBILITY_CHANGED, visibility);
    receiver.addEventListener(system.EventType.STANDBY_CHANGED, visibility);
    receiver.addEventListener(system.EventType.SENDER_CONNECTED, cancelStop);
    receiver.addEventListener(system.EventType.SENDER_DISCONNECTED, ({ senderId, reason }) => {
      if (closed || receiver.getSenders().some((sender) => sender.id !== senderId)) return;
      cancelStop();
      if (reason === system.DisconnectReason.REQUESTED_BY_SENDER) return stop();
      // Give a phone that lost Wi-Fi time to reconnect without leaving an orphaned TV running forever.
      grace = window.setTimeout(() => {
        if (!receiver.getSenders().length) stop();
      }, 30_000);
    });
    window.addEventListener("pagehide", close, { once: true });
    receiver.addCustomMessageListener(CHANNEL, ({ data }) => {
      if (closed) return;
      try {
        const payload = typeof data === "string" ? JSON.parse(data) : data;
        const code = RoomCodeSchema.safeParse(payload && typeof payload === "object" ? payload.code : null);
        if (!code.success) return;
        cancelStop();
        // A sender may repeat just the room code on reconnect. Keep a muted room muted.
        if (code.data !== activeCode) sound = true;
        if (typeof payload.sound === "boolean") sound = payload.sound;
        activeCode = code.data;
        onCode(code.data, sound);
      } catch {
        // Ignore malformed sender messages.
      }
    });
    receiver.start({ disableIdleTimeout: true });
  }, onError);
}
