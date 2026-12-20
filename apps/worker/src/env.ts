import type { SocialDO } from "./social-do";
import type { AccountDO } from "./account-do";
import { hashSeed } from "@whoswiser/shared";
import type { DirectoryDO } from "./directory-do";
import type { DuelDO } from "./duel-do";
import type { LadderDO } from "./ladder-do";
import type { RoomDO } from "./room-do";
import type { SetDO } from "./set-do";
import type { StatsDO } from "./stats-do";
import type { UserDO } from "./user-do";

export interface Env {
  SOCIAL: DurableObjectNamespace<SocialDO>;
  ROOM: DurableObjectNamespace<RoomDO>;
  USER: DurableObjectNamespace<UserDO>;
  DUEL: DurableObjectNamespace<DuelDO>;
  SET: DurableObjectNamespace<SetDO>;
  DIRECTORY: DurableObjectNamespace<DirectoryDO>;
  STATS: DurableObjectNamespace<StatsDO>;
  LADDER: DurableObjectNamespace<LadderDO>;
  AUTH_SECRET: string;
  ACCOUNTS: DurableObjectNamespace<AccountDO>;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  APPLE_SERVICE_ID?: string;
  APPLE_TEAM_ID?: string;
  APPLE_KEY_ID?: string;
  APPLE_PRIVATE_KEY?: string;
  /** Unlocks /api/admin/*. Unset means the admin endpoints are closed. */
  ADMIN_TOKEN?: string;
  /** A reviewer of chat reports does not need question administration rights. */
  SOCIAL_MODERATOR_TOKEN?: string;
}

/**
 * Question statistics are spread over this many StatsDO instances by question id.
 * Every answer writes to one shard, so 16 keeps each well below a single object's
 * throughput while the admin list still only has to ask 16 objects.
 * Changing the count orphans existing statistics; migrate them first.
 */
export const STATS_SHARDS = 16;

export const userStub = (env: Env, id: string) => env.USER.get(env.USER.idFromName(id));
export const duelStub = (env: Env, id: string) => env.DUEL.get(env.DUEL.idFromName(id));
export const setStub = (env: Env, id: string) => env.SET.get(env.SET.idFromName(id));
export const directoryStub = (env: Env) => env.DIRECTORY.get(env.DIRECTORY.idFromName("directory"));
export const statsShard = (env: Env, shard: number) => env.STATS.get(env.STATS.idFromName(`shard-${shard}`));
export const statsStub = (env: Env, questionId: string) => statsShard(env, hashSeed(questionId) % STATS_SHARDS);
export const ladderStub = (env: Env) => env.LADDER.get(env.LADDER.idFromName("ladder"));
export const roomStub = (env: Env, code: string) => env.ROOM.get(env.ROOM.idFromName(code));

export const socialStub = (env: Env) => env.SOCIAL.getByName("friends");
export const accountStub = (env: Env) => env.ACCOUNTS.getByName("identity");
