# @klokduell/web

The playable prototype: Vite + TypeScript, portrait phone first (390 × 844).

## No framework

The interface is vanilla TypeScript with a 40-line element helper (`ui/dom.ts`) and the
Web Animations API (`ui/motion.ts`). The reasons:

- The signature of the game is choreography: topic lands, settles into the header, the
  question and answers follow, the clock starts on the server's cue. That is imperative,
  awaited animation code in any framework; a reactive layer would only sit in the way.
- Screens are small and rebuilt on navigation, so there is no state to reconcile.
- Android, iOS and the browser implement the same API contract with their own UI.

## Soffquiz

The online build loads `src/room/` on demand. The host at `/host` needs a player
session. The guest controller at `/play?room=CODE` and TV at `/tv?room=CODE`
connect directly to the same origin. Guests store a ticket per room so they can reload
without losing an answer. The QR image is generated locally. A hibernating WebSocket
carries commands and updates. The host can play on that same socket. Guests and TV
stay connected on the podium for the next game. Votes are sent only when saved.

The Custom Web Receiver at `/tv?cast=1` listens for a room code on
`urn:x-cast:se.klokduell.room`. The hosted game uses Cast ID `DF92C4B2`.
The optional `sound` flag controls short Web Audio effects generated on the receiver.
The TV requests a screen wake lock during activity, releases it at the podium or after
five idle minutes, and reacquires it on return or new activity when supported.
Receiver permissions, autoplay and TV power settings vary by device.
Set `VITE_CAST_APP_ID` at build time for another registered origin. See the [setup guide](../../README.md#play-soffquiz).

## Backends

`backend/types.ts` defines `Backend`, the client's whole view of the server.

| Implementation | Used when | What it does |
| --- | --- | --- |
| `RemoteBackend` | default | one method per endpoint; WebSocket (with reconnect) for an open duel, polling for the home list |
| `LocalBackend` | demo build, `VITE_BACKEND=local`, or `?backend=local` in dev | runs the shared rules in the browser, saves to localStorage (memory fallback), simulates a friend, the pool field, the per-question statistics and the profile comparison |

`VITE_API_URL` points `RemoteBackend` at another origin. The local backend needs the
question bank with its answers, so it is imported dynamically behind a build-time
condition: the production bundle never contains the bank.

For duel and pool answers, `RemoteBackend` requests `application/x-ndjson`.
The first line supplies the verdict. The optional second line adds statistics to
that question while it remains visible. The client also accepts a single JSON
response. The offline backend returns the verdict and statistics together.

## Builds

```sh
npm run dev -w @klokduell/web     # Vite dev server; /api is proxied to localhost:8787
npm run build -w @klokduell/web   # dist/ (served by the Worker) and dist-demo/index.html
npm test -w @klokduell/web        # local games, simulation and streamed answer handling
```

`dist-demo/index.html` is a single file with scripts, styles and fonts inlined. It makes
no network requests and works from `file://`.

## Design notes

- **Stage colours.** Each category lights the question screen in its own colour. Picking a
  category, or moving to the next question in "Mot alla", floods the new colour from under the thumb.
- **Topic reveal.** The topic is set word by word in large condensed type, alone on the
  stage, then shrinks into the header while the question arrives. Line breaks are frozen
  so the large and the small rendering wrap identically. The reveal fits inside
  the server's intro, and a resumed question goes straight to its remaining time.
- **Type.** Bricolage Grotesque (condensed, heavy) for display, Familjen Grotesk for text.
  Both are bundled from Fontsource.
- **Touch.** Buttons have a solid lower edge that compresses when pressed. Light haptics
  through `navigator.vibrate` where the browser supports it.
- **Trust.** After every answer: the explanation, how many answered right with a difficulty
  label, a quiet "Källa" link to the source and an equally quiet "Rapportera" flag that
  opens a sheet with five reasons and an optional note.
- **Mot alla.** A picker with "Blandat" and one tile per category in its colour, each showing
  your level, accuracy and sets left. After a category set, "Nästa set i Geografi" continues
  there and "Byt ämne" returns to the picker.
- **Profile.** "Din profil" shows accuracy, a level and skill bar per category in the
  category's colour, strongest and weakest subject and, where there is data, how the player
  compares with everyone else. Tapping a category offers to play it. The category picker shows the player's own hit rate on each card.
- **Accessibility.** Right and wrong are icon plus colour. `prefers-reduced-motion` turns
  the choreography into cuts. Screen changes use the View Transitions API with a fade fallback.

## Layout of `src`

```
app.ts            hash router, screen transitions, colour flood
main.ts           boot, route table, onboarding gate
backend/          Backend interface, remote, local, simulation, storage
room/             Soffquiz host, guest controller, TV, WebSocket and Cast
screens/          onboarding, home, duel, rounds (pick, play, summary), play (question stage), report, pool, profile, join
ui/               dom helper, motion, haptics, components, theme colours, share, fonts
styles/           base (tokens, primitives), play (question stage), screens
```

## Known gaps

- Leaving a question with the close button lets it run out on the server; there is no warning.
- The design document's rule "app in the background for 3 s counts as wrong" is not implemented.
- In the demo, reports are only stored in the browser and nothing is ever quarantined.
- No sound, no dark/light switch, no share card for results, no emoji reactions.
- In the demo an invite link opens the demo itself; two devices cannot meet without the Worker.
- Tested in headless Chrome only. Safari needs a pass for View Transitions and `linear()` easing.
