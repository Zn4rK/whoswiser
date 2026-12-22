#!/usr/bin/env python3
"""Wikipedia helper for the question pipeline.

  wiki.py search <lang> <query>        list matching article titles + URLs
  wiki.py text <url> [--grep WORD]     print the article's plain text (or only lines containing WORD)
  wiki.py check <file.jsonl> [...]     validate questions: schema, style limits, and that `evidence`
                                       is a verbatim passage of the source article which mentions the answer

Article text is cached in tools/cache/. Sources must be sv/en Wikipedia article URLs.
"""
import json, re, sys, time, hashlib, unicodedata, urllib.parse, urllib.request
from pathlib import Path

UA = {"User-Agent": "QuizFactCheck/0.1 (prototype; contact: eagerpatch.com)"}
CACHE = Path(__file__).with_name("cache")
CACHE.mkdir(exist_ok=True)


def _get(url, tries=4):
    """Polite GET shared by every process on this machine: one request at a time, at least
    MIN_GAP seconds apart, and a 429/503 makes everyone wait for the server's Retry-After."""
    import fcntl
    lock = CACHE / ".lock"
    for i in range(tries + 4):
        with open(lock, "a+") as lf:
            fcntl.flock(lf, fcntl.LOCK_EX)
            lf.seek(0)
            try:
                not_before = float(lf.read() or 0)
            except ValueError:
                not_before = 0
            time.sleep(max(0, not_before - time.time()))
            wait = MIN_GAP
            try:
                req = urllib.request.Request(url, headers=UA)
                with urllib.request.urlopen(req, timeout=30) as r:
                    return json.loads(r.read())
            except urllib.error.HTTPError as e:
                if e.code not in (429, 503) or i == tries + 3:
                    raise
                wait = float(e.headers.get("Retry-After") or 20)
            except Exception:
                if i >= tries - 1:
                    raise
                wait = 2.0 * (i + 1)
            finally:
                lf.seek(0)
                lf.truncate()
                lf.write(str(time.time() + wait))
                lf.flush()


MIN_GAP = 0.6


def parse_url(url):
    m = re.match(r"https://(sv|en)\.wikipedia\.org/wiki/(.+)$", url.strip())
    if not m:
        raise ValueError(f"not a sv/en Wikipedia article URL: {url}")
    lang, title = m.group(1), urllib.parse.unquote(m.group(2)).split("#")[0].replace("_", " ")
    return lang, title


def _local_sv(title):
    """Swedish articles come from the local dump (tools/corpus/svwiki.sqlite) when it exists."""
    try:
        import corpus
        if corpus.DB.exists():
            return corpus.lookup(title)
    except Exception:
        return None
    return None


_SNAPSHOT = None


def _snapshot(lang, title):
    """Frozen live-API articles (sources/live-snapshot.jsonl.gz, built by tools/snapshot.py)."""
    global _SNAPSHOT
    if _SNAPSHOT is None:
        import gzip
        _SNAPSHOT = {}
        f = Path(__file__).resolve().parent.parent / "sources" / "live-snapshot.jsonl.gz"
        if f.exists():
            with gzip.open(f, "rt", encoding="utf-8") as fh:
                for line in fh:
                    r = json.loads(line)
                    _SNAPSHOT[f"{r['lang']}:{r['title']}"] = {"title": r["resolved"] or r["title"], "missing": r["missing"], "text": r["text"], "via": "live-snapshot"}
    return _SNAPSHOT.get(f"{lang}:{title}")


def article_text(url):
    lang, title = parse_url(url)
    key = CACHE / (hashlib.sha1(f"{lang}:{title}".encode()).hexdigest() + ".json")
    if key.exists():
        return json.loads(key.read_text())
    snap = _snapshot(lang, title)
    if snap:
        return snap
    if lang == "sv":
        local = _local_sv(title)
        if local:
            res = {"title": local["title"], "missing": False, "text": local["text"], "via": "svwiki-dump-20251215"}
            key.write_text(json.dumps(res, ensure_ascii=False))
            return res
    q = urllib.parse.urlencode({"action": "query", "prop": "extracts", "explaintext": 1, "redirects": 1,
                                "titles": title, "format": "json", "formatversion": 2})
    data = _get(f"https://{lang}.wikipedia.org/w/api.php?{q}")
    page = data["query"]["pages"][0]
    res = {"title": page.get("title", title), "missing": "missing" in page, "text": page.get("extract", "") or ""}
    key.write_text(json.dumps(res, ensure_ascii=False))
    time.sleep(0.15)
    return res


