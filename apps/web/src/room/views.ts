import { APP_NAME, type RoomView } from "@klokduell/shared";
import qrcode from "qrcode-generator";
import owl from "../../../../brand/owl.webp";
import { h } from "../ui/dom";
import { voteSummary } from "./ballot";

export const title = () => h("h1.sofa-title", "Soff", h("span", "quiz"));
export const mascot = () => h("div.owl", h("img", { src: owl, alt: "" }), h("i"), h("i"), h("i"));
export const tag = (text: string) => h("span.sofa-tag", text);
export const button = (text: string, action: () => void, disabled = false) =>
  h("button.sofa-cta", { type: "button", onclick: action, disabled }, text);
export const back = () => h("a.sofa-link", { href: "/" }, "Till " + APP_NAME);
export const intro = (...content: HTMLElement[]) =>
  h("section.sofa-intro", mascot(), title(), ...content);

export function form(label: string, max: number, submit: string, done: (value: string) => void) {
  const input = h("input", { id: "entry", required: true, maxlength: max, autocomplete: "off", autocapitalize: max === 6 ? "characters" : "words" });
  return h("form.sofa-form", {
    onsubmit: (e: Event) => {
      e.preventDefault();
      if (input.value.trim()) done(input.value.trim());
    },
  }, h("label", { for: "entry" }, label), input, h("button.sofa-cta", { type: "submit" }, submit));
}

export function lobby(room: RoomView) {
  const url = location.origin + "/play?room=" + room.code;
  const qr = qrcode(0, "M");
  qr.addData(url);
  qr.make();
  const names = room.players.slice(0, 8).map((player) => h("span", player.name));
  if (room.players.length > 8) names.push(h("span", "+" + (room.players.length - 8)));
  return h("section.sofa-lobby",
    h("div.sofa-party", mascot(), title(),
      h("p", room.players.length ? room.players.length + " i soffan" : "Vem tar första platsen?"),
      h("div.sofa-guests", ...names),
      room.voting && voteSummary(room.voting, room.total)),
    h("div.sofa-invite", h("h2", "Skanna för att spela och rösta"),
      h("a", { href: url, target: "_blank", rel: "noopener" },
        h("img", { src: qr.createDataURL(8), alt: "Gå med i spelet via QR-kod" })),
      h("p", "Eller öppna ", h("b", location.host + "/play")),
      h("strong", room.code)));
}

export function board(room: RoomView) {
  const top = room.players.slice(0, 5);
  const own = room.players.find((p) => p.name === room.you);
  if (own && !top.includes(own)) top.push(own);
  return h("section.sofa-board", tag("Slutresultat"), h("h1",
    room.players.length > 1 && room.players[0]?.score === room.players[1]?.score
      ? "Delad seger!" : room.players[0]!.name + " vinner!"),
    h("ol", top.map((player) => h("li", { class: player === own ? "mine" : "" },
      h("b", room.players.findIndex((p) => p.score === player.score) + 1),
      h("span", player.name), h("strong", player.score + " / " + room.total)))),
    room.players.length > top.length && h("p", "Av " + room.players.length + " spelare"));
}

export function statusText(room: RoomView, guest: boolean) {
  const revealed = room.phase === "reveal";
  const progress = room.answered + " av " + room.players.length + " har svarat";
  if (!guest) return revealed ? "Rätt svar" : progress;
  if (room.choice === null) return revealed ? "Tiden är ute" : "Välj ditt svar";
  const correct = revealed ? room.choice === room.correctChoice : room.yourAnswerCorrect;
  if (correct == null) return "Svar låst · Väntar på de andra";
  return correct ? "Rätt! +1 poäng" : "Fel svar";
}

function namesFor(room: RoomView, choice: number | null, tv: boolean) {
  const players = room.players.filter((p) => p.choice === choice);
  if (!players.length) return null;
  const names = players.map((p) => p.name === room.you ? p.name + " (du)" : p.name);
  const label = h("span.sofa-picks", choice === null && "Inget svar · ");
  if (!tv || names.join(" · ").length <= 52) label.append(names.join(" · "));
  else {
    // Rotate groups on the TV. Phones always display the full list at once.
    const pages = Math.ceil(names.length / 3);
    for (let i = 0; i < pages; i++) {
      label.append(h("span", { hidden: i > 0 },
        names.slice(i * 3, i * 3 + 3).join(" · ") + " (" + (i + 1) + "/" + pages + ")"));
    }
  }
  return label;
}

function facts(room: RoomView, tv: boolean) {
  const details = room.details;
  if (!details) return null;
  const { difficulty, source, explanation } = details;
  const level = difficulty && { easy: "Lätt", medium: "Medel", hard: "Svår" }[difficulty];
  const right = room.players.filter((p) => p.choice === room.correctChoice).length;
  const share = room.phase === "reveal" ? right + " av " + room.players.length + " svarade rätt" : null;
  return h("aside.sofa-fact",
    explanation && h("p", explanation),
    h("div", h("strong", [level, share].filter(Boolean).join(" · ")),
      !tv && source?.url.startsWith("https://") && h("a", {
        href: source.url, target: "_blank", rel: "noopener noreferrer",
      }, "Källa · " + source.title + " ↗")));
}

export function stage(room: RoomView, tv: boolean, answer?: (choice: number) => void) {
  const q = room.question!;
  const revealed = room.phase === "reveal";
  const choices = q.options.map((option, i) => {
    const picked = i === room.choice;
    const state = i === room.correctChoice || (picked && room.yourAnswerCorrect === true) ? "right"
      : picked && (revealed || room.yourAnswerCorrect === false) ? "wrong" : "";
    const attrs = { class: "sofa-option " + (picked ? "chosen " : "") + state };
    const letter = h("b", state === "right" ? "✓" : state === "wrong" ? "×" : "ABCD"[i]);
    const text = h("span", option, revealed && namesFor(room, i, tv));
    return answer
      ? h("button", { ...attrs, type: "button", disabled: revealed || room.choice !== null, onclick: () => {
        // Lock at tap time. Colour the answer as right or wrong only on acknowledgement.
        choices.forEach((option) => { if (option instanceof HTMLButtonElement) option.disabled = true; });
        choices[i]!.classList.add("pending");
        status.textContent = "Skickar svaret …";
        answer(i);
      } }, letter, text)
      : h("div", attrs, letter, text);
  });
  const status = h("p.sofa-status", { role: "status" }, statusText(room, !!answer));
  return h("section.sofa-stage", { "data-phase": room.phase },
    h("header", tag("Fråga " + (q.index + 1) + " / " + q.total),
      h("strong.sofa-category", { "aria-label": "Kategori " + q.category }, q.category),
      !revealed && h("span.sofa-seconds"),
      !revealed && h("div.sofa-track", h("i"))),
    h("h1", q.question),
    h("div.sofa-options", choices),
    (!revealed || !!answer) && status,
    revealed && namesFor(room, null, tv),
    facts(room, tv),
    revealed && h("div.sofa-guests", room.players.slice(0, 3).map((p) => h("span", p.name, " · ", p.score))));
}
