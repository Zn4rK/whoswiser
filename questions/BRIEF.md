# Writing sourced Swedish questions for Who’s Wiser?

You write questions for a Swedish general-knowledge quiz duel game. Every question must be backed by a reliable source that a script can verify. Work in /home/claude/quiz/proto/questions. Work autonomously; do not ask questions; do not touch files other than your own output file.

## Output
Append one JSON object per line to `parts/<your-slug>.jsonl` (UTF-8, no pretty printing):

```
{"id":"geo-0001","topic":"Kända öar","question":"Till vilket land hör ön Madeira?","options":["Portugal","Spanien","Italien","Grekland"],"answer":0,"category":"Geografi","difficulty":1,"explanation":"Madeira ligger i Atlanten och är en självstyrande region i Portugal.","explanation_evidence":"<verbatim passage from the same article that proves the explanation>","source":{"title":"Madeira","url":"https://sv.wikipedia.org/wiki/Madeira"},"evidence":"<verbatim passage from that article that proves the answer>","answer_aliases":[],"scope":"global","english_ok":true,"tags":["portugal","öar"],"region":["PT"],"era":null,"answer_type":"place","answer_wiki":"Portugal","translation_note":""}
```

- `id`: your slug prefix + 4 digits, unique.
- `topic`: the short heading shown before the question ("rubrik"), 1–4 words, Swedish, varied and a little playful, like a TV quiz: "I bokhyllan", "Kända öar", "Ur matteboken", "På franska", "Svenska kungar", "I köket", "Rymden", "Djurkunskap". Avoid repeating the exact same topic more than ~6 times in your file.
- `question`: one clear Swedish sentence ending with "?", max ~20 words. Natural, idiomatic Swedish. No answer hints in the wording.
- `options`: exactly 4 strings, max 60 chars each, one correct. Put the correct one at a random index; `answer` is its index.
- `category`: the Swedish name ("sv") of one of the 24 categories in `taxonomy.json`; read their "about" texts.
- `difficulty`: 1 easy (most adults know), 2 medium (a keen quizzer knows), 3 hard. Aim for roughly 35 % / 45 % / 20 %.
- `explanation`: required, 25–140 chars, your own words, one extra fact that makes the answer stick (why, where a name comes from, a vivid detail). Never just repeat the question and answer. Only state things that are in the source article, and copy the passage that proves it verbatim into `explanation_evidence`.
- `source`: a Swedish or English Wikipedia article URL (`https://sv.wikipedia.org/wiki/...` or `https://en.wikipedia.org/wiki/...`). Prefer sv when it states the fact; use en otherwise.
- `scope`: "se" if answering needs Swedish-specific knowledge (Swedish places, people, history, institutions, traditions, media, Swedish words and idioms); "nordic" if it is about Norway, Denmark, Finland, Iceland, the Faroes, Greenland, Sámi culture or the Nordics broadly; "global" if it is internationally known general knowledge.
- `english_ok`: true if the question would still be fair in an English-language version for an international audience; false if it depends on the Swedish language itself or is too locally Swedish.
- `tags`: 1–4 short lowercase Swedish theme tags ("renässansen", "italien", "olympiska spelen").
- `region`: list of ISO 3166-1 alpha-2 codes (["SE"], ["FR","IT"]), continent codes ("EU","AS","AF","NA","SA","OC","AN") or ["WORLD"].
- `era`: "forntid", "antiken", "medeltiden", "1500-talet" … "1900-talet", "2000-talet", or null if timeless.
- `answer_type`: "person", "place", "year", "number", "work", "organism", "term", "organisation", "event", "object" or "other".
- `answer_wiki`: when the answer is a named thing (a person, place, work, organisation, species…), the title of its Swedish Wikipedia article (check with `tools/corpus.py title`); otherwise omit. It lets us look up the English name later.
- `translation_note`: a short English note when translating to English needs care (wordplay, Swedish names of things), otherwise "".
- `evidence`: a verbatim passage (max 320 chars) copied from the article's plain text as printed by the tool below, which by itself shows that the answer is correct. It must contain the answer text, or one of `answer_aliases` (use aliases when the article words it differently, e.g. answer "Fyra" and evidence says "4"). Evidence is internal for verification only and never shown to players.

## Tool
```
python3 tools/corpus.py find "Kebnekaise höjd"          # find Swedish articles locally (fast)
python3 tools/wiki.py text <url> --grep "högsta"         # read the relevant lines
python3 tools/wiki.py check parts/<slug>.jsonl            # validate your whole file
```
Your file must pass `check` with 0 failing before you finish. Fix or delete failing items; never weaken the evidence rule.

