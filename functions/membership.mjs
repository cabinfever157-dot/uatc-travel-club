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
  if (!previous || previous.data.policyVersion !== POLICY_VERSION) {
    const validName = value => typeof value === "string" && value.trim().length > 0;
    // PropelAuth requires both names and acceptance of UATC's policies before issuing a new signup session.
    const hostedSignup = !previous && validName(user.firstName) && validName(user.lastName) && user.properties?.tos !== false;
    const firstName = user.firstName || input?.firstName;
    const lastName = user.lastName || input?.lastName;
    const explicitConsent = input?.acceptedVersion === POLICY_VERSION;
    if ((hostedSignup || explicitConsent) && validName(firstName) && validName(lastName)) {
      if ((!user.firstName && firstName.length > 100) || (!user.lastName && lastName.length > 100))
        return json({ error: "Names may contain up to 100 characters." }, 400);
      const recordedAt = new Date().toISOString();
      const profile = {
        ...previous?.data,
        id: previous?.data.id ?? randomUUID(), email: user.email,
        firstName: firstName.trim(), lastName: lastName.trim(), policyVersion: POLICY_VERSION,
        consentSource: hostedSignup ? "propelauth-signup" : "club-form", policyRecordedAt: recordedAt,
        ...(hostedSignup ? {} : { acceptedAt: recordedAt })
      };
      await store.setJSON(key, profile, previous ? { onlyIfMatch: previous.etag } : { onlyIfNew: true });
      previous = await store.getWithMetadata(key, { type: "json" });
    } else if (request.method === "POST" && (input?.firstName || input?.lastName || input?.acceptedVersion)) {
      return json({ error: "Enter your names and accept the current membership terms." }, 400);
    }
  }
  const profile = previous?.data;
  if (profile && !await store.get("archived/" + user.userId)) {
    await archiveLead({ ...profile, submittedAt: profile.policyRecordedAt ?? profile.acceptedAt });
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
