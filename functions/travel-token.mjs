import { identify, memberStore, bookingAccess, json } from "../server/membership.mjs";

export default async function travelToken(request) {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const user = await identify(request);
  if (!user) return json({ error: "Please sign in to open member booking." }, 401);
  const store = memberStore();
  const profile = await store.get("profiles/" + user.userId, { type: "json" });
  const reviewer = profile && await store.get("reviewers/" + user.userId) === "1";
  if (!bookingAccess(user, profile, reviewer)) return json({ error: "Member booking has not been activated for this account." }, 403);

  const live = process.env.UATC_ACCESS_RELEASE === "approved";
  const apiKey = process.env.ACCESS_API_KEY;
  const prefix = live ? process.env.UATC_ACCESS_CLIENT_ID : "uatc";
  if (!apiKey || !prefix || !/^[a-zA-Z0-9-]{1,100}$/.test(prefix))
    return json({ error: "Member booking configuration is pending." }, 503);
  // Freeze the production key for each person even if a future client is added.
  let memberKey = prefix + "_" + profile.id;
  if (live) {
    const key = "access-keys/" + user.userId;
    await store.set(key, memberKey, { onlyIfNew: true });
    memberKey = await store.get(key);
    if (!memberKey) return json({ error: "Could not load your member ID." }, 503);
  }
  const base = live ? "https://auth.adcrws.com" : "https://auth.adcrws-stage.com";
  try {
    const response = await fetch(base + "/api/v1/tokens", {
      method: "POST", headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({ member_key: memberKey, first_name: profile.firstName, last_name: profile.lastName, scope: "travel" }),
      signal: AbortSignal.timeout(12000)
    });
    if (!response.ok) return json({ error: "Member booking is temporarily unavailable." }, response.status === 429 ? 429 : 502);
    const { session_token } = await response.json();
    if (!session_token || typeof session_token !== "string") throw new Error("Missing travel session");
    return json({ session_token, environment: live ? "production" : "review" });
  } catch {
    return json({ error: "Could not connect to member booking. Please try again." }, 502);
  }
}
