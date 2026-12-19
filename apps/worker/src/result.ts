import { GameError, type ErrorCode } from "@klokduell/shared";

/**
 * Custom error classes don't survive Durable Object RPC, so objects return
 * rule violations as values and the router turns them back into GameErrors.
 */
export type Result<T> = { ok: true; value: T } | { ok: false; code: ErrorCode; message: string };

export function attempt<T>(run: () => T): Result<T> {
  try {
    return { ok: true, value: run() };
  } catch (error) {
    if (error instanceof GameError) return { ok: false, code: error.code, message: error.message };
    throw error;
  }
}

export async function unwrap<T>(pending: Promise<Result<T>>): Promise<T> {
  const result = await pending;
  if (!result.ok) throw new GameError(result.code, result.message);
  return result.value;
}
