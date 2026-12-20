# Who’s Wiser? on the web

[whoswiser.com](https://whoswiser.com) is the room entrance for Soffquiz. A guest can
join with a code or a QR link and play without an account. Duels, Mot alla, profiles, friends and chat
live in the [Android](../android/README.md) and [iOS](../ios/README.md) apps.

![Soffquiz room entrance](../../screens/soffquiz.png)

## Routes

| Path | Behavior |
| --- | --- |
| `/` | Join a room or browse game modes, hosting instructions, category counts and FAQs |
| `/play`, `/play/:code` | Guest entry and voting, questions, answers and results |
| `/host`, `/host/:code` | Retired links return to the guest entrance and explain how to host in the app |
| `/tv`, `/tv/:code` | Large-screen display with a QR code and live updates |
| `/cast` | Web Receiver for Google Cast application `DF92C4B2` |
| `/join/:code` | Validate a duel code locally and offer `whoswiser://join/:code` plus a copy button |
| `/regler` | Read the in-app friends and chat rules. Link to `#anmal` for reporting and blocking, or `#sparas` for data retention |
| `/account/delete` | Verify a saved account with its provider, then request explicit confirmation before erasing it |

The landing, invitation and community rules screens make no game API requests. Vite counts the questions
in each category at build time and sends only the totals to the client. The app link
`whoswiser://home` opens the installed app. The host chooses **Soffquiz** in that app.
The [Worker](../worker/README.md#soffquiz-traffic-and-cost) rejects browser attempts
to create and control a room. Each guest gets a random
ticket stored per room. Neither the host token nor that ticket appears in the URL or
QR code. The receiver only gets a room code and a sound preference.

## Layout

The website, guest screens and receiver share Panda tokens and component styles in
`src/styles/theme.ts`. Use `space` for gaps and padding, `radius` for corners and
`primaryAction` for gold buttons. The four-point steps match the native layouts.
Panels use a 24 px radius, actions 20 px and fields 16 px. Give white and pale
surfaces a soft 1.5 px `edge.light` border and use the translucent `edge.tint`
on colored tiles. Keep shadows off the controls and illustrations.

| Role | Phone / web | TV |
| --- | ---: | ---: |
| Detail | 4 px | 0.25 em |
| Tight group | 8 px | 0.5 em |
| Related items | 12 px | 0.75 em |
| Control inset and section gaps | 16 px | 1 em |
| Card padding | 20 px | 1.25 em |
| Roomy, block, wide | 24, 32, 40 px | 1.5, 2, 2.5 em |

Phone gutters use 24 px, or 16 px on screens up to 360 px wide, and respect the device's safe area. On a
wide TV, leave 5% on each side and 4% above and below. Size controls and panels
in em so long questions can shrink as a unit. The lobby fits the player list
independently to keep the invitation still. The QR image includes five white
modules on each edge. Leave another control inset above and below it for text.

## Category artwork

The landing page, ballot, lobby and question header use `subjectIcon` from
`src/ui/subjects.tsx`. Vite inlines the full-color SVGs from the shared
[`Categories.xcassets`](../../brand/Categories.xcassets) catalog so changing
questions on Cast requires no image requests. Each `<id>.imageset/<id>.svg`
uses a 64 × 64 viewBox. Use the taxonomy ID for new artwork. The extra IDs
`mixed` and `unknown` cover mixed quizzes and unrecognized labels.

Keep the category name beside the decorative image. Size the image with
`--subject-size` on its container. The landing list uses 40 px, while in-game
images scale in em with the surrounding type and TV layout. The icon tests
check the bundled artwork and mappings for current and older Swedish names.

## Development

From the repository root, run `npm ci`, `npm run build` and `npm run dev:worker`.
Open [the local entrance](http://127.0.0.1:8787/) or run `npm run dev` in a second
terminal for Vite with HTTP and WebSocket proxying. Use separate browser profiles for
test guests. See [the full guide](../../README.md) for native hosting and deployment.

- React and TypeScript render all screens. `src/main.tsx` loads the room module on demand.
- Panda CSS 2.0.1 generates utilities and styles into the ignored `styled-system/` folder.
  Typography, spacing and keyframes live in `src/styles/theme.ts`. `src/ui/fonts.ts` loads local Nunito for the hero, results and game numbers. Familjen Grotesk supplies the remaining text and loads extended Latin glyphs on demand.
  Run `npm run styles -w @whoswiser/web` to regenerate after editing styles during development.
  Development startup, tests, type checking and production builds run it automatically.
- `src/room/connection.ts` maintains one WebSocket per screen and reconciles unconfirmed
  actions against the next snapshot. After five seconds away or a network change,
  the browser reconnects and restores the same seat. For shorter absences it checks
  the existing connection once. Healthy idle connections have no periodic polling.
- `src/ui/owl.tsx` plays the greeting once, then loads the spin when a visitor
  activates the owl on the home page. Reduced motion uses a still. Both page
  visibility and Cast standby stop playback.
- After a question closes, each player gets a name tag under the answer they picked.
  The phone wraps full names and highlights the current player. The TV displays one
  row per answer and cycles the rows locally every 2.6 seconds if they overflow.
- `src/room/cast.ts` loads Google's receiver SDK only on `/cast`. Android and iOS are
  the senders. A browser can display a room using `/tv`.
- `node scripts/e2e-soffquiz.mjs` uses installed Chrome to test two guests, a TV
  and a Cast receiver against the local Worker. The host uses the native HTTP contract.
  It also checks rejected web hosting, public metadata, voting, scoring, rematches,
  moderation, idle traffic and Cast shutdown. Test panel power saving and speaker
  volume on real hardware as well.
