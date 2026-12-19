# Klokduell (working name)

First playable prototype of a quiz duel game. Two players get the same questions in
six short rounds; a second mode, "Mot alla", ranks everyone who has played the same
fixed set of ten questions, either mixed ("Blandat") or within one category. Questions follow the Swedish TV-quiz form: a short topic
heading is revealed first, then a one-sentence question with four plausible options.

The product name is not decided. It lives in one constant, `APP_NAME` in
`packages/shared/src/config.ts`.

The final clients will be native Swift and Kotlin. This repo is the web prototype and
the reference implementation of the API contract those clients will follow.

```
packages/shared   rules, zod contract, question bank, scoring, seeded RNG   (no build step)
apps/worker       Cloudflare Worker: Hono + six SQLite-backed Durable Objects
apps/web          Vite + TypeScript client, mobile-first, no framework
questions/        the sourced question bank and its fact-check pipeline (see questions/README.md)
questions/        the question-writing pipeline and its output, questions/sv.json (see questions/README.md)
scripts/          question sync, screenshot playthrough, two-browser e2e
screens/          screenshots from the last playthrough
```

## Run it

```sh
npm install
npm test            # shared rules, Worker in workerd, local backend
npm run build       # typecheck everything, build web (dist + dist-demo), dry-run the Worker bundle
```

Play without a server (rules run in the browser, opponents are simulated):

```sh
npm run dev         # http://localhost:5173/?backend=local
```

Play for real against a local Worker (two browser windows, one invite link):

```sh
npm run dev:worker  # http://localhost:8787  — serves the API and apps/web/dist
npm run dev         # optional: Vite on :5173 with hot reload, proxying /api to :8787
```

The offline demo is one self-contained file: `apps/web/dist-demo/index.html`.

## Deploy

```sh
npm run build
cd apps/worker
npx wrangler secret put AUTH_SECRET   # once; signs the guest tokens
npx wrangler secret put ADMIN_TOKEN   # once; opens the review endpoints
npx wrangler deploy                    # API + web client on one origin
```

No D1, KV or R2 is needed: all state is in Durable Object SQLite storage.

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
the app never reads `questions/` at runtime. A new category needs a stage colour in
`apps/web/src/ui/theme.ts` (the typecheck says so, and a test holds every colour to 4.5:1 against white text).
Names from older banks ("Djur och natur", "Film & TV", …) are mapped to their successors in
`packages/shared/src/categories.ts`.

## How the pieces fit

- **One rule engine.** `packages/shared/src/duel.ts` and `pool.ts` are pure functions over
  JSON state. The Worker's Durable Objects and the browser's `LocalBackend` both run them,
  so the demo cannot drift from the server.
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
- **Honest numbers.** On the Worker, pool rankings count only real, finished runs. The
  simulated friend and the simulated pool field exist only in `LocalBackend` and are
  labelled in the UI.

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

```sh
python3 scripts/screens.py                      # full playthrough of the demo → screens/
python3 scripts/e2e-remote.py http://127.0.0.1:8787   # two browsers against `npm run dev:worker`
```

Both need Python Playwright and Chrome (`CHROME=/path/to/chrome`).

## Known gaps

See the end of each package README. The short list: no accounts beyond guest tokens, no
push notifications, no ads or purchases, no "app in background counts as wrong" rule, no
sound, no review UI (the admin endpoints return JSON), and pool sets are derived from the
bank instead of being curated and stored: when the bank grows, set ids keep their names
but get different questions, so rankings and "played" marks from before no longer refer
to the same sets. Fine for a prototype; production must persist the sets.
