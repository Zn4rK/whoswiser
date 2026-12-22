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
const invalid = "Vi kunde inte bekräfta din inloggning. Försök igen i samma flik.";
const unavailable = "Inloggning är inte tillgänglig just nu. Försök igen senare.";
const cancelled = "Du avbröt. Ditt konto är kvar.";
type Choices = ReturnType<typeof ProvidersSchema.parse>;
type Step =
  | { phase: "choose"; message?: string }
  | { phase: "confirm"; provider: Provider; exchange: ReturnType<typeof AuthFinishSchema.parse> }
  | { phase: "done" };

function readCallback(fragment: string): Step {
  if (!fragment) return { phase: "choose" };
  try {
    const pending = JSON.parse(sessionStorage.getItem(pendingKey) ?? "null");
    const params = new URLSearchParams(fragment);
    if (pending && params.size === 2 && params.get("state") === pending.state) {
      sessionStorage.removeItem(pendingKey);
      if (params.get("error") === "cancelled") return { phase: "choose", message: cancelled };
      const exchange = AuthFinishSchema.parse({
        state: pending.state, verifier: pending.verifier, code: params.get("code"),
      });
      return { phase: "confirm", provider: ProviderSchema.parse(pending.provider), exchange };
    }
  } catch {
    // Missing storage or an invalid redirect must always start a new verification.
  }
  return { phase: "choose", message: invalid };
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
        ? "Tillåt webbplatsen att lagra tillfälliga uppgifter i fliken och försök igen."
        : error instanceof Error && error.message === "auth_unavailable" ? unavailable : "Inloggningen kunde inte starta. Försök igen.";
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
      const message = error instanceof Error && error.message === "auth_failed" ? invalid
        : "Vi kunde inte bekräfta raderingen. Logga in och försök igen.";
      setStep({ phase: "choose", message });
    } finally {
      setBusy(false);
    }
  }

  return <main className="deletion">
    <a href="/">{wordmark()}</a>
    <section aria-live="polite">
      {step.phase === "choose" && <>
        <h1>Radera ditt konto</h1>
        <p>Logga in med samma konto som i appen. Du får bekräfta raderingen i nästa steg.</p>
        {step.message && <p role="alert">{step.message}</p>}
        {!choices ? <p role="status">Hämtar inloggningsalternativ…</p>
          : choices === "failed" || (!choices.google && !choices.apple) ? <>
            <p className="deletion-note">{choices === "failed" ? "Det gick inte att hämta inloggningsalternativen." : unavailable}</p>
            <a href="/account/delete">Försök igen</a>
          </> : <div className="deletion-actions">
            {choices.google && <button className="deletion-google" disabled={busy} onClick={() => verify("google")}>
              <img src={google} alt="" width="20" height="20" />Fortsätt med Google
            </button>}
            {choices.apple && <button className="deletion-apple" disabled={busy} onClick={() => verify("apple")}>
              <img src={apple} alt="" width="44" height="44" />Fortsätt med Apple
            </button>}
          </div>}
      </>}
      {step.phase === "confirm" && <>
        <h1>Radera kontot för gott?</h1>
        <p>Du har loggat in med {providers[step.provider]}. Raderingen gäller spelkontot som är kopplat till den inloggningen.</p>
      </>}
      {step.phase === "done" ? <>
        <h1>Klart!</h1>
        <p>Om du hade ett spelkonto kopplat till inloggningen har vi påbörjat raderingen. Det kan ta en stund. Du behöver inte göra något mer.</p>
        <a href="/">Till startsidan</a>
      </> : <p className="deletion-details">Vi tar bort din profil, din statistik, dina matcher, din vänlista och dina chattar. Det kan ta en stund. <strong>Det går inte att ångra.</strong></p>}
      {step.phase === "confirm" && <div className="deletion-actions">
        <button className="deletion-confirm" disabled={busy} onClick={confirm}>{busy ? "Raderar…" : "Ja, radera mitt konto"}</button>
        <button className="deletion-cancel" disabled={busy} onClick={() => setStep({ phase: "choose", message: cancelled })}>Avbryt</button>
      </div>}
      {step.phase === "choose" && <aside>
        <h2>Spelar du som gäst?</h2>
        <p>Öppna din profil i appen på enheten där du spelar och välj att radera gästprofilen.</p>
      </aside>}
      {step.phase === "choose" && <nav className="deletion-details" aria-label="Hjälp med kontot">
        <a href="/regler#sparas">Vad sparas om vänner och chattar?</a>
        <a href="/integritet">Integritetspolicy</a>
        <a href="/support">Support</a>
      </nav>}
    </section>
  </main>;
}

// Consume the callback once, outside React's render cycle.
export function accountDeletion(fragment: string) {
  document.fonts.add(new FontFace("Google Sans", `url("${googleSans}") format("truetype")`, { weight: "400 700" }));
  return <DeleteAccount initial={readCallback(fragment)} />;
}
