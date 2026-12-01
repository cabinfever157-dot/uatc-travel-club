import { archiveLead } from "../server/lead-archive.mjs";
import { getStore } from "@netlify/blobs";

const FORM_NAME = "uatc-membership";

export default async function archiveSignup(request) {
  const { payload } = await request.json();
  if (payload?.form_name !== FORM_NAME) return new Response(null, { status: 204 });

  const { id, created_at: submittedAt, data } = payload;
  const firstName = data?.["first-name"];
  const lastName = data?.["last-name"];
  const email = data?.email;
  if ([id, firstName, lastName, email].some((field) => typeof field !== "string" || !field.trim())) {
    return new Response(null, { status: 204 });
  }

  // Membership has already archived this lead before requesting the email notification.
  const identity = data["member-account"];
  if (typeof identity === "string" && /^[a-f0-9-]{36}$/i.test(identity)) {
    const store = getStore({ name: "uatc-members", consistency: "strong" });
    const profile = await store.get("profiles/" + identity, { type: "json" });
    if (profile?.id === data["member-reference"] && profile.email === email && profile.firstName === firstName && profile.lastName === lastName) return new Response(null, { status: 204 });
  }
  await archiveLead({id, submittedAt, firstName, lastName, email});
  return new Response(null, { status: 204 });
}
