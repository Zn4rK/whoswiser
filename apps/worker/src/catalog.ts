import { poolCatalog } from "@whoswiser/shared";
import { bankSv } from "@whoswiser/shared/bank";

/**
 * Every pool set, built once per isolate and shared by the router and SetDO.
 * Category sets are named after the category id in the taxonomy ("natur-och-vader-003"),
 * mixed sets "s003"; SetDO is addressed by that id.
 */
export const catalog = poolCatalog(bankSv);
