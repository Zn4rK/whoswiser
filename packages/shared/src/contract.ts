/**
 * The HTTP + WebSocket contract. Every payload that crosses the wire is defined
 * here as a zod schema, so it can be exported to JSON Schema/OpenAPI for the
 * native Swift and Kotlin clients. See `routes` at the bottom for the endpoints.
 */
import { z } from "zod";
import { ALL_LANGUAGES, type Language } from "./language";
import { socialRoutes, socialAdminRoutes } from "./social";

export const UserSchema = z.object({ id: z.string(), name: z.string() });
export type User = z.infer<typeof UserSchema>;

export const NameSchema = z.string().trim().min(1).max(16);
export const SignUpRequestSchema = z.object({ name: NameSchema });
export const UpdateProfileSchema = z.strictObject({ name: NameSchema.regex(/^[^\r\n\u2028\u2029]+$/u) });
export const ProviderSchema = z.enum(["apple", "google"]);
export type Provider = z.infer<typeof ProviderSchema>;
// Keep the sign-in provider private. Opponents and TV screens only receive User.
export const PrivateUserSchema = UserSchema.extend({ provider: ProviderSchema.optional() });
export const SessionSchema = z.object({ user: PrivateUserSchema, token: z.string() });
export type Session = z.infer<typeof SessionSchema>;
export const FlowKey = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const AuthStartSchema = z.object({
  provider: ProviderSchema, challenge: FlowKey, intent: z.enum(["signIn", "link", "delete"]),
}).strict();
export const AuthFinishSchema = z.object({ state: FlowKey, code: FlowKey, verifier: FlowKey, name: NameSchema.optional() }).strict();
export const ProvidersSchema = z.object({ apple: z.boolean(), google: z.boolean() });
export const AuthStartResultSchema = z.object({ url: z.string().url(), state: FlowKey });
export const AuthDoneSchema = z.object({ ok: z.literal(true) });
export const AuthFinishResultSchema = z.union([SessionSchema, z.object({ nameRequired: z.literal(true) }), AuthDoneSchema]);

export const LanguageSchema = z.enum(ALL_LANGUAGES as [Language, ...Language[]]);
/** The question languages to offer in the app, with how many questions each has. */
export const LanguagesSchema = z.array(z.object({ id: LanguageSchema, name: z.string(), questions: z.number().int() }));

export const MarkSchema = z.enum(["right", "wrong"]);
export type Mark = z.infer<typeof MarkSchema>;

const Seat = z.union([z.literal(0), z.literal(1)]);
export type Seat = z.infer<typeof Seat>;

export const DuelQuestionViewSchema = z.object({
  /** Hidden until the viewer has opened the question. */
  topic: z.string().nullable(),
  you: MarkSchema.nullable(),
  /** Hidden until the viewer has finished the round. */
  them: MarkSchema.nullable(),
});

export const DuelRoundViewSchema = z.object({
  category: z.string(),
  pickedBy: Seat,
  questions: z.array(DuelQuestionViewSchema),
});
export type DuelRoundView = z.infer<typeof DuelRoundViewSchema>;

export const DuelStatusSchema = z.enum(["open", "active", "finished"]);
export const DuelActionSchema = z.enum(["pick", "play", "wait", "done"]);
export type DuelAction = z.infer<typeof DuelActionSchema>;

/** A duel as seen by one player. Never contains unanswered questions or answers. */
export const DuelViewSchema = z.object({
  id: z.string(),
  code: z.string(),
  /** open = no opponent has joined yet. */
  status: DuelStatusSchema,
  players: z.array(UserSchema).min(1).max(2),
  you: Seat,
  /** What the viewer should do next. */
  action: DuelActionSchema,
  /** Zero-based round the duel is currently in. */
  round: z.number().int(),
  totalRounds: z.number().int(),
  rounds: z.array(DuelRoundViewSchema),
  /** Indexed by seat. The opponent's score only counts rounds the viewer has finished. */
  scores: z.tuple([z.number().int(), z.number().int()]),
  winner: z.union([Seat, z.literal("draw")]).nullable(),
  forfeited: z.boolean(),
  /** Only set when `action` is "pick". */
  categoryChoices: z.array(z.string()),
  deadline: z.number().nullable(),
  rematchId: z.string().nullable(),
  updatedAt: z.number(),
});
export type DuelView = z.infer<typeof DuelViewSchema>;

