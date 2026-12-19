import { MIXED_CATEGORY, type RoomView, type RoomVote } from "@klokduell/shared";
import { h } from "../ui/dom";

type Voting = NonNullable<RoomView["voting"]>;

export function voteSummary(voting: Voting, total: number) {
  const leaders = voting.leaders.map(({ category }) => category).join(" · ") || MIXED_CATEGORY;
  return h("div.sofa-poll", h("strong", leaders),
    h("span", total + (total === 1 ? " fråga" : " frågor"), " · ", voting.voters + " har röstat"));
}

/** Draft edits stay on the phone. Send one ballot when the player confirms. */
export function ballot(root: HTMLElement, voting: Voting, submit: (vote: RoomVote) => void) {
  const selected = new Set(voting.mine?.categories);
  const count = h("input", {
    type: "number", min: 1, max: voting.maxCount, inputmode: "numeric",
    placeholder: "Eget antal", "aria-label": "Eget antal frågor",
  });
  count.value = voting.mine?.count?.toString() ?? "";
  const sheet = h("dialog.sofa-ballot", { "aria-labelledby": "vote-heading" });
  const cancel = h("button", { type: "button", onclick: () => sheet.close(), "aria-label": "Stäng" }, "×");
  const save = h("button.sofa-cta", { type: "submit" });
  const presets = voting.counts.map((n) => h("button", {
    type: "button", onclick: () => {
      count.value = count.valueAsNumber === n ? "" : String(n);
      paint();
    },
  }, n));
  const names = [...voting.categories].sort((a, b) =>
    a === MIXED_CATEGORY ? -1 : b === MIXED_CATEGORY ? 1 : a.localeCompare(b, "sv"));
  const choices = names.map((name) => h("button", {
    type: "button", onclick: () => {
      if (!selected.delete(name)) {
        if (name === MIXED_CATEGORY) selected.clear();
        else selected.delete(MIXED_CATEGORY);
        selected.add(name);
      }
      paint();
    },
  }, name));
  function paint() {
    presets.forEach((btn, i) => btn.setAttribute("aria-pressed", String(count.valueAsNumber === voting.counts[i])));
    choices.forEach((btn, i) => {
      const active = selected.has(names[i]!);
      btn.setAttribute("aria-pressed", String(active));
      btn.disabled = !active && selected.size === 3 && names[i] !== MIXED_CATEGORY;
    });
    const empty = !selected.size && !count.value;
    save.disabled = empty && !voting.mine;
    save.textContent = empty && voting.mine ? "Ta bort min röst" : "Spara min röst";
  }
  paint();
  count.addEventListener("input", paint);
  const clear = h("button.sofa-link", { type: "button", onclick: () => {
    selected.clear();
    count.value = "";
    paint();
  } }, "Rensa");
  sheet.append(h("form", { onsubmit: (event: Event) => {
    event.preventDefault();
    submit({ categories: [...selected], count: count.value ? count.valueAsNumber : null });
    sheet.close();
  } },
    h("header", h("h2", { id: "vote-heading" }, "Rösta på quizet"), cancel),
    h("div.sofa-vote-body",
      h("h3", "Hur många frågor?"),
      h("div.sofa-counts", presets, count),
      h("h3", "Vilka ämnen?"),
      h("p", "Välj Blandat eller upp till tre favoriter. Flest röster vinner."),
      h("div.sofa-categories", choices)),
    h("div.sofa-save", clear, save)));
  sheet.addEventListener("close", () => sheet.remove(), { once: true });
  root.append(sheet);
  sheet.showModal();
}