def norm(s):
    s = unicodedata.normalize("NFKC", s).lower()
    s = s.replace("\u2013", "-").replace("\u2014", "-").replace("\u2212", "-").replace("\u00a0", " ")
    s = re.sub(r"[\"'\u2018\u2019\u201c\u201d\u00ab\u00bb]", "", s)
    return re.sub(r"\s+", " ", s).strip()


def loose(s):
    return re.sub(r"[^0-9a-zåäöéüæøß]+", "", norm(s))


def search(lang, query):
    q = urllib.parse.urlencode({"action": "opensearch", "search": query, "limit": 8, "namespace": 0, "format": "json"})
    data = _get(f"https://{lang}.wikipedia.org/w/api.php?{q}")
    for t, u in zip(data[1], data[3]):
        print(f"{t}\t{u}")


REQ = ["id", "topic", "question", "options", "answer", "category", "difficulty", "source", "evidence"]


def check_item(it):
    errs = []
    for k in REQ:
        if k not in it:
            errs.append(f"missing field {k}")
    if errs:
        return errs
    o = it["options"]
    if not (isinstance(o, list) and len(o) == 4 and len({norm(x) for x in o}) == 4):
        errs.append("options must be 4 distinct strings")
    if not (isinstance(it["answer"], int) and 0 <= it["answer"] < 4):
        errs.append("answer must be index 0-3")
    if it["difficulty"] not in (1, 2, 3):
        errs.append("difficulty must be 1-3")
    if len(it["topic"]) > 28:
        errs.append("topic too long")
    if len(it["question"]) > 170 or not it["question"].strip().endswith("?"):
        errs.append("question too long or missing '?'")
    if any(len(x) > 60 for x in o):
        errs.append("an option is longer than 60 chars")
    src = it["source"]
    if not isinstance(src, dict) or "url" not in src:
        return errs + ["source must be {title,url}"]
    try:
        art = article_text(src["url"])
    except Exception as e:
        return errs + [f"source fetch failed: {e}"]
    if art["missing"] or not art["text"]:
        return errs + ["source article missing/empty"]
    ev = it["evidence"]
    if len(ev) > 320:
        errs.append("evidence longer than 320 chars")
    if loose(ev) not in loose(art["text"]):
        errs.append("evidence is not a verbatim passage of the article")
    if errs == [] and isinstance(it["answer"], int):
        ans = o[it["answer"]]
        alts = [ans] + it.get("answer_aliases", [])
        if not any(loose(a) and loose(a) in loose(ev) for a in alts):
            errs.append("evidence does not contain the answer text (add answer_aliases if worded differently)")
    return errs


def _dropped():
    f = Path(__file__).resolve().parent.parent / "drop.txt"
    if not f.exists():
        return set()
    return {l.split("#")[0].strip() for l in f.read_text(encoding="utf-8").splitlines() if l.strip() and not l.startswith("#")}


def check(paths):
    total = bad = 0
    ids, qs = set(), set()
    dropped = _dropped()  # dropped questions are not in the bank, so they don't count as duplicates
    for p in paths:
        for ln, line in enumerate(Path(p).read_text(encoding="utf-8").splitlines(), 1):
            if not line.strip():
                continue
            total += 1
            try:
                it = json.loads(line)
            except Exception as e:
                bad += 1
                print(f"{p}:{ln} invalid JSON: {e}")
                continue
            errs = check_item(it)
            if it.get("id") in ids:
                errs.append("duplicate id")
            if it.get("id") not in dropped:
                if not 15 <= len((it.get("explanation") or "").strip()) <= 140:
                    errs.append("explanation missing or not 15-140 characters")
                if it.get("explanation_evidence") and loose(it["explanation_evidence"]) not in loose(article_text(it["source"]["url"])["text"]):
                    errs.append("explanation_evidence is not a verbatim passage of the article")
                if norm(it.get("question", "")) in qs:
                    errs.append("duplicate question")
                qs.add(norm(it.get("question", "")))
            ids.add(it.get("id"))
            if errs:
                bad += 1
                print(f"{p}:{ln} {it.get('id')}: " + "; ".join(errs))
    print(f"checked {total}, failing {bad}, passing {total - bad}")
    return bad == 0


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "search":
        search(sys.argv[2], " ".join(sys.argv[3:]))
    elif cmd == "text":
        t = article_text(sys.argv[2])
        if "--grep" in sys.argv:
            w = norm(sys.argv[sys.argv.index("--grep") + 1])
            print("\n".join(l for l in t["text"].splitlines() if w in norm(l)))
        else:
            print(t["title"], "\n", t["text"])
    elif cmd == "check":
        sys.exit(0 if check(sys.argv[2:]) else 1)
    else:
        print(__doc__)
