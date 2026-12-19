import type { ReportReason, ReportRequest, ReportResult } from "@klokduell/shared";
import { button, openSheet, toast } from "../ui/components";
import { h } from "../ui/dom";
import { haptic } from "../ui/haptics";

const REASONS: [ReportReason, string][] = [
  ["wrong_answer", "Fel svar"],
  ["multiple_correct", "Flera svar kan vara rätt"],
  ["outdated", "Inaktuell"],
  ["unclear", "Otydlig fråga"],
  ["typo", "Stavfel"],
];
const NOTE_LIMIT = 280;

/** The report sheet. Resolves true once a report for the question is on record. */
export function openReportSheet(questionId: string, send: (report: ReportRequest) => Promise<ReportResult>): Promise<boolean> {
  return new Promise((resolve) => {
    let reason: ReportReason | null = null;
    const counter = h("span.muted", `0/${NOTE_LIMIT}`);
    const note = h("textarea.field.report-note", { maxlength: NOTE_LIMIT, rows: 2, placeholder: "Berätta gärna mer (valfritt)", "aria-label": "Kommentar" });
    note.addEventListener("input", () => (counter.textContent = `${note.value.length}/${NOTE_LIMIT}`));
    const submit = button("Skicka rapport", async () => {
      if (!reason) return;
      submit.disabled = true;
      try {
        const result = await send({ questionId, reason, note: note.value.trim() || undefined });
        toast(result.accepted ? "Tack! Rapporten är skickad." : "Du har redan rapporterat den här frågan.");
        haptic("tap");
        await sheet.close();
        resolve(true);
      } catch {
        toast("Det gick inte att skicka. Försök igen.");
        submit.disabled = false;
      }
    });
    submit.disabled = true;
    const choices = REASONS.map(([value, label]) =>
      h(
        "button.report-reason",
        {
          type: "button",
          role: "radio",
          "aria-checked": "false",
          onclick: (event: Event) => {
            reason = value;
            choices.forEach((choice) => choice.setAttribute("aria-checked", String(choice === event.currentTarget)));
            submit.disabled = false;
            haptic("tap");
          },
        },
        label,
      ),
    );
    const content = h(
      "div.report",
      h("h2.display", "Rapportera frågan"),
      h("p.muted", "Vad är fel? Vi granskar alla rapporter, och frågor med flera rapporter pausas tills de är kontrollerade."),
      h("div.report-reasons", { role: "radiogroup", "aria-label": "Anledning" }, choices),
      note,
      h("p.report-foot", h("span.muted", "Kommentaren visas bara för granskarna."), counter),
      submit,
      h("button.text-btn", { type: "button", onclick: () => void sheet.close().then(() => resolve(false)) }, "Avbryt"),
    );
    const sheet = openSheet(content, () => resolve(false));
  });
}
