import assert from "node:assert/strict";
import { test, mock } from "node:test";
import { generateKeyPairSync, sign, randomUUID } from "node:crypto";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const { initBaseAuth } = await import("@propelauth/node");
mock.module("@propelauth/node", { namedExports: { initBaseAuth: opts => initBaseAuth({ ...opts, manualTokenVerificationMetadata: { issuer: opts.authUrl, verifierKey: publicKey.export({ format: "pem", type: "spki" }) } }) } });
const id = randomUUID();
const invite = Buffer.alloc(32, 7).toString("base64url");
const { createHash } = await import("node:crypto");
mock.module("../server/review-invites.json", { defaultExport: [createHash("sha256").update(invite).digest("hex")] });
const profiles = new Map();
const store = {
  async getWithMetadata(k) { return profiles.get(k) || null; },
  async get(k) { return profiles.get(k)?.data || null; },
  async setJSON(k, data, opts = {}) {
    if (opts.onlyIfNew && profiles.has(k) || opts.onlyIfMatch && profiles.get(k)?.etag !== opts.onlyIfMatch) return { modified: false };
    const etag = randomUUID();
    profiles.set(k, { data, etag });
    return { modified: true, etag };
  },
  async set(k, v, opts) { return this.setJSON(k, v, opts); }
};
mock.module("@netlify/blobs", { namedExports: { getStore: () => store } });
const { default: membership } = await import("../functions/membership.mjs");
const { default: booking } = await import("../functions/travel-token.mjs");
const { POLICY_VERSION } = await import("../server/membership.mjs");

test("registration, return login, review-only access and approved member booking", async t => {
  const host = "https://auth.uatcgo.com";
  const upstream = [];
  const notices = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (String(url).endsWith("/membership-form.html")) { notices.push(options.body); return new Response("Saved"); }
    if (String(url).endsWith("/api/v1/tokens")) { upstream.push({ url, data: JSON.parse(options.body) }); return Response.json({ session_token: "fixture" }); }
    throw Error("Unexpected request");
  });
  // The official verifier checks the signature and issuer against the fixture public key.
  const encode = data => Buffer.from(JSON.stringify(data)).toString("base64url");
  const payload = encode({ iss: host, sub: id, user_id: id, email: "member@example.test", exp: Math.floor(Date.now()/1000)+120 });
  const input = encode({ alg: "RS256", kid: "unit" }) + "." + payload;
  const token = input + "." + sign("RSA-SHA256", Buffer.from(input), privateKey).toString("base64url");
  const request = (method, body, signed = true) => new Request("https://uatc.example/", {
    method, headers: signed ? { Authorization: "Bearer " + token } : {}, body: body && JSON.stringify(body)
  });
  const ongoing = [];
  const ctx = { waitUntil: task => ongoing.push(task) };
  process.env.UATC_ACCESS_RELEASE = "review"; process.env.ACCESS_API_KEY = "local-test-only";
  assert.equal((await booking(request("POST", undefined, false))).status, 401);
  assert.equal((await (await membership(request("GET"), ctx)).json()).state, "profile");
  assert.equal((await membership(request("POST", { firstName: "Test", lastName: "Member" }), ctx)).status, 400);
  const hostedId = randomUUID();
  const hostedPayload = encode({ iss: host, user_id: hostedId, email: "hosted@example.test", first_name: "Hosted", last_name: "Member", properties: { tos: true }, exp: Math.floor(Date.now()/1000)+120 });
  const hostedInput = encode({ alg: "RS256", kid: "unit" }) + "." + hostedPayload;
  const hostedToken = hostedInput + "." + sign("RSA-SHA256", Buffer.from(hostedInput), privateKey).toString("base64url");
  const hostedRequest = new Request("https://uatc.example/", { headers: { Authorization: "Bearer " + hostedToken } });
  assert.equal((await (await membership(hostedRequest, ctx)).json()).state, "club");
  assert.equal((await (await membership(hostedRequest, ctx)).json()).state, "club");
  assert.equal((await store.get("profiles/" + hostedId)).consentSource, "propelauth-signup");
  assert.equal((await store.get("profiles/" + hostedId)).firstName, "Hosted");
  await Promise.all(ongoing);
  assert.equal(notices.length, 1);
  notices.length = 0;
  const form = { firstName: "Test", lastName: "Member", acceptedVersion: POLICY_VERSION };
  assert.equal((await (await membership(request("POST", form), ctx)).json()).state, "club");
  await Promise.all(ongoing);
  assert.equal(notices.length, 1);
  assert.equal(notices[0].get("email"), "member@example.test");
  assert.equal((await booking(request("POST"))).status, 403);
  assert.equal(upstream.length, 0);
  const granted = await membership(request("POST", { invite }), ctx);
  assert.equal((await granted.json()).inviteAccepted, true);
  const { redeemReviewInvite } = await import("../server/review-invites.mjs");
  assert.equal(await redeemReviewInvite(store, invite, randomUUID()), false);
  assert.equal((await (await membership(request("GET"), ctx)).json()).state, "active");
  assert.equal((await booking(request("POST"))).status, 200);
  assert.match(upstream[0].url, /adcrws-stage/);
  assert.equal(upstream[0].data.first_name, "Test"); assert.equal(upstream[0].data.last_name, "Member");
  process.env.UATC_ACCESS_RELEASE = "approved"; process.env.UATC_ACCESS_CLIENT_ID = "club"; delete process.env.UATC_REVIEWER_IDS;
  profiles.delete("reviewers/" + id);
  process.env.UATC_APPROVED_EMAILS = "member@example.test";
  assert.equal((await booking(request("POST"))).status, 200);
  assert.equal((await booking(request("POST"))).status, 200);
  assert.equal(upstream[1].data.member_key, upstream[2].data.member_key);
  assert.match(upstream[1].data.member_key, /^club_/);
  const key = "profiles/" + id;
  await store.setJSON(key, { ...await store.get(key), suspended: true });
  assert.equal((await booking(request("POST"))).status, 403);
  await Promise.all(ongoing);
  assert.equal(notices.length, 1);
});
