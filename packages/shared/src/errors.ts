import type { ErrorCode } from "./contract";

/** A rule violation. Backends map it to an HTTP status; the code is part of the contract. */
export class GameError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string = code,
  ) {
    super(message);
    this.name = "GameError";
  }
}

export const HTTP_STATUS: Record<ErrorCode, number> = {
  unauthorized: 401,
  account_required: 403,
  account_exists: 409,
  auth_unavailable: 503,
  auth_failed: 400,
  app_required: 403,
  not_found: 404,
  bad_request: 400,
  social_conflict: 409,
  social_limit: 429,
  social_rules: 403,
  social_suspended: 403,
  social_content: 422,
  not_your_turn: 409,
  duel_full: 409,
  duel_finished: 409,
  invalid_category: 400,
  no_open_question: 409,
  wrong_question: 409,
  set_finished: 409,
  set_not_finished: 409,
  not_answered: 409,
};
