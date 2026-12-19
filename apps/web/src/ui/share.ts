import { APP_NAME } from "@klokduell/shared";
import { toast } from "./components";

export const inviteLink = (code: string) => `${location.origin}${location.pathname}#/j/${code}`;

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Clipboard API blocked (insecure context, iframe): fall back to a hidden field.
    const field = document.createElement("textarea");
    field.value = text;
    field.style.cssText = "position:fixed;opacity:0";
    document.body.append(field);
    field.select();
    const ok = document.execCommand("copy");
    field.remove();
    return ok;
  }
}

export async function copyInvite(code: string): Promise<void> {
  toast((await copy(inviteLink(code))) ? "Länken är kopierad" : `Kopiera koden ${code}`);
}

/** Native share sheet when there is one, otherwise the link goes to the clipboard. */
export async function shareInvite(code: string, hostName: string): Promise<void> {
  const data = { title: APP_NAME, text: `${hostName} utmanar dig i ${APP_NAME}. Kod: ${code}`, url: inviteLink(code) };
  if (navigator.share && (!navigator.canShare || navigator.canShare(data))) {
    try {
      await navigator.share(data);
      return;
    } catch (error) {
      if ((error as DOMException).name === "AbortError") return;
    }
  }
  await copyInvite(code);
}
