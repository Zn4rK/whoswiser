import { useState } from "react";
import type { ReportReason, ReportRequest, ReportResult } from "@whoswiser/shared";
import { Sheet, toast } from "../ui/components";
import { haptic } from "../ui/haptics";

const REASONS: [ReportReason, string][] = [
  ["wrong_answer", "Fel svar"],
  ["multiple_correct", "Flera svar kan vara rätt"],
  ["outdated", "Inaktuell"],
  ["unclear", "Otydlig fråga"],
  ["typo", "Stavfel"],
];
const NOTE_LIMIT = 280;

export function ReportSheet({ questionId, send, close }: {
  questionId: string; send: (report: ReportRequest) => Promise<ReportResult>; close: (sent: boolean) => void;
}) {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit() {
    if (!reason || busy) return;
    setBusy(true);
    try {
      const result = await send({ questionId, reason, note: note.trim() || undefined });
      toast(result.accepted ? "Tack! Rapporten är skickad." : "Du har redan rapporterat den här frågan.");
      haptic("tap");
      close(true);
    } catch {
      toast("Det gick inte att skicka. Försök igen.");
      setBusy(false);
    }
  }
  const cancel = () => { if (!busy) close(false); };
  return <Sheet label="Rapportera frågan" onClose={cancel}>
    <form className="report" onSubmit={e => { e.preventDefault(); void submit(); }}>
      <h2 className="display">Rapportera frågan</h2>
      <p className="muted">Vad är fel? Vi granskar alla rapporter. Frågor med flera rapporter pausas tills de är kontrollerade.</p>
      <div className="report-reasons" role="radiogroup" aria-label="Anledning">
        {REASONS.map(([value, label]) => <button key={value} type="button" role="radio" className="report-reason"
          aria-checked={reason === value} onClick={() => { setReason(value); haptic("tap"); }}>{label}</button>)}
      </div>
      <textarea className="field report-note" maxLength={NOTE_LIMIT} rows={2} placeholder="Berätta gärna mer (valfritt)"
        aria-label="Kommentar" value={note} onChange={e => setNote(e.target.value)}/>
      <p className="report-foot"><span className="muted">Kommentaren visas bara för granskarna.</span>
        <span className="muted">{note.length}/{NOTE_LIMIT}</span></p>
      <button type="submit" className="btn" disabled={!reason || busy}>Skicka rapport</button>
      <button type="button" className="text-btn" disabled={busy} onClick={cancel}>Avbryt</button>
    </form>
  </Sheet>;
}
