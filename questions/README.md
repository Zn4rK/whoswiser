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
dist/questions.sqlite  the same as a queryable database with full-text search (built, not committed)
tools/              wiki.py, corpus.py, dupcheck.py, bank.py, blindq.py, merge.py, snapshot.py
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

## Rules in short

Write from encyclopedic facts, never from other quizzes or TV shows. Avoid facts that change; put
the year in the question when a fact belongs to a moment. Exactly one option may be defensible.
At least three in four questions should work for players outside Sweden (`scope: global`).
See `BRIEF.md` for the full rules.
