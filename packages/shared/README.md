# @whoswiser/shared

Everything the server and every client must agree on. Plain TypeScript, consumed as source.

| File | What it holds |
| --- | --- |
| `config.ts` | `APP_NAME`, round and set sizes, timings, the invite-code alphabet |
| `contract.ts` | zod schemas for every HTTP and WebSocket payload, plus the `routes` table |
| `taxonomy.ts`, `categories.ts` | the categories (id, Swedish and English name), copied from `questions/taxonomy.json` by `npm run categories`; older category names and what replaced them |
| `questions.ts`, `bank.ts` | question schema, validation, the active Swedish bank |
| `language.ts`, `translations.ts`, `international.ts` | question language, translated texts and international sets |
| `conflicts.ts` | bidirectional exclusions for questions that give each other away |
| `select.ts` | category choices, round selection (unseen first, mixed scope, never quarantined), fixed pool sets |
| `slots.ts` | one player's attempt at one question: option order, clock, verdict |
| `duel.ts` | duel rules: turn order, reveal, answer, timeouts, forfeits, per-player view |
| `pool.ts` | pool runs, ranking, distribution, per-question shares |
| `rating.ts` | the skill and difficulty model and its online update |
| `stats.ts` | per-question statistics, quarantine rule, suspicion checks |
| `profile.ts` | a player's skill rows and the profile view |
| `rng.ts` | seeded RNG, shuffle, invite codes |
| `errors.ts` | `GameError` codes and their HTTP statuses |

## The contract

`contract.ts` is the single source for the API. `routes` lists every endpoint with its
method, path, body and response schema. For the native apps, export it to JSON Schema or
OpenAPI (for example with `zod-to-json-schema`) and generate Swift and Kotlin types from that.

Two rules shape the payloads:

- `DuelView` is a projection for one player. It never contains question text or answers,
  and it hides the opponent's marks for rounds the viewer has not finished.
- `QuestionView` carries the shuffled options but no answer. `AnswerResult` is the only
  payload with the correct option, the explanation and the source.

## Languages

A question has a single id, answer index and canonical option order across languages.
Duels shuffle options per player. Soffquiz stores a shared permutation so each colour and
letter refers to the same answer across phones and the TV.

- The client sends `X-Question-Language: en` with its requests. Without it the player gets Swedish. The server ignores
  `Accept-Language`: many Swedes have their phone in English. `GET /api/languages` lists the choices.
