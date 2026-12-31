import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { LanguageContext, locales, localizeDocument, useLocale } from "../locale";
import { guestPreference, roomLocale, type Preference } from "./language";
import { APP_NAME, RoomCodeSchema, RoomTicketSchema, type RoomView } from "@whoswiser/shared";
import { safeStorage } from "../backend/storage";
import { duelCode } from "../site";
import { connectRoom, type Move, type Notice } from "./connection";
import { tvWakeLock } from "./awake";
import { castSounds } from "./sound";
import { MyVote, QuizSummary } from "./ballot";
import { GuestControls } from "./controls";
import { listenForRoom } from "./cast";
import { Board, Entry, Intro, LanguageChoice, Lobby, OpenRoomInApp, Stage } from "./views";
import { MapNotice } from "./map-round";
import { priorRun } from "./feedback";
import { DisplayVisible } from "../ui/owl";
import { TopicModels } from "../ui/topic-art";
import { css } from "../../styled-system/css";

const storage = safeStorage();
const languageKey = "whoswiser:question-language";
const ticketKey = (code: string) => "whoswiser:guest:" + code;
function ticketFor(code: string) {
  const previous = RoomTicketSchema.safeParse(storage.get(ticketKey(code)));
  if (previous.success) return previous.data;
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const ticket = Array.from(bytes, n => n.toString(16).padStart(2, "0")).join("");
  storage.set(ticketKey(code), ticket);
  return ticket;
}

// Allow the screen to use the largest type that fits, also after font loading or a long list of names.
function fitTV(root: HTMLElement) {
  const section = root.querySelector("main section");
  if (!(section instanceof HTMLElement)) return;
  section.style.removeProperty("font-size");
  const height = root.clientHeight * .915;
  // A new name or vote can add a row. Scale only the left column in the
  // two-column lobby so the code stays in the same place while someone scans.
  const party = section.querySelector<HTMLElement>(".sofa-party");
  if (party) {
    party.style.removeProperty("font-size");
    if (getComputedStyle(section).display === "grid") fitContent(party, height, party.clientWidth);
  }
  fitContent(section, height, root.clientWidth * .95);
}

function fitContent(section: HTMLElement, height: number, width: number) {
  if (section.offsetHeight <= height && section.scrollWidth <= width) return;
  let low = .4, high = 1;
  for (let step = 0; step < 7; step++) {
    const mid = (low + high) / 2;
    section.style.fontSize = mid + "em";
    if (section.offsetHeight > height || section.scrollWidth > width) high = mid;
    else low = mid;
  }
  section.style.fontSize = low + "em";
}

function Welcome({ room, cancelled }: { room: RoomView; cancelled: boolean }) {
  const { t } = useLocale();
  const mine = room.voting?.mine;
  return <Intro lobby code={room.code}>
    <h2>{t("Välkommen", "Welcome")}, {room.you}!</h2>
    <p>{cancelled ? t("Värden avbröt quizet. Du är kvar i rummet.", "The host stopped the quiz. You’re still in the room.") : t("Första frågan dyker upp här när värden startar.", "The first question will appear here when the host starts the quiz.")}</p>
    {room.maps && <MapNotice/>}
    {room.quiz ? <QuizSummary quiz={room.quiz} total={room.total} /> : mine ? <MyVote vote={mine} /> : room.voting &&
      <p className="sofa-hint">{t("Rösta på ämnen och antal frågor medan du väntar.", "Vote for categories and the number of questions while you wait.")}</p>}
  </Intro>;
}

type RoomProps = { root: HTMLElement; mode: "tv" | "play" | "cast"; code?: string };
type Session = { room: RoomView; cancelled: boolean; deadline: number; run: number };
const noTick = () => {};