export const PickCategoryRequestSchema = z.object({ category: z.string().min(1), open: z.boolean().optional() });

/** A revealed question. `options` are shuffled per player; the answer is not included. */
export const QuestionViewSchema = z.object({
  round: z.number().int(),
  index: z.number().int(),
  total: z.number().int(),
  category: z.string(),
  topic: z.string(),
  question: z.string(),
  options: z.array(z.string()).length(4),
  /** Server time when the clock starts (after the topic intro). */
  startsAt: z.number(),
  timeLimitMs: z.number(),
  /** Server time when this response was produced; use it to cancel clock skew. */
  serverNow: z.number(),
});
export type QuestionView = z.infer<typeof QuestionViewSchema>;

/** Only the picker receives the opened question, never the shared duel summary. */
export const PickCategoryResultSchema = DuelViewSchema.extend({ question: QuestionViewSchema.optional() });
export type PickCategoryResult = z.infer<typeof PickCategoryResultSchema>;

export const AnswerRequestSchema = z.object({
  round: z.number().int().min(0),
  index: z.number().int().min(0),
  /** Index into the shuffled `options`, or null when the time ran out. */
  choice: z.number().int().min(0).max(3).nullable(),
});
export type AnswerRequest = z.infer<typeof AnswerRequestSchema>;

export const DifficultyLabelSchema = z.enum(["easy", "medium", "hard"]);
export type DifficultyLabel = z.infer<typeof DifficultyLabelSchema>;

/** What a player may know about how everyone else did on a question. */
export const QuestionStatsViewSchema = z.object({
  attempts: z.number().int(),
  /** Share (0–1) who answered right; null until there are enough attempts to mean something. */
  correctShare: z.number().nullable(),
  /** Calibrated from real answers, seeded from the writer's estimate. */
  difficulty: DifficultyLabelSchema,
  /** The Worker returns false for live player data. */
  simulated: z.boolean(),
});
export type QuestionStatsView = z.infer<typeof QuestionStatsViewSchema>;

export const AnswerResultSchema = z.object({
  /** Identifies the question for a report. Only ever sent after the answer. */
  questionId: z.string(),
  correct: z.boolean(),
  timedOut: z.boolean(),
  /** Index into the viewer's shuffled options. */
  correctChoice: z.number().int(),
  elapsedMs: z.number(),
  explanation: z.string().nullable(),
  /** Where the fact can be checked, when the bank has a source for it. */
  source: z.object({ title: z.string(), url: z.string() }).nullable(),
  /** Duels only: what the opponent did, if they have already answered. */
  opponent: z.object({ choice: z.number().int().nullable(), correct: z.boolean() }).nullable(),
  /** True when this was the last question of the round or set. */
  done: z.boolean(),
  stats: QuestionStatsViewSchema.nullable(),
});
export type AnswerResult = z.infer<typeof AnswerResultSchema>;

export const InviteInfoSchema = z.object({
  code: z.string(),
  duelId: z.string(),
  hostName: z.string(),
  joinable: z.boolean(),
  /** True when the viewer is already a player in this duel. */
  yours: z.boolean(),
});
export type InviteInfo = z.infer<typeof InviteInfoSchema>;

/** Starts or resumes a set. Without a category the player gets the mixed sets ("Blandat"). */
export const PoolStartRequestSchema = z.object({ category: z.string().min(1).optional(), open: z.boolean().optional() });
export type PoolStartRequest = z.infer<typeof PoolStartRequestSchema>;

export const PoolTicketSchema = z.object({
  setId: z.string(),
  /** One-based ordinal of the set within its category (or within the mixed sets). */
  number: z.number().int(),
  /** null for a mixed set. */
  category: z.string().nullable(),
  questionCount: z.number().int(),
  /** Questions already answered (resuming). */
  answered: z.number().int(),
});
export type PoolTicket = z.infer<typeof PoolTicketSchema>;

