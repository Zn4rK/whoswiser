// Append only. Existing rankings must keep their original questions and order.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { bankSv } from "@whoswiser/shared/bank";
import { existsEverywhere, internationalBank } from "@whoswiser/shared/translations";
import { growInternationalLayout, growPoolLayout, layoutCatalog, type PoolLayout } from "@whoswiser/shared";

function append(language: string, grow: (old: PoolLayout) => PoolLayout): PoolLayout {
  const file = new URL(`../packages/shared/src/questions/pool-layout.${language}.json`, import.meta.url);
  const old: PoolLayout = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { mixed: [], categories: {} };
  const next = grow(old);
  const list = (sets: string[][]) => `[\n${sets.map((set) => JSON.stringify(set)).join(",\n")}\n]`;
  const categories = Object.entries(next.categories).map(([id, sets]) => `${JSON.stringify(id)}: ${list(sets)}`).join(",\n");
  writeFileSync(file, `{\n"mixed": ${list(next.mixed)},\n"categories": {\n${categories}\n}\n}\n`);
  const count = (layout: PoolLayout) => layout.mixed.length + Object.values(layout.categories).reduce((n, sets) => n + sets.length, 0);
  console.log(`pool-layout.${language}.json: ${count(old)} positions kept, ${count(next) - count(old)} added.`);
  return next;
}

const sv = append("sv", old => growPoolLayout(bankSv, old, existsEverywhere));
const catalog = layoutCatalog(bankSv, sv);
append("en", old => growInternationalLayout(internationalBank, catalog, old));
