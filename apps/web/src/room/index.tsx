import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { APP_NAME, RoomCodeSchema, RoomTicketSchema, type RoomView } from "@whoswiser/shared";
import { safeStorage } from "../backend/storage";
import { connectRoom, type Move } from "./connection";
import { tvWakeLock } from "./awake";
import { castSounds } from "./sound";
import { MyVote } from "./ballot";
import { GuestControls } from "./controls";
import { listenForRoom } from "./cast";
import { Board, Entry, Intro, Lobby, Stage } from "./views";
import { css } from "../../styled-system/css";

const storage = safeStorage();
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
  const mine = room.voting?.mine;
  return <Intro lobby>
    <span className="sofa-tag">Rum {room.code}</span>
    <h2>Välkommen, {room.you}!</h2>
    <p>{cancelled ? "Värden avbröt quizet. Du är kvar i rummet." : "Första frågan dyker upp här när värden startar."}</p>
    {mine ? <MyVote vote={mine} /> :
      <p className="sofa-hint">Rösta på ämnen och antal frågor medan du väntar.</p>}
  </Intro>;
}

// Keep the illustrations mounted between questions. Only the margins move on TV.
const margins = <div className="sofa-margins" aria-hidden="true">
  <svg viewBox="0 0 120 150" fill="#EEE8FF" stroke="#B9A5F8" strokeWidth="6" strokeLinejoin="round">
    <g transform="rotate(-16 60 75)">
      <path d="M15 49C16-5 106-8 106 47C106 76 72 77 72 96H45C45 63 77 64 77 48C77 30 43 29 43 51Z"/>
      <circle cx="58" cy="123" r="14"/>
    </g>
  </svg>
  <svg viewBox="0 0 120 120" fill="#FFDC78">
    <path d="M43 0 72 37 120 43 82 73 76 120 47 82 0 76 37 47Z"/>
  </svg>
  <svg viewBox="0 0 144 116" fill="none" stroke="#88E1C5" strokeWidth="18" strokeLinecap="round" strokeLinejoin="round">
    <path d="m9 73 45-54 15 79 66-56"/>
  </svg>
  <svg viewBox="0 0 170 155" fill="none">
    <g transform="rotate(19 85 77)">
      <rect x="39" y="23" width="116" height="129" rx="18" fill="#CFBEFF"/>
      <rect x="25" y="10" width="116" height="129" rx="18" fill="#EEE8FF" stroke="#AC95F5" strokeWidth="4"/>
      <path d="M49 40h65M49 62h40" stroke="#C9B6FE" strokeWidth="10" strokeLinecap="round"/>
    </g>
  </svg>
</div>;

type RoomProps = { root: HTMLElement; mode: "tv" | "play" | "cast"; code?: string };
type Session = { room: RoomView; cancelled: boolean; deadline: number };
const noTick = () => {};

