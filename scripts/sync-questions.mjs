#!/usr/bin/env node
// Selects the active question bank: `npm run questions -- path/to/sv.json`.
// Without an argument it uses questions/sv.json and falls back to the seed.
//
// Only the fields the app reads are shipped (SHIPPED below, checked against
// QuestionSchema by the tests). Everything else in the bank is editorial data:
// evidence, answer_aliases, tags, region, era, answer_type, english_ok,
// translation_note, checks, origin and the Wikidata ids never reach a bundle.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dir = resolve(root, "packages/shared/src/questions");
const candidates = [process.argv[2], process.env.QUESTIONS_FILE, resolve(root, "questions/sv.json")].filter(Boolean);
const source = candidates.find((file) => existsSync(file)) ?? resolve(dir, "seed.sv.json");

const rows = JSON.parse(readFileSync(source, "utf8"));
if (!Array.isArray(rows) || rows.length === 0) throw new Error(`${source} is not a non-empty array`);

/** Key order of a shipped question. `source` keeps only what the player is shown: title and link. */
const SHIPPED = ["id", "category", "topic", "question", "options", "answer", "difficulty", "explanation", "scope", "source"];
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
