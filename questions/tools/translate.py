#!/usr/bin/env python3
"""Translations of the question bank.

  translate.py todo <language> [--all]     questions that need a translation: new ones and those whose Swedish text changed
  translate.py merge <language> <file...>  check translated lines and store them in translations/<language>.jsonl
  translate.py status                      counts per language

A translated line is a JSON array in the SAME option order as sv.json:
  ["id", "Heading", "Question?", ["option 0", "option 1", "option 2", "option 3"], "Explanation."]
or ["id", null, "why it does not work in this language"].

Stored lines carry `of`, a fingerprint of the Swedish question, options, answer and explanation. When the Swedish text changes,
the translation is left out of the game until it has been redone or confirmed. `todo` lists it again.
By default questions about Sweden (scope "se") and those marked `english_ok: false` are not translated.
"""
import hashlib, json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
STORE = ROOT / "translations"


def bank():
    return {q["id"]: q for q in json.loads((ROOT / "sv.json").read_text(encoding="utf-8"))}


def fingerprint(q):
    text = json.dumps([q["question"], q["options"], q["answer"], q.get("explanation") or ""], ensure_ascii=False, separators=(",", ":"))
    return hashlib.sha256(text.encode("utf-8")).hexdigest()[:12]


def stored(language):
    path = STORE / f"{language}.jsonl"
    rows = [json.loads(l) for l in path.read_text(encoding="utf-8").splitlines() if l] if path.exists() else []
    return {row["id"]: row for row in rows}


def wanted(q):
    return q.get("scope") != "se" and q.get("english_ok") is True


def todo(language, everything=False):
    have = stored(language)
    return [q for q in bank().values() if (everything or wanted(q)) and have.get(q["id"], {}).get("of") != fingerprint(q)]


def problems(row, q):
    """Why a translated line cannot be used."""
    if len(row) >= 3 and row[1] is None:
        return []
    if len(row) not in (5, 6):
        return ["needs 5 elements"]
    _, topic, question, options, explanation = row[:5]
    out = []
    if not (isinstance(options, list) and len(options) == 4 and all(isinstance(o, str) and o.strip() for o in options)):
        return ["needs 4 options"]
    if len({o.strip().lower() for o in options}) < 4:
        out.append("two equal options")
    if not question.endswith("?") or len(question) > 170:
        out.append("question must end with ? and be at most 170 characters")
    if not topic.strip() or len(topic) > 34:
        out.append("heading must be 1-34 characters")
    if q.get("explanation") and not 10 <= len(explanation) <= 190:
        out.append("explanation must be 10-190 characters")
    return out


def merge(language, files, source=None):
    current = bank()
    made_from = source or current
    have, bad = stored(language), 0
    for file in files:
        for number, line in enumerate(Path(file).read_text(encoding="utf-8").splitlines(), 1):
            if not line.strip():
                continue
            row = json.loads(line)
            q = made_from.get(row[0])
            why = ["unknown id"] if q is None else problems(row, q)
            if why:
                bad += 1
                print(f"{file}:{number} {row[0]}: {'; '.join(why)}")
                continue
            if row[1] is None:
                have[row[0]] = {"id": row[0], "of": fingerprint(q), "skip": row[2]}
            else:
                have[row[0]] = {"id": row[0], "of": fingerprint(q), "topic": row[1].strip(), "question": row[2].strip(),
                                "options": [o.strip() for o in row[3]], "explanation": row[4].strip()}
    STORE.mkdir(exist_ok=True)
    keep = [have[i] for i in current if i in have]
    (STORE / f"{language}.jsonl").write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in keep), encoding="utf-8")
    print(f"{language}: {sum('skip' not in r for r in keep)} translated, {sum('skip' in r for r in keep)} do not work in this language, {bad} lines refused")
    return bad


def main():
    args = sys.argv[1:]
    if args[:1] == ["status"]:
        for path in sorted(STORE.glob("*.jsonl")):
            print(path.stem, sum("skip" not in r for r in stored(path.stem).values()), "translated,", len(todo(path.stem)), "to do")
    elif args[:1] == ["todo"] and len(args) >= 2:
        for q in todo(args[1], "--all" in args):
            options = " / ".join(("*" if i == q["answer"] else "") + o for i, o in enumerate(q["options"]))
            note = f" || NOTE: {q['translation_note']}" if q.get("translation_note") else ""
            print(f"{q['id']} [{q['topic']}] {q['question']} | {options} || {q.get('explanation', '')} || {q['source']['title']}{note}")
    elif args[:1] == ["merge"] and len(args) >= 3:
        sys.exit(1 if merge(args[1], args[2:]) else 0)
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main()
