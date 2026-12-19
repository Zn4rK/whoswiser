import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { APP_NAME, RoomCodeSchema, RoomTicketSchema, SessionSchema, type RoomView } from "@whoswiser/shared";
import { safeStorage, TOKEN_KEY } from "../backend/storage";
import { defaultCastID } from "../site";
import { connectRoom } from "./connection";
import { tvWakeLock } from "./awake";
import { castSounds } from "./sound";
import { VoteSummary } from "./ballot";
import { Controls, type Action } from "./controls";
import { listenForRoom, prepareSender, type CastControls } from "./cast";
import { Back, Board, Entry, Intro, Lobby, Stage } from "./views";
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
  if (section.offsetHeight <= height) return;
  let low = .4, high = 1;
  for (let step = 0; step < 7; step++) {
    const mid = (low + high) / 2;
    section.style.fontSize = mid + "em";
    if (section.offsetHeight > height || section.scrollWidth > root.clientWidth * .95) high = mid;
    else low = mid;
  }
  section.style.fontSize = low + "em";
}

function Welcome({ room, cancelled }: { room: RoomView; cancelled: boolean }) {
  const mine = room.voting?.mine;
  const description = mine ? [mine.categories.join(" · "), mine.count ? mine.count + (mine.count === 1 ? " fråga" : " frågor") : ""].filter(Boolean).join(" · ") : "";
  return <Intro>
    <span className="sofa-tag">Rum {room.code}</span>
    <h2>Välkommen, {room.you}!</h2>
    <p>{cancelled ? "Värden avbröt quizet. Du är kvar i rummet." : "Du är med. Frågorna kommer hit när värden startar."}</p>
    {mine ? <p className="sofa-voted">✓ Din röst · {description}</p> : <p>Välj ämnen och antal frågor medan du väntar.</p>}
    {!!room.voting?.voters && <VoteSummary voting={room.voting} total={room.total} />}
  </Intro>;
}

type RoomProps = { root: HTMLElement; mode: "tv" | "play" | "cast" | "host"; code?: string };
type Session = { room: RoomView; cancelled: boolean; deadline: number };
const noTick = () => {};
const wrongHost = "Öppna länken i webbläsaren där du skapade rummet.";

