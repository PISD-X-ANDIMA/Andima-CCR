import test from "node:test";
import assert from "node:assert/strict";
import { Files } from "files-sdk";
import { neon } from "files-sdk/neon";

test("Neon Object Storage bucket c1-document-uploads supports upload, read, and delete", async () => {
  if (!process.env.AWS_ENDPOINT_URL_S3 || !process.env.AWS_ACCESS_KEY_ID) {
    // Skip if running in an environment without Neon env vars
    return;
  }

  const files = new Files({ adapter: neon({ bucket: "c1-document-uploads" }) });
  const key = `test-run-${Date.now()}.txt`;
  const content = "Test content for C1 neon storage verification";

  await files.upload(key, content, { contentType: "text/plain" });
  const res = await files.download(key);
  const text = await res.text();
  assert.equal(text, content);

  const presigned = await files.url(key, { expiresIn: 60 });
  assert.match(presigned, /^https:\/\//);
  assert.match(presigned, /c1-document-uploads/);

  await files.delete(key);
});
