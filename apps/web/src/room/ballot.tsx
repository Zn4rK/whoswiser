import { Fragment, useLayoutEffect, useRef, useState } from "react";
import { MIXED_CATEGORY, TOPIC_INTRO_MS, yearQuizTitle, type RoomView, type RoomVote } from "@whoswiser/shared";
import { useLocale } from "../locale";
import { checkIcon, svg } from "../ui/dom";
import { Piece } from "../ui/owl";
import { SubjectModel } from "../ui/topic-art";
import couch from "../../../../brand/play-sofa.webp";

type Voting = NonNullable<RoomView["voting"]>;
const plusIcon = svg(<><circle cx="12" cy="12" r="10"/><path d="M7 12h10M12 7v10"/></>);
const editIcon = svg(<path d="M12 5H6a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-6M9 15l.8-3.7 8.5-8.5a2 2 0 0 1 2.9 2.9l-8.5 8.5L9 15Zm7.8-10.7 2.9 2.9"/>);

export function QuizSummary({ quiz, total }: { quiz: NonNullable<RoomView["quiz"]>; total: number }) {
  const { t, language, questions } = useLocale();
  const year = quiz.kind === "2026";
  return <div className="sofa-poll" role="status">
    <div>
      {year ? <SubjectModel category="Vardag och traditioner"/> : editIcon}
      <strong dir="auto">{year ? yearQuizTitle(language) : quiz.title}</strong>
    </div>
    <span>{questions(total)} · {year ? t("Sverige och världen", "Sweden and the world") : t("Värdens quiz", "Host’s quiz")}</span>
  </div>;
}

export function VoteSummary({ voting, total }: { voting: Voting; total: number }) {
  const { t, category: label, questions } = useLocale();
  const leaders = voting.leaders.slice(0, 3);
  return <div className="sofa-poll">
    <div>
      <SubjectModel category={leaders[0]?.category ?? MIXED_CATEGORY}/>
      <span>{leaders.length ? leaders.map(({ category, votes }, i) => <Fragment key={category}>
        {i > 0 && " · "}<strong>{label(category)}</strong>&nbsp;({votes})
      </Fragment>) : <strong>{label(MIXED_CATEGORY)}</strong>}</span>
    </div>
    <span>{questions(total)} · {voting.voters}{t(" har röstat", " voted")}</span>
  </div>;
}

// Only the TV and native host receive every lobby update. Each guest sees their own confirmed vote.
export function MyVote({ vote }: { vote: RoomVote }) {
  const { t, category, questions } = useLocale();
  return <div className="sofa-voted" role="status">
    <strong>{checkIcon}{t("Din röst är sparad", "Vote saved")}</strong>
    <div>
      {vote.count && <span>{questions(vote.count)}</span>}
      {vote.categories.map(name => <span key={name}><SubjectModel category={name}/>{category(name)}</span>)}
    </div>
  </div>;
}