/** Private home screen data. These tickets never start a clock by themselves. */
export const ProgressSchema = z.object({
  answered: z.int().nonnegative(),
  correct: z.int().nonnegative(),
  best: z.object({
    setId: z.string(), score: z.int().nonnegative(), timeMs: z.int().nonnegative(),
    questionCount: z.int().positive(), category: z.string().nullable(),
  }).nullable(),
  resume: PoolTicketSchema.nullable(),
  daily: z.object({ date: z.iso.date(), ticket: PoolTicketSchema, completed: z.boolean() }),
  /** Finished matches by opponent, in the viewer's perspective. IDs match FriendList.people. */
  rivals: z.array(z.object({
    id: z.string(), wins: z.int().nonnegative(), losses: z.int().nonnegative(), draws: z.int().nonnegative(),
  })),
});
export type Progress = z.infer<typeof ProgressSchema>;

export const PoolNextSchema = z.object({
  /** Returned only when open was requested and there is a set to play. */
  question: QuestionViewSchema.optional(),
  /** null when the player has finished every set in the category (or every mixed set). */
  ticket: PoolTicketSchema.nullable(),
  category: z.string().nullable(),
  setsPlayed: z.number().int(),
  setsTotal: z.number().int(),
});
export type PoolNext = z.infer<typeof PoolNextSchema>;

const PoolShelf = z.object({ setsTotal: z.number().int(), setsPlayed: z.number().int() });

/** What the "Mot alla" picker needs: how many sets there are and how many the player has finished. */
export const PoolOverviewSchema = z.object({
  mixed: PoolShelf,
  /** Existing playable mixed run only. Reading it never starts a question. */
  resumeMixed: PoolTicketSchema.optional(),
  categories: z.array(PoolShelf.extend({ category: z.string() })),
});
export type PoolOverview = z.infer<typeof PoolOverviewSchema>;

export const PoolQuestionResultSchema = z.object({
  category: z.string(),
  topic: z.string(),
  question: z.string(),
  correctAnswer: z.string(),
  you: MarkSchema,
  /** Private to the player. A timeout is null. Older runs can lack these details. */
  yourAnswer: z.string().nullable().optional(),
  timedOut: z.boolean().optional(),
  /** An unanswered question contributes to the total time but has no personal answer time. */
  elapsedMs: z.number().nonnegative().optional(),
  explanation: AnswerResultSchema.shape.explanation.optional(),
  source: AnswerResultSchema.shape.source.optional(),
  /** Share (0–1) of all players, the viewer included, who answered right. */
  correctShare: z.number(),
});

export const PoolResultSchema = z.object({
  setId: z.string(),
  number: z.number().int(),
  /** null for a mixed set. */
  category: z.string().nullable(),
  score: z.number().int(),
  timeMs: z.number(),
  /** Everyone who has finished the set, the viewer included. */
  players: z.number().int(),
  rank: z.number().int(),
  /** Percent of the other players the viewer beat; null when alone. */
  percentile: z.number().nullable(),
  /** distribution[n] = players with exactly n right. */
  distribution: z.array(z.number().int()),
  questions: z.array(PoolQuestionResultSchema),
  /** The Worker returns false for live player data. */
  simulated: z.boolean(),
});
export type PoolResult = z.infer<typeof PoolResultSchema>;

export const ReportReasonSchema = z.enum(["wrong_answer", "multiple_correct", "outdated", "unclear", "typo"]);
export type ReportReason = z.infer<typeof ReportReasonSchema>;

export const ReportRequestSchema = z.object({
  questionId: z.string().min(1),
  reason: ReportReasonSchema,
  /** Optional, for the reviewers only. Never shown to other players. */
  note: z.string().trim().max(280).optional(),
});
export type ReportRequest = z.infer<typeof ReportRequestSchema>;

export const ReportResultSchema = z.object({
  /** False when this player had already reported the question; the first report stands. */
  accepted: z.boolean(),
});
export type ReportResult = z.infer<typeof ReportResultSchema>;

