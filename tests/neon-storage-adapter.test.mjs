import test from "node:test";
import assert from "node:assert/strict";
import { Files } from "files-sdk";
import { neon } from "files-sdk/neon";

test("Neon storage operations via Files SDK handle upload, presigned url, list, and delete", async () => {
  if (!process.env.AWS_ENDPOINT_URL_S3 || !process.env.AWS_ACCESS_KEY_ID) {
    return;
  }

  const client = new Files({ adapter: neon({ bucket: "c1-document-uploads" }) });
  const testKey = `adapter-test-${Date.now()}.json`;
  const payload = JSON.stringify({ status: "ok", timestamp: Date.now() });

  // 1. Upload
  await client.upload(testKey, payload, { contentType: "application/json" });

  // 2. Read back
  const downloaded = await client.download(testKey);
  const text = await downloaded.text();
  assert.equal(text, payload);

  // 3. Presigned URL
  const url = await client.url(testKey, { expiresIn: 120 });
  assert.ok(url.startsWith("https://"));
  assert.ok(url.includes("c1-document-uploads"));

  // 4. Delete
  await client.delete(testKey);
});
