import { useLocale, type Localize } from "./locale";
import { guideLink } from "./site";
import { useEffect, useState } from "react";
import {
  AuthDoneSchema, AuthFinishSchema, AuthStartResultSchema, ErrorBodySchema,
  ProviderSchema, ProvidersSchema, SITE_ORIGIN, type Provider,
} from "@whoswiser/shared";
import { wordmark } from "./ui/brand";
import apple from "../../../brand/apple.png";
import google from "../../../brand/google.png";
import googleSans from "../../../brand/google_sans.ttf?url";

const pendingKey = "whoswiser.delete";
const providers = { apple: "Apple", google: "Google" };
const invalid = (t: Localize) => t("Vi kunde inte bekräfta din inloggning. Försök igen i samma flik.", "We couldn’t verify your sign-in. Try again in this tab.");
const cancelled = (t: Localize) => t("Du avbröt. Ditt konto är kvar.", "You cancelled. Your account is safe.");
type Choices = ReturnType<typeof ProvidersSchema.parse>;
type Step =
  | { phase: "choose"; message?: string }
  | { phase: "confirm"; provider: Provider; exchange: ReturnType<typeof AuthFinishSchema.parse> }
  | { phase: "done" };

function readCallback(fragment: string, t: Localize): Step {
  if (!fragment) return { phase: "choose" };
  try {
    const pending = JSON.parse(sessionStorage.getItem(pendingKey) ?? "null");
    const params = new URLSearchParams(fragment);
    if (pending && params.size === 2 && params.get("state") === pending.state) {
      sessionStorage.removeItem(pendingKey);
      if (params.get("error") === "cancelled") return { phase: "choose", message: cancelled(t) };
      const exchange = AuthFinishSchema.parse({
        state: pending.state, verifier: pending.verifier, code: params.get("code"),
      });
      return { phase: "confirm", provider: ProviderSchema.parse(pending.provider), exchange };
    }
  } catch {
    // Missing storage or an invalid redirect must always start a new verification.
  }
  return { phase: "choose", message: invalid(t) };
}

