import { useEffect, useState } from "react";
import type { RoomView, RoomVote } from "@whoswiser/shared";
import { useLocale } from "../locale";
import { Ballot } from "./ballot";
import { arrow } from "../ui/playroom";
import { Dialog } from "./management";

type GuestControlsProps = {
  view: RoomView;
  voting: boolean;
  leave: () => Promise<void>;
  vote: (vote: RoomVote) => void;
};

export function GuestControls({ view, leave, vote, voting }: GuestControlsProps) {
  const { t } = useLocale();
  const [dialog, setDialog] = useState<"leave" | "ballot">();
  const [leaving, setLeaving] = useState(false);
  const close = () => setDialog(undefined);
  const ballot = view.phase === "lobby" && view.voting;
  useEffect(() => {
    if (!ballot && dialog === "ballot") setDialog(undefined);
  }, [ballot, dialog]);
  return <footer>
    {ballot && <button className="sofa-cta" disabled={voting} aria-live="polite" onClick={() => setDialog("ballot")}>
      {voting ? t("Sparar röst …", "Saving vote…") : ballot.mine ? t("Ändra min röst", "Change my vote") : t("Rösta på quizet", "Vote on the quiz")}{!voting && arrow}
    </button>}
    {view.phase === "finished" && <p>{t("Stanna kvar så är du med när värden startar nästa omgång.", "Stay here to join the next game when the host starts it.")}</p>}
    <button className="sofa-link" onClick={() => setDialog("leave")}>{t("Lämna quizet", "Leave quiz")}</button>
    {dialog === "ballot" && ballot && <Dialog kind="ballot" close={close}>
      <Ballot voting={ballot} submit={vote} close={close} />
    </Dialog>}
    {dialog === "leave" && <Dialog kind="leave" close={close}>
      <h2 id="leave-heading">{t("Lämna quizet?", "Leave the quiz?")}</h2>
      <p>{t("Dina poäng försvinner. De andra kan fortsätta spela.", "You’ll lose your points. Everyone else can keep playing.")}</p>
      <div className="sofa-actions">
        <button className="sofa-link" onClick={close}>{t("Stanna kvar", "Stay")}</button>
        <button className="sofa-cta" disabled={leaving} onClick={async () => {
          setLeaving(true);
          await leave();
          setLeaving(false);
          close();
        }}>{leaving ? t("Lämnar …", "Leaving…") : t("Lämna quizet", "Leave quiz")}</button>
      </div>
    </Dialog>}
  </footer>;
}
