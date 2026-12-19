#!/usr/bin/env python3
"""Write blind batches for finished writer files and list which are not yet blind-checked.
   blindq.py make <slug> [<slug>...]   write blind/batch-r3-<slug>.txt
   blindq.py todo                      list batches without an answers file"""
import json, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
B = ROOT / "blind"
if sys.argv[1] == "make":
    for s in sys.argv[2:]:
        items = [json.loads(l) for l in (ROOT / "parts" / f"{s}.jsonl").read_text(encoding="utf-8").splitlines() if l.strip()]
        lines = [f"{i['id']} [{i['topic']}] {i['question']} | " + " / ".join(f"{j}) {o}" for j, o in enumerate(i["options"])) for i in items]
        (B / f"batch-r3-{s}.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")
        print(s, len(lines))
else:
    for f in sorted(B.glob("batch-r3-*.txt")):
        s = f.stem.replace("batch-r3-", "")
        if not (B / f"answers-r3-{s}.json").exists():
            print(s)
