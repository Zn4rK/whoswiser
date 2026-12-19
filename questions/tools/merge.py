#!/usr/bin/env python3
"""Merge parts/*.jsonl into sv.json, report near-duplicates, and write blind-check batches.

  merge.py merge            -> sv.json + counts
  merge.py blind N          -> blind/batch-<k>.txt files with N questions each (no answers)
  merge.py compare          -> compare blind/answers-*.json against sv.json
"""
import json, re, sys, glob, difflib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).parent))
from wiki import norm  # noqa: E402

ORDER = ["geo", "his", "vet", "nat", "spr", "kul", "noj", "var", "fil", "mus", "spo", "mat", "sam", "dju", "vrl", "kop"]


def load_drops():
    f = ROOT / "drop.txt"
    return {l.split("#")[0].strip() for l in f.read_text().splitlines() if l.split("#")[0].strip()} if f.exists() else set()


def load_parts():
    drops = load_drops()
    items = []
    for p in sorted((ROOT / "parts").glob("*.jsonl")):
        items += [json.loads(l) for l in p.read_text(encoding="utf-8").splitlines() if l.strip()]
    return [i for i in items if i["id"] not in drops]


def merge():
    items = load_parts()
    (ROOT / "sv.json").write_text(json.dumps(items, ensure_ascii=False, indent=1), encoding="utf-8")
    from collections import Counter
    print(len(items), "questions")
    print(dict(Counter(i["category"] for i in items)))
    print("difficulty", dict(Counter(i["difficulty"] for i in items)))
    print("answer pos", dict(Counter(i["answer"] for i in items)))
    print("run tools/dupcheck.py --all for duplicates")


def blind(n):
    items = json.loads((ROOT / "sv.json").read_text(encoding="utf-8"))
    out = ROOT / "blind"
    out.mkdir(exist_ok=True)
    for f in out.glob("batch-*.txt"):
        f.unlink()
    for k in range(0, len(items), n):
        lines = [f"{i['id']} [{i['topic']}] {i['question']} | " + " / ".join(f"{j}) {o}" for j, o in enumerate(i["options"]))
                 for i in items[k:k + n]]
        (out / f"batch-{k // n + 1}.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(sorted(p.name for p in out.glob("batch-*.txt")))


def compare():
    items = {i["id"]: i for i in json.loads((ROOT / "sv.json").read_text(encoding="utf-8"))}
    seen = 0
    for f in sorted(glob.glob(str(ROOT / "blind" / "answers-*.json"))):
        for a in json.loads(Path(f).read_text(encoding="utf-8")):
            q = items.get(a["id"])
            if not q:
                continue
            seen += 1
            if a["answer"] != q["answer"] or a.get("flag"):
                tag = "DISAGREE" if a["answer"] != q["answer"] else "flag"
                print(f"{tag} {q['id']} {q['question']} | key: {q['options'][q['answer']]} | blind: {q['options'][a['answer']]} | {a.get('confidence')} {a.get('flag','')}")
    print(f"compared {seen} of {len(items)}")


if __name__ == "__main__":
    {"merge": merge, "compare": compare}.get(sys.argv[1], lambda: blind(int(sys.argv[2])))() if sys.argv[1] != "blind" else blind(int(sys.argv[2]))
