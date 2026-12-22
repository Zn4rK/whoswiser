#!/usr/bin/env node
// Selects the active question bank: `npm run questions -- path/to/sv.json`.
// Without an argument it uses questions/sv.json and falls back to the seed.
//
// Only the fields the app reads are shipped (SHIPPED below, checked against
// QuestionSchema by the tests). Everything else in the bank is editorial data:
// evidence, answer_aliases, tags, region, era, answer_type, english_ok,
// translation_note, checks, origin and the Wikidata ids never reach a bundle.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dir = resolve(root, "packages/shared/src/questions");
const candidates = [process.argv[2], process.env.QUESTIONS_FILE, resolve(root, "questions/sv.json")].filter(Boolean);
const source = candidates.find((file) => existsSync(file)) ?? resolve(dir, "seed.sv.json");

const rows = JSON.parse(readFileSync(source, "utf8"));
if (!Array.isArray(rows) || rows.length === 0) throw new Error(`${source} is not a non-empty array`);

/** Key order of a shipped question. `source` keeps only what the player is shown: title and link. */
const SHIPPED = ["id", "category", "topic", "question", "options", "answer", "difficulty", "explanation", "scope", "source", "avoid_with"];
const ship = (row) => {
  const out = {};
  for (const key of SHIPPED) {
    const value = row[key];
    if (value === undefined || value === null || value === "") continue;
    out[key] = key === "source" ? { title: value.title, url: value.url } : value;
  }
  return out;
};

// One question per line: no indentation to pay for, and a diff still shows which questions changed.
const json = `[\n${rows.map((row) => JSON.stringify(ship(row))).join(",\n")}\n]\n`;
writeFileSync(resolve(dir, "bank.sv.json"), json);
const categories = new Set(rows.map((row) => row.category)).size;
console.log(`bank.sv.json ← ${source} (${rows.length} questions, ${categories} categories, ${(Buffer.byteLength(json) / 1024).toFixed(0)} kB). Run "npm test" to validate.`);

// A translation alone doesn't make local knowledge fair. Some global rows
// still ask about Swedish customs or Swedish titles. Keep the text for old
// games, but exclude those rows from every new international draw.
const review = JSON.parse(readFileSync(resolve(root, "questions/international.json"), "utf8"));
const localSources = new Set(review.localSources);
function international(row, text) {
  return row.scope === "global" && row.english_ok === true && !row.region?.includes("SE")
    && !localSources.has(row.source?.title) && !Object.hasOwn(review.exclude, row.id)
    && !/\b(svensk|sverige|stockholm)/i.test(`${row.topic} ${row.question}`)
    && !/\b(swedish|sweden|stockholm)\b/i.test(`${text.topic} ${text.question}`);
}

// Translations: questions/translations/<language>.jsonl → text.<language>.json, id → [topic, question, options, explanation].
// Each one remembers which Swedish text it was made from. When that text has changed the
// translation is left out until somebody has looked at it (questions/tools/translate.py).
const fingerprint = (row) => createHash("sha256")
  .update(JSON.stringify([row.question, row.options, row.answer, row.explanation ?? ""])).digest("hex").slice(0, 12);
const byId = new Map(rows.map((row) => [row.id, row]));
const translations = resolve(root, "questions/translations");
for (const file of existsSync(translations) ? readdirSync(translations).filter((name) => name.endsWith(".jsonl")).sort() : []) {
  const language = file.replace(".jsonl", "");
  const texts = new Map();
  const counts = Object.create(null);
  let stale = 0;
  let left = 0;
  for (const line of readFileSync(resolve(translations, file), "utf8").split("\n")) {
    if (!line) continue;
    const text = JSON.parse(line);
    const row = byId.get(text.id);
    if (!row) left++;
    else if (text.skip) continue;
    else if (text.of !== fingerprint(row)) stale++;
    else {
      if (texts.has(text.id)) throw new Error(`${language}: duplicate translation for ${text.id}`);
      const fields = [text.topic, text.question, text.options, text.explanation ?? ""];
      // An optional fifth value flags texts retained for lookup only.
      if (language === "en" && !international(row, text)) fields.push(false);
      else counts[row.category] = (counts[row.category] ?? 0) + 1;
      texts.set(text.id, fields);
    }
  }
  writeFileSync(resolve(dir, `counts.${language}.json`), JSON.stringify(counts, null, 2) + "\n");
  console.log(`${language}: ${Object.values(counts).reduce((a,b) => a + b, 0)} available for new games.`);
  // Bank order, one per line, so a diff shows which texts changed.
  const lines = rows.filter((row) => texts.has(row.id)).map((row) => `${JSON.stringify(row.id)}:${JSON.stringify(texts.get(row.id))}`);
  writeFileSync(resolve(dir, `text.${language}.json`), `{\n${lines.join(",\n")}\n}\n`);
  console.log(`text.${language}.json: ${texts.size} questions. ${stale} wait for a new translation, ${left} belong to questions that were removed.`);
}
