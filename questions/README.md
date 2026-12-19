# Questions

The Swedish question bank and the pipeline that keeps it honest.

Every question has a short topic heading ("rubrik"), one sentence, four plausible options, a
**source** (a Swedish or English Wikipedia article) and **evidence**: a verbatim passage from that
article that contains the answer. Players see the source after answering; the evidence is
editorial data and never ships to a client.

```
BRIEF.md          style and sourcing rules given to every writer
parts/*.jsonl     one file per area (geo, his, vet, nat, spr, kul, noj, var), one question per line
drop.txt          ids removed after review (duplicates, disputed facts), with reasons
sv.json           the merged bank (output of merge.py)
tools/wiki.py     search Wikipedia, read an article, and `check` a parts file
tools/merge.py    merge parts → sv.json, write blind-check batches, compare blind answers
tools/dupcheck.py flag questions that probably test the same fact (writers run it on their file)
not_dupes.txt     flagged pairs that were reviewed and test different facts
blind/            answer-free batches and the blind answers from a second model
```

## The checks

1. **Source check (automatic).** `python3 tools/wiki.py check parts/*.jsonl` fetches each source
   article (cached in `tools/cache/`, not committed) and fails a question unless the evidence is a
   verbatim passage of the article and contains the answer (or one of `answer_aliases`). It also
   checks the schema, four distinct options, lengths and duplicates.
2. **Blind check (second model).** `tools/merge.py blind 310` writes the questions without answers;
   a different model answers them and flags ambiguity. `tools/merge.py compare` lists disagreements
   and flags for a human to resolve. Removals go in `drop.txt`.
3. **Players (later).** In the game, report rates and answer statistics flag questions that are
   wrong, ambiguous or badly calibrated.

## Workflow

```sh
python3 tools/wiki.py check parts/*.jsonl   # must report 0 failing (except known duplicates in drop.txt)
python3 tools/merge.py merge                # → sv.json, prints counts and look-alike pairs
python3 tools/dupcheck.py --all             # must report 0 unresolved pairs: drop real duplicates, list false alarms in not_dupes.txt
cd .. && npm run questions                  # copy into the app bank (strips evidence) and npm test
```

Wikipedia rate-limits shared IPs. Fetch one article at a time and honour `Retry-After`.

## Duplicates

Three layers: writers get `existing_questions.txt` and must run `tools/dupcheck.py` on their file before finishing;
at merge `dupcheck.py --all` flags every pair with the same answer and a similar question, the same source and answer,
or near-identical text; a reviewer (model or human) sorts each pair into `drop.txt` or `not_dupes.txt`. In the game,
each player's seen set keeps a question from coming back to the same player.

## Rules in short

Write from encyclopedic facts, never from other quizzes or TV shows. Avoid facts that change; put
the year in the question when a fact belongs to a moment. Exactly one option may be defensible.
See `BRIEF.md` for the full rules.
