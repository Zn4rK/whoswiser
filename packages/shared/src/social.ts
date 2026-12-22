import { z } from "zod";

export const FriendAction = z.enum(["accept", "decline", "cancel", "remove", "block", "unblock"]);
export type FriendAction = z.infer<typeof FriendAction>;
export const FriendCode = z.string().regex(/^[A-Z0-9]{8}$/);
export const FriendReport = z.object({
  messageId: z.int().positive().optional(),
  reason: z.enum(["harassment", "spam", "inappropriate", "other"]),
}).strict();
export type FriendReport = z.infer<typeof FriendReport>;
export const FriendList = z.object({
  code: FriendCode, agreed: z.boolean(), suspended: z.boolean(),
  people: z.array(z.object({
    id: z.uuid(), name: z.string(), relation: z.enum(["friend", "incoming", "outgoing", "blocked"]),
    unread: z.int().nonnegative(), latest: z.string().optional(), latestDuel: z.boolean().optional(), at: z.int(),
  })),
});
export type FriendList = z.infer<typeof FriendList>;
export const ChatMessage = z.object({
  id: z.int().positive(), sender: z.uuid(), text: z.string(), at: z.int(), duelCode: z.string().optional(),
});
export type ChatMessage = z.infer<typeof ChatMessage>;
export const ChatHistory = z.object({ messages: z.array(ChatMessage), more: z.boolean() });
export const ChatText = z.string().trim().min(1).max(500);
export const SocialReview = z.object({
  id: z.int(), target: z.uuid(), name: z.string(), content: z.string().nullable(),
  reason: FriendReport.shape.reason, at: z.int(), suspended: z.boolean(),
});

const ok = z.object({ ok: z.literal(true) });
export const socialRoutes = {
  friends: { method: "GET", path: "/api/friends", response: FriendList },
  watchFriends: { method: "GET", path: "/api/friends/ws", response: z.object({ type: z.literal("changed") }) },
  agree: { method: "POST", path: "/api/friends/agree", body: z.object({ accept: z.literal(true) }).strict(), response: FriendList },
  requestFriend: { method: "POST", path: "/api/friends/request", body: z.object({ code: FriendCode }).strict(), response: FriendList },
  friendAction: { method: "POST", path: "/api/friends/:id/action", body: z.object({ action: FriendAction }).strict(), response: FriendList },
  friendReport: { method: "POST", path: "/api/friends/:id/report", body: FriendReport, response: ok },
  messages: { method: "GET", path: "/api/friends/:id/messages", response: ChatHistory },
  sendMessage: { method: "POST", path: "/api/friends/:id/messages", body: z.object({ text: ChatText, nonce: z.uuid() }).strict(), response: ChatMessage },
  inviteFriend: { method: "POST", path: "/api/friends/:id/challenge", body: z.object({ nonce: z.uuid() }).strict(), response: ChatMessage },
  readChat: { method: "POST", path: "/api/friends/:id/read", body: z.object({ through: z.int().positive() }).strict(), response: ok },
} as const;

export const socialAdminRoutes = {
  socialReports: { method: "GET", path: "/api/admin/social", response: z.array(SocialReview) },
  resolveReport: { method: "POST", path: "/api/admin/social/:id", body: z.object({ action: z.enum(["dismiss", "suspend"]) }).strict(), response: ok },
  restoreSocial: { method: "POST", path: "/api/admin/social/users/:id/restore", response: ok },
} as const;
