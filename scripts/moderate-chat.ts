/** Node 22.18+. Reports only. Defaults to production and never prints credentials. */
import { execFileSync } from "node:child_process";

const args = process.argv.slice(2);
const local = args[0] === "--local";
if (local) args.shift();
const [action = "list", id, extra] = args;
const report = id && /^[1-9][0-9]*$/.test(id);
let path = "";
let payload: object | undefined;
if (!extra && action === "list" && (!id || report)) {
  if (id) path = "?after=" + id;
} else if (!extra && (action === "suspend" || action === "dismiss") && report) {
  path = "/" + id;
  payload = { action };
} else if (!extra && action === "restore" && id && /^[a-f0-9-]{36}$/i.test(id)) {
  path = "/users/" + id + "/restore";
  payload = {};
} else {
  console.error("node scripts/moderate-chat.ts [--local] list [after] | suspend reportId | dismiss reportId | restore playerId");
  process.exit(1);
}

function keychain() {
  if (process.platform !== "darwin") return "";
  try {
    return execFileSync("/usr/bin/security", ["find-generic-password", "-s", "com.whoswiser.moderation", "-a", "whoswiser.com", "-w"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch { return ""; }
}

const token = local ? "dev-only-admin-token" : process.env.SOCIAL_MODERATOR_TOKEN || keychain();
if (!token) throw new Error("Missing SOCIAL_MODERATOR_TOKEN");
const url = (local ? "http://127.0.0.1:8787" : "https://whoswiser.com") + "/api/admin/social" + path;
const response = await fetch(url, {
  redirect: "error", method: payload ? "POST" : "GET",
  headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
  body: payload ? JSON.stringify(payload) : undefined,
});
if (!response.ok) throw new Error("Review request failed (" + response.status + ")");
const result = await response.json();
// Never display unescaped control characters from player names on a terminal.
console.log(JSON.stringify(result, null, 2).replace(/[\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ""));
