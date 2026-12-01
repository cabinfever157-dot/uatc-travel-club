import { randomUUID } from "node:crypto";
import { identify, memberState, memberStore, forwardSignup, json, POLICY_VERSION } from "../server/membership.mjs";

import { redeemReviewInvite } from "../server/review-invites.mjs";
import { archiveLead } from "../server/lead-archive.mjs";

export default async function membership(request, context) {
  if (!["GET", "POST"].includes(request.method)) return json({ error: "Method not allowed" }, 405);
  const user = await identify(request);
  if (!user) return json({ error: "Please sign in again." }, 401);
  const store = memberStore();
  const key = "profiles/" + user.userId;
  let previous = await store.getWithMetadata(key, { type: "json" });
  const input = request.method === "POST" ? await request.json().catch(() => null) : null;
  if (request.method === "POST" && (!previous || previous.data.policyVersion !== POLICY_VERSION)) {
    const validName = value => typeof value === "string" && value.trim().length > 0 && value.trim().length <= 100;
    if (!validName(input?.firstName) || !validName(input?.lastName) || input?.acceptedVersion !== POLICY_VERSION)
      return json({ error: "Enter your names and accept the current membership terms." }, 400);
    const profile = {
      ...previous?.data,
      id: previous?.data.id ?? randomUUID(), email: user.email,
      firstName: input.firstName.trim(), lastName: input.lastName.trim(),
      policyVersion: POLICY_VERSION, acceptedAt: new Date().toISOString()
    };
    await store.setJSON(key, profile, previous ? { onlyIfMatch: previous.etag } : { onlyIfNew: true });
    previous = await store.getWithMetadata(key, { type: "json" });
  }
  const profile = previous?.data;
  if (profile && !await store.get("archived/" + user.userId)) {
    await archiveLead({ ...profile, submittedAt: profile.acceptedAt });
    await store.set("archived/" + user.userId, "1");
  }
  if (profile) context.waitUntil(forwardSignup(store, user.userId, profile).catch(() => {
    console.error("UATC signup notification pending retry");
  }));
  let inviteAccepted;
  if (profile && input?.invite) inviteAccepted = await redeemReviewInvite(store, input.invite, user.userId);
  const reviewer = profile && await store.get("reviewers/" + user.userId) === "1";
  return json({ inviteAccepted, state: memberState(user, profile, reviewer), policyVersion: POLICY_VERSION, live: process.env.UATC_ACCESS_RELEASE === "approved" });
}
