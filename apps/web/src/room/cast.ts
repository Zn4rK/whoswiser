import { RoomCodeSchema } from "@klokduell/shared";

const CHANNEL = "urn:x-cast:se.klokduell.room";

interface Receiver {
  addCustomMessageListener(namespace: string, handler: (event: { data: unknown }) => void): void;
  start(options: { disableIdleTimeout: boolean }): void;
}

interface Sender {
  setOptions(options: { receiverApplicationId: string; autoJoinPolicy: string }): void;
  requestSession(): Promise<void>;
  getCurrentSession(): { sendMessage(namespace: string, payload: { code: string }): Promise<void> } | null;
}

type CastWindow = Window & {
  cast?: { framework: {
    CastReceiverContext?: { getInstance(): Receiver };
    CastContext?: { getInstance(): Sender };
  } };
  __onGCastApiAvailable?: (ready: boolean) => void;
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
export function listenForRoom(onCode: (code: string, sound: boolean) => void, onError: () => void) {
  load("https://www.gstatic.com/cast/sdk/libs/caf_receiver/v3/cast_receiver_framework.js", () => {
    const receiver = browser.cast?.framework.CastReceiverContext?.getInstance();
    if (!receiver) return onError();
    receiver.addCustomMessageListener(CHANNEL, ({ data }) => {
      try {
        const payload = typeof data === "string" ? JSON.parse(data) : data;
        const code = RoomCodeSchema.safeParse(payload && typeof payload === "object" ? payload.code : null);
        if (code.success) onCode(code.data, payload.sound !== false);
      } catch {
        // Ignore malformed sender messages.
      }
    });
    receiver.start({ disableIdleTimeout: true });
  }, onError);
}

export function prepareSender(appId: string, onReady: (cast: (code: string) => Promise<void>) => void) {
  browser.__onGCastApiAvailable = (ready) => {
    const sender = browser.cast?.framework.CastContext?.getInstance();
    if (!ready || !sender) return;
    sender.setOptions({ receiverApplicationId: appId, autoJoinPolicy: "origin_scoped" });
    onReady(async (code) => {
      if (!sender.getCurrentSession()) await sender.requestSession();
      const session = sender.getCurrentSession();
      if (!session) throw new Error("Ingen skärm vald");
      await session.sendMessage(CHANNEL, { code });
    });
  };
  load("https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1", () => {}, () => {});
}
