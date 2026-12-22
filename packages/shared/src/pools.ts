import { bankSv } from "./bank";
import layout from "./questions/pool-layout.sv.json";
import { layoutCatalog, type PoolLayout } from "./select";

/**
 * The live pool sets. `pool-layout.sv.json` is append-only: `npm run questions`
 * adds sets for new questions and never changes the ones already there.
 */
export const catalogSv = layoutCatalog(bankSv, layout as PoolLayout);
