import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { ALL_LANGUAGES, SOURCE_LANGUAGE, type Question, type Translation } from "@whoswiser/shared";
import { bankSv } from "@whoswiser/shared/bank";
import { catalogSv } from "@whoswiser/shared/pools";
import { translations } from "@whoswiser/shared/translations";

// The shared loader validates the bank and canonicalizes all category names.
// Preserve the exact question order, set IDs and deterministic shuffles.
const dir = new URL("../.generated/", import.meta.url);
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });

const { mixed, categories } = catalogSv;
writeFileSync(new URL("pools.txt", dir), JSON.stringify([mixed, [...categories]]));

// Everything a draw needs, by column. The texts stay packed until a question is shown.
const names = bankSv.categories;
const index = {
  ids: bankSv.all.map((q) => q.id),
  names,
  category: bankSv.all.map((q) => names.indexOf(q.category)),
  difficulty: bankSv.all.map((q) => q.difficulty).join(""),
  scope: bankSv.all.map((q) => ({ se: "s", nordic: "n", global: "g", none: "-" })[q.scope ?? "none"]).join(""),
  languages: Object.fromEntries(ALL_LANGUAGES.filter((language) => language !== SOURCE_LANGUAGE)
    .map((language) => [language, bankSv.all.map((q) => translations[language]?.has(q.id) ? "1" : "0").join("")])),
};
writeFileSync(new URL("index.txt", dir), JSON.stringify(index));

/**
 * Texts are gzipped in blocks, so a Worker unpacks a few kilobytes for a question instead of
 * keeping megabytes per language. Layout: block size, block count, end offset per block, blocks.
 */
const BLOCK = 64;
function pack(rows: unknown[]): Uint8Array {
  const blocks: Uint8Array[] = [];
  for (let i = 0; i < rows.length; i += BLOCK) blocks.push(gzipSync(JSON.stringify(rows.slice(i, i + BLOCK)), { level: 9 }));
  const header = new Uint32Array(2 + blocks.length);
  header.set([BLOCK, blocks.length]);
  let end = 0;
  blocks.forEach((block, i) => { header[2 + i] = end += block.length; });
  return Buffer.concat([Buffer.from(header.buffer), ...blocks]);
}

const short = ({ topic, question, options, explanation }: Translation) => [topic, question, options, explanation];
for (const language of ALL_LANGUAGES) {
  const rows: (Question | unknown[] | null)[] = language === SOURCE_LANGUAGE ? [...bankSv.all]
    : bankSv.all.map((q) => { const text = translations[language]?.get(q.id); return text ? short(text) : null; });
  writeFileSync(new URL(`questions.${language}.bin`, dir), pack(rows));
}
