#!/usr/bin/env python3
"""Find questions that probably test the same fact. Scales to tens of thousands of questions.

  dupcheck.py parts/fil.jsonl     check one file against the whole bank (all parts minus drop.txt)
  dupcheck.py --all               check the whole bank against itself
  dupcheck.py --all --json out    also write the unresolved pairs as JSON for a reviewer

Candidates are only compared inside buckets, so the cost stays near linear:
  - same correct answer           -> flagged if the questions look alike (>= 0.45) or share a distinctive keyword
  - same source article + answer  -> always flagged
  - same bag of content words     -> flagged whatever the answers (a reworded copy)

Every flagged pair must be resolved: drop one (drop.txt) or record it as different facts (not_dupes.txt).
Exit code 1 while unresolved pairs remain.
"""
import difflib, json, re, sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).parent))
from wiki import norm  # noqa: E402

STOP = set("""vilken vilket vilka vad vem vems hur när var i på av som och det den en ett är har heter kallas kommer från
till med för om år många land stad svensk svenska svenskt de sin sitt sina ofta brukar man kan blev blir
fick får under efter före mellan över vid ur ut in""".split())


def load(path):
    return [json.loads(l) for l in Path(path).read_text(encoding="utf-8").splitlines() if l.strip()]


def id_set(name):
    f = ROOT / name
    out = set()
    if f.exists():
        for l in f.read_text(encoding="utf-8").splitlines():
            ids = l.split("#")[0].split()
            if name == "drop.txt" and ids:
                out.add(ids[0])
            elif len(ids) == 2:
                out.add(frozenset(ids))
    return out


def answer(q):
    return norm(q["options"][q["answer"]])


def words(q):
    return {w for w in re.findall(r"[0-9a-zåäöéüæø]+", norm(q["question"])) if w not in STOP and len(w) > 2}


def keywords(q):
    found = re.findall(r"[A-ZÅÄÖ][\wåäöéü-]+|\d{3,4}", q["question"])
    return {norm(w) for w in found[1:] if norm(w) not in STOP} | {w for w in found if w.isdigit()}


def why(a, b):
    if answer(a) == answer(b):
        if a.get("source", {}).get("url") == b.get("source", {}).get("url"):
            return "same answer and same source article"
        r = difflib.SequenceMatcher(None, norm(a["question"]), norm(b["question"])).ratio()
        if r >= 0.45:
            return f"same answer, similar question ({r:.2f})"
        shared = keywords(a) & keywords(b)
        if shared:
            return f"same answer, shared keyword {sorted(shared)}"
        return None
    if words(a) == words(b):
        return "same content words, different answers"
    return None


def main():
    args = sys.argv[1:]
    out_json = args[args.index("--json") + 1] if "--json" in args else None
    dropped, ok = id_set("drop.txt"), id_set("not_dupes.txt")
    bank = [q for p in sorted((ROOT / "parts").glob("*.jsonl")) for q in load(p) if q["id"] not in dropped]
    if args[0] == "--all":
        focus = {q["id"] for q in bank}
    else:
        mine = [q for q in load(Path(args[0]).resolve()) if q["id"] not in dropped]
        focus = {q["id"] for q in mine}
        bank = [q for q in bank if q["id"] not in focus] + mine

    buckets = defaultdict(list)
    for q in bank:
        buckets["a:" + answer(q)].append(q)
        buckets["w:" + " ".join(sorted(words(q)))].append(q)
    seen, pairs = set(), []
    for qs in buckets.values():
        if len(qs) < 2:
            continue
        for i, a in enumerate(qs):
            for b in qs[i + 1:]:
                if a["id"] == b["id"] or (a["id"] not in focus and b["id"] not in focus):
                    continue
                key = frozenset((a["id"], b["id"]))
                if key in seen or key in ok:
                    continue
                seen.add(key)
                reason = why(a, b)
                if reason:
                    pairs.append((a, b, reason))
    for a, b, reason in pairs:
        print(f"{a['id']}  {a['question']}  → {a['options'][a['answer']]}")
        print(f"{b['id']}  {b['question']}  → {b['options'][b['answer']]}")
        print(f"   {reason}\n")
    if out_json:
        Path(out_json).write_text(json.dumps([
            {"a": a["id"], "b": b["id"], "qa": a["question"], "qb": b["question"],
             "answer_a": a["options"][a["answer"]], "answer_b": b["options"][b["answer"]], "reason": r}
            for a, b, r in pairs], ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{len(pairs)} unresolved candidate pairs")
    sys.exit(1 if pairs else 0)


if __name__ == "__main__":
    main()
