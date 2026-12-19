# @klokduell/web

The playable prototype: Vite + TypeScript, portrait phone first (390 × 844).

## No framework

The interface is vanilla TypeScript with a 40-line element helper (`ui/dom.ts`) and the
Web Animations API (`ui/motion.ts`). The reasons:

- The signature of the game is choreography: topic lands, settles into the header, the
  question and answers follow, the clock starts on the server's cue. That is imperative,
  awaited animation code in any framework; a reactive layer would only sit in the way.
- Screens are small and rebuilt on navigation, so there is no state to reconcile.
- The production bundle is about 26 kB gzipped plus two font files.
- The native apps will not share UI code anyway. What they share is the contract.

## Backends

`backend/types.ts` defines `Backend`, the client's whole view of the server.

| Implementation | Used when | What it does |
| --- | --- | --- |
| `RemoteBackend` | default | one method per endpoint; WebSocket (with reconnect) for an open duel, polling for the home list |
| `LocalBackend` | demo build, `VITE_BACKEND=local`, or `?backend=local` in dev | runs the shared rules in the browser, saves to localStorage (memory fallback), simulates a friend, the pool field, the per-question statistics and the profile comparison |

`VITE_API_URL` points `RemoteBackend` at another origin. The local backend needs the
question bank with its answers, so it is imported dynamically behind a build-time
condition: the production bundle never contains the bank.

## Builds

```sh
npm run dev -w @klokduell/web     # Vite dev server; /api is proxied to localhost:8787
npm run build -w @klokduell/web   # dist/ (served by the Worker) and dist-demo/index.html
npm test -w @klokduell/web        # LocalBackend and simulation
```

`dist-demo/index.html` is a single file with scripts, styles and fonts inlined. It makes
no network requests and works from `file://`.

## Design notes

- **Stage colours.** Each category lights the question screen in its own colour. Picking a
  category, or moving to the next question in "Mot alla", floods the new colour from under the thumb.
- **Topic reveal.** The topic is set word by word in large condensed type, alone on the
  stage, then shrinks into the header while the question arrives. Line breaks are frozen
  so the large and the small rendering wrap identically.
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
