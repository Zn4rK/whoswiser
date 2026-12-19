import type {
  AnswerRequest,
  AnswerResult,
  DuelView,
  InviteInfo,
  PoolNext,
  PoolOverview,
  PoolResult,
  ProfileView,
  QuestionView,
  ReportRequest,
  ReportResult,
  User,
} from "@whoswiser/shared";

/** An optional second line can supply statistics after the verdict is already on screen. */
export type PlayResult = AnswerResult & { statsUpdate?: Promise<AnswerResult["stats"]> };

/**
 * Everything the UI needs from a game server. RemoteBackend maps each method
 * to one endpoint of the contract; LocalBackend runs the same rules in the browser.
 */
export interface Backend {
  /** True when opponents and pool results are simulated in the browser. */
  readonly simulated: boolean;
  currentUser(): Promise<User | null>;
  signUp(name: string): Promise<User>;

  listDuels(): Promise<DuelView[]>;
  createDuel(): Promise<DuelView>;
  getDuel(id: string): Promise<DuelView>;
  peekInvite(code: string): Promise<InviteInfo>;
  joinDuel(code: string): Promise<DuelView>;
  pickCategory(duelId: string, category: string): Promise<DuelView>;
  revealQuestion(duelId: string): Promise<QuestionView>;
  answerQuestion(duelId: string, answer: AnswerRequest): Promise<PlayResult>;
  rematch(duelId: string): Promise<DuelView>;
  /** Calls back when a duel (or, with null, any of the player's duels) may have changed. */
  watch(duelId: string | null, onChange: () => void): () => void;

  /** Sets available and finished, mixed and per category. */
  poolOverview(): Promise<PoolOverview>;
  /** The next set in a category; without one, the next mixed set. */
  poolNext(category?: string): Promise<PoolNext>;
  poolReveal(setId: string): Promise<QuestionView>;
  poolAnswer(setId: string, answer: AnswerRequest): Promise<PlayResult>;
  poolResult(setId: string): Promise<PoolResult>;

  /** Flags a question the player has answered. One report per question. */
  reportQuestion(report: ReportRequest): Promise<ReportResult>;
  profile(): Promise<ProfileView>;
}
