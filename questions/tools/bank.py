#!/usr/bin/env python3
"""Build the question bank from the writers' intake files.

  bank.py            parts/*.jsonl + drop.txt + blind answers + dupcheck  →  bank/<category>.jsonl,
                     dist/questions.sqlite, sv.json (active questions for the app) and a summary

bank/ is the store of record: every question ever accepted or rejected, with its status and the
checks it has passed. sv.json and dist/ are derived and can always be rebuilt.
"""
import glob, json, re, sqlite3, subprocess, sys, unicodedata
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).parent))

ROUND_1 = {"geo", "his", "vet", "nat", "spr", "kul", "noj", "var"}
ROUND_2 = {"fil", "mus", "spo", "mat", "sam", "dju", "vrl", "kop"}
# The 13 first-round categories that were split or renamed in taxonomy v2.
LEGACY = {"Djur och natur": "Djur", "Språk": "Språk och ord", "Konst och kultur": "Konst och design",
          "Film och tv": "Film", "Film & TV": "Film", "Sport och spel": "Sport", "Samhälle": "Vardag och traditioner"}


def slug(category):
    s = unicodedata.normalize("NFKD", category.lower()).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def writer(qid):
    return qid.rsplit("-", 1)[0]


def load_parts():
    items = {}
    for p in sorted((ROOT / "parts").glob("*.jsonl")):
        for line in p.read_text(encoding="utf-8").splitlines():
            if line.strip():
                q = json.loads(line)
                items[q["id"]] = q
    return items


def load_drops():
    out = {}
    f = ROOT / "drop.txt"
    if f.exists():
        reason = "duplicate"
        for line in f.read_text(encoding="utf-8").splitlines():
            if line.startswith("#"):
                reason = line.lstrip("# ").strip() or reason
                continue
            qid, _, note = line.partition("#")
            if qid.strip():
                out[qid.strip()] = note.strip() or reason
    return out


def load_blind():
    out = {}
    for f in sorted(glob.glob(str(ROOT / "blind" / "answers-*.json"))):
        for a in json.loads(Path(f).read_text(encoding="utf-8")):
            out[a["id"].lower()] = a
    return out


def unresolved_dupes():
    r = subprocess.run([sys.executable, str(ROOT / "tools" / "dupcheck.py"), "--all", "--json", "/tmp/_bank_dupes.json"],
                       capture_output=True, text=True)
    pairs = json.loads(Path("/tmp/_bank_dupes.json").read_text()) if Path("/tmp/_bank_dupes.json").exists() else []
    return {p["a"] for p in pairs} | {p["b"] for p in pairs}


def load_enrichment():
    out = {}
    for f in sorted(glob.glob(str(ROOT / "enrich" / "out-*.json"))):
        for e in json.loads(Path(f).read_text(encoding="utf-8")):
            out[e["id"]] = e
    return out


def corpus_lookup():
    try:
        import corpus
        if corpus.DB.exists():
            con = corpus.connect()
            return lambda title: corpus.lookup(title, con)
    except Exception:
        pass
    return lambda title: None