export const CategoryProfileSchema = z.object({
  category: z.string(),
  answered: z.number().int(),
  correct: z.number().int(),
  /** 1–10, derived from the skill rating. */
  level: z.number().int(),
  /** The skill rating mapped to 0–1, for a bar. */
  skill: z.number(),
  avgMs: z.number(),
  /** Percent of other rated players with a lower skill in this category; null without enough data. */
  percentile: z.number().nullable(),
});
export type CategoryProfile = z.infer<typeof CategoryProfileSchema>;

const Tally = z.object({ answered: z.number().int(), correct: z.number().int() });

export const ProfileViewSchema = z.object({
  name: z.string(),
  answered: z.number().int(),
  correct: z.number().int(),
  /** Every category in the bank, played or not, strongest first. */
  categories: z.array(CategoryProfileSchema),
  strongest: z.string().nullable(),
  weakest: z.string().nullable(),
  /** Swedish/Nordic questions against the rest. */
  scopes: z.object({ local: Tally, global: Tally }),
  /** The Worker returns false for live player data. */
  simulated: z.boolean(),
});
export type ProfileView = z.infer<typeof ProfileViewSchema>;

/** One row of the admin review list. */
export const AdminQuestionSchema = z.object({
  questionId: z.string(),
  category: z.string(),
  question: z.string(),
  options: z.array(z.object({ text: z.string(), correct: z.boolean(), picks: z.number().int() })),
  attempts: z.number().int(),
  correctShare: z.number().nullable(),
  /** Calibrated difficulty b and the writer's seed for it. */
  difficulty: z.number(),
  seedDifficulty: z.number(),
  reports: z.partialRecord(ReportReasonSchema, z.number().int()),
  notes: z.array(z.object({ reason: ReportReasonSchema, note: z.string(), at: z.number(), language: z.string().optional() })),
  quarantined: z.boolean(),
  suspicious: z.array(z.enum(["inverted_skill", "popular_distractor"])),
});
export type AdminQuestion = z.infer<typeof AdminQuestionSchema>;

export const ErrorCodeSchema = z.enum([
  "unauthorized",
  "account_required",
  "account_exists",
  "auth_unavailable",
  "auth_failed",
  "app_required",
  "not_found",
  "bad_request",
  "social_conflict", "social_limit", "social_rules", "social_suspended", "social_content",
  "not_your_turn",
  "duel_full",
  "duel_finished",
  "invalid_category",
  "no_open_question",
  "wrong_question",
  "set_finished",
  "set_not_finished",
  "not_answered",
]);
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;
export const ErrorBodySchema = z.object({ error: z.object({ code: ErrorCodeSchema, message: z.string() }) });

/** Server → client messages on `GET /api/duels/:id/ws`. The client refetches the duel on "changed". */
export const ServerMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("changed"), duelId: z.string() }),
  z.object({ type: z.literal("pong") }),
]);
export type ServerMessage = z.infer<typeof ServerMessageSchema>;
export const ClientMessageSchema = z.object({ type: z.literal("ping") });

