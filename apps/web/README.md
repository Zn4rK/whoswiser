# Who’s Wiser? on the web

[whoswiser.com](https://whoswiser.com) is the room entrance for Soffquiz. A guest can
join with a code or a QR link and play without an account. Duels, Mot alla and profiles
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

The landing and invitation screens make no game API requests. Vite counts the questions
in each category at build time and sends only the totals to the client. The app link
`whoswiser://home` opens the installed app. The host chooses **Soffquiz** in that app.
The [Worker](../worker/README.md#soffquiz-traffic-and-cost) rejects browser attempts
to create and control a room. Each guest gets a random
ticket stored per room. Neither the host token nor that ticket appears in the URL or
QR code. The receiver only gets a room code and a sound preference.

## Development

From the repository root, run `npm ci`, `npm run build` and `npm run dev:worker`.
Open [the local entrance](http://127.0.0.1:8787/) or run `npm run dev` in a second
terminal for Vite with HTTP and WebSocket proxying. Use separate browser profiles for
test guests. See [the full guide](../../README.md) for native hosting and deployment.

- React and TypeScript render all screens. `src/main.tsx` loads the room module on demand.
- Panda CSS 2.0.1 generates utilities and styles into the ignored `styled-system/` folder.
  Tokens and keyframes live in `src/styles/`. The bundled fonts load through `src/ui/fonts.ts`.
  Run `npm run styles -w @whoswiser/web` to regenerate after editing styles during development.
  Development startup, tests, type checking and production builds run it automatically.
- `src/room/connection.ts` maintains one WebSocket per screen and reconciles unconfirmed
  actions against the next snapshot. Healthy idle connections have no periodic polling.
- `src/room/cast.ts` loads Google's receiver SDK only on `/cast`. Android and iOS are
  the senders. A browser can display a room using `/tv`.
- `node scripts/e2e-soffquiz.mjs` uses installed Chrome to test two guests, a TV
  and a Cast receiver against the local Worker. The host uses the native HTTP contract.
  It also checks rejected web hosting, public metadata, voting, scoring, rematches,
  moderation, idle traffic and Cast shutdown. Test panel power saving and speaker
  volume on real hardware as well.
