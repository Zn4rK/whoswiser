#!/usr/bin/env node
// Selects the active question bank: `npm run questions -- path/to/sv.json`.
// Drops `evidence` and `answer_aliases` on the way.
// Without an argument it uses questions/sv.json and falls back to the seed.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dir = resolve(root, "packages/shared/src/questions");
const candidates = [process.argv[2], process.env.QUESTIONS_FILE, resolve(root, "questions/sv.json")].filter(Boolean);
const source = candidates.find((file) => existsSync(file)) ?? resolve(dir, "seed.sv.json");

const rows = JSON.parse(readFileSync(source, "utf8"));
if (!Array.isArray(rows) || rows.length === 0) throw new Error(`${source} is not a non-empty array`);
// The fact-check passage and answer aliases are editorial data: they never ship in any bundle.
const shipped = rows.map(({ evidence, answer_aliases, ...question }) => question);
writeFileSync(resolve(dir, "bank.sv.json"), JSON.stringify(shipped, null, 1) + "\n");
console.log(`bank.sv.json ← ${source} (${rows.length} questions). Run "npm test" to validate.`);
