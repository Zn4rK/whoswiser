import { bankSv } from "@klokduell/shared/bank";
import { LocalBackend } from "./local";
import type { KeyValue } from "./storage";

/** Loaded on demand only: this module pulls the whole question bank, answers included, into the bundle. */
export const createLocalBackend = (storage: KeyValue) => new LocalBackend(bankSv, storage);