/** Keep the draft private until the player saves, even while votes come in. */
export function Ballot({ voting, submit, close }: {
  voting: Voting; submit: (vote: RoomVote) => void; close: () => void;
}) {
  const { t, category, language } = useLocale();
  const [selected, setSelected] = useState(() => new Set<string>(voting.mine?.categories));
  const [preview, setPreview] = useState<{ name: string; endsAt: number }>();
  // A number is a preset, a string is a draft in the custom field, null skips this choice.
  const [count, setCount] = useState<number | string | null>(() => {
    const saved = voting.mine?.count;
    return saved && voting.counts.includes(saved) ? saved : saved?.toString() ?? null;
  });
  const field = useRef<HTMLInputElement>(null);
  const custom = typeof count === "string";
  const valid = !custom || (/^\d+$/.test(count) && Number(count) >= 1 && Number(count) <= voting.maxCount);
  const showError = !valid && count !== "";
  const empty = !selected.size && count === null;
  const canSave = valid && (!empty || !!voting.mine);
  const names = [...voting.categories].sort((a, b) =>
    a === MIXED_CATEGORY ? -1 : b === MIXED_CATEGORY ? 1 : category(a).localeCompare(category(b), language));

  // On phones the software keyboard can cover the bottom of a 100dvh dialog.
  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    const dialog = field.current?.closest("dialog");
    if (!viewport || !dialog) return;
    const fit = () => {
      dialog.style.setProperty("--ballot-height", viewport.height + "px");
      dialog.style.setProperty("--ballot-top", viewport.offsetTop + "px");
      if (document.activeElement === field.current) field.current?.scrollIntoView({ block: "nearest" });
    };
    fit();
    viewport.addEventListener("resize", fit);
    viewport.addEventListener("scroll", fit);
    return () => {
      viewport.removeEventListener("resize", fit);
      viewport.removeEventListener("scroll", fit);
    };
  }, []);

  function toggle(name: string) {
    const next = new Set(selected);
    if (!next.delete(name)) {
      if (name === MIXED_CATEGORY) next.clear();
      else next.delete(MIXED_CATEGORY);
      next.add(name);
    }
    setPreview({ name, endsAt: performance.now() + TOPIC_INTRO_MS });
    setSelected(next);
  }
  return <form onSubmit={event => {
    event.preventDefault();
    if (!canSave) return;
    submit({ categories: [...selected], count: count === null ? null : Number(count) });
    close();
  }}>
    <header>
      <button className="sofa-link" type="button" onClick={close}>{t("Avbryt", "Cancel")}</button>
      <h2 id="ballot-heading">{t("Din röst", "Your vote")}</h2>
      <button className="sofa-link" type="button" onClick={() => {
        setSelected(new Set());
        setCount(null);
        setPreview(undefined);
      }}>{t("Rensa", "Clear")}</button>
    </header>
    <div className="sofa-vote-body">
      <div className="feature-heading mode-sofa">
        <div><h3>{t("Flest röster vinner", "The top choices win")}</h3><p>{t("Välj antal frågor, ämnen eller båda.", "Choose the number of questions, categories or both.")}</p></div>
        <Piece src={couch} clip="sofa"/>
      </div>
      <h3 id="count-heading">{t("Antal frågor", "Number of questions")}</h3>
      <div className="sofa-counts" role="group" aria-labelledby="count-heading">
        {voting.counts.map(n => <button key={n} type="button" aria-pressed={count === n}
          onClick={() => setCount(count === n ? null : n)}>{n}</button>)}
      </div>
      <div className="sofa-custom">
        <button type="button" aria-pressed={custom} onClick={() => {
          setCount(custom ? null : "");
          if (!custom) field.current?.focus();
        }}>{custom ? checkIcon : plusIcon}{t("Eget antal", "Custom")}</button>
        <input ref={field} type="text" inputMode="numeric" enterKeyHint="done" autoComplete="off"
          placeholder={"1–" + voting.maxCount} aria-label={t("Eget antal frågor", "Custom question count")} aria-invalid={showError}
          aria-describedby={showError ? "count-error" : undefined}
          value={custom ? count : ""} onChange={event => setCount(event.target.value)} />
      </div>
      {showError && <p id="count-error" role="alert">{t(`Ange ett heltal mellan 1 och ${voting.maxCount}.`, `Enter a whole number between 1 and ${voting.maxCount}.`)}</p>}
      <h3 className="sofa-subjects" id="topics-heading">{t("Ämnen", "Categories")}
        <span aria-live="polite">{selected.has(MIXED_CATEGORY) ? category(MIXED_CATEGORY) : selected.size + t(" av 3 valda", " of 3 selected")}</span>
      </h3>
      <p>{t("Blandat ger frågor från alla ämnen.", "Mixed includes questions from all categories.")}</p>
      <div className="sofa-categories" role="group" aria-labelledby="topics-heading">{names.map(name =>
        <button type="button" key={name} onClick={() => toggle(name)} aria-label={category(name)}
          aria-pressed={selected.has(name)} disabled={!selected.has(name) && selected.size === 3 && name !== MIXED_CATEGORY}>
          <SubjectModel category={name} endsAt={preview?.name === name ? preview.endsAt : undefined}/>
          {category(name)}
          {selected.has(name) && <span className="sofa-check" aria-hidden="true">{checkIcon}</span>}
        </button>)}</div>
    </div>
    <div className="sofa-save">
      <button className="sofa-cta" disabled={!canSave}>{empty && voting.mine ? t("Ta bort min röst", "Remove my vote") : t("Spara min röst", "Save my vote")}{checkIcon}</button>
    </div>
  </form>;
}
