# Questions

The Swedish question bank and the pipeline that keeps it honest.

Every question has a short topic heading ("rubrik"), one sentence, four plausible options, a
**source** (a Swedish or English Wikipedia article) and **evidence**: a verbatim passage from that
article that contains the answer. Players see the source after answering; the evidence is
editorial data and never ships to a client. Field by field: `SCHEMA.md`.

```
taxonomy.json       the 24 categories (id, Swedish and English name, scope note)
BRIEF.md            style, sourcing and metadata rules given to every writer
ASSIGNMENTS.md      the writer areas of the latest round (two per category)
parts/*.jsonl       writer intake, one file per area, one question per line
drop.txt            ids removed after review (duplicates, disputed facts), with reasons
not_dupes.txt       pairs dupcheck flags that were reviewed and test different facts
blind/              answer-free batches and the blind answers from a second model
review/             semantic duplicate review: inputs, verdicts (dups-*.json) and rewordings
enrich/             category and metadata overlays for the first-round questions
sources/            frozen text of every source article fetched from the live Wikipedia API
bank/<category>.jsonl  store of record, built by tools/bank.py (active and dropped, with checks)
sv.json             active questions for the app (built)
translations/       one file per language: heading, question, options and explanation for each question id
dist/questions.sqlite  the same as a queryable database with full-text search (built, not committed)
tools/              translate.py, wiki.py, corpus.py, dupcheck.py, bank.py, blindq.py, merge.py, snapshot.py
```

## The checks

1. **Source check (automatic).** `python3 tools/wiki.py check parts/*.jsonl` fails a question unless
   the evidence is a verbatim passage of its source article and contains the answer (or one of
   `answer_aliases`). It also checks the schema, four distinct options and lengths. Article text comes
   from, in order: `tools/cache/`, `sources/live-snapshot.jsonl.gz`, the local Swedish dump
   (`tools/corpus.py`), and only then the live API. On a fresh clone the check passes offline once
   the local dump is built.
2. **Blind check (second model).** `tools/blindq.py make <slug>` writes a writer's questions without
   answers; a different model answers them and flags ambiguity (`blind/answers-r3-<slug>.json`).
   Disagreements and flags are resolved by hand: a fix in the part file, or a line in `drop.txt`.
3. **Duplicates (three layers).** Writers run `tools/dupcheck.py` on their file. At merge, a semantic
   review reads every group of questions that share an answer and every category in full, looking for
   the same fact asked twice, asked the other way round, or given away by another question's wording
   (`review/`). Real duplicates go to `drop.txt`; give-aways are reworded.
4. **Players (later).** In the game, report rates and answer statistics flag questions that are wrong,
   ambiguous or badly calibrated.

## Workflow

```sh
python3 tools/wiki.py check parts/*.jsonl   # must report 0 failing
python3 tools/dupcheck.py --all             # must report 0 unresolved pairs
python3 tools/bank.py                       # → bank/, sv.json, dist/questions.sqlite, bank/SUMMARY.json
python3 tools/snapshot.py                   # refresh sources/ after new live-API fetches
cd .. && npm run questions                  # copy into the app bank (strips editorial fields) and npm test
```

Building the local corpus once (about 3 GB, 20 minutes): download
`svwiki-20251215-cirrussearch-content.json.gz` from dumps.wikimedia.org and run
`python3 tools/corpus.py build <file>`. Wikipedia rate-limits shared IPs, so live fetches go one at a
time and honour `Retry-After`.

## Languages

Swedish is the source language. `translations/<language>.jsonl` holds the other languages, one line per question id
with the options **in the same order as in `sv.json`**, so an id and an option number mean the same thing everywhere.
Evidence, difficulty, category, source and all other metadata live only on the Swedish question.

```sh
python3 tools/translate.py status            # how many are translated and how many are waiting
python3 tools/translate.py todo en           # new questions, and those whose Swedish text changed
python3 tools/translate.py merge en new.jsonl
```

Each translation carries `of`, a fingerprint of the Swedish text it was made from. If the Swedish question, options, key
or explanation changes, the old translation is left out of the game until someone redoes it. A line with `skip` says why
a question does not work in that language. Questions with `scope: se` or `english_ok: false` are not translated.

New English and mixed-language games require a current translation, `scope: global`,
`english_ok: true` and no `SE` region. The sync script also checks both versions of the
topic and prompt for references to Sweden. In [international.json](international.json),
add a source title to `localSources` for topics that depend on Swedish knowledge, or a
question id and reason to `exclude` for individual exceptions. Run `npm run questions`
and `npm test` from the repository root. The optional fifth value `false` in generated
`text.en.json` keeps a translation available for history only. Automated screening can
miss cultural references, so review new questions for local assumptions.

Use `avoid_with` when a question reveals another answer. One direction is sufficient.
The game enforces it in both directions across all rounds in a duel and within each quiz.

To add a language: translate what `todo <language> --all` or `todo <language>` lists, merge it, add the language to `LANGUAGES` in
`packages/shared/src/language.ts` and `translations.ts`, and run `npm run questions`. Then check it blind: let someone answer the translated
questions without the key. That finds mistranslations, options that became synonyms, and headings that give the answer away.

## Rules in short

Write from encyclopedic facts, never from other quizzes or TV shows. Avoid facts that change; put
the year in the question when a fact belongs to a moment. Exactly one option may be defensible.
At least three in four questions should work for players outside Sweden (`scope: global`).
See `BRIEF.md` for the full rules.
