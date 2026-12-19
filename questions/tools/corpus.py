#!/usr/bin/env python3
"""Local copy of Swedish Wikipedia for writing and checking questions without hitting the API.

  corpus.py build <svwiki-...-cirrussearch-content.json.gz> [db]   one-off: build tools/corpus/svwiki.sqlite
  corpus.py find "högsta vattenfall"                               full-text search (popular articles), titles + snippets
  corpus.py title "Njupeskär"                                      resolve a title or redirect, print the URL

The dump is Wikimedia's CirrusSearch content dump: plain text per article, with redirects and
incoming-link counts. Articles with few incoming links (mostly bot-made species stubs) are stored but
not full-text indexed.
"""
import gzip, json, sqlite3, sys, urllib.parse, zlib
from pathlib import Path

DB = Path(__file__).with_name("corpus") / "svwiki.sqlite"
FTS_MIN_LINKS = 8


def connect(path=None):
    con = sqlite3.connect(path or DB)
    con.execute("PRAGMA journal_mode=OFF")
    con.execute("PRAGMA synchronous=OFF")
    return con


def key(title):
    t = title.strip().replace("_", " ")
    return (t[:1].upper() + t[1:]) if t else t


def build(dump, db=DB):
    db = Path(db)
    db.parent.mkdir(parents=True, exist_ok=True)
    if db.exists():
        db.unlink()
    con = connect(db)
    con.executescript("""
      CREATE TABLE page (id INTEGER PRIMARY KEY, title TEXT, links INTEGER, popularity REAL, qid TEXT, text BLOB);
      CREATE TABLE title (title TEXT PRIMARY KEY, page INTEGER) WITHOUT ROWID;
    """)
    n = 0
    with gzip.open(dump, "rt", encoding="utf-8") as f:
        batch_p, batch_t = [], []
        for line in f:
            if line.startswith('{"index"'):
                continue
            d = json.loads(line)
            if d.get("namespace", 0) != 0:
                continue
            n += 1
            pid = n
            title = d["title"]
            text = d.get("text") or ""
            batch_p.append((pid, title, d.get("incoming_links") or 0, d.get("popularity_score") or 0.0,
                            d.get("wikibase_item"), zlib.compress(text.encode("utf-8"), 6)))
            batch_t.append((key(title), pid))
            for r in d.get("redirect") or []:
                if r.get("namespace", 0) == 0:
                    batch_t.append((key(r["title"]), pid))
            if len(batch_p) >= 5000:
                con.executemany("INSERT INTO page VALUES (?,?,?,?,?,?)", batch_p)
                con.executemany("INSERT OR IGNORE INTO title VALUES (?,?)", batch_t)
                con.commit()
                batch_p, batch_t = [], []
                if n % 100000 == 0:
                    print(n, "articles", flush=True)
        con.executemany("INSERT INTO page VALUES (?,?,?,?,?,?)", batch_p)
        con.executemany("INSERT OR IGNORE INTO title VALUES (?,?)", batch_t)
        con.commit()
    print(n, "articles stored; building full-text index", flush=True)
    con.execute("CREATE VIRTUAL TABLE fts USING fts5(title, body, content='', tokenize='unicode61 remove_diacritics 0')")
    cur = con.execute("SELECT id, title, text FROM page WHERE links >= ?", (FTS_MIN_LINKS,))
    m = 0
    while True:
        rows = cur.fetchmany(5000)
        if not rows:
            break
        con.executemany("INSERT INTO fts(rowid, title, body) VALUES (?,?,?)",
                        [(i, t, zlib.decompress(x).decode("utf-8")) for i, t, x in rows])
        m += len(rows)
    con.commit()
    con.execute("INSERT INTO fts(fts) VALUES('optimize')")
    con.commit()
    print(m, "articles full-text indexed")


def lookup(title, con=None):
    con = con or connect()
    row = con.execute("SELECT p.title, p.text, p.qid, p.links FROM title t JOIN page p ON p.id = t.page WHERE t.title = ?",
                      (key(title),)).fetchone()
    if not row:
        return None
    return {"title": row[0], "text": zlib.decompress(row[1]).decode("utf-8"), "qid": row[2], "links": row[3]}


def url_for(title):
    return "https://sv.wikipedia.org/wiki/" + urllib.parse.quote(title.replace(" ", "_"))


def find(query, limit=12):
    con = connect()
    q = " ".join(f'"{w}"' for w in query.split())
    rows = con.execute("""SELECT p.title, p.links FROM fts JOIN page p ON p.id = fts.rowid
                          WHERE fts MATCH ? ORDER BY bm25(fts, 8.0, 1.0) LIMIT ?""", (q, limit)).fetchall()
    words = [w.lower() for w in query.split()]
    for title, links in rows:
        text = lookup(title, con)["text"]
        low = text.lower()
        hits = [low.find(w) for w in words if low.find(w) >= 0]
        i = max(0, (max(hits) if hits else 0) - 150)
        print(f"{title}  ({links} länkar)  {url_for(title)}\n    …{text[i:i + 300]}…\n")


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "build":
        build(sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else DB)
    elif cmd == "find":
        find(" ".join(sys.argv[2:]))
    elif cmd == "title":
        r = lookup(" ".join(sys.argv[2:]))
        print(f"{r['title']}  {url_for(r['title'])}  wikidata:{r['qid']}  ({r['links']} länkar)" if r else "not found")
    else:
        print(__doc__)
