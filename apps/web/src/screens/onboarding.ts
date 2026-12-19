import { APP_NAME, NameSchema, type InviteInfo, type User } from "@klokduell/shared";
import type { App, Screen } from "../app";
import { button } from "../ui/components";
import { h } from "../ui/dom";
import { animate, ease } from "../ui/motion";
import { categoryColor } from "../ui/theme";

const SAMPLE_TOPICS: [topic: string, category: string, tilt: number][] = [
  ["Ur matteboken", "Vetenskap", -7],
  ["På franska", "Språk och ord", 5],
  ["Kända öar", "Geografi", -2],
];

export const logo = () => h("span.logo", { "aria-hidden": "true" }, h("i"), h("i"));

/** First run: pick a display name. No account, no email. */
export function onboardingScreen(app: Omit<App, "user">, invite: InviteInfo | null, done: (user: User) => void): Screen {
  const input = h("input.field", { type: "text", id: "name", maxlength: 16, autocomplete: "nickname", placeholder: "Ditt namn", enterkeyhint: "go" });
  const start = button(invite ? "Anta utmaningen" : "Börja spela", () => void submit());
  start.disabled = true;
  input.addEventListener("input", () => (start.disabled = !NameSchema.safeParse(input.value).success));
  input.addEventListener("keydown", (event) => event.key === "Enter" && void submit());

  async function submit(): Promise<void> {
    const name = NameSchema.safeParse(input.value);
    if (!name.success || start.disabled) return;
    start.disabled = true;
    done(await app.backend.signUp(name.data));
  }

  const cards = SAMPLE_TOPICS.map(([topic, category, tilt]) =>
    h("div.deck-card.display", { style: { "--stage": categoryColor(category), "--tilt": `${tilt}deg` } }, topic, h("span.topic-rule")),
  );
  const el = h(
    "section.screen.onboarding",
    h("div.brand", logo(), h("span.display", APP_NAME)),
    h("div.deck", { "aria-hidden": "true" }, cards),
    h("h1.display.onboarding-title", invite ? `${invite.hostName} utmanar dig.` : "Utmana en vän på allmänbildning."),
    h("p.muted", "Sex ronder, tre frågor per rond. Ni får samma frågor, och den som vet mest vinner."),
    h("div.onboarding-form", h("label", { for: "name" }, "Vad ska vi kalla dig?"), input, start),
  );

  return {
    el,
    entered() {
      cards.forEach((card, i) =>
        void animate(card, [{ transform: "translateY(120px) rotate(0deg) scale(0.8)", opacity: 0 }, { transform: "translateY(0) rotate(var(--tilt)) scale(1)", opacity: 1 }], {
          duration: 900,
          delay: 120 + i * 130,
          easing: ease.spring,
        }),
      );
    },
  };
}
