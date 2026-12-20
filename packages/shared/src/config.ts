export const APP_NAME = "Who’s Wiser?";
export const SITE_ORIGIN = "https://whoswiser.com";

export const DUEL_ROUNDS = 6;
export const QUESTIONS_PER_ROUND = 3;
export const POOL_SET_SIZE = 10;
export const CATEGORY_CHOICES = 3;

/** Time the client spends on the topic card before the clock starts. */
export const TOPIC_INTRO_MS = 650;
/** Category picks start the entrance on tap, before the server returns the topic. */
export const PICK_INTRO_MS = 420;
export const ANSWER_TIME_MS = 20_000;
/** Network grace added on the server before an answer counts as late. */
export const ANSWER_GRACE_MS = 1_000;
export const TURN_TIME_MS = 48 * 60 * 60 * 1000;

/** No look-alike characters (0/O, 1/I/L …). */
export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 5;