def main():
    items, drops, blind, pending = load_parts(), load_drops(), load_blind(), unresolved_dupes()
    taxonomy = json.loads((ROOT / "taxonomy.json").read_text(encoding="utf-8"))["categories"]
    cat_id = {c["sv"]: c["id"] for c in taxonomy}
    enrich, lookup = load_enrichment(), corpus_lookup()
    import urllib.parse
    bank = defaultdict(list)
    for qid, q in sorted(items.items()):
        b = blind.get(qid)
        e = enrich.get(qid, {})
        if e.get("category") in cat_id:
            q = {**q, "category": e["category"]}
        elif q.get("category") not in cat_id and q.get("category") in LEGACY:
            q = {**q, "category": LEGACY[q["category"]]}  # dropped first-round questions never got an overlay
        for k in ("tags", "region", "era", "answer_type", "translation_note"):
            if k not in q and k in e:
                q = {**q, k: e[k]}
        rec = {k: q[k] for k in ("id", "category", "topic", "question", "options", "answer", "difficulty") if k in q}
        rec["category_id"] = cat_id.get(q["category"], slug(q["category"]))
        rec["lang"] = "sv"
        for k in ("explanation", "explanation_evidence", "scope", "english_ok", "tags", "region", "era", "answer_type", "translation_note",
                  "source", "evidence", "answer_aliases", "answer_wiki", "avoid_with"):
            if k in q and q[k] not in (None, [], ""):
                rec[k] = q[k]
        src = dict(rec.get("source", {}))
        if src.get("url", "").startswith("https://sv.wikipedia.org/wiki/") and "qid" not in src:
            hit = lookup(urllib.parse.unquote(src["url"].rsplit("/wiki/", 1)[1]))
            if hit and hit.get("qid"):
                src["qid"] = hit["qid"]
        rec["source"] = src
        if q.get("answer_wiki"):
            hit = lookup(q["answer_wiki"])
            if hit and hit.get("qid"):
                rec["answer_qid"] = hit["qid"]
        rec["status"] = "dropped" if qid in drops else "active"
        if qid in drops:
            rec["status_reason"] = drops[qid]
        rec["checks"] = {
            "evidence": "pass",
            "blind": "pending" if not b else ("agree" if b["answer"] == q["answer"] else "disagree_reviewed"),
            "duplicates": "pending" if qid in pending else "clear",
        }
        if b and b.get("flag"):
            rec["checks"]["blind_note"] = b["flag"]
        w = writer(qid)
        rec["origin"] = {"writer": w, "round": 1 if w in ROUND_1 else 2 if w in ROUND_2 else 3}
        bank[rec["category_id"]].append(rec)

    out = ROOT / "bank"
    out.mkdir(exist_ok=True)
    for f in out.glob("*.jsonl"):
        f.unlink()
    for cat, recs in bank.items():
        (out / f"{cat}.jsonl").write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in recs), encoding="utf-8")

    active = [r for recs in bank.values() for r in recs if r["status"] == "active"]
    app = [{k: v for k, v in r.items() if k not in ("status", "checks", "origin", "lang", "category_id")} for r in active]
    (ROOT / "sv.json").write_text(json.dumps(app, ensure_ascii=False, indent=1), encoding="utf-8")
    write_sqlite(bank)

    by_cat = Counter(r["category"] for r in active)
    summary = {
        "built": date.today().isoformat(),
        "active": len(active),
        "dropped": sum(r["status"] == "dropped" for recs in bank.values() for r in recs),
        "blind_pending": sum(r["checks"]["blind"] == "pending" for r in active),
        "duplicates_pending": sum(r["checks"]["duplicates"] == "pending" for r in active),
        "by_category": dict(sorted(by_cat.items(), key=lambda x: -x[1])),
        "by_scope": dict(Counter(r.get("scope", "?") for r in active)),
        "by_difficulty": dict(sorted(Counter(r["difficulty"] for r in active).items())),
    }
    (out / "SUMMARY.json").write_text(json.dumps(summary, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False, indent=1))


def write_sqlite(bank):
    dist = ROOT / "dist"
    dist.mkdir(exist_ok=True)
    path = dist / "questions.sqlite"
    if path.exists():
        path.unlink()
    con = sqlite3.connect(path)
    con.executescript("""
      CREATE TABLE question (
        id TEXT PRIMARY KEY, lang TEXT, category TEXT, topic TEXT, question TEXT,
        answer INTEGER, difficulty INTEGER, scope TEXT, english_ok INTEGER, explanation TEXT,
        source_title TEXT, source_url TEXT, evidence TEXT, status TEXT, status_reason TEXT,
        check_blind TEXT, check_duplicates TEXT, writer TEXT, round INTEGER,
        category_id TEXT, tags TEXT, region TEXT, era TEXT, answer_type TEXT, translation_note TEXT,
        source_qid TEXT, answer_wiki TEXT, answer_qid TEXT);
      CREATE TABLE option (question_id TEXT, idx INTEGER, text TEXT, correct INTEGER, PRIMARY KEY (question_id, idx));
      CREATE INDEX question_category ON question(category, status);
      CREATE VIRTUAL TABLE question_fts USING fts5(id UNINDEXED, topic, question, options, tokenize='unicode61 remove_diacritics 0');
    """)
    for recs in bank.values():
        for r in recs:
            src = r.get("source", {})
            con.execute("INSERT INTO question VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", (
                r["id"], r["lang"], r["category"], r["topic"], r["question"], r["answer"], r["difficulty"],
                r.get("scope"), int(bool(r.get("english_ok"))) if "english_ok" in r else None, r.get("explanation"),
                src.get("title"), src.get("url"), r.get("evidence"), r["status"], r.get("status_reason"),
                r["checks"]["blind"], r["checks"]["duplicates"], r["origin"]["writer"], r["origin"]["round"],
                r["category_id"], json.dumps(r.get("tags"), ensure_ascii=False), json.dumps(r.get("region")), r.get("era"),
                r.get("answer_type"), r.get("translation_note"), src.get("qid"), r.get("answer_wiki"), r.get("answer_qid")))
            con.executemany("INSERT INTO option VALUES (?,?,?,?)",
                            [(r["id"], i, o, int(i == r["answer"])) for i, o in enumerate(r["options"])])
            con.execute("INSERT INTO question_fts VALUES (?,?,?,?)", (r["id"], r["topic"], r["question"], " | ".join(r["options"])))
    con.commit()
    con.close()


if __name__ == "__main__":
    main()
