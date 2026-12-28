# @whoswiser/worker

Cloudflare Worker with Hono for routing and [durable-db](https://github.com/eagerpatch/durable-db)
for SQLite storage in Durable Objects.

| Object | One per | Stores | Notes |
| --- | --- | --- | --- |
| `AccountDO` | (single) | login transactions, hashed provider identities and sessions, retired guest IDs and a deletion queue | enforces one account per provider subject |
| `UserDO` | player | profile, index of duels (the player's own view of each), seen questions, begun and finished pool sets, every answer, skill per category, own reports | the home screen and the profile are single reads |
| `DuelDO` | duel | the authoritative duel state | single writer, so turns cannot race; `alarm()` forfeits an expired turn; hibernating WebSockets tell an open duel screen to refetch |
| `SetDO` | pool set, mixed or category | every run, finished results, per-question right counts | addressed by set id, which carries the category id from the taxonomy (`natur-och-vader-003` vs `s003`); ranking and distribution are SQL aggregates over real results only |
| `DirectoryDO` | (single) | invite code → duel id; the set of quarantined question ids | selecting a round reads the quarantine list in one call |
| `StatsDO` | shard (16) | per-question statistics and report notes | sharded by a hash of the question id (`STATS_SHARDS` in `env.ts`) |
| `LadderDO` | (single) | every player's skill per category | answers "better than X % of players" on the profile |
| `RoomDO` | TV room code | host ID, guest tickets, questions, answers and scores | the display sees public results, each participant sees their own choice, and an alarm removes room data after four hours |

The rules live in `@whoswiser/shared`. The objects handle persistence, alarms and fan-out.
`DuelDO` stores the game in a one-row table. `RoomDO` stores the mutable game state
and the frozen list of questions separately, so a vote or answer only updates one small row.

## Question data at startup

Wrangler runs `scripts/pack-bank.ts` before local development and deployment.
It validates the shared bank and its translations, and writes the ID index, the pool sets and
one compressed file of question texts per language under `.generated/`. The texts are gzipped in
small blocks. The Worker loads them on demand without a storage request, and a pool reveal
unpacks just the block with the matching question. Duels and rooms can still
draw from the entire original list. The Worker test suite runs the same packer
and compares every question and set against the shared implementation.

## Schema changes

Each class extends `SqliteDurableObject` from `durable-db/db`. Schema changes run via
`ensureMigrations()` in `blockConcurrencyWhile`. RoomDO defers the first migration
until room creation so mistyped codes leave no tables. The existing six classes retain their binding names,
object keys and table layouts. Their `0001_*` migrations use `IF NOT EXISTS` so a populated
database can adopt the migration journal in place. Subsequent migrations add indexes for
duel history and report notes. `test/migrations.test.ts` exercises the upgrade on an evicted
object with existing player data.

Add a new, lexically ordered key to the object's `migrations` for each schema change.
Keep published entries intact. The durable-db journal records completed chunks per object.
Wrangler's `migrations` separately track changes to the set of object classes.

The directory uses the typed Kysely client exposed by durable-db. A single insert
reserves each invite code. The game objects use the base class's synchronous `sql` for
read-modify-write operations without yielding between checking and storing a move.
These handwritten classes keep the project's Wrangler workflow, alarms, RPC signatures
and hibernating WebSockets. The runtime dependency needs `nodejs_compat` in both configs.

## Soffquiz traffic and cost

Each room has one writer. Creating a room selects a default set of ten questions, excluding
quarantined IDs. A vote can change the draw at start. Guests use room tickets and have no global player record. Their
answers affect only the room scoreboard, keeping the statistics and profile objects
out of the answer path.

- The native app creates a room with `POST /api/rooms`. Creation and host-only HTTP
  commands (`participation`, `quiz`, `next`, `rematch`, `cancel`, `kick`) require a signed
  user token and `X-WhosWiser-Client: android` or `X-WhosWiser-Client: ios`.
  The Worker rejects missing or unknown app markers and requests containing
  `Origin` or `Sec-Fetch-*` with HTTP 403 `app_required` after authentication.
  This blocks ordinary browser hosting without additional network calls. Custom clients
  can set their own headers. Verifying a genuine app installation would require a
  separate attestation system such as Play Integrity or App Attest.
- `GET` and `POST /api/rooms/quizzes` read and save the signed-in author's private library.
  Supply a saved UUID to update or omit the id to create. `POST /api/rooms/quizzes/:id/delete`
  removes an entry. Each UserDO stores at most 12 quizzes and erases them on account deletion.
  Only the save endpoint accepts 96 KiB requests to fit 20 questions with explanations.
- `POST /api/rooms/:code/quiz` takes `game` and `quizId` in the lobby. A UUID selects a copy
  from the verified host's library. Any host can pick `"2026"` or resume voting with `null`.
  The RoomDO persists a snapshot with shuffled options so later edits and deletions cannot change
  a live game. One broadcast updates the lobby. There are no library calls per player or answer.
  Only `"2026"` accepts an optional integer `count` from 1 to 50. Omitting it selects 20 for older hosts.
  Questions are drawn without replacement from [year-2026.json](src/year-2026.json), separate
  from the general question bank. Each room tracks the indices actually shown across games.
  A draw uses unseen entries first and never repeats an entry within the same game.
- Open `/api/rooms/:code/ws` once per screen. The native host sends its bearer token
  on upgrade. The room validates the token and checks ownership before granting host
  controls. A socket cannot become a host by sending a message. Browser guests use
  `?role=guest` and send a guest ticket in their first message. TV screens are public
  and read-only. The QR contains a public link. The Cast channel carries the code and
  an optional sound setting.
- Creating with `{ "play": true }` seats the host using their authenticated UUID.
  An empty request creates a moderator-only seat. Hosts can change participation and their room nickname in the lobby.
  Their existing socket also delivers their own answers. No second guest session is needed.
- Players can send one editable ballot with up to three categories or Blandat and an optional
  integer question count. The maximum depends on the bank size and room lifetime.
  Four hours at 20.65 seconds per question allows up to 697 questions.
  The top three categories share the draw. Blandat wins a tie for first. The most popular
  count wins, with ties settled by distance to ten, then the smaller count.
- One snapshot includes the topic, prompt, options and server start time. The 650 ms
  introduction uses the time before `startsAt`. Answers are accepted from that instant
  up to the 20-second deadline. There is no separate broadcast to start the clock.
  The host can advance immediately upon reveal.
- Guests send `join`, `vote` and `answer`. Only the host may send `next`. Every answer
  or advance refers to the current game and question index. Retries cannot advance twice
  or change a locked choice. A reconnect restores the guest's choice from SQLite.
  A locked choice unlocks a private verdict, explanation, source and difficulty from the question bank.
  At reveal each player's public entry carries their choice or null for a timeout.
  Only the host and displays need a new count for each answer or vote.
- After the results, `POST /api/rooms/:code/rematch` with the finished game number keeps
  the room, guest tickets and display connections, resets scores and votes, increments
  the game number and renews the four-hour expiry. The host can also use
  `POST /api/rooms/:code/cancel` during a question or reveal to return everyone to
  the same lobby. Both endpoints require the current game number.
- A host can remove a guest via `POST /api/rooms/:code/kick` with `game` and `name`.
  A guest can leave via `POST /api/rooms/:code/leave` with `game` and the
  `X-Room-Ticket` header. The object retires the ticket in a separate SQLite table
  and closes all its sockets with code 4003 for removal or 4002 for a voluntary departure.
  The browser clears its stored ticket only on voluntary departure. No ticket is
  included in a public snapshot. The remaining players receive a fresh snapshot,
  including an immediate reveal if everyone left has answered.
- The server owns the deadline and releases the correct option when everyone has
  answered or time is up. Clients render the clock locally. The room uses hibernating
  WebSockets and one alarm for the next deadline or expiry. No timer runs every second.
  The private `yourElapsedMs` field measures the first accepted answer from
  `startsAt`. It survives resends and reconnects until the next question. The
  object omits it for spectators, missing answers and older saves without a time.
  An accepted move writes one state row. At expiry the object closes sockets and
  deletes its storage.

The [Cloudflare pricing model](https://developers.cloudflare.com/durable-objects/platform/pricing/)
counts 20 incoming WebSocket messages as one Durable Object request. Outgoing messages
are free and an object can stop accruing duration charges while it hibernates.
With a playing native host, one TV, eight guests, ten answers per player and no votes or reconnects,
expect 10 upgrades and 117 inbound messages (8 × 12 guest messages + 21 host commands).
This estimates transport only. Account separately for setup, Worker requests, alarms,
time active, storage operations and retries. [WebRTC](https://webrtc.org/getting-started/peer-connections)
would still need signaling and may need a [TURN relay](https://webrtc.org/getting-started/turn-server).

Run `SOFFQUIZ_IDLE_MS=15000 node scripts/e2e-soffquiz.mjs` from the repository root
against the local Worker. The test simulates the native host and Cast receiver,
drives guests and a TV in Chrome and checks that idle rooms need no requests
or messages. Use production metrics to determine actual charges.

## Opening a duel or pool question

`GET /api/pool` returns the category counts and, when available, a `resumeMixed`
ticket for a playable mixed set already in progress. Browsing does not read the
player's seen-question history or start a timer. With no unfinished mixed set,
only the player's object is needed for this overview.

Send `open: true` in the body of `POST /api/duels/:id/category` or `POST /api/pool/next`
to get the first playable `question` in the same response. Category picks and openings
share one duel write. Pool openings read progress from the revealed slot. The ordinary
preview request still leaves the timer untouched, and a repeated reveal reuses the slot.

## What happens on a duel or pool answer

`DuelDO` or `SetDO` checks the answer with the shared rules, then `record.ts` books it:

1. read the player's skill `θ` for the category from `UserDO`;
2. `StatsDO` (the question's shard) adds the attempt and recalibrates the difficulty `b`;
3. `UserDO` logs the answer and moves `θ` against `b`, then pushes the new skill to `LadderDO`.

The 20 second clock starts after the intro. A new slot requested during a
category pick has a 420 ms intro since the apps already showed the category
on tap. The Worker updates `serverNow` before returning the pick response to
include elapsed RPC time. Other reveals use 650 ms. Existing slots always
retain their original `startsAt`. Clients sending
`Accept: application/x-ndjson` on either answer endpoint receive the locked
`AnswerResult` with `stats: null` first. The same response carries a second line
with the statistics. In streamed duels the first line waits for the saved choice
and turn alarm. The two home lists refresh in the background. Each list rejects
older snapshots using the duel's `updatedAt`. The object uses `waitUntil` so leaving after the verdict
does not cancel the history update. Legacy clients get one JSON object with stats.
Errors before a verdict are regular JSON errors.

To diagnose category latency, `POST /api/pool/next` returns `Server-Timing` in
milliseconds. `worker` includes `auth`, the parallel `progress` and `quarantine` reads,
and `set` when a set is available. These timings include RPC waits. They do
not isolate SQLite execution time or the trip from the client to the Worker.

A retried answer is served from storage and is not counted twice. A question that was opened and
abandoned times out as wrong for the game but is not counted in the statistics.

After finishing a set, `GET /api/pool/sets/:id/result` includes the category,
explanation and source for each question. The same query reads the caller's saved
run to show their chosen answer and elapsed time. A timeout has `timedOut: true`,
a null `yourAnswer` and no `elapsedMs`. If an older result has no saved choices,
the review omits those personal fields and retains the original marks and ranking.

## Reports and review

`POST /api/reports` stores the report in `UserDO` (one per player and question, answered
questions only) and counts it in the question's `StatsDO` shard, which quarantines the
question when the rule in `@whoswiser/shared` says so and tells `DirectoryDO`.

Reviewer endpoints take `Authorization: Bearer <ADMIN_TOKEN>` and are closed when the
secret is not set:

- `GET /api/admin/questions` — quarantined, reported and suspicious questions from all shards.
- `POST /api/admin/questions/:id/clear` — back in rotation; earlier reports stop counting.

## Friends and moderation

Native clients use [the social contract](../../packages/shared/src/social.ts) with a verified
account bearer. Guests and room tickets cannot use it. Both parties must accept the
[community rules](https://whoswiser.com/regler) before sharing friend codes. A request
is addressed by the random eight-character code, never by display name. Only the recipient
can accept or decline. After a decline, the sender must wait 24 hours to ask again.

A single SQLite-backed `SocialDO` serializes changes to links, blocks, read cursors,
chat history and reports. The setup favors simplicity for the test audience. Monitor
load, storage and concurrent sockets before expanding. No social calls are needed for
QR guests. The hibernating `/api/friends/ws` socket uses a bearer header and only sends
a change signal. Clients fetch private data over authenticated HTTPS. There are no
background push notifications. The server stores plain text for delivery and moderation.
There is no end-to-end encryption.

- Up to 100 pending or accepted relationships per player. Each sender may attempt 10
  friend codes per minute and 50 per day, send 30 texts and 3 invitations per minute,
  and file 15 reports per minute. A nonce deduplicates sends in retained chat history.
- Read pages of 40 messages using `?before=<oldest-id>`. Each conversation keeps the
  latest 200 messages for up to 90 days. The read cursor never advances beyond an
  existing message in that conversation. The sender does not see read receipts.
- Removing or blocking a friend clears the conversation on both sides. Unblocking
  leaves the players disconnected. Direct invitations and rematches require the same
  friendship. Messages, social links, blocks and associated reports are erased when an
  account is deleted. Game results have a separate lifecycle.
- The plain-text filter is a first pass. Arrange human review of incoming reports,
  publish a monitored support contact and verify sign-in before inviting real users.
  Only reported content is copied to the review queue, for at most 90 days after the
  report. Dismissing a report or suspending the reported user removes that report.

Use a separate, private `SOCIAL_MODERATOR_TOKEN` Worker secret and provide it to the
moderator's command line via the environment or macOS Keychain (service
`com.whoswiser.moderation`, account `whoswiser.com`). If absent, the Worker falls back
to `ADMIN_TOKEN`. If both are missing, access is closed. Never share credentials or
reports with players, put them in the apps, or commit them. From the repository root,
run Node 22.18+ and use `--local` before the verb for local development.

```sh
node scripts/moderate-chat.ts list
node scripts/moderate-chat.ts list 50        # after report ID 50
node scripts/moderate-chat.ts dismiss 42
node scripts/moderate-chat.ts suspend 42     # report ID, removes all of this player's social links and chats
node scripts/moderate-chat.ts restore PLAYER_UUID
```

Record the target UUID privately before suspension for any appeal. Restoration allows new
requests. Deleted conversations cannot be restored. The production CLI connects only to
`https://whoswiser.com/api/admin/social`. The local flag uses a fixed development token
and loopback address.

## Auth

Duels require a verified account for both players, including invitations and rematches.
An open invitation shows the host's name but has no playable turn, category choices or
turn clock. A friend challenge also requires an active friendship. When a different account
accepts within 48 hours, the host gets a full 48 hours to play the first turn.
Before each move, the duel checks both IDs against the account registry. This catches
deleted accounts before cleanup reaches each duel, while allowing an opponent to be offline.
`POST /api/users` creates a guest profile for Mot alla and Soffquiz. A player joining
via QR uses a room ticket and never needs an account. Guests can save their progress
by linking a provider that has no existing account. A successful link retires the guest token.

`POST /api/profile` accepts only `{"name":"Sam"}` from the current guest or account
and returns the same private player shape as `GET /api/me`. Names use the 1–16
character signup limit and the friends content filter. Five changes per minute
are allowed. Retrying the current name is free. The player ID and sessions stay
the same. The player object queues the friends index and active duels with the
change, then updates up to eight immediately and retries pending updates by alarm.
Existing room aliases, completed matches and shared reviewer names stay fixed.

Set the following Worker secrets from `apps/worker` with `npx wrangler secret put NAME`.
Keep them out of source control, the web bundle and the native clients. Keep the existing
`AUTH_SECRET` stable. It signs guest tokens and protects stored Apple revocation credentials.

| Provider | Console setup | Worker secrets |
| --- | --- | --- |
| [Google](https://developers.google.com/identity/openid-connect/reference) | Web application client with redirect URI `https://whoswiser.com/api/auth/callback/google` | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| [Apple](https://developer.apple.com/help/account/capabilities/configure-sign-in-with-apple-for-the-web) | Enable Sign in with Apple for the primary App ID `com.eagerpatch.whoswiser` and associate Services ID `com.eagerpatch.whoswiser.login`. Register `whoswiser.com` and return URL `https://whoswiser.com/api/auth/callback/apple`. Create a Sign in with Apple key for the same app. | `APPLE_SERVICE_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` (the complete PKCS#8 .p8 file, with newlines or escaped `\n`) |

`GET /api/auth/providers` reports whether each provider has all its settings. Check the
full login and cancellation flows on both platforms with test accounts after configuration.
The app opens the Worker authorization URL in a system browser. The Worker verifies the
provider response and returns a short-lived code bound to the initiating app's proof.
The player chooses a nickname. The game never asks for email, contacts or a password.
Send the resulting 90-day session as `Authorization: Bearer …`. The duel WebSocket
also accepts `?token=`. `POST /api/auth/logout` signs out the current device.

`POST /api/auth/delete` invalidates sessions on all devices and removes the profile.
The [web deletion page](https://whoswiser.com/account/delete) requires a fresh provider
login and explicit confirmation. Durable alarms clear shared game data and retry Apple
revocation. Retired guest identifiers prevent old signed tokens from restoring access.
Older anonymous reports cannot be associated with an account. Legacy rooms expire
after four hours.

`npm run dev:worker` starts `src/dev.ts` with local secrets for simulator testing.
Keep this server on loopback. The simulator-only test account route needs a valid
local guest session. Production deploys `src/index.ts`, which excludes this route.

## Endpoints

See `routes` in `packages/shared/src/contract.ts`. Errors are
`{ "error": { "code", "message" } }` with the codes in `ErrorCodeSchema`.

## Run, test, deploy

```sh
npm run dev -w @whoswiser/worker      # wrangler dev on :8787 (build apps/web first to get the client too)
npm test -w @whoswiser/worker         # runs inside workerd via @cloudflare/vitest-plugin
cd apps/worker
npx wrangler secret put AUTH_SECRET   # production secrets
npx wrangler secret put ADMIN_TOKEN   # optional
npm run deploy
```

The `whoswiser` Worker serves `apps/web/dist` as static assets on `whoswiser.com`
and `www.whoswiser.com`. Browser navigation falls back to the React app for room
and invitation links. Requests to `/api/*` always reach the Worker first. `wrangler.test.jsonc` uses the local entry point without assets, so tests need no web build.
The Vitest 4 integration tests call the Worker through `exports.default.fetch`.
Each test creates its own players. The migration test uses `evictDurableObject` to
exercise a fresh constructor against populated storage.

## Known gaps

- The question bank, answers included, is bundled into the Worker, about 3 MB per language.
  Two languages make a 12 MB upload, and the limit is 64 MB.
- No rate limiting, no cheating-suspicion score for players, no device attestation.
- A duel answer checks both accounts with one object call before locking the answer.
  Recording an answer in either mode makes three more object calls. At volume the
  statistics should go through a Queue.
- `LadderDO` is a single object and computes a percentile by reading a category's rows.
  It needs sharding or periodic histograms before it sees many thousands of players.
- Changing `STATS_SHARDS` orphans existing statistics.
- The admin token is compared as a plain string and there is no review UI.
- A duel that nobody joins is forfeited after 48 h but never deleted.

## Isolated TestFlight and Google Play review accounts

Each store runs `src/review.ts` in a separate Worker with its own Durable Objects, secrets and login rate limits. The production entry point only supports Apple and Google sign-in and has no review login route. Test isolation with `npm test -- review-accounts.test.ts` from this directory.

| Store | Wrangler configuration | Exact HTTPS origin | Rate limit namespace |
| --- | --- | --- | --- |
| TestFlight | `wrangler.review.jsonc` | `https://whoswiser-review.eagerpatch.workers.dev` | `481739` |
| Google Play | `wrangler.play-review.jsonc` | `https://whoswiser-play-review.eagerpatch.workers.dev` | `481740` |

Build the web client first. Always pass the store's `--config <filename>` to Wrangler for both secret management and deployment. Keep every Durable Object binding local to its Worker. Each Worker accepts requests only at its configured `REVIEW_ORIGIN`. A browser's `Origin` header must match when present. Native clients can omit it. Login requires a client IP and allows up to ten attempts per minute per IP via the store's own limiter.

Generate a separate `AUTH_SECRET` per Worker and four independent random passwords, one per account per store, each with at least 144 bits of entropy. Set `REVIEW_VERA_DIGEST` and `REVIEW_LEO_DIGEST` as Worker secrets using the unpadded base64url SHA-256 digests of that store's passwords. Keep the originals in a password manager and share them only via that store's private review fields. Keep production credentials and all admin and OAuth bindings out of both deployments.

The demo accounts `vera` and `leo` start with a chat and a pending duel invitation. Each can sign in on a separate device. Sessions expire on the server after eight hours. Deleting a profile gives that store's demo account a fresh identity on its next login. Use a regular guest to test Google Cast because the receiver connects to whoswiser.com.