## What makes a good question here
- Keep each question short and easy to read aloud. Mix everyday knowledge with surprising facts from across the categories. Aim for a satisfying moment of recognition when the answer appears. Write every question yourself from encyclopedic facts. Never copy or paraphrase questions from TV shows, quiz books, quiz websites or other apps.
- Use Who’s Wiser? as the game’s name. Mention other quiz titles only when identifying the actual show in a trivia question, answer or source.
- Four plausible options: same type and similar length (four cities, four years, four composers), all realistic for the question, none silly. A good distractor is something people actually confuse with the answer (Sydney for Canberra, Vättern for Vänern).
- Exactly one option may be defensible. Before writing a question, make sure every distractor is clearly wrong, also for "which of these…" questions. Avoid questions whose answer depends on a definition dispute (e.g. "Bern is not de jure a capital") unless the wording handles it.
- Timeless: no "current" office holders, reigning champions, latest records, ages, populations, prices, or anything likely to change. If a fact is tied to a moment, state the year in the question ("Vem vann … 1994?").
- The game will also ship in English. Unless your assignment says otherwise, at least 75 % of your questions must be scope "global" and work in English; the rest may be Swedish or Nordic for Swedish players. Prefer facts that travel; keep Swedish wordplay to the language category.
- The bank already has questions: `existing_questions.txt` lists them (`category | question → answer`). Do not write a question whose fact is already covered there, even with other wording.
- Keep content suitable for everyone: no gore, no sexual content, nothing that mocks groups, no contested politics or religion beyond neutral, settled facts.
- Not too many questions on the same narrow theme; spread across your whole area.

## Existing questions
If you were given an existing file of earlier questions for your area, include each one in your output only after you have found a source + evidence for it (you may improve the wording or distractors). Drop any you cannot source. Keep the earlier ones' good spirit.

## Fetching and finding facts
Swedish Wikipedia is available locally (a full dump, `tools/corpus/svwiki.sqlite`), so Swedish sources cost nothing:
```
python3 tools/corpus.py find "högsta vattenfall"     # full-text search over popular Swedish articles, with snippets and URLs
python3 tools/corpus.py title "Njupeskär"            # resolve a title or redirect to its URL
python3 tools/wiki.py text <sv-url> --grep "meter"   # read the lines you need (served from the local dump)
```
Prefer Swedish sources. English Wikipedia goes through a slow shared queue (about one article a minute for all writers together), so use it only when no Swedish article states the fact, and never run parallel fetchers or change the user agent.

## No duplicates
Before you finish, run `python3 tools/dupcheck.py parts/<slug>.jsonl`. It compares your file with the whole bank and with every other writer's file as it stands now (others are writing in parallel). It lists candidate pairs; many are false alarms (same answer, different fact). For every pair where both questions really ask about the same fact, delete or replace YOUR question. Run it again right before you finish, since other files keep growing. Do not edit not_dupes.txt or drop.txt. The check takes well under a second, so run it as often as you like.

## Finish
When `check` passes and dupcheck shows no real duplicates, reply with: number of questions, difficulty split, Sweden/Nordic share, and anything you were unsure about.


Working at scale: there is no need to keep your whole question list in context. Write your questions in a small Python data file in a scratch folder (e.g. /tmp/<slug>/), generate the JSONL from it with a script that shuffles the answer position, and check in batches of 30–50.

## Lessons from earlier rounds (read this)
- **Copy evidence from what the checker reads.** `tools/wiki.py text <url>` prints the same text `check` uses
  (cache first, then the local dump). `corpus.py` can differ for some articles, so never copy evidence from it.
- **Search for duplicates, don't read the whole list.** `existing_questions.txt` has almost 39 000 lines. Before writing
  on a subject, `grep -i` it (and `parts/*.jsonl`) for the subject's key words. Look for the same fact asked
  in other words, the same fact asked the other way round ("Vem skrev X?" vs "Vad skrev Y?"), and wording that
  gives away another question's answer ("Vem ritade Turning Torso i Malmö?" when the bank asks where Turning
  Torso stands). Questions in other categories count too.
- **Skip shaky facts.** The blind check removed questions built on disputed "first", "oldest", "only" or
  "largest" claims, disputed origins and etymologies, figures where sources disagree, and options that overlap
  in meaning ("Himlen" and "Regn" for the blue in a flag). If you hesitate, leave the fact out.
- **Freeze your file when you finish.** Once `check` passes for the last time, don't regenerate the file: the
  answer positions must not change after that.
- **The article can be wrong.** Swedish Wikipedia has errors and stale lines. If a statement clashes with what you
  confidently know, skip it. Typical traps: "is the largest/first/only", "today", "planned", "current", a brand's
  present owner, records without a year, a founder who was really an early boss.
- **Vary the question.** Earlier files leaned on "Vilket land…", "Vem spelar…" and "Vilket år…". No question
  pattern should make up more than about 15 % of your file. Ask also why, how, what something means, what it is
  used for, what it consists of, which one does not belong, what happens when.
- **Easy questions still exist.** The bank is thin on things most adults half-know. Think of what a family would
  enjoy round a table, then find the source. Keep the explanation for the surprising detail.
- **Explanations are required** with `explanation_evidence` (see above). Write them together with the question,
  while you have the article open.
- **No joke options.** The full review of 38,800 questions removed many questions where one or two options were
  silly, from another era or of another kind than the rest. Every option should tempt somebody.
- **The answer must not stand out.** It should not be the longest option, the only precise one, or repeat a word
  from the question. Read the four options without the question: can you guess? Then rewrite them.
- **Check who else fits.** The most common real fault was a second option that is also right, or right in some sources.
- **The heading must not give the answer away.** Players see `topic` above the question. Name the subject area
  ("Tyska regioner"), never the answer or a clue to it ("Bayerskt" when the answer is Bayern).
