import { createHash } from "node:crypto";
import hashes from "./review-invites.json" with { type: "json" };

export async function redeemReviewInvite(store, token, userId) {
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token)) return false;
  const hash = createHash("sha256").update(token).digest("hex");
  if (!hashes.includes(hash)) return false;
  const key = "invite-claims/" + hash;
  await store.set(key, userId, { onlyIfNew: true });
  if (await store.get(key) !== userId) return false;
  await store.set("reviewers/" + userId, "1");
  return true;
}