export const RoomCodeSchema = z.string().toUpperCase().regex(/^[A-HJKMNP-Z2-9]{6}$/);
export const RoomTicketSchema = z.string().regex(/^[0-9a-f]{64}$/);
const RoomGame = z.number().int().positive();
const CurrentGame = z.object({ game: RoomGame });
export const RoomJoinSchema = SignUpRequestSchema.extend({ mapSupport: z.boolean().optional() });
export const RoomMapsSchema = CurrentGame.extend({ enabled: z.boolean() });
const MapPointSchema = z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) });
export type MapPoint = z.infer<typeof MapPointSchema>;
export const RoomPinSchema = CurrentGame.extend({ index: z.number().int().nonnegative(), ...MapPointSchema.shape });
const MapViewSchema = z.object({
  region: z.enum(["se", "world"]),
  radiusKm: z.number().positive(),
  pin: MapPointSchema.optional(),
  target: MapPointSchema.extend({ name: z.string() }).optional(),
  guesses: z.array(MapPointSchema.extend({ name: NameSchema, km: z.number().nonnegative(), correct: z.boolean() })).optional(),
});
export const RoomRematchSchema = CurrentGame;
export const RoomCancelSchema = CurrentGame;
export const RoomKickSchema = CurrentGame.extend({ name: NameSchema });
export const RoomLeaveSchema = CurrentGame;
// Commands without an edition number are safe only in a room's first game.
const InRoom = z.object({ game: RoomGame.default(1) });
export const RoomCreateSchema = z.object({ play: z.boolean().optional() });
// Only the author's library crosses the wire with answers. Rooms expose a
// title, a count, and one question at a time through the ordinary game view.
export const MAX_SAVED_QUIZZES = 12;
export const YEAR_QUIZ_SIZE = 50;
const quizLine = (max: number) => z.string().trim().min(1).max(max).regex(/^[^\r\n\u2028\u2029]+$/u);
const quizTitle = quizLine(48);
const quizId = z.uuid();
export const QuizQuestionSchema = z.strictObject({
  text: quizLine(180),
  choices: z.array(quizLine(80)).length(4).refine(choices =>
    new Set(choices.map(s => s.normalize("NFKC").replace(/[\s\p{Cf}]+/gu, " ").trim().toLowerCase())).size === 4),
  correct: z.number().int().min(0).max(3),
  explanation: z.string().trim().max(240).regex(/^[^\r\n\u2028\u2029]*$/u).optional(),
});
export const SaveQuizSchema = z.strictObject({
  id: quizId.optional(),
  title: quizTitle,
  questions: z.array(QuizQuestionSchema).min(1).max(20),
});
export const SavedQuizSchema = SaveQuizSchema.extend({ id: quizId });
export type SavedQuiz = z.infer<typeof SavedQuizSchema>;
export type SaveQuiz = z.infer<typeof SaveQuizSchema>;
const roomQuizId = z.union([z.literal("2026"), quizId]);
export const SelectQuizSchema = CurrentGame.extend({
  quizId: roomQuizId.nullable(),
  count: z.number().int().min(1).max(YEAR_QUIZ_SIZE).optional(),
}).strict().refine(({ quizId, count }) => count === undefined || quizId === "2026");
export const DeleteQuizSchema = z.strictObject({});
export const RoomParticipationSchema = InRoom.extend({ play: z.boolean(), name: NameSchema.optional() });
export const RoomVoteSchema = z.object({
  categories: z.array(z.string().min(1).max(64)).max(3)
    .refine((names) => names.length === new Set(names).size),
  count: z.number().int().positive().nullable().default(null),
});
export type RoomVote = z.infer<typeof RoomVoteSchema>;
export const RoomVoteRequestSchema = InRoom.extend(RoomVoteSchema.shape);
export const RoomNextSchema = InRoom.extend({ index: z.number().int().min(-1) });
export const RoomAnswerSchema = InRoom.extend({ index: z.number().int().min(0), choice: z.number().int().min(0).max(3) });
/** Hosts authenticate on upgrade. Only guest tickets travel in a socket message. */
export const RoomCommandSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("guest"), ticket: RoomTicketSchema, mapSupport: z.boolean().optional() }),
  // An unknown language falls back to the room's, so a newer page can still join an older server.
  RoomJoinSchema.extend({ type: z.literal("join"), language: z.string().max(16).optional() }),
  RoomVoteRequestSchema.extend({ type: z.literal("vote") }),
  RoomNextSchema.extend({ type: z.literal("next") }),
  RoomPinSchema.extend({ type: z.literal("pin") }),
  RoomAnswerSchema.extend({ type: z.literal("answer") }),
]);
export type RoomCommand = z.infer<typeof RoomCommandSchema>;

const RoomAwardSchema = z.object({
  kind: z.enum(["fastest", "upset"]),
  names: z.array(NameSchema).min(1).max(100),
  /** Fastest correct answer in milliseconds, or number of sole correct answers. */
  value: z.number().int().nonnegative(),
});
export type RoomAward = z.infer<typeof RoomAwardSchema>;