export function Room({ root, mode, code: initial }: RoomProps) {
  const receiver = mode === "cast";
  const tv = receiver || mode === "tv", host = mode === "host", guest = mode === "play";
  const [token, setToken] = useState(() => {
    const saved = host ? storage.get(TOKEN_KEY) : null;
    // Discard corrupt storage before attempting a Bearer header or a host socket frame.
    return saved && /^[\w.-]{1,128}$/.test(saved) ? saved : null;
  });
  const [creating, setCreating] = useState(false);
  const requestedCode = useRef("");
  const [code, setCode] = useState("");
  const [cast, setCast] = useState<CastControls>();
  const [session, render] = useState<Session>();
  const [ended, setEnded] = useState("");
  const [closed, setClosed] = useState(false);
  const [notice, say] = useState("");
  const awake = useRef<ReturnType<typeof tvWakeLock> | undefined>(undefined);
  const [sounds] = useState(() => receiver ? castSounds() : undefined);
  const active = useRef<Session | undefined>(undefined);
  const connection = useRef<ReturnType<typeof connectRoom> | undefined>(undefined);
  const busy = useRef(false);

  function show(view: RoomView) {
    const last = active.current, previous = last?.room;
    if (previous && (view.game < previous.game || view.serverNow < previous.serverNow)) return;
    const sameGame = previous?.game === view.game;
    const cancelled = sameGame ? last!.cancelled : view.phase === "lobby" &&
      (previous?.phase === "question" || previous?.phase === "reveal");
    const q = view.question;
    let deadline = 0;
    if (q && view.phase === "question") {
      const proposed = performance.now() + q.startsAt + q.timeLimitMs - view.serverNow;
      deadline = sameGame && previous.index === view.index && previous.phase === "question"
        ? Math.min(proposed, last!.deadline) : proposed;
    }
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
    root.className = "sofa " + (tv ? "tv" : host ? "host" : "phone");
    document.title = "Soffquiz · " + APP_NAME;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", "#4120a4");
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
  }, [root, tv, host]);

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
    } else {
      if (initial && host && !token) end(wrongHost);
      else if (initial) open(initial);
      const castID = import.meta.env.VITE_CAST_APP_ID ?? defaultCastID(location.origin);
      if (host && castID) prepareSender(castID, setCast);
    }
  }, []);

  useEffect(() => {
    if (closed || !code) return;
    const socket = connectRoom({
      code, ticket: guest ? ticketFor(code) : undefined, token: host && token ? token : undefined, show, notice: say,
      expired: () => end("Rummet finns inte längre."),
      unauthorized: host ? () => end(wrongHost) : undefined,
      removed: kicked => end(kicked ? "Värden tog bort dig från quizet." : "Du har lämnat quizet.", !kicked),
    });
    connection.current = socket;
    return socket.stop;
  }, [code, closed, token]);

  async function createRoom(name?: string) {
    if (!host || busy.current || (!token && !name)) return;
    busy.current = true;
    setCreating(true);
    say("");
    let bearer = token;
    try {
      if (!bearer) {
        const signup = await fetch("/api/users", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name }), signal: AbortSignal.timeout(10_000),
        });
        if (!signup.ok) throw new Error();
        bearer = SessionSchema.parse(await signup.json()).token;
        // A failed room creation can now be retried without creating a second host.
        storage.set(TOKEN_KEY, bearer);
        setToken(bearer);
      }
      const response = await fetch("/api/rooms", {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + bearer },
        body: JSON.stringify({ play: true }), signal: AbortSignal.timeout(10_000),
      });
      if (response.status === 401) {
        if (storage.get(TOKEN_KEY) === bearer) storage.set(TOKEN_KEY, "");
        setToken(null);
        end("");
        say("Din session har gått ut. Ange ditt namn igen.");
        return;
      }
      if (!response.ok) throw new Error();
      open((await response.json()).code);
    } catch {
      say(bearer ? "Kunde inte skapa rummet. Försök igen." : "Kunde inte spara ditt namn. Försök igen.");
    } finally {
      busy.current = false;
      setCreating(false);
    }
  }

  async function request(action: Action) {
    const view = active.current?.room;
    if (busy.current || !view) return false;
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (action.type === "leave") headers["X-Room-Ticket"] = ticketFor(code);
    else if (host && token) headers.Authorization = "Bearer " + token;
    else return false;
    busy.current = true;
    say("");
    try {
      const response = await fetch("/api/rooms/" + code + "/" + action.type, {
        method: "POST", headers, signal: AbortSignal.timeout(10_000),
        body: JSON.stringify({
          game: view.game, name: "name" in action ? action.name : undefined,
          play: action.type === "participation" ? action.play : undefined,
        }),
      });
      if (!response.ok) throw new Error();
      const current = active.current?.room;
      if (current && current.code === code && current.game === view.game) {
        if (action.type === "leave") end("Du har lämnat quizet.", true);
        else {
          const updated: RoomView = await response.json();
          if (active.current?.room.code === code) show(updated);
        }
      }
      return true;
    } catch {
      const messages = { rematch: "starta en ny omgång", participation: "ändra ditt deltagande",
        kick: "ta bort spelaren", cancel: "avbryta quizet", leave: "lämna quizet" };
      if (action.type !== "participation" || !action.name) say("Kunde inte " + messages[action.type] + ". Försök igen.");
      return false;
    } finally { busy.current = false; }
  }

  const create = () => void createRoom();
  if (closed) return null;
  const room = session?.room;
  let content: ReactNode;
  if (ended) content = <Intro><h2>{ended}</h2>
    {receiver ? <p>Välj ett rum på mobilen.</p> : <a className="sofa-link" href={"/" + mode}>{host ? "Skapa ett nytt rum" : "Gå till ett annat rum"}</a>}
  </Intro>;
  else if (!room) {
    if (code) content = <Intro><p>Ansluter …</p></Intro>;
    else if (receiver) content = <Intro><p>Välj ett rum på mobilen.</p></Intro>;
    else if (host) content = <Intro>
      <p>Rösta på ämnen, välj antal frågor och spela tillsammans på tv:n.</p>
      {token
        ? <button className="sofa-cta" disabled={creating} onClick={create}>{creating ? "Skapar rum …" : "Skapa rum"}</button>
        : <Entry label="Vad heter du?" submit={creating ? "Skapar rum …" : "Skapa rum"} pending={creating} send={createRoom} />}
      <Back />
    </Intro>;
    else content = <Intro><Entry code label="Rumskod" submit={tv ? "Visa på skärmen" : "Gå vidare"} send={open} /></Intro>;
  } else if (guest && !room.you && room.phase === "lobby") {
    content = <Intro><span className="sofa-tag">Rum {code}</span>
      <Entry label="Vad heter du?" submit="Hoppa in" send={name => connection.current?.send({ type: "join", name })} />
    </Intro>;
  } else if (room.phase === "finished") content = <Board room={room} />;
  else if (guest && !room.you) content = <Intro><p>Spelet har redan börjat.</p><a className="sofa-link" href="/play">Välj ett annat rum</a></Intro>;
  else if (room.phase === "lobby") content = guest ? <Welcome room={room} cancelled={session.cancelled} /> : <Lobby room={room} />;
  else content = <Stage key={room.game + "-" + room.index} room={room} tv={tv} deadline={session.deadline} onTick={sounds?.tick ?? noTick}
    answer={choice => connection.current?.send({ type: "answer", game: room.game, index: room.index, choice })} />;

  return <>
    <main>{content}</main>
    {room && !tv && <Controls key={room.code + "-" + room.game} view={room} host={host} cast={cast} create={create} update={request} notice={say}
      next={() => connection.current?.send({ type: "next", game: room.game, index: room.index })}
      vote={vote => connection.current?.send({ type: "vote", game: room.game, ...vote })} />}
    <div className={"sofa-notice " + css({ overflowWrap: "anywhere", textAlign: "center" })} role="alert">{notice}</div>
  </>;
}
