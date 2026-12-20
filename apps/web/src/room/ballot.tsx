import { useState } from "react";
import { MIXED_CATEGORY, TOPIC_INTRO_MS, type RoomView, type RoomVote } from "@whoswiser/shared";
import { checkIcon, crossIcon } from "../ui/dom";
import { subjectIcon } from "../ui/subjects";
import { SubjectModel } from "./subject-model";

type Voting = NonNullable<RoomView["voting"]>;

export function VoteSummary({ voting, total }: { voting: Voting; total: number }) {
  const leaders = voting.leaders.length ? voting.leaders.map(({ category }) => category) : [MIXED_CATEGORY];
  return <div className="sofa-poll">
    <strong>{leaders.map(category => <span key={category}>{subjectIcon(category)}{category}</span>)}</strong>
    <span>{total}{total === 1 ? " fråga" : " frågor"} · {voting.voters} har röstat</span>
  </div>;
}

// Only the TV and native host receive every lobby update. Each guest sees their own confirmed vote.
export function MyVote({ vote }: { vote: RoomVote }) {
  return <div className="sofa-voted" role="status">
    <strong>{checkIcon}Din röst är sparad</strong>
    <div>{vote.categories.map(name => <span key={name}>{subjectIcon(name)}{name}</span>)}
      {vote.count && <span>{vote.count}{vote.count === 1 ? " fråga" : " frågor"}</span>}
    </div>
  </div>;
}

/** Keep the draft private until the player saves, even while votes come in. */
export function Ballot({ voting, submit, close }: {
  voting: Voting; submit: (vote: RoomVote) => void; close: () => void;
}) {
  const [selected, setSelected] = useState(() => new Set<string>(voting.mine?.categories));
  const [preview, setPreview] = useState<{ name: string; endsAt: number }>();
  // A number is a preset, a string is a draft in the custom field.
  const [count, setCount] = useState<number | string>(() => {
    const saved = voting.mine?.count;
    return saved && voting.counts.includes(saved) ? saved : saved?.toString() ?? "";
  });
  const empty = !selected.size && !count;
  const names = [...voting.categories].sort((a, b) =>
    a === MIXED_CATEGORY ? -1 : b === MIXED_CATEGORY ? 1 : a.localeCompare(b, "sv"));
  function toggle(name: string) {
    const next = new Set(selected);
    if (!next.delete(name)) {
      if (name === MIXED_CATEGORY) next.clear();
      else next.delete(MIXED_CATEGORY);
      next.add(name);
      setPreview({ name, endsAt: performance.now() + TOPIC_INTRO_MS });
    }
    setSelected(next);
  }
  return <form onSubmit={event => {
    event.preventDefault();
    submit({ categories: [...selected], count: count ? Number(count) : null });
    close();
  }}>
    <header>
      <h2 id="ballot-heading">Rösta på quizet</h2>
      <button type="button" onClick={close} aria-label="Stäng">{crossIcon}</button>
    </header>
    <div className="sofa-vote-body">
      <h3>Hur många frågor?</h3>
      <div className="sofa-counts">
        {voting.counts.map(n => <button key={n} type="button" aria-pressed={count === n}
          onClick={() => setCount(count === n ? "" : n)}>{n}</button>)}
      </div>
      <label className="sofa-custom">Eget antal
        <input type="number" min={1} max={voting.maxCount} inputMode="numeric"
          placeholder={"1–" + voting.maxCount} aria-label="Eget antal frågor"
          value={typeof count === "string" ? count : ""} onChange={event => setCount(event.target.value)} />
      </label>
      <h3 className="sofa-subjects">Vilka ämnen?
        <span aria-live="polite">{selected.has(MIXED_CATEGORY) ? MIXED_CATEGORY : selected.size + " / 3"}</span>
      </h3>
      <p>Välj Blandat eller upp till tre favoriter.</p>
      <div className="sofa-categories">{names.map(name =>
        <button type="button" key={name} onClick={() => toggle(name)} aria-label={name}
          aria-pressed={selected.has(name)} disabled={!selected.has(name) && selected.size === 3 && name !== MIXED_CATEGORY}>
          {selected.has(name) && preview?.name === name
            ? <SubjectModel category={name} endsAt={preview.endsAt}/> : subjectIcon(name)}{name}
          <span className="sofa-check" aria-hidden="true">{checkIcon}</span>
        </button>)}</div>
    </div>
    <div className="sofa-save">
      <button className="sofa-link" type="button" onClick={() => { setSelected(new Set()); setCount(""); }}>Rensa</button>
      <button className="sofa-cta" disabled={empty && !voting.mine}>{empty && voting.mine ? "Ta bort min röst" : "Spara min röst"}</button>
    </div>
  </form>;
}
