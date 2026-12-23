# Who’s Wiser? on the web

[whoswiser.com](https://whoswiser.com) is the room entrance for Soffquiz. A guest can
join with a code or a QR link and play without an account. Duels, Mot alla, profiles, friends and chat
live in the [Android](../android/README.md) and [iOS](../ios/README.md) apps.

![Soffquiz room entrance](../../screens/soffquiz.png)

## Routes

| Path | Behavior |
| --- | --- |
| `/` | Join a room or browse game modes, hosting instructions, category counts and FAQs |
| `/play`, `/play/:code` | Guest entry, an optional app link, voting, questions, answers and results |
| `/host`, `/host/:code` | Retired links return to the guest entrance and explain how to host in the app |
| `/tv`, `/tv/:code` | Large-screen display with a QR code and live updates |
| `/cast` | Web Receiver for Google Cast application `DF92C4B2` |
| `/join/:code` | Install instructions, code copy, `whoswiser://join/:code` on phones and a local QR code on desktop |
| `/support`, `/en/support`, `/sv/support` | Get help with accounts, challenges, Soffquiz or reporting and contact Eagerpatch AB |
| `/integritet`, `/en/privacy`, `/sv/integritet` | Read the privacy policy, who can see data, how long we keep it and how to request deletion |
| `/regler` | Read the in-app friends and chat rules. Link to `#anmal` for reporting and blocking, or `#sparas` for data retention |
| `/account/delete` | Verify a saved account with its provider, then request explicit confirmation before erasing it |

Vite renders the support and privacy pages to standalone HTML from the same React components used
in development. Both pages work without JavaScript or a game session. The landing, invitation
and community rules screens make no game API requests. Vite counts the questions
in each category at build time and sends only the totals to the client. The app link
`whoswiser://home` opens the installed app. The host chooses **Soffquiz** in that app.
The [Worker](../worker/README.md#soffquiz-traffic-and-cost) rejects browser attempts
to create and control a room. Each guest gets a random
ticket stored per room. Neither the host token nor that ticket appears in the URL or
QR code. The receiver only gets a room code and a sound preference.

The home and guest entry forms also recognize five-character duel codes. They open
the app invitation page without contacting the game API. Both players need their
own account, and the first turn starts when the second player accepts in the app.
During private testing the page explains how to install through an existing
TestFlight or Google Play invitation. The code grants no beta access. Update
`InstallGame` in `src/duel-invite.tsx` and both support guides at public launch.

On whoswiser.com a player can choose **Open in app** before joining. The link
`whoswiser://play/ABC234` fills in the room code. The player confirms a name in
the app, which uses its own room ticket. A seat already taken in a browser stays
there. The separate review environments never link into public rooms.

## Languages

The website starts in English regardless of the browser language. Choose **Svenska** or
**English** in the footer to switch languages in the current tab. The choice survives a
return from sign-in. App links with `?lang=sv` or `?lang=en` take priority over the language
in a guide URL and any earlier choice. Without JavaScript, the unprefixed support and privacy
guides are in English. The `/sv/` and `/en/` versions share the same section anchors.

In Couch Quiz a new guest starts with the website's language and can choose another before
joining. The phone remembers that preference, including the option to follow the TV.
Reconnecting with the same ticket restores the language
returned for that seat by the server, even if the player picked another language in another room.
The Cast receiver and TV follow the host. The server sends question text and options in the
player’s language. The web client translates category labels only for display and keeps category
keys and option positions unchanged for voting, artwork and scoring.

## Layout

The website, guest screens and receiver share Panda tokens and component styles in
`src/styles/theme.ts`. Use `space` for gaps and padding, `radius` for corners and
`primaryAction` for the dark, pill-shaped buttons. Panels use a 26 px radius,
smaller cards 18 px and fields 16 px. Give each featured panel a lower edge
in a deeper shade of its own color. Keep rays behind the owl and the trophy.
Use the shared SVG scenes behind the three animated pieces on the home page.
The question card and QR panel use soft gradients. When the server confirms
a guest’s answer, their phone shows the recorded response time and any
explanation just below the prompt. The owl reacts beside the verdict.
Difficulty, group results and a source link stay below the choices when
available. The TV shows the explanation in its reserved summary area once
the question closes. It never shows a guest’s response time on a question.

| Role | Phone / web | TV |
| --- | ---: | ---: |
| Detail | 4 px | 0.25 em |
| Tight group | 8 px | 0.5 em |
| Related items | 12 px | 0.75 em |
| Control inset and section gaps | 16 px | 1 em |
| Card padding | 20 px | 1.25 em |
| Roomy, block, wide | 24, 32, 40 px | 1.5, 2, 2.5 em |

Phone gutters use 20 px, or 16 px on screens up to 360 px wide, and respect the device's safe area. On a
wide TV, leave 5% on each side and 4% above and below. Size controls and panels
in em so long questions can shrink as a unit. The lobby fits the player list
independently to keep the invitation still. The QR image includes five white
modules on each edge. Leave another control inset above and below it for text.

## Motion

The [WebGL renderer](src/ui/rig.ts) shares the owl, sofa, gloves, trophy,
ticket and friends meshes with both native apps. A ticket appears on the code
entry form and friends greet guests in the lobby. Each piece loads
its geometry once. Each canvas retains the last pose while resting. Leaving the
viewport, hiding the page or putting Cast on standby stops playback. Reduced
motion and receivers without WebGL use the static posters and skip model downloads.
See [game art and animation](../../README.md#game-art-and-animation) for the
source models, timing and render commands.

On TV, [the backdrop](src/room/backdrop.ts) downloads a silent MP4 once and
loops it locally every 16 seconds. CSS keeps the background moving if video
playback fails or stalls. The QR code and text stay still. With reduced
motion, the browser skips the video download. To regenerate the backdrop,
run `node scripts/make-tv-background.mjs` from the repository root with FFmpeg
and libx264 installed.

## Category artwork

The home page, vote summaries, lists and question headers use a single
[WebP sheet](src/ui/topic-posters.webp) of 192 px resting poses. The same
images stay visible during loading, with reduced motion and without WebGL.
Run `node scripts/render-topic-posters.mjs` from the repository root after
editing the [models](../../brand/topics) or shaders. The script runs the web
renderer in Chrome and saves the sheet and its category IDs together. The
extra IDs `mixed` and `unknown` cover mixed quizzes and unrecognized labels.

Vite packs the meshes into one versioned gzip asset for animation. The TV
and joined guests load it once in the lobby and reuse it across questions
and rematches. The landing page waits until someone opens the category list.
The five preview icons above the list always use the same resting poses.

[Category artwork](src/ui/topic-art.tsx) shares one WebGL canvas and program.
Opening or scrolling a list keeps the icons still. Tapping a row
plays a short gesture, including when removing a vote. A new tap moves the
canvas to the latest row and immediately restores the previous resting pose.
During a question, a gesture runs during the 650 ms intro, then
holds its last pose without drawing more frames. A late download or reconnect
picks up at the current pose. The question and timer never wait for the model.

Keep the category name beside the decorative image. Size the image with
`--subject-size` on its container. The landing list uses 40–44 px, while in-game
images scale in em with the surrounding type and TV layout. The icon tests
check the bundled artwork and mappings for current and older Swedish names.

Run `node scripts/e2e-topics.mjs [origin] [screenshots]` against the website
to compare the preview before and after opening the list and check the 24
resting poses, taps, keyboard access, WebGL recovery, reduced
motion and layout across six widths. Only opening the subject list loads the
topic archive on the home page. The examples beside the icons use local copy.

## Development

From the repository root, run `npm ci`, `npm run build` and `npm run dev:worker`.
Open [the local entrance](http://127.0.0.1:8787/) or run `npm run dev` in a second
terminal for Vite with HTTP and WebSocket proxying. Use separate browser profiles for
test guests. See [the full guide](../../README.md) for native hosting and deployment.

- React and TypeScript render all screens. `src/main.tsx` loads the room module on demand.
- Panda CSS 2.0.1 generates utilities and styles into the ignored `styled-system/` folder.
  Typography, spacing and keyframes live in `src/styles/theme.ts`. `src/main.tsx` imports the
  local Familjen Grotesk variable font from Fontsource. The interface uses weight 400
  for body text, 500 for answers and labels, 600 for actions, 625 for questions and
  700 for headings and scores.
  Run `npm run styles -w @whoswiser/web` to regenerate after editing styles during development.
  Development startup, tests, type checking and production builds run it automatically.
- `src/room/connection.ts` maintains one WebSocket per screen and reconciles unconfirmed
  actions against the next snapshot. After five seconds away or a network change,
  the browser reconnects and restores the same seat. For shorter absences it checks
  the existing connection once. Healthy idle connections have no periodic polling.
- The guest ballot in `src/room/ballot.tsx` keeps **Mixed** first, followed by
  topics sorted alphabetically in the player's language. Only the options scroll. The header and
  save action stay within the visual viewport when the keyboard opens.
- The guest score includes a confirmed point while a question is open. At reveal,
  the room score already includes it. Only the host and TV get live answer counts.
- The private `yourElapsedMs` field comes from the room snapshot and survives
  reconnects. Show it in seconds with one decimal place. A pending or missed
  answer has no time. A guest who missed the question sees the explanation
  when the question closes.
- After a question closes, each player gets a name tag under the answer they picked.
  The phone wraps full names and highlights the current player. The TV displays one
  row per answer and cycles the rows locally every 2.6 seconds if they overflow.
  The lobby and live scores use the same paging, leaving the QR code stationary.
  When someone times out, the TV uses the score row for **Inget svar**.
- `src/room/cast.ts` loads Google's receiver SDK only on `/cast`. Android and iOS are
  the senders. A browser can display a room using `/tv`.
- `node scripts/e2e-language.mjs` checks the English default in a Swedish browser, the
  language switch, static guides, and an English guest playing with a Swedish host.
- `node scripts/e2e-soffquiz.mjs` uses installed Chrome to test two guests, a TV
  and a Cast receiver against the local Worker. The host uses the native HTTP contract.
  It also checks rejected web hosting, public metadata, voting, scoring, rematches,
  moderation, idle traffic, category animation, model reuse, response-time
  privacy and Cast shutdown. Test panel power saving and speaker volume on
  real hardware as well.