- A duel between Swedish players uses the whole Swedish bank. No rounds start before the opponent joins.
  If anyone chooses English, rounds use the international selection. This requires a current translation,
  global scope and the [editorial checks](../../questions/README.md#languages).
- **Which text** a player sees follows that player. In Soffquiz the TV shows the host's language and a guest may
  pick another one when joining.
- The English catalog reuses rankings for identical sets and adds `en-` tickets for extra sets.
  New daily quizzes use the international selection. Older games keep their original questions
  and display Swedish where a translated text is unavailable.
- Category names on the wire stay Swedish. They are keys; `categories.ts` has the English names.

Run `node scripts/e2e-language.mjs` from the repository root with a built website and the local
Worker running to test the Swedish TV and English phone, including a reconnect.

## Duel rules in one paragraph

The invitation waits up to 48 hours for another account to accept. Only then does the first
turn start. Each duel has six rounds of three questions. Seat 0 picks a category and plays round 1; seat 1 plays
round 1, then picks and plays round 2; and so on, seven turns in all. One point per right
answer; a tie goes to the lower total answer time. Each question allows 20 s, starting
`TOPIC_INTRO_MS` after it was revealed so the client can show the topic first. A question
that was opened and abandoned counts as wrong; a turn left for 48 h forfeits the duel.

## Skill and difficulty

One scale for players and questions, updated after every answer in a duel or a pool set.

```
P(right) = 0.25 + 0.75 · σ(θ − b)
```

- `θ` is the player's skill in the question's category; 0 is an average player.
- `b` is the question's difficulty; it starts at −1, 0 or +1 from the writer's 1, 2 or 3.
- 0.25 is the chance of a blind guess among four options, so the model never expects less.

After an answer both move by the surprise, `right − P`:

```
θ ← θ + K_player · (right − P)        K_player   = max(0.06, 0.6 / (1 + answers / 20))
b ← b − K_question · (right − P)      K_question = max(0.02, 0.4 / (1 + attempts / 30))
```

A new player or question moves fast and then settles; both are clamped to ±4. A test
feeds 3 000 simulated answers to questions with a known difficulty and checks that `b`
lands within 0.45 of it.

What players see is derived from these numbers:

| Shown | Rule |
| --- | --- |
| Lätt / Medel / Svår | `b < −0.5`, in between, `b > 0.5` |
| "X % svarade rätt" | only from 20 attempts (`MIN_ATTEMPTS_FOR_SHARE`) |
| Level 1–10 and the skill bar | `θ` from −2.5 to +2.5 mapped linearly; `θ = 0` is level 5 |
| Strongest, weakest, "better than X %" | categories with at least 3 answers (`MIN_ANSWERS_TO_RANK`); the comparison also needs 5 other rated players |

## Reports, quarantine and suspicion

Reasons: `wrong_answer`, `multiple_correct`, `outdated`, `unclear`, `typo`, plus an optional
note of up to 280 characters that only reviewers see. A player can report a question once,
and only after answering it.

A question is **quarantined** (never selected; pool sets containing it are skipped) when its
open reports are at least 3 **and** at least 5 % of its attempts. Both conditions matter: the
count stops one angry player, the share stops a popular question from being pulled over a
handful of reports. Clearing a quarantine marks the reports so far as reviewed, so three
new ones are needed to trigger it again.

Independently of reports, `suspicions()` flags a question for review when

- `inverted_skill`: with at least 15 right and 15 wrong answers, the players who got it
  wrong have a mean `θ` more than 0.2 above those who got it right;
- `popular_distractor`: among at least 15 answers from above-average players (`θ > 0`),
  one wrong option was picked more often than the key.

Suspicion never quarantines by itself; it puts the question on the review list.

## Pool sets

`poolCatalog(bank)` builds every set there is: the mixed sets (`s001`, `s002`, …) from the
whole bank and each category's own sets (`geografi-001`, `natur-och-vader-001`, …) from that
category's questions. The category's id from the taxonomy is part of the set id, so mixed and
category sets can never collide. A question is in one mixed set and in one set of its category. A category with
fewer than ten questions has no set yet; leftovers that don't fill a set are left out.

`nextPoolSet` chooses for a player: a begun set first, otherwise the unplayed set with the
fewest questions the player has already seen (in duels or other sets), lowest number on a
tie. A new player therefore starts on set 1, which keeps players together on the same sets.
A set that contains a quarantined question is skipped.

`POST /api/pool/next` takes `{ "category": "Geografi" }` (the Swedish name, the id or an older name), or nothing for the mixed sets, and
`GET /api/pool` returns how many sets exist and are finished, mixed and per category.

The layouts in `questions/pool-layout.{sv,en}.json` back `catalogSv` and `catalogEn`.
`npm run questions` appends new sets. A retired set keeps its number and history.
`retired.sv.json` supplies archived texts for past results and compatible runs already
in progress. Keep these records when replacing a bank.

An `avoid_with` link blocks the pair in either order. The graph covers earlier rounds
even after a player changes language. New fixed sets can swap questions to repair conflicts.
Existing sets with a conflict are withdrawn from play and keep their original ids.

## Scope balance

Questions carry `scope`: `se`, `nordic` or `global`. A round of three aims for one local
(`se` or `nordic`) and two global questions. Freshness and category come first: an unseen
question of the "wrong" scope beats a seen one of the right scope. Pool sets deal the local
questions round-robin over all sets (at most half a set) and fill up with global ones, so
each set mirrors the bank's mix and none is all-Swedish. Category sets are built the same
way from the category's own questions, so the mix holds wherever the category allows it.

## Tests

```sh
npm test -w @whoswiser/shared
```

## Known gaps

- The rating update is Elo-style, not a fitted IRT model: there is no per-question
  discrimination, and the guessing floor is fixed at 0.25.
- Thresholds (quarantine, suspicion, label cut-offs) are first guesses to tune on real data.
- Seen-question history is an exact id set, not the Bloom filter from the design document.