export function Room({ root, mode, code: initial }: RoomProps) {
  const receiver = mode === "cast";
  const guest = mode === "play";
  const tv = !guest;
  const requestedCode = useRef("");
  const [code, setCode] = useState("");
  const [session, render] = useState<Session>();
  const [ended, setEnded] = useState("");
  const [closed, setClosed] = useState(false);
  const [notice, say] = useState("");
  const [pending, setPending] = useState<Move>();
  const awake = useRef<ReturnType<typeof tvWakeLock> | undefined>(undefined);
  const [sounds] = useState(() => receiver ? castSounds() : undefined);
  const active = useRef<Session | undefined>(undefined);
  const connection = useRef<ReturnType<typeof connectRoom> | undefined>(undefined);

  function show(view: RoomView) {
    const last = active.current, previous = last?.room;
    if (previous && (view.game < previous.game || view.serverNow < previous.serverNow)) return;
    const sameGame = previous?.game === view.game;
    const cancelled = sameGame ? last!.cancelled : view.phase === "lobby" &&
      (previous?.phase === "question" || previous?.phase === "reveal");
    const q = view.question;
    // Anchor a question once. A count update, an ack or a reconnect must never replay the intro.
    const sameQuestion = q && sameGame && previous.index === view.index && previous.question?.startsAt === q.startsAt;
    const deadline = sameQuestion ? last!.deadline : q && view.phase === "question"
      ? performance.now() + (q.startsAt + q.timeLimitMs - view.serverNow) : 0;
    active.current = { room: view, cancelled, deadline };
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
    if (!parsed.success) return say("Ange de sex tecknen som visas på tv:n.");
    // Cast can resend the same code with a sound update before the first snapshot.
    if (parsed.data === requestedCode.current) return;
    disconnect();
    requestedCode.current = parsed.data;
    setEnded("");
    setCode(parsed.data);
    if (!receiver) history.replaceState(null, "", "/" + mode + "/" + parsed.data);
  }

  function end(message: string, left = false) {
    if (left) storage.set(ticketKey(code), "");
    disconnect();
    setCode("");
    setEnded(message);
    if (!receiver) history.replaceState(null, "", "/" + mode);
  }

  useLayoutEffect(() => {
    root.className = "sofa " + (tv ? "tv" : "phone");
    document.title = "Soffquiz · " + APP_NAME;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", "#b8e4ff");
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
      }, () => say("Det gick inte att starta Google Cast."), visible => awake.current?.castVisibility(visible));
    } else if (initial) open(initial);
  }, []);

  useEffect(() => {
    if (closed || !code) return;
    const socket = connectRoom({
      code, ticket: guest ? ticketFor(code) : undefined, show, onPending: setPending, notice: say,
      expired: () => end("Rummet finns inte längre."),
      unauthorized: () => end("Kunde inte ansluta till rummet."),
      removed: kicked => end(kicked ? "Värden tog bort dig från quizet." : "Du har lämnat quizet.", !kicked),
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
      if (active.current?.room.code === code) end("Du har lämnat quizet.", true);
    } catch {
      if (active.current?.room.code === code) say("Kunde inte lämna quizet. Försök igen.");
    }
  }

  if (closed) return null;
  const room = session?.room;
  let content: ReactNode;
  if (ended) content = <Intro><h2>{ended}</h2>
    {receiver ? <p>Välj ett rum på mobilen.</p> : <a className="sofa-link" href={"/" + mode}>Gå till ett annat rum</a>}
  </Intro>;
  else if (!room) {
    if (code) content = <Intro><p>Ansluter …</p></Intro>;
    else if (receiver) content = <Intro><p>Välj ett rum på mobilen.</p></Intro>;
    else content = <Intro>
      <p>{tv ? "Ange koden från värdens app för att visa quizet här." : "Hämta rumskoden från tv:n eller den som leder quizet."}</p>
      <Entry code label="Rumskod" submit={tv ? "Visa på skärmen" : "Gå vidare"} send={open} />
      <a className="sofa-link" href="/">Till startsidan</a>
    </Intro>;
  } else if (guest && !room.you && room.phase === "lobby") {
    content = <Intro><span className="sofa-tag">Rum {code}</span>
      <Entry pending={pending?.type === "join"} label="Vad heter du?" submit="Hoppa in" send={name => connection.current?.send({ type: "join", name })} />
    </Intro>;
  } else if (room.phase === "finished") content = <Board room={room} />;
  else if (guest && !room.you) content = <Intro><p>Spelet har redan börjat.</p><a className="sofa-link" href="/play">Välj ett annat rum</a></Intro>;
  else if (room.phase === "lobby") content = guest ? <Welcome room={room} cancelled={session.cancelled} /> : <Lobby room={room} />;
  else content = <Stage key={room.code + "-" + room.game + "-" + room.index} room={room} tv={tv}
    deadline={session.deadline} onTick={sounds?.tick ?? noTick}
    pendingAnswer={pending?.type === "answer" ? pending.choice : null}
    answer={choice => connection.current?.send({ type: "answer", game: room.game, index: room.index, choice })} />;

  return <>
    {margins}
    <main>{content}</main>
    {guest && room?.you && <GuestControls key={room.code + "-" + room.game} view={room} leave={leave} voting={pending?.type === "vote"}
      vote={vote => connection.current?.send({ type: "vote", game: room.game, ...vote })} />}
    <div className={"sofa-notice " + css({ overflowWrap: "anywhere", textAlign: "center" })} role="alert">{notice}</div>
  </>;
}
