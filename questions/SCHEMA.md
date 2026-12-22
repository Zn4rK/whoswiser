# Question bank schema

`bank/<category-id>.jsonl` is the store of record: one JSON object per line, one file per category in
`taxonomy.json`. Every question ever accepted or rejected stays here with its status, so the history of a
question survives edits. `sv.json` (active questions for the app) and `dist/questions.sqlite` are built from it
by `tools/bank.py` and can always be regenerated.

## Fields

| Field | Type | Meaning |
|---|---|---|
| `id` | string | Stable id, `<writer>-<nnnn>`. Never reused. |
| `lang` | `"sv"` | Language of `question`, `options`, `topic`, `explanation`. Translations are in `translations/<language>.jsonl` with the same id and option order (see README). |
| `category` / `category_id` | string | Display name (Swedish) and stable id from `taxonomy.json`. |
| `topic` | string | The short heading shown before the question ("rubrik"). |
| `question` | string | One sentence, ends with "?". |
| `options` | string[4] | Exactly four options, shuffled once at write time; the app shuffles again per player. |
| `answer` | 0–3 | Index of the correct option. |
| `difficulty` | 1–3 | Writer's estimate: 1 most adults know, 2 a keen quizzer, 3 hard. The live, calibrated difficulty comes from player answers (see the app's rating model). |
| `explanation` | string | One extra fact shown after answering, 15–140 characters; only facts the source states. Every active question has one. |
| `explanation_evidence` | string? | Verbatim passage of the source article that supports the explanation. Present on explanations written or replaced from 2026-12-22. |
| `scope` | `"se"` / `"nordic"` / `"global"` | How local the knowledge is. Swedish players can get all three; an English edition takes `global`. |
| `english_ok` | boolean | Whether the question works when translated for an international audience. |
| `translation_note` | string? | What a translator must watch (wordplay, Swedish names of things). |
| `tags` | string[] | 1–4 lowercase Swedish theme tags, for theme packs and search. |
| `region` | string[] | ISO 3166-1 alpha-2 codes, continent codes (`EU AS AF NA SA OC AN`) or `WORLD`. |
| `era` | string? | `forntid`, `antiken`, `medeltiden`, `1500-talet` … `2000-talet`, or null. |
| `answer_type` | string | `person place year number work organism term organisation event object other`. Years and numbers can later become "closest wins" questions. |
| `answer_wiki` / `answer_qid` | string? | Swedish Wikipedia title and Wikidata id of the answer when it is a named thing; lets us fetch the English name. |
| `source` | `{title, url, qid?}` | The article that proves the answer; `qid` is its Wikidata id, which gives the English article. Shown to players after answering. |
| `evidence` | string | Verbatim passage from the source that contains the answer. Editorial only, never shipped to clients. |
| `answer_aliases` | string[]? | Other spellings of the answer that occur in the evidence. |
| `avoid_with` | string[]? | Ids of questions whose answers this question gives away. Either direction excludes the pair from an entire duel, set, daily quiz or Soffquiz game. |
| `status` | `"active"` / `"dropped"` / `"quarantined"` | Only active questions are played. |
| `status_reason` | string? | Why a question was dropped (duplicate of…, disputed fact…). |
| `checks.evidence` | `"pass"` | The evidence was found verbatim in the source by `tools/wiki.py check`. |
| `checks.blind` | `"agree"` / `"disagree_reviewed"` / `"pending"` | A second model answered without the key; disagreements were reviewed by hand. |
| `checks.blind_note` | string? | The blind reviewer's remark, if any. |
| `checks.duplicates` | `"clear"` / `"pending"` | `tools/dupcheck.py` has no unresolved pair for this question. |
| `origin` | `{writer, round}` | Which writer batch produced it. |

## SQLite (`dist/questions.sqlite`)

`question` (one row per question, all fields above flattened, JSON for lists), `option` (four rows per question,
with `correct`), and `question_fts` (full-text search over topic, question and options). Example:

```sql
SELECT category, scope, count(*) FROM question WHERE status = 'active' GROUP BY 1, 2;
SELECT id, question FROM question_fts WHERE question_fts MATCH 'Vasa';
```

## Sources and the corpus

Swedish sources are checked against a local copy of Swedish Wikipedia (CirrusSearch dump 2025-12-15, built by
`tools/corpus.py`). English sources, and some Swedish ones fetched before the dump was set up, came from the live
API; their exact text is frozen in `sources/live-snapshot.jsonl.gz` (built by `tools/snapshot.py`), so the source
check gives the same result later. Fetched article texts are also cached in `tools/cache/`. Neither the corpus nor
the cache is committed; both can be rebuilt.
