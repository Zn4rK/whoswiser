import { bankSv } from "./bank";
import { internationalCatalog } from "./international";
import layout from "./questions/pool-layout.sv.json";
import english from "./questions/pool-layout.en.json";
import { layoutCatalog, type PoolLayout, type PoolSet } from "./select";
import { internationalBank } from "./translations";

/** Retired sets may still have results. Never deal them or reuse their numbers. */
export const retired: PoolSet[] = [];
export const catalogSv = layoutCatalog(bankSv, layout as PoolLayout, retired);
export const catalogEn = internationalCatalog(internationalBank, catalogSv, english as PoolLayout);
