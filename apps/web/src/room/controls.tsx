import { useState } from "react";
import type { RoomView, RoomVote } from "@whoswiser/shared";
import { Ballot } from "./ballot";
import { Dialog } from "./management";

type GuestControlsProps = {
  view: RoomView;
  leave: () => Promise<void>;
  vote: (vote: RoomVote) => void;
};

export function GuestControls({ view, leave, vote }: GuestControlsProps) {
  const [dialog, setDialog] = useState<"leave" | "ballot">();
  const [leaving, setLeaving] = useState(false);
  const close = () => setDialog(undefined);
  const ballot = view.phase === "lobby" && view.voting;
  return <footer>
    {ballot && <button className="sofa-cta" onClick={() => setDialog("ballot")}>
      {ballot.mine ? "Ändra min röst" : "Rösta på quizet"}
    </button>}
    {view.phase === "finished" && <p>Stanna kvar så är du med när värden startar nästa omgång.</p>}
    <button className="sofa-link" onClick={() => setDialog("leave")}>Lämna quizet</button>
    {dialog === "ballot" && ballot && <Dialog kind="ballot" close={close}>
      <Ballot voting={ballot} submit={vote} close={close} />
    </Dialog>}
    {dialog === "leave" && <Dialog kind="leave" close={close}>
      <h2 id="leave-heading">Lämna quizet?</h2>
      <p>Dina poäng försvinner. De andra kan fortsätta spela.</p>
      <div className="sofa-actions">
        <button className="sofa-link" onClick={close}>Stanna kvar</button>
        <button className="sofa-cta" disabled={leaving} onClick={async () => {
          setLeaving(true);
          await leave();
          setLeaving(false);
          close();
        }}>Lämna quizet</button>
      </div>
    </Dialog>}
  </footer>;
}
