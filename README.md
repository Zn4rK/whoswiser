# Who’s Wiser?

[![Who’s Wiser?](brand/wordmark.svg)](https://whoswiser.com/)

A Swedish quiz with native clients for [Android](apps/android/README.md) (Kotlin and
Jetpack Compose, Android 8+) and [iOS](apps/ios/README.md) (SwiftUI, iOS 17+).
The apps, [Soffquiz website](https://whoswiser.com/) and TV share one [Cloudflare Worker](apps/worker/README.md).

- **Duell** pairs two signed-in players for six rounds of three questions. Share a link or a five-character invitation code. Both players need an [Apple or Google login](apps/worker/README.md#auth).
- **Vänner** lets signed-in players exchange a private friend code, approve requests, chat one-to-one and invite a friend to a duel. [Community rules](https://whoswiser.com/regler) cover consent, reporting, blocking and deletion.
- **Mot alla** ranks players on a fixed set of ten questions. Choose a category or play a mixed set.
- **Soffquiz** puts the questions on the TV. Guests scan a QR code and answer in their phone browser without an account or app.

<p>
  <img src="screens/native/ios.png" width="28%" alt="SwiftUI home on iOS">
  <img src="screens/native/android.png" width="28%" alt="Compose home on Android">
  <img src="screens/native/guest.png" width="28%" alt="A guest answering a Soffquiz question in the browser">
</p>

Duell, Mot alla and player profiles are native app features. The [web project](apps/web/README.md)
uses React, TypeScript and Panda CSS 2.0 for Soffquiz, the TV receiver and a small invitation
page that opens the native app. The native apps create and manage rooms, and the website
provides guest controls and a display. Use native build 0.5.0 or later for accounts.
Players can start as guests in Soffquiz and Mot alla, then save their current profile
from the app. Account deletion is available in Profile and [on the web](https://whoswiser.com/account/delete).

The custom vector lettering in `brand/wordmark.svg` is the source for every client. To refresh
the shared iOS and Android resource, run
`rsvg-convert -w 1850 brand/wordmark.svg -o brand/wordmark.png` from the repository root.
The original owl, wordmark and five illustrated shortcuts live in `brand/`.
Edit `duel.svg`, `trophy.svg`, `sofa.svg`, `friends.svg` and `code.svg` there and run
`sh scripts/render-game-art.sh` to build the native PNGs and lossless WebP files.

### Animated owl

Open [the Blender scene](brand/owl.blend) to edit the pose, lighting and animation.
[The GLB](brand/owl.glb) contains the same animated model for other 3D tools.
Frames 1–36 show the greeting and 37–72 show the spin. Tap the owl on the
home screen to play the spin. Reduced motion keeps the still image.

The apps and website play two short WebP sprite sheets at 18 fps. Neither
3D file ships with the clients. To rebuild the scene and renders, install
`bpy==4.5.3` in a Python 3.11 environment and put FFmpeg and `cwebp` on PATH.
Run `sh scripts/render-owl.sh /tmp/whoswiser-owl` from the repository root.
Use `--pack-only` as the second argument to repack an existing render.
Change the model in `scripts/owl.py` before regenerating it from scratch.

### Cards and icons

Use the same rounded, two-tone illustration style for modes, shortcuts and categories.
A typical outline is 2.45 units of berry ink (`#483267`) on a 64-unit grid.
Cards have a 1.5-unit lavender edge (`#D9CFE8`) on white or a translucent
`#40285F` edge on coloured paper. Use a radius of 24 for panels, 20 for
actions and 16 for fields. Keep controls at least 44 points on iOS or 48 dp
on Android. Prefer a single divider between related actions. Avoid drop shadows.

### Typography

The apps, web and Cast use [Familjen Grotesk](https://github.com/google/fonts/tree/main/ofl/familjengrotesk)
for the interface and game text. Both native builds bundle the same
[variable font](brand/familjen_grotesk.ttf) and [license](brand/familjen_ofl.txt).
The web uses local Fontsource subsets. There is no runtime font service.
Reserve [Nunito](brand/OFL.txt) for the welcome headline, results and selected game numbers. Keep the warm ivory background clear around the cards.

| Role | Familjen Grotesk weight |
| --- | --- |
| Body and chat | 400 |
| Answer | 450 |
| Label and category | 500 |
| Question | 550 |
| Topic, section heading and primary action | 600 |

On phones, use 22–24 sp/pt for prompts and 17–18 sp/pt for choices. Mirrored
screens and Cast scale text to fit. Type styles live in Android’s `Typography.kt`,
iOS’s `Typography.swift` and the web’s `src/styles/theme.ts`.
Regenerate the web subset of Nunito with FontTools after replacing the source font.

### Friends in 0.6.0

<p>
  <img src="screens/native/android-friends.png" width="23%" alt="Friend list on Android">
  <img src="screens/native/android-chat.png" width="23%" alt="Chat on Android">
  <img src="screens/native/ios-friends.png" width="23%" alt="Friend list on iOS">
  <img src="screens/native/ios-chat.png" width="23%" alt="Chat and invitation on iOS">
</p>

To test locally with two profiles, see [Android](apps/android/README.md#vänner-och-chatt)
and [iOS](apps/ios/README.md). Local test identities are unavailable on the public Worker.
Check [moderation and account configuration](apps/worker/README.md#friends-and-moderation)
before enabling public access.

### Category art and motion

The [category illustrations](screens/native/categories.png) share a 64-unit grid,
rounded outlines and solid fills. Each category has a single SVG in
[`brand/Categories.xcassets`](brand/Categories.xcassets). iOS and Vite use the originals.
Android bundles native vector drawables generated from the same paths.

The category icon, name and topic settle along the left edge of the question.
Use a small chevron between the labels when they fit on a single line. Stack
long labels and show identical names only once. The question below uses the
same left inset. Keep the header in place through the reveal. The apps show the chosen category immediately while the request is in flight.
A new question opened by the pick has 420 ms of intro time on the server.
Subsequent questions and all Soffquiz screens use the full 650 ms intro.
Every question still has 20 seconds of answer time. Reduced motion keeps the header in place. Resuming a question
uses the remaining time without replaying the entrance.

The question sits on a folded card with a tint chosen by category. Peach, lilac,
mint and butter repeat in taxonomy order. A single counter shows the current
question and total. Screen readers announce the whole phrase, e.g. “Fråga 1 av 10”.
A ring shows the seconds remaining.

<p>
  <img src="screens/native/android-categories.png" width="23%" alt="Category list on Android">
  <img src="screens/native/android-topic.png" width="23%" alt="Question card on Android">
  <img src="screens/native/ios-categories.png" width="23%" alt="Category list on iOS">
  <img src="screens/native/ios-topic.png" width="23%" alt="Question card on iOS">
</p>

```sh
pyftsubset brand/nunito.ttf --unicodes="U+0000-024F,U+1E00-1EFF,U+2000-206F,U+20AC,U+2122,U+2190-2199,U+2212" --flavor=woff --output-file=brand/nunito.woff
```

| On whoswiser.com | Use |
| --- | --- |
| [Home](https://whoswiser.com/) | Enter a six-character room code |
| [Guide](https://whoswiser.com/#guide) | Learn how to host in the app and join on the web |
| `/play/ABC456` | Join from a QR code |
| [TV](https://whoswiser.com/tv) or `/tv/ABC456` | Show questions and votes on a screen |
| `/cast` | Google Cast Web Receiver |
| `/join/ABC45` | Open or copy a five-character duel invitation |

## Run it

From the repository root with a recent Node.js LTS and npm, run

```sh
npm ci
npm test
npm run build       # TypeScript, Panda CSS, Vite and Worker dry run
npm run dev:worker  # API and built web client on http://127.0.0.1:8787
```

Open **Soffquiz** in either native app to create a room. Guests can enter the code on [the local website](http://127.0.0.1:8787/).
Both native apps default to [whoswiser.com](https://whoswiser.com/).
Use `http://10.0.2.2:8787` in the Android emulator or `http://127.0.0.1:8787`
in the iOS simulator to connect to a local Worker. See the native guides above for builds,
device configuration and tests.

For Vite hot reload, run `npm run dev` in another terminal. Soffquiz requires the Worker.

## Play Soffquiz

1. Choose **Soffquiz**. Pick a Google Cast device in the app, or select an AirPlay TV in iOS Control Center under **Skärmdubblering**. When AirPlay has a separate display, the app shows **Egen vy på tv:n**. You can also open the TV page in a browser and enter the room code.
2. Guests scan the live QR code or enter the code on [the player page](http://127.0.0.1:8787/play). To test locally, open a separate browser profile for each guest.
3. The host plays too by default. Use **Byt namn** to set a room nickname, or turn off **Jag spelar också** to moderate. Up to 100 players can take part.
4. After **Hoppa in**, guests tap **Rösta på quizet**. A playing host taps **Rösta** in the app. Each player gets one ballot for **Blandat** or up to three topics, a question count, or both. The host's vote has the same weight as a guest's. The most popular count wins. Use a preset or enter a custom number. Without votes the quiz has ten mixed questions. The TV shows the current leaders.
5. The host starts the game. The heading shows the category of each question, including in **Blandat**. Each question closes after 20 seconds or when everyone has answered. Players see their own verdict, source and any available explanation as soon as they lock an answer. At reveal, the TV and phones show who picked each option, who timed out and how many got it right. Each correct answer earns one point.
6. **Nästa fråga** becomes available as soon as the answers are public. Advance through the questions, then choose **Spela igen** for a fresh vote and another quiz with the same players and TV. **Skapa nytt rum** starts a separate room with a new code. A room expires four hours after creation or the last rematch.

[![Example TV question](screens/native/tv-question.png)](screens/native/tv.png)

[Lobby vote](screens/native/vote.png) · [Player answers on TV](screens/native/tv-answers.png) ·
[Android host](screens/native/android-sofa.png) · [iOS host](screens/native/ios-sofa.png)

Each revealed answer has a separate name tag per player. Personal screens
highlight your name in violet and add **(du)**. Phones wrap the tags. Cast
and Android screen mirroring cycle through rows of names. The iOS mirror
shows **+N** for names that would overflow. Tap **Alla svar** for the full list.

<p>
  <img src="screens/native/android-answers.png" width="21%" alt="Android host and guest who chose the same answer">
  <img src="screens/native/ios-answers.png" width="20%" alt="Answer tags on the iPhone host screen">
  <img src="screens/native/ios-wide.png" width="56%" alt="Shared answer grid on a mirrored iPhone">
</p>

### Returning to a room

The apps reconnect to the same room on foregrounding. While the host is away,
players can join or vote and the timer keeps running. The server checks the
game and question number before applying a move, so a delayed retry cannot
start a second question or change another answer. A closed room stays closed.
Idle lobbies and scoreboards need no periodic requests. To test recovery,
background the host, join from the QR code on a second device, reopen the
app and check the room code and player list before starting with a single tap.

### Manage the room

- **Avbryt quiz** returns everyone to the lobby, resets scores and votes, and keeps the TV connected. Confirm the choice or use **Fortsätt spela** to keep playing.
- **Ta bort** beside a guest's name removes them from the room and scoreboard. Removal blocks that guest ticket for the lifetime of the room, including rematches. Anonymous guests have no permanent account, so a different browser can still join.
- **Lämna quizet** lets a guest leave from their phone. They can scan the QR code again when the lobby is open. Refreshing a page alone preserves a guest's seat and any locked answer.

### Show the quiz directly from a phone

The host can stay in the app. Connect the phone and a Google Cast device to the same
Wi-Fi, open **Soffquiz** and select the TV. The app sends the six-character room code
and sound setting to the receiver. Guests scan the QR code on the TV.

Use **Stoppa cast** to close the TV app while everyone continues playing on their
phones. If the last sender loses its network connection, the TV allows 30 seconds
to reconnect. To pick up a new receiver deployment, end the Cast session and
select the TV again. **Spela igen** intentionally reuses the active session.

The TV view requests a screen wake lock and retries if it is revoked. Receivers
that expose [Samsung AppCommon](https://developer.samsung.com/smarttv/develop/guides/fundamentals/setting-screensaver.html)
can also pause their in-app screensaver. A [Cast session's idle timeout](https://developers.google.com/cast/docs/reference/web_receiver/cast.framework.CastReceiverOptions)
is separate from TV panel protection, which the TV firmware ultimately controls.

During the lobby and game, soft pools of light orbit the edges of the TV.
A silent 174 KiB video loops locally every 20 seconds after a single download.
CSS keeps the light moving if playback is unsupported, paused or stalled.
The QR code and text stay still. The native mirrored screens draw their own
moving gradients locally without downloading the TV video.
Reduced motion disables the lighting effect and skips the download.
The backdrop and screen lock pause when the display is hidden, the game finishes
or the room is idle for five minutes. Run `node scripts/make-tv-background.mjs`
with FFmpeg and libx264 to regenerate the checked-in backdrop.

The hosted game uses the [published Google Cast receiver](https://developers.google.com/cast/docs/registration)
`DF92C4B2` at `https://whoswiser.com/cast`. It is unlisted
in Google's catalog and works on compatible Cast devices without registering each TV.

### AirPlay and wired displays

On iPhone, choose a TV using [Screen Mirroring](https://support.apple.com/sv-se/102661)
in Control Center or connect a display by cable. Leave Soffquiz open in the app.
On compatible displays, iOS presents a separate audience view with the QR code,
votes, questions and results. The host can keep playing in portrait. The TV uses
the host's connection and clock. The phone alone gets the host's early answer
feedback. To temporarily hide the game, tap **Egen vy på tv:n** and **Pausa tv-visningen**.
Stop AirPlay from Control Center.

<p>
  <img src="screens/native/ios-airplay-phone.png" width="21%" alt="Private answer on iPhone">
  <img src="screens/native/ios-airplay-tv.png" width="77%" alt="The same question on the TV while other players are answering">
</p>

[TV lobby](screens/native/ios-airplay-lobby.png) · [Public results after the question closes](screens/native/ios-airplay-reveal.png)

For ordinary mirroring, use **Helskärm** on iOS or
[Google Home on Android](https://support.google.com/chromecast/answer/6059461?hl=sv).
Rotate the phone to landscape. While mirroring, consider silencing notifications.
[Android preview](screens/native/android-tv.png) · [iOS preview](screens/native/ios-tv.png).

For browser testing, enter the six-character room code on [the TV page](http://127.0.0.1:8787/tv).
Physical devices need the same reachable HTTPS origin. A QR code containing a loopback
or emulator address only works inside that environment. Keep the local Worker private
because it uses fixed development secrets.

For another origin, [register its receiver](https://developers.google.com/cast/docs/registration)
and set the ID in the native builds.
See [room traffic and cost](apps/worker/README.md#soffquiz-traffic-and-cost).

## Deploy

```sh
npm run build
cd apps/worker
npx wrangler secret put AUTH_SECRET   # first install only, keep stable across deploys
npx wrangler secret put ADMIN_TOKEN   # optional, enables review endpoints
npx wrangler deploy --keep-vars        # API and Soffquiz on the same origin
```

Configure [Apple and Google](apps/worker/README.md#auth) to enable sign-in and duels.
Cloudflare serves the static site at `whoswiser.com` and `www.whoswiser.com`.
Durable Objects store game state in SQLite. Set the custom domains in
`apps/worker/wrangler.jsonc` to your own domains for a separate installation.

## Questions

`packages/shared/src/questions/bank.sv.json` is the active bank: Swedish questions in the categories of
`questions/taxonomy.json`, each with a
Wikipedia source and a verbatim evidence passage that a script verifies, and each answered blind by a
second model. The pipeline lives in `questions/`. Refresh the app bank with:

```sh
npm run questions -- path/to/sv.json   # default: questions/sv.json, else the seed
npm run categories                     # after a change to questions/taxonomy.json
npm test                               # validates the schema and that a duel and a pool set can be filled
```

The script ships only what the app reads: `id`, `category`, `topic`, `question`, `options`, `answer`,
`difficulty`, `explanation`, `scope` and `source` (title and link, shown to the player after they have
answered). `evidence`, `answer_aliases`, tags and the rest of the editorial data never reach a bundle.

The categories live in `packages/shared/src/taxonomy.ts`, a generated copy of `questions/taxonomy.json`;
the app never reads `questions/` at runtime. Add a path-only SVG in
`brand/Categories.xcassets/<id>.imageset/<id>.svg` with its corresponding `Contents.json`
and update the native name mappings in `CategoryArtwork.swift` and `Topics.kt`.
Run `node scripts/sync-category-drawables.mjs` after artwork changes.
Use `node scripts/sync-category-drawables.mjs --check` to verify the generated files.
Names from older banks ("Djur och natur", "Film & TV", …) are mapped to their successors in
`packages/shared/src/categories.ts`.

## Duels and Mot alla

- **One rule engine.** `packages/shared/src/duel.ts` and `pool.ts` are pure functions over
  JSON state. The Worker's Durable Objects run them for both native apps.
- **Anti-cheat basics.** A question is sent only when the player asks for it, with a server
  timestamp that is stored once. The answer is checked on the server, the clock is the
  server's, and the correct option, explanation and source are sent only after the answer.
  Options are shuffled per player.
- **Every answer is counted.** Per question: attempts, right answers, picks per option and a
  difficulty calibrated from who gets it right (`packages/shared/src/rating.ts`). Per player:
  a skill per category, shown on "Din profil". After each answer the player sees how many
  got it right and whether the question is easy, medium or hard.
- **Players can flag questions.** One report per player and question. Three open reports that
  are also 5 % of the attempts quarantine a question until a reviewer clears it.
- **Category sets.** Every category has its own fixed sets of ten next to the mixed ones.
  A player gets the unplayed set with the fewest questions they have already seen.
  Swapping `questions/sv.json` and rebuilding is all a bigger bank needs, but the set
  layout is derived from the bank, so it changes when the bank does (see Known gaps).
- **Mixed scope.** Rounds and pool sets aim for about a third Swedish or Nordic questions.
- **Rankings.** Pool rankings count only real, finished runs.

## Reviewing reported questions

```sh
curl -H "Authorization: Bearer $ADMIN_TOKEN" https://<host>/api/admin/questions
curl -X POST -H "Authorization: Bearer $ADMIN_TOKEN" https://<host>/api/admin/questions/<id>/clear
```

The list holds every question that is quarantined, reported or statistically suspicious
(strong players miss it more than weak ones, or prefer a wrong option to the key), with
option pick counts, calibrated difficulty and the reporters' notes. Locally the token is
`dev-only-admin-token`.

## Verification scripts

With the built app running on port 8787 and Chrome installed, run

```sh
SOFFQUIZ_IDLE_MS=15000 node scripts/e2e-soffquiz.mjs
```

The Soffquiz test checks the app handoff and room entry, decodes the rendered QR code, votes for seven questions,
reloads one guest and starts another game on the same connections. It measures the median time from a click to the local answer lock and the server verdict in the DOM. It checks TV lighting, QR stability, scores, facts, traffic,
text fit and mute controls. It cancels a round, checks the category in a mixed game,
stops Cast mid-question, checks the TV releases its socket and wake lock, and completes
the quiz on the phones. It also checks departures, rejoining and removal. The script runs two guests, a TV and a Cast receiver in Chrome. It simulates the native
host via HTTP, the Cast SDK and the screen wake lock. Set `CHROME` to
choose a browser executable and `SOFFQUIZ_SCREENSHOTS` to capture a playthrough.

## Known gaps

Identities are tied to the device or browser. There are no push notifications, ads,
purchases or review UI. Review endpoints return JSON. Pool sets are derived from the
bank. If the bank grows, a set ID can point to different questions while retaining old
rankings and play history. Persist these sets before changing a live ranked season.