export const RoomViewSchema = z.object({
  /** Language of the questions delivered to this screen. */
  language: LanguageSchema.optional(),
  code: RoomCodeSchema,
  game: RoomGame.default(1),
  phase: z.enum(["lobby", "question", "reveal", "finished"]),
  /** Only the final standings include the winning values, never live answer times. */
  awards: z.array(RoomAwardSchema).max(2).optional(),
  index: z.number().int(),
  total: z.number().int(),
  /** A fixed quiz replaces voting. Only the authenticated host sees the library id. */
  quiz: z.object({ kind: z.enum(["custom", "2026"]), title: quizTitle, id: roomQuizId.optional() }).optional(),
  /** Lobby only. The caller's ballot is private, standings are shared. */
  voting: z.object({
    categories: z.array(z.string()),
    counts: z.array(z.number().int()),
    maxCount: z.number().int().positive(),
    leaders: z.array(z.object({ category: z.string(), votes: z.number().int() })),
    voters: z.number().int(),
    mine: RoomVoteSchema.nullable(),
  }).optional(),
  players: z.array(z.object({
    name: NameSchema, score: z.number().int(),
    /** Present only at reveal. Null means the player timed out. */
    choice: RoomAnswerSchema.shape.choice.nullable().optional(),
  })),
  answered: z.number().int(),
  maps: z.boolean().optional(),
  mapAvailable: z.boolean().optional(),
  /** Host lobby only. Guests who must update or rejoin in a browser. */
  mapUnsupported: z.array(NameSchema).optional(),
  map: MapViewSchema.optional(),
  question: QuestionViewSchema.extend({ options: z.array(z.string()) }).nullable(),
  correctChoice: z.number().int().nullable(),
  serverNow: z.number(),
  /** Available after locking a personal answer, or publicly when the timer closes. */
  details: z.object({
    explanation: AnswerResultSchema.shape.explanation,
    source: AnswerResultSchema.shape.source,
    difficulty: DifficultyLabelSchema.nullable(),
  }).optional(),
  /** Private to the authenticated playing host or the guest with the matching ticket. */
  you: NameSchema.nullable(),
  choice: z.number().int().nullable(),
  yourAnswerCorrect: z.boolean().nullable(),
  /** Only the caller's locked answer, measured from the server's start signal. */
  yourElapsedMs: z.number().int().nonnegative().optional(),
}).refine(view => view.map
  ? view.question?.options.length === 0 && view.correctChoice === null
  : !view.question || view.question.options.length === 4);
export type RoomView = z.infer<typeof RoomViewSchema>;

/** Host commands use normal bearer auth. Reading the TV screen is public.
 * QR guests join and answer with a client-generated X-Room-Ticket (32 random bytes, hex). */
