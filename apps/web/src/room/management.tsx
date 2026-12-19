import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { RoomView } from "@whoswiser/shared";

export type RoomAction = { type: "kick"; name: string } | { type: "leave" } | { type: "cancel" };
export type Sheet = RoomAction | { type: "players" | "rename" | "ballot" };

export function Dialog({ kind, close, children }: { kind: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    dialog.querySelector<HTMLInputElement>("input[type=text]")?.select();
    return () => dialog.close();
  }, []);
  return <dialog className={"sofa-" + kind} aria-labelledby={kind === "ballot" ? "vote-heading" : kind === "name" ? "name-heading" : "manage-heading"}
    ref={ref} onCancel={close}>{children}</dialog>;
}

export function Players({ view, set }: { view: RoomView; set: (sheet?: Sheet) => void }) {
  return <>
    <header><h2 id="manage-heading">Spelare</h2><button className="sofa-link" onClick={() => set()}>Stäng</button></header>
    <ul>{view.players.map(({ name }) => <li key={name}>
      <span>{name}{name === view.you && " (du)"}</span>
      {name !== view.you && <button className="sofa-link" aria-label={"Ta bort " + name} onClick={() => set({ type: "kick", name })}>Ta bort</button>}
    </li>)}</ul>
  </>;
}

export function Confirm({ action, submit, close }: { action: RoomAction; submit: () => Promise<void>; close: () => void }) {
  const [busy, setBusy] = useState(false);
  const [heading, description, accept, decline] = action.type === "kick"
    ? ["Ta bort " + action.name + "?", "Spelaren förlorar sina poäng och kan inte återvända till rummet från samma webbläsare.", "Ta bort", "Avbryt"]
    : action.type === "cancel"
    ? ["Avbryt quizet?", "Alla går tillbaka till lobbyn och poängen nollställs. Ni behåller era namn, rumskoden och tv-anslutningen.", "Avbryt quiz", "Fortsätt spela"]
    : ["Lämna quizet?", "Dina poäng försvinner. De andra kan fortsätta spela.", "Lämna quizet", "Stanna kvar"];
  return <>
    <h2 id="manage-heading">{heading}</h2><p>{description}</p>
    <div className="sofa-actions">
      <button className="sofa-link" onClick={close}>{decline}</button>
      <button className="sofa-cta" disabled={busy} onClick={async () => { setBusy(true); await submit(); close(); }}>{accept}</button>
    </div>
  </>;
}
