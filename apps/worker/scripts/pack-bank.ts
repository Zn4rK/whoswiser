import { mkdirSync, writeFileSync } from "node:fs";
import { poolCatalog } from "@whoswiser/shared";
import { bankSv } from "@whoswiser/shared/bank";

// The shared loader validates the bank and canonicalizes all category names.
// Preserve the exact question order, set IDs and deterministic shuffles.
const dir = new URL("../.generated/", import.meta.url);
mkdirSync(dir, { recursive: true });
const save = (file: string, text: string) => writeFileSync(new URL(file + ".txt", dir), text);
const { mixed, categories } = poolCatalog(bankSv);
save("pools", JSON.stringify([mixed, [...categories]]));
save("ids", JSON.stringify(Object.fromEntries(bankSv.all.map((q, i) => [q.id, i]))));
save("questions", bankSv.all.map(q => JSON.stringify(q)).join("\n"));
