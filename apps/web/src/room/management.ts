import type { RoomView } from "@klokduell/shared";
import { h } from "../ui/dom";
import { button } from "./views";

export type RoomAction = { type: "kick"; name: string } | { type: "leave" } | { type: "cancel" };

/** Keep dialogs outside the question, which is redrawn when an answer arrives. */
export function roomManagement(root: HTMLElement, submit: (view: RoomView, action: RoomAction) => Promise<void>) {
  const sheet = h("dialog.sofa-manage", { "aria-labelledby": "manage-heading" });
  let action: RoomAction | undefined;
  const title = (text: string) => h("h2", { id: "manage-heading" }, text);
  const dismiss = (text: string) => h("button.sofa-link", { type: "button", onclick: () => sheet.close() }, text);

  function display() {
    if (!sheet.isConnected) root.append(sheet);
    if (!sheet.open) sheet.showModal();
    sheet.querySelector("button")?.focus();
  }

  function confirm(view: RoomView, request: RoomAction) {
    action = request;
    const [heading, description, accept, decline] = request.type === "kick"
      ? ["Ta bort " + request.name + "?", "Spelaren förlorar sina poäng och kan inte återvända till rummet från samma webbläsare.", "Ta bort", "Avbryt"]
      : request.type === "cancel"
      ? ["Avbryt quizet?", "Alla går tillbaka till lobbyn och poängen nollställs. Ni behåller era namn, rumskoden och tv-anslutningen.", "Avbryt quiz", "Fortsätt spela"]
      : ["Lämna quizet?", "Dina poäng försvinner. De andra kan fortsätta spela.", "Lämna quizet", "Stanna kvar"];
    const proceed = button(accept, async () => {
      proceed.disabled = true;
      await submit(view, request);
      if (action === request) sheet.close();
    });
    sheet.replaceChildren(title(heading), h("p", description), h("div.sofa-actions", dismiss(decline), proceed));
    display();
  }

  function players(view: RoomView) {
    action = undefined;
    const list = h("ul", view.players.map(({ name }) => h("li",
      h("span", name, name === view.you && " (du)"),
      name !== view.you && h("button.sofa-link", {
        type: "button", "aria-label": "Ta bort " + name,
        onclick: () => confirm(view, { type: "kick", name }),
      }, "Ta bort"))));
    sheet.replaceChildren(h("header", title("Spelare"), dismiss("Stäng")), list);
    display();
  }

  return {
    update(view: RoomView, previous?: RoomView) {
      if (!sheet.open) return;
      const current = action;
      if (previous?.game !== view.game || previous.code !== view.code ||
          (current?.type === "kick" && !view.players.some((p) => p.name === current.name)) ||
          (current?.type === "cancel" && view.phase !== "question" && view.phase !== "reveal") ||
          (current?.type === "leave" && !view.you)) {
        sheet.close();
      } else if (!action && (view.players.length !== previous.players.length ||
          view.players.some((p, i) => previous.players[i]?.name !== p.name))) {
        const scroll = sheet.scrollTop;
        players(view);
        sheet.scrollTop = scroll;
      }
    },
    controls(view: RoomView, host: boolean) {
      const link = (text: string, onclick: () => void) => h("button.sofa-link", { type: "button", onclick }, text);
      if (!host) return view.you ? [link("Lämna quizet", () => confirm(view, { type: "leave" }))] : [];
      const buttons = [];
      if (view.players.some((p) => p.name !== view.you)) {
        buttons.push(link("Spelare (" + view.players.length + ")", () => players(view)));
      }
      if (view.phase === "question" || view.phase === "reveal") {
        buttons.push(link("Avbryt quiz", () => confirm(view, { type: "cancel" })));
      }
      return buttons;
    },
  };
}
