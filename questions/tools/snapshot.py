#!/usr/bin/env python3
"""Freeze the source text of every question whose article came from the live Wikipedia API.

  snapshot.py   ->  sources/live-snapshot.jsonl.gz

Swedish articles read from the local dump (svwiki-20251215 CirrusSearch, see README) can always be
rebuilt from that public file. Articles fetched from the live API (all English ones and some Swedish
ones fetched before the dump was set up) change over time, so their exact text is stored here.
wiki.py reads this file when tools/cache/ has no copy, so `check` gives the same result on a fresh
clone without network access.
"""
import glob, gzip, hashlib, json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).parent))
import wiki  # noqa: E402

OUT = ROOT / "sources" / "live-snapshot.jsonl.gz"


def main():
    urls = set()
    for f in glob.glob(str(ROOT / "parts" / "*.jsonl")):
        for line in open(f, encoding="utf-8"):
            if line.strip():
                urls.add(json.loads(line)["source"]["url"])
    rows = []
    for u in sorted(urls):
        lang, title = wiki.parse_url(u)
        key = wiki.CACHE / (hashlib.sha1(f"{lang}:{title}".encode()).hexdigest() + ".json")
        if not key.exists():
            continue
        d = json.loads(key.read_text())
        if d.get("via"):
            continue  # from the local dump: reproducible
        rows.append({"lang": lang, "title": title, "resolved": d.get("title"), "missing": d.get("missing", False), "text": d.get("text", "")})
    OUT.parent.mkdir(exist_ok=True)
    with gzip.open(OUT, "wt", encoding="utf-8", compresslevel=9) as fh:
        for r in rows:
            fh.write(json.dumps(r, ensure_ascii=False) + "\n")
    print(f"{OUT.relative_to(ROOT)}: {len(rows)} articles, {OUT.stat().st_size/1e6:.1f} MB")


if __name__ == "__main__":
    main()