export function Room({ root, mode, code: initial }: RoomProps) {
  const receiver = mode === "cast";
  const guest = mode === "play";
  const tv = !guest;
  const requestedCode = useRef("");
  const [code, setCode] = useState("");
  const [session, render] = useState<Session>();
  const [ended, setEnded] = useState<"" | "expired" | "unauthorized" | "kicked" | "left">("");
  const [closed, setClosed] = useState(false);
  const [castVisible, setCastVisible] = useState(true);
  const [notice, say] = useState<Notice | "code" | "cast" | "leave">("");
  const [pending, setPending] = useState<Move>();
  const { language: fallback } = useLocale();
  const [language, setLanguage] = useState(() => guestPreference(storage.get(languageKey), fallback));
  const room = session?.room;
  const display = roomLocale(guest, room, language, fallback);
  const { t } = locales[display];
  const choose = (next: Preference) => {
    storage.set(languageKey, next);
    setLanguage(next);
  };
  const awake = useRef<ReturnType<typeof tvWakeLock> | undefined>(undefined);
  const [sounds] = useState(() => receiver ? castSounds() : undefined);
  const active = useRef<Session | undefined>(undefined);
  const connection = useRef<ReturnType<typeof connectRoom> | undefined>(undefined);

  function show(view: RoomView, initial: boolean) {
    const last = active.current, previous = last?.room;
    const sameGame = previous?.game === view.game;
    const cancelled = sameGame ? last!.cancelled : view.phase === "lobby" &&
      (previous?.phase === "question" || previous?.phase === "reveal");
    const q = view.question;
    // Keep the intro anchored through count updates and acknowledgements.
    // After sleep the server can shorten the remaining time but never extend it.
    const sameQuestion = q && sameGame && previous.index === view.index && previous.question?.startsAt === q.startsAt;
    const serverDeadline = q && view.phase === "question"
      ? performance.now() + (q.startsAt + q.timeLimitMs - view.serverNow) : 0;
    const deadline = sameQuestion && view.phase === "question"
      ? initial ? Math.min(last!.deadline, serverDeadline) : last!.deadline
      : serverDeadline;
    active.current = { room: view, cancelled, deadline, run: priorRun(view, last) };
    sounds?.update(view, previous);
    if (view.phase === "finished") awake.current?.stop();
    else awake.current?.activity();
    if (!sameGame || previous.index !== view.index) root.scrollTop = 0;
    render(active.current);
  }

  function disconnect() {
    requestedCode.current = "";
    connection.current?.stop();
    connection.current = undefined;
    active.current = undefined;
    awake.current?.stop();
    setPending(undefined);
    render(undefined);
    say("");
  }

  function open(raw: string) {
    const parsed = RoomCodeSchema.safeParse(raw);
    if (!parsed.success) return say("code");
    // Cast can resend the same code with a sound update before the first snapshot.
    if (parsed.data === requestedCode.current) return;
    disconnect();
    requestedCode.current = parsed.data;
    setEnded("");
    setCode(parsed.data);
    if (!receiver) history.replaceState(null, "", "/" + mode + "/" + parsed.data);
  }

  function end(message: typeof ended, left = false) {
    if (left) storage.set(ticketKey(code), "");
    disconnect();
    setCode("");
    setEnded(message);
    if (!receiver) history.replaceState(null, "", "/" + mode);
  }

  useLayoutEffect(() => {
    localizeDocument(display);
    document.title = t("Soffquiz", "Couch Quiz") + " · " + APP_NAME;
  }, [display, t]);

  useLayoutEffect(() => {
    root.className = "sofa " + (tv ? "tv" : "phone");

    if (tv) {
      awake.current = tvWakeLock(root);
      const resize = () => fitTV(root);
      const observer = new MutationObserver(resize);
      observer.observe(root.querySelector("main")!, { subtree: true, childList: true });
      window.addEventListener("resize", resize);
      document.fonts?.addEventListener("loadingdone", resize);
      return () => {
        observer.disconnect();
        window.removeEventListener("resize", resize);
        document.fonts?.removeEventListener("loadingdone", resize);
        awake.current?.dispose();
      };
    }
  }, [root, tv]);

  useEffect(() => {
    if (receiver) {
      listenForRoom((roomCode, sound) => {
        sounds?.setEnabled(sound);
        open(roomCode);
      }, () => {
        disconnect();
        sounds?.setEnabled(false);
        awake.current?.dispose();
        setClosed(true);
      }, () => say("cast"), visible => {
        setCastVisible(visible);
        awake.current?.castVisibility(visible);
        connection.current?.castVisibility(visible);
      });
    } else if (initial) open(initial);
  }, []);

  useEffect(() => {
    if (closed || !code) return;
    const socket = connectRoom({
      code, ticket: guest ? ticketFor(code) : undefined, show, onPending: setPending, notice: say,
      expired: () => end("expired"),
      unauthorized: () => end("unauthorized"),
      removed: kicked => end(kicked ? "kicked" : "left", !kicked),
    });
    connection.current = socket;
    return socket.stop;
  }, [code, closed]);

  async function leave() {
    const view = active.current?.room;
    if (!view?.you) return;
    say("");
    try {
      const response = await fetch("/api/rooms/" + code + "/leave", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Room-Ticket": ticketFor(code) },
        signal: AbortSignal.timeout(10_000),
        body: JSON.stringify({ game: view.game }),
      });
      if (!response.ok) throw new Error();
      // The WebSocket may already have confirmed the departure.
      if (active.current?.room.code === code) end("left", true);
    } catch {
      if (active.current?.room.code === code) say("leave");
    }
  }

  if (closed) return null;
  const messages = {
    "": "",
    expired: t("Rummet finns inte längre.", "This room has expired."),
    unauthorized: t("Kunde inte ansluta till rummet.", "Couldn’t connect to the room."),
    kicked: t("Värden tog bort dig från quizet.", "The host removed you from the quiz."),
    left: t("Du har lämnat quizet.", "You left the quiz."),
    code: t("Ange de sex tecknen som visas på tv:n.", "Enter the six characters shown on the TV."),
    cast: t("Det gick inte att starta Google Cast.", "Couldn’t start Google Cast."),
    leave: t("Kunde inte lämna quizet. Försök igen.", "Couldn’t leave the quiz. Try again."),
    reconnect: t("Återansluter …", "Reconnecting…"),
    ballot: t("Välj upp till tre ämnen eller Blandat och kontrollera antalet frågor.", "Choose up to three categories or Mixed and check the number of questions."),
    taken: t("Namnet är upptaget. Välj ett annat.", "That name is taken. Try another one."),
    full: t("Rummet är fullt.", "This room is full."),
    started: t("Spelet har redan börjat.", "The game has already started."),
    invalidName: t("Ange ett namn med 1–16 tecken.", "Enter a name with 1–16 characters."),
  };
  let content: ReactNode;
  if (ended) content = <Intro tv={tv}><h2>{messages[ended]}</h2>
    {receiver ? <p>{t("Välj ett rum på mobilen.", "Choose a room on your phone.")}</p> : <a className="sofa-link" href={"/" + mode}>{t("Gå till ett annat rum", "Join another room")}</a>}
  </Intro>;
  else if (!room) {
    if (code) content = <Intro tv={tv}><p>{t("Ansluter …", "Connecting…")}</p></Intro>;
    else if (receiver) content = <Intro tv><p>{t("Välj ett rum på mobilen.", "Choose a room on your phone.")}</p></Intro>;
    else content = <Intro tv={tv} ticket>
      <p>{tv ? t("Ange koden från värdens app för att visa quizet här.", "Enter the code from the host’s app to show the quiz here.") : t("Hämta rumskoden från tv:n eller den som leder quizet.", "Find the room code on the TV or ask the host.")}</p>
      <Entry code label={t("Rumskod", "Room code")} submit={tv ? t("Visa på skärmen", "Show quiz") : t("Gå vidare", "Continue")}
        send={input => {
          const invite = guest && duelCode(input);
          if (invite) location.assign("/join/" + invite);
          else open(input);
        }} />
      <a className="sofa-link" href="/">{t("Till startsidan", "Back to home")}</a>
    </Intro>;
  } else if (guest && !room.you && room.phase === "lobby") {
    content = <Intro code={code}>
      {room.quiz && <QuizSummary quiz={room.quiz} total={room.total}/>}
      {room.maps && <MapNotice/>}
      <Entry pending={pending?.type === "join"} label={t("Vad heter du?", "What’s your name?")} submit={t("Hoppa in", "Join quiz")} send={name => connection.current?.send({ type: "join", name, mapSupport: true, ...(language && { language }) })}>
        <LanguageChoice value={language} onChange={choose} disabled={pending?.type === "join"} />
        {room.quiz?.kind === "custom" && <p className="sofa-hint">{t("Värdens egna frågor visas på originalspråket.", "The host’s questions stay in their original language.")}</p>}
      </Entry>
      {pending?.type !== "join" && <OpenRoomInApp code={code}/>}
    </Intro>;
  } else if (room.phase === "finished") content = <Board room={room} tv={tv} />;
  else if (guest && !room.you) content = <Intro code={code}>
    <p>{messages.started}</p>
    <OpenRoomInApp code={code}/>
    <a className="sofa-link" href="/play">{t("Välj ett annat rum", "Choose another room")}</a>
  </Intro>;
  else if (room.phase === "lobby") content = guest ? <Welcome room={room} cancelled={session.cancelled} /> : <Lobby room={room} />;
  else content = <Stage key={room.code + "-" + room.game + "-" + room.index} room={room} tv={tv}
    deadline={session.deadline} run={session.run} onTick={sounds?.tick ?? noTick}
    pendingPin={pending?.type === "pin"}
    onPin={({ x, y }) => connection.current?.send({ type: "pin", game: room.game, index: room.index, x, y })}
    pendingAnswer={pending?.type === "answer" ? pending.choice : null}
    answer={choice => connection.current?.send({ type: "answer", game: room.game, index: room.index, choice })} />;

  return <LanguageContext value={display}>
    <DisplayVisible value={castVisible}>
      <TopicModels active={!!room && room.phase !== "finished" && (tv || !!room.you)}>
        <main>{content}</main>
        {guest && room?.you && <GuestControls key={room.code + "-" + room.game} view={room} leave={leave} voting={pending?.type === "vote"}
          vote={vote => connection.current?.send({ type: "vote", game: room.game, ...vote })} />}
      </TopicModels>
    </DisplayVisible>
    <div className={"sofa-notice " + css({ overflowWrap: "anywhere", textAlign: "center" })} role="alert">{messages[notice]}</div>
  </LanguageContext>;
}
