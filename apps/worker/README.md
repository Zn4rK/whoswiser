# @klokduell/worker

Cloudflare Worker with Hono for routing and SQLite-backed Durable Objects as the only database.

| Object | One per | Stores | Notes |
| --- | --- | --- | --- |
| `UserDO` | player | profile, index of duels (the player's own view of each), seen questions, begun and finished pool sets, every answer, skill per category, own reports | the home screen and the profile are single reads |
| `DuelDO` | duel | the authoritative duel state | single writer, so turns cannot race; `alarm()` forfeits an expired turn; hibernating WebSockets tell an open duel screen to refetch |
| `SetDO` | pool set, mixed or category | every run, finished results, per-question right counts | addressed by set id, which carries the category id from the taxonomy (`natur-och-vader-003` vs `s003`); ranking and distribution are SQL aggregates over real results only |
| `DirectoryDO` | (single) | invite code → duel id; the set of quarantined question ids | selecting a round reads the quarantine list in one call |
| `StatsDO` | shard (16) | per-question statistics and report notes | sharded by a hash of the question id (`STATS_SHARDS` in `env.ts`) |
| `LadderDO` | (single) | every player's skill per category | answers "better than X % of players" on the profile |

The rules themselves are in `@klokduell/shared`; the objects add persistence, alarms and fan-out.
`DuelDO` keeps its state as one JSON document in a one-row table, because the shared engine
works on that document. The other objects use relational tables.

## What happens on an answer

`DuelDO` or `SetDO` checks the answer with the shared rules, then `record.ts` books it:

1. read the player's skill `θ` for the category from `UserDO`;
2. `StatsDO` (the question's shard) adds the attempt and recalibrates the difficulty `b`;
3. `UserDO` logs the answer and moves `θ` against `b`, then pushes the new skill to `LadderDO`.

The response carries the question's public statistics (`AnswerResult.stats`). A retried
answer is served from storage and is not counted twice. A question that was opened and
abandoned times out as wrong for the game but is not counted in the statistics.

## Reports and review

`POST /api/reports` stores the report in `UserDO` (one per player and question, answered
questions only) and counts it in the question's `StatsDO` shard, which quarantines the
question when the rule in `@klokduell/shared` says so and tells `DirectoryDO`.

Reviewer endpoints take `Authorization: Bearer <ADMIN_TOKEN>` and are closed when the
secret is not set:

- `GET /api/admin/questions` — quarantined, reported and suspicious questions from all shards.
- `POST /api/admin/questions/:id/clear` — back in rotation; earlier reports stop counting.

## Auth

Guests only. `POST /api/users` returns a token `<userId>.<HMAC-SHA256>` signed with
`AUTH_SECRET`; nothing is stored per session. Send it as `Authorization: Bearer …`
(`?token=` for the WebSocket). `GET /api/invites/:code` is public so that an invited
newcomer can see who is challenging them.

## Endpoints

See `routes` in `packages/shared/src/contract.ts`. Errors are
`{ "error": { "code", "message" } }` with the codes in `ErrorCodeSchema`.

## Run, test, deploy

```sh
npm run dev -w @klokduell/worker      # wrangler dev on :8787 (build apps/web first to get the client too)
npm test -w @klokduell/worker         # runs inside workerd via @cloudflare/vitest-pool-workers
npx wrangler secret put AUTH_SECRET   # production secrets
npx wrangler secret put ADMIN_TOKEN
npm run deploy -w @klokduell/worker
```

`wrangler.jsonc` serves `apps/web/dist` as static assets, with `/api/*` always reaching the
Worker first. `wrangler.test.jsonc` is the same without assets, so tests need no web build.
Tests run with `isolatedStorage: false`: per-test isolation cannot snapshot SQLite objects
that hold WebSockets, so each test signs up its own players.

## Known gaps

- The question bank, answers included, is bundled into the Worker. Fine for a prototype;
  a larger bank belongs in D1 or R2.
- No rate limiting, no cheating-suspicion score for players, no device attestation.
- An answer costs three object calls after the duel or set itself. Fine at prototype
  scale; at volume the statistics should go through a Queue.
- `LadderDO` is a single object and computes a percentile by reading a category's rows.
  It needs sharding or periodic histograms before it sees many thousands of players.
- Changing `STATS_SHARDS` orphans existing statistics.
- The admin token is compared as a plain string and there is no review UI.
- A duel that nobody joins is forfeited after 48 h but never deleted.
- `@cloudflare/vitest-pool-workers` has been renamed `@cloudflare/vitest-plugin`; the
  pinned version works with vitest 3.2 and should be migrated when vitest is upgraded.
