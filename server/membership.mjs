import { initBaseAuth } from "@propelauth/node";
import { getStore } from "@netlify/blobs";

export const POLICY_VERSION = "2026-12-01";
const ISSUER = "https://auth.uatcgo.com";
let verifier;

export function json(data, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function identify(request) {
  const header = request.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) return null;
  // Only public signing keys are needed. This app never calls the PropelAuth admin API.
  verifier ??= initBaseAuth({ authUrl: ISSUER, apiKey: "" });
  try {
    const user = await verifier.validateAccessTokenAndGetUser(header);
    return /^[a-f0-9-]{36}$/i.test(user.userId) && user.email && !user.impersonatorUserId ? user : null;
  } catch {
    return null;
  }
}

export function memberStore() {
  return getStore({ name: "uatc-members", consistency: "strong" });
}

export function bookingAccess(user, profile, reviewer = false, env = process.env) {
  if (!profile || profile.policyVersion !== POLICY_VERSION || profile.suspended) return false;
  const ids = (key) => (env[key] || "").split(",").map(value => value.trim()).includes(user.userId);
  if (reviewer) return true;
  if (env.UATC_ACCESS_RELEASE !== "approved") return ids("UATC_REVIEWER_IDS");
  const invited = (env.UATC_APPROVED_EMAILS || "").split(",").map(v => v.trim().toLowerCase());
  return env.UATC_ENROLLMENT === "open" || ids("UATC_APPROVED_MEMBER_IDS") || ids("UATC_REVIEWER_IDS") || invited.includes(user.email.toLowerCase());
}

export function memberState(user, profile, reviewer) {
  if (!profile || profile.policyVersion !== POLICY_VERSION) return "profile";
  if (profile.suspended) return "suspended";
  return bookingAccess(user, profile, reviewer) ? "active" : "pending";
}

// Serialize lead forwarding across retries and concurrent tabs. A temporary failure
// leaves the saved profile in place and the next visit retries after the lease expires.
export async function forwardSignup(store, id, profile) {
  const key = "notices/" + id;
  const receipt = await store.getWithMetadata(key, { type: "json" });
  if (receipt?.data.sent || receipt?.data.retryAfter > Date.now()) return;
  const condition = receipt ? { onlyIfMatch: receipt.etag } : { onlyIfNew: true };
  const lease = await store.setJSON(key, { retryAfter: Date.now() + 300000 }, condition);
  if (!lease.modified) return;
  const response = await fetch("https://uatcgo.com/membership-form.html", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      "form-name": "uatc-membership", "bot-field": "", "first-name": profile.firstName,
      "last-name": profile.lastName, email: profile.email,
      "member-account": id, "member-reference": profile.id
    }),
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new Error("Signup notification temporarily unavailable");
  await store.setJSON(key, { sent: true }, { onlyIfMatch: lease.etag });
}
