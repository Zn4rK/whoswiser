import { useEffect, useState, type ReactNode } from "react";
import type { RoomView, RoomVote } from "@whoswiser/shared";
import type { CastControls } from "./cast";
import { Back, Entry } from "./views";
import { Ballot } from "./ballot";
import { Confirm, Dialog, Players, type Sheet, type RoomAction } from "./management";

export type Action = RoomAction | { type: "participation"; play: boolean; name?: string } | { type: "rematch" };
export type ControlsProps = {
  view: RoomView;
  host: boolean;
  cast?: CastControls;
  create: () => void;
  next: () => void;
  vote: (vote: RoomVote) => void;
  update: (action: Action) => Promise<boolean>;
  notice: (message: string) => void;
};

function Link({ children, click }: { children: ReactNode; click: () => void }) {
  return <button className="sofa-link" onClick={click}>{children}</button>;
}

function Next({ view, click }: { view: RoomView; click: () => void }) {
  const [reading, setReading] = useState(view.phase === "reveal");
  useEffect(() => {
    if (!reading) return;
    const id = setTimeout(() => setReading(false), 1500);
    return () => clearTimeout(id);
  }, [reading]);
  return <button className="sofa-cta" disabled={reading || !view.players.length} onClick={click}>
    {view.phase === "lobby" ? "Starta quizet" : view.index === view.total - 1 ? "Visa resultat" : "Nästa fråga"}
  </button>;
}

export function Controls({ view, host, cast, next, create, update, vote, notice }: ControlsProps) {
  const [sheet, set] = useState<Sheet>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const close = () => { set(undefined); setError(""); };
  const voting = view.voting;
  const lobby = view.phase === "lobby";
  const finished = view.phase === "finished";
  const playing = !lobby && !finished;

  useEffect(() => {
    if (!sheet) return;
    if ((sheet.type === "kick" && !view.players.some(p => p.name === sheet.name)) ||
        (sheet.type === "cancel" && !playing) ||
        (sheet.type === "leave" && !view.you) ||
        ((sheet.type === "ballot" || sheet.type === "rename") && (!lobby || !view.you))) close();
  }, [view, sheet, lobby, playing]);

  const castButtons = cast && <>
    {cast.shown !== view.code && <Link click={() => void cast.start(view.code).catch(() => notice("Kunde inte casta. Öppna tv-vyn i stället."))}>
      {cast.stop ? "Visa rummet på tv" : "Casta till tv"}
    </Link>}
    {cast.stop && <Link click={cast.stop}>Stoppa cast</Link>}
  </>;
  const players = view.players.some(p => p.name !== view.you) &&
    <Link click={() => set({ type: "players" })}>Spelare ({view.players.length})</Link>;
  const ballot = voting && view.you && <button className="sofa-cta" onClick={() => set({ type: "ballot" })}>
    {voting.mine ? "Ändra min röst" : "Rösta på quizet"}
  </button>;
  let dialog: ReactNode;
  if (sheet?.type === "rename") {
    dialog = <Dialog kind="name" close={close}>
      <Entry label="Ditt namn i rummet" submit="Spara namn" initial={view.you ?? ""} send={async name => {
        if (await update({ type: "participation", play: true, name })) close();
        else setError("Kontrollera att namnet är ledigt och försök igen.");
      }} />
      <p role="alert">{error}</p>
      <Link click={close}>Avbryt</Link>
    </Dialog>;
  } else if (sheet?.type === "ballot" && voting) {
    dialog = <Dialog kind="ballot" close={close}><Ballot voting={voting} submit={vote} close={close} /></Dialog>;
  } else if (sheet && (sheet.type === "kick" || sheet.type === "cancel" || sheet.type === "leave" || sheet.type === "players")) {
    dialog = <Dialog key={sheet.type} kind="manage" close={close}>
      {sheet.type === "players" ? <Players view={view} set={set} /> :
        <Confirm action={sheet as RoomAction} close={close} submit={async () => { await update(sheet as RoomAction); }} />}
    </Dialog>;
  }

  return <>
    <footer>
      {!host && view.you && <>
        {lobby && ballot}
        {finished && <p>Stanna kvar så är du med när värden startar nästa omgång.</p>}
        <Link click={() => set({ type: "leave" })}>Lämna quizet</Link>
      </>}
      {host && (finished ? <>
        <button className="sofa-cta" onClick={() => update({ type: "rematch" })}>Spela igen</button>
        {players}<Link click={create}>Skapa nytt rum</Link>{castButtons}<Back />
      </> : <>
        {lobby && <>
          <label className="sofa-join"><input type="checkbox" checked={!!view.you} disabled={busy}
            onChange={async event => {
              setBusy(true);
              await update({ type: "participation", play: event.target.checked });
              setBusy(false);
            }} />Jag spelar också</label>
          {view.you && <Link click={() => set({ type: "rename" })}>Byt namn</Link>}
          {ballot}
        </>}
        <a className="sofa-link" href={"/tv/" + view.code} target="_blank" rel="noopener">Öppna tv-vyn ↗</a>
        {castButtons}{players}
        {playing && <Link click={() => set({ type: "cancel" })}>Avbryt quiz</Link>}
        {view.phase !== "question" && <Next key={view.phase + view.index} view={view} click={next} />}
      </>)}
    </footer>
    {dialog}
  </>;
}