function base64url(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function auth(path: "providers" | "start" | "finish", body?: object): Promise<unknown> {
  const response = await fetch("/api/auth/" + path, {
    cache: "no-store", credentials: "omit", redirect: "error", signal: AbortSignal.timeout(20000),
    ...(body && { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
  const data: unknown = await response.json();
  if (!response.ok) throw new Error(ErrorBodySchema.parse(data).error.code);
  return data;
}

async function start(provider: Provider) {
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  const challenge = base64url(new Uint8Array(hash));
  const { url, state } = AuthStartResultSchema.parse(await auth("start", { provider, intent: "delete", challenge }));
  const target = new URL(url);
  if (target.origin !== SITE_ORIGIN || target.pathname !== "/api/auth/open" || target.username || target.password || target.hash) {
    throw new Error("auth_failed");
  }
  // Only a one-time proof lives in this tab. The browser never creates a game session.
  sessionStorage.setItem(pendingKey, JSON.stringify({ provider, state, verifier }));
  location.assign(target);
}

function DeleteAccount({ initial }: { initial: Step }) {
  const { t, language } = useLocale();
  const unavailable = t("Inloggning är inte tillgänglig just nu. Försök igen senare.", "Sign-in is unavailable. Try again later.");
  const [step, setStep] = useState(initial);
  const [choices, setChoices] = useState<Choices | "failed">();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (step.phase !== "choose") return;
    let active = true;
    void auth("providers").then(data => ProvidersSchema.parse(data)).then(
      data => { if (active) setChoices(data); },
      () => { if (active) setChoices("failed"); },
    );
    return () => { active = false; };
  }, [step.phase]);

  useEffect(() => {
    // Returning with Back from the provider must not restore a pending or spent confirmation.
    const restore = (event: PageTransitionEvent) => { if (event.persisted) location.reload(); };
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);

  async function verify(provider: Provider) {
    if (busy) return;
    setBusy(true);
    try {
      await start(provider);
    } catch (error) {
      setBusy(false);
      const message = error instanceof DOMException && ["SecurityError", "QuotaExceededError"].includes(error.name)
        ? t("Tillåt webbplatsen att lagra tillfälliga uppgifter i fliken och försök igen.", "Allow the site to store temporary data in this tab and try again.")
        : error instanceof Error && error.message === "auth_unavailable" ? unavailable : t("Inloggningen kunde inte starta. Försök igen.", "Couldn’t start sign-in. Try again.");
      setStep({ phase: "choose", message });
    }
  }

  async function confirm() {
    if (busy || step.phase !== "confirm") return;
    setBusy(true);
    try {
      AuthDoneSchema.parse(await auth("finish", step.exchange));
      setStep({ phase: "done" });
    } catch (error) {
      const message = error instanceof Error && error.message === "auth_failed" ? invalid(t)
        : t("Vi kunde inte bekräfta raderingen. Logga in och försök igen.", "We couldn’t confirm deletion. Sign in and try again.");
      setStep({ phase: "choose", message });
    } finally {
      setBusy(false);
    }
  }

  return <main className="deletion">
    <a href="/">{wordmark()}</a>
    <section aria-live="polite">
      {step.phase === "choose" && <>
        <h1>{t("Radera ditt konto", "Delete your account")}</h1>
        <p>{t("Logga in med samma konto som i appen. Du får bekräfta raderingen i nästa steg.", "Sign in with the same account you use in the app. You’ll confirm deletion in the next step.")}</p>
        {step.message && <p role="alert">{step.message}</p>}
        {!choices ? <p role="status">{t("Hämtar inloggningsalternativ…", "Loading sign-in options…")}</p>
          : choices === "failed" || (!choices.google && !choices.apple) ? <>
            <p className="deletion-note">{choices === "failed" ? t("Det gick inte att hämta inloggningsalternativen.", "Couldn’t load sign-in options.") : unavailable}</p>
            <a href="/account/delete">{t("Försök igen", "Try again")}</a>
          </> : <div className="deletion-actions">
            {choices.google && <button className="deletion-google" disabled={busy} onClick={() => verify("google")}>
              <img src={google} alt="" width="20" height="20" />{t("Fortsätt med Google", "Continue with Google")}
            </button>}
            {choices.apple && <button className="deletion-apple" disabled={busy} onClick={() => verify("apple")}>
              <img src={apple} alt="" width="44" height="44" />{t("Fortsätt med Apple", "Continue with Apple")}
            </button>}
          </div>}
      </>}
      {step.phase === "confirm" && <>
        <h1>{t("Radera kontot för gott?", "Permanently delete your account?")}</h1>
        <p>{t(
          `Du har loggat in med ${providers[step.provider]}. Raderingen gäller spelkontot som är kopplat till den inloggningen.`,
          `You signed in with ${providers[step.provider]}. This will delete the game account linked to that sign-in.`,
        )}</p>
      </>}
      {step.phase === "done" ? <>
        <h1>{t("Klart!", "Done!")}</h1>
        <p>{t("Om du hade ett spelkonto kopplat till inloggningen har vi påbörjat raderingen. Det kan ta en stund. Du behöver inte göra något mer.", "If you had a game account linked to this sign-in, we’ve started deleting it. This may take a little while. You don’t need to do anything else.")}</p>
        <a href="/">{t("Till startsidan", "Back to home")}</a>
      </> : <p className="deletion-details">{t(
        <>Vi tar bort din profil, din statistik, dina matcher, din vänlista och dina chattar. Det kan ta en stund. <strong>Det går inte att ångra.</strong></>,
        <>We’ll delete your profile, stats, matches, friends list and chats. This may take a little while. <strong>You can’t undo this.</strong></>,
      )}</p>}
      {step.phase === "confirm" && <div className="deletion-actions">
        <button className="deletion-confirm" disabled={busy} onClick={confirm}>{busy ? t("Raderar…", "Deleting…") : t("Ja, radera mitt konto", "Yes, delete my account")}</button>
        <button className="deletion-cancel" disabled={busy} onClick={() => setStep({ phase: "choose", message: cancelled(t) })}>{t("Avbryt", "Cancel")}</button>
      </div>}
      {step.phase === "choose" && <aside>
        <h2>{t("Spelar du som gäst?", "Playing as a guest?")}</h2>
        <p>{t("Öppna din profil i appen på enheten där du spelar och välj att radera gästprofilen.", "Open your profile in the app on the device you play on and choose to delete your guest profile.")}</p>
      </aside>}
      {step.phase === "choose" && <nav className="deletion-details" aria-label={t("Hjälp med kontot", "Account help")}>
        <a href="/regler#sparas">{t("Vad sparas om vänner och chattar?", "What data do we keep about friends and chats?")}</a>
        <a href={guideLink(language, "integritet")}>{t("Integritetspolicy", "Privacy policy")}</a>
        <a href={guideLink(language, "support")}>Support</a>
      </nav>}
    </section>
  </main>;
}

// Consume the callback once, outside React's render cycle.
export function accountDeletion(fragment: string, t: Localize) {
  document.fonts.add(new FontFace("Google Sans", `url("${googleSans}") format("truetype")`, { weight: "400 700" }));
  return <DeleteAccount initial={readCallback(fragment, t)} />;
}
