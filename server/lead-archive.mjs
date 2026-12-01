import { getStore } from "@netlify/blobs";
const FILE_NAME = "uatc-signups.txt";

export async function archiveLead({ id, submittedAt, firstName, lastName, email }) {
  const store = getStore({ name: "uatc-leads", consistency: "strong" });
  const record = JSON.stringify({
    id,
    submittedAt,
    firstName: firstName.trim(),
    lastName: lastName.trim(),
    email: email.trim(),
  });
  const recordPrefix = `{"id":${JSON.stringify(id)},`;

  // Conditional writes preserve both signups when two requests arrive together.
  for (let attempt = 0; attempt < 8; attempt++) {
    const previous = await store.getWithMetadata(FILE_NAME);
    const contents = previous?.data ?? "";
    if (contents.split("\n").some((line) => line.startsWith(recordPrefix))) {
      return;
    }

    const condition = previous ? { onlyIfMatch: previous.etag } : { onlyIfNew: true };
    const result = await store.set(FILE_NAME, `${contents}${record}\n`, condition);
    if (result.modified) return;
  }

  throw new Error("The UATC signup archive was busy.");
}