export const routes = {
  ...socialRoutes,
  watchRoom: { method: "GET", path: "/api/rooms/:code/ws", response: z.union([RoomViewSchema, ErrorBodySchema]) },
  createRoom: { method: "POST", path: "/api/rooms", body: RoomCreateSchema.optional(), response: RoomViewSchema },
  savedQuizzes: { method: "GET", path: "/api/rooms/quizzes", response: z.array(SavedQuizSchema) },
  saveQuiz: { method: "POST", path: "/api/rooms/quizzes", body: SaveQuizSchema, response: SavedQuizSchema },
  deleteQuiz: { method: "POST", path: "/api/rooms/quizzes/:id/delete", body: DeleteQuizSchema, response: z.object({ ok: z.literal(true) }) },
  selectQuiz: { method: "POST", path: "/api/rooms/:code/quiz", body: SelectQuizSchema, response: RoomViewSchema },
  roomParticipation: { method: "POST", path: "/api/rooms/:code/participation", body: RoomParticipationSchema, response: RoomViewSchema },
  roomVote: { method: "POST", path: "/api/rooms/:code/vote", body: RoomVoteRequestSchema, response: RoomViewSchema },
  roomRematch: { method: "POST", path: "/api/rooms/:code/rematch", body: RoomRematchSchema, response: RoomViewSchema },
  roomCancel: { method: "POST", path: "/api/rooms/:code/cancel", body: RoomCancelSchema, response: RoomViewSchema },
  roomKick: { method: "POST", path: "/api/rooms/:code/kick", body: RoomKickSchema, response: RoomViewSchema },
  roomLeave: { method: "POST", path: "/api/rooms/:code/leave", body: RoomLeaveSchema, response: RoomViewSchema },
  getRoom: { method: "GET", path: "/api/rooms/:code", response: RoomViewSchema },
  joinRoom: { method: "POST", path: "/api/rooms/:code/join", body: RoomJoinSchema, response: RoomViewSchema },
  roomMaps: { method: "POST", path: "/api/rooms/:code/maps", body: RoomMapsSchema, response: RoomViewSchema },
  roomPin: { method: "POST", path: "/api/rooms/:code/pin", body: RoomPinSchema, response: RoomViewSchema },
  roomAnswer: { method: "POST", path: "/api/rooms/:code/answer", body: RoomAnswerSchema, response: RoomViewSchema },
  advanceRoom: { method: "POST", path: "/api/rooms/:code/next", body: RoomNextSchema, response: RoomViewSchema },
  /** Public. Send the chosen id as X-Question-Language on every request. */
  languages: { method: "GET", path: "/api/languages", response: LanguagesSchema },
  signUp: { method: "POST", path: "/api/users", body: SignUpRequestSchema, response: SessionSchema },
  me: { method: "GET", path: "/api/me", response: PrivateUserSchema },
  authProviders: { method: "GET", path: "/api/auth/providers", response: ProvidersSchema },
  authStart: { method: "POST", path: "/api/auth/start", body: AuthStartSchema, response: AuthStartResultSchema },
  authFinish: { method: "POST", path: "/api/auth/finish", body: AuthFinishSchema, response: AuthFinishResultSchema },
  authLogout: { method: "POST", path: "/api/auth/logout", response: AuthDoneSchema },
  authDelete: { method: "POST", path: "/api/auth/delete", response: AuthDoneSchema },
  listDuels: { method: "GET", path: "/api/duels", response: z.array(DuelViewSchema) },
  createDuel: { method: "POST", path: "/api/duels", response: DuelViewSchema },
  getDuel: { method: "GET", path: "/api/duels/:id", response: DuelViewSchema },
  pickCategory: { method: "POST", path: "/api/duels/:id/category", body: PickCategoryRequestSchema, response: PickCategoryResultSchema },
  revealQuestion: { method: "POST", path: "/api/duels/:id/reveal", response: QuestionViewSchema },
  answerQuestion: { method: "POST", path: "/api/duels/:id/answer", body: AnswerRequestSchema, response: AnswerResultSchema },
  rematch: { method: "POST", path: "/api/duels/:id/rematch", response: DuelViewSchema },
  watchDuel: { method: "GET", path: "/api/duels/:id/ws", response: ServerMessageSchema },
  peekInvite: { method: "GET", path: "/api/invites/:code", response: InviteInfoSchema },
  joinInvite: { method: "POST", path: "/api/invites/:code/join", response: DuelViewSchema },
  progress: { method: "GET", path: "/api/progress", response: ProgressSchema },
  poolOverview: { method: "GET", path: "/api/pool", response: PoolOverviewSchema },
  poolNext: { method: "POST", path: "/api/pool/next", body: PoolStartRequestSchema, response: PoolNextSchema },
  poolReveal: { method: "POST", path: "/api/pool/sets/:id/reveal", response: QuestionViewSchema },
  poolAnswer: { method: "POST", path: "/api/pool/sets/:id/answer", body: AnswerRequestSchema, response: AnswerResultSchema },
  poolResult: { method: "GET", path: "/api/pool/sets/:id/result", response: PoolResultSchema },
  reportQuestion: { method: "POST", path: "/api/reports", body: ReportRequestSchema, response: ReportResultSchema },
  profile: { method: "GET", path: "/api/profile", response: ProfileViewSchema },
  updateProfile: { method: "POST", path: "/api/profile", body: UpdateProfileSchema, response: PrivateUserSchema },
} as const;

/** Reviewer endpoints. They take `Authorization: Bearer <ADMIN_TOKEN>` instead of a player token. */
export const adminRoutes = {
  ...socialAdminRoutes,
  reviewList: { method: "GET", path: "/api/admin/questions", response: z.array(AdminQuestionSchema) },
  clearQuarantine: { method: "POST", path: "/api/admin/questions/:id/clear", response: AdminQuestionSchema },
} as const;
