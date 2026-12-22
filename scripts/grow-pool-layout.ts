// Adds pool sets for questions that are in no set yet. Run by `npm run questions`.
// The layout is append-only, so rankings and play history keep pointing at the same questions.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { bankSv } from "@whoswiser/shared/bank";
import { existsEverywhere } from "@whoswiser/shared/translations";
import { growPoolLayout, type PoolLayout } from "@whoswiser/shared";

const file = new URL("../packages/shared/src/questions/pool-layout.sv.json", import.meta.url);
const old: PoolLayout = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { mixed: [], categories: {} };
const next = growPoolLayout(bankSv, old, existsEverywhere);

// One set per line, so a diff shows exactly which sets were added.
const list = (sets: string[][]) => `[\n${sets.map((set) => JSON.stringify(set)).join(",\n")}\n]`;
const categories = Object.entries(next.categories).map(([id, sets]) => `${JSON.stringify(id)}: ${list(sets)}`).join(",\n");
writeFileSync(file, `{\n"mixed": ${list(next.mixed)},\n"categories": {\n${categories}\n}\n}\n`);

const count = (layout: PoolLayout) => layout.mixed.length + Object.values(layout.categories).reduce((n, sets) => n + sets.length, 0);
console.log(`pool-layout.sv.json: ${count(old)} sets kept, ${count(next) - count(old)} added.`);
