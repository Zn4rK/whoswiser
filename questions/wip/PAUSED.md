# Wave C/D: paused 2026-12-19

Wave C/D (48 writer areas × 250 questions, see ASSIGNMENTS.md) was paused partway.
Nothing from this wave is in `bank/` or `sv.json` yet; main still holds the 15,025-question bank.

## Done writers: frozen files in `parts/` (30 × 250 = 7,500 questions)

tekc tvsc barc hisc tvsd sprc bard kopc forc musc fdnd spec konc djuc flac
rymc varc kunc fdnc geoc filc ford matc kund tekd mytc rymd mytd spoc vetc

All pass `tools/wiki.py check`. Not yet semantic-duplicate-reviewed against each other or the bank.

## Blind check (second model)

- Done (answers in `blind/answers-r3-<slug>.json`): the first 20 in the list above.
  Comparison: `wip/blind-cmp-summary.txt` (counts) and `wip/blind-cmp.txt` (DIS/flag lines).
  Not yet reviewed or patched, except tekc-0224 (options fixed).
  Heaviest: tvsd (46 disagreements), bard (39), varc (18), sprc (12), musc (11), barc (10).
- Batches made, not run: filc ford matc kund tekd mytc rymd mytd spoc vetc (`blind/batch-r3-<slug>.txt`).

## Stopped writers (18)

Partial files that pass check, parked in `wip/partial/` (not in `parts/`):
litc 250 (was doing a final give-away pass), geod 171, musd 161, hisd 122, djud 109, natd 85, spod 81, vard 33.

Nothing written yet: natc flad vetd kopd sprd litd kond fild sped matd.

Writer scratch (generators, drafted questions, evidence notes) is in `wip/scratch/<slug>.tgz`.

## To resume

1. Review the 20 blind comparisons; patch or add to `drop.txt`.
2. Run the 10 waiting blind batches.
3. Restart the 18 writers: move `wip/partial/<slug>.jsonl` back to `parts/` and tell each writer to continue from it and from its scratch archive up to 250.
4. Then the usual tail: `tools/snapshot.py`, `tools/bank.py`, semantic duplicate review + rewords,
   `dupcheck --all` → `not_dupes.txt`, `npm run questions && npm test && npm run build`, merge to main.
