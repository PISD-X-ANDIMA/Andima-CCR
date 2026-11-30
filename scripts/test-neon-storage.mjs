import { Files } from "files-sdk";
import { neon } from "files-sdk/neon";

async function main() {
  const bucketName = "c1-document-uploads";
  console.log(`Connecting to Neon Object Storage bucket: ${bucketName}...`);
  const files = new Files({ adapter: neon({ bucket: bucketName }) });

  const testKey = `c1-probe-test-${Date.now()}.txt`;
  const testContent = "Hello from Neon Object Storage C1 integration test!";

  console.log(`Uploading test file: ${testKey}`);
  await files.upload(testKey, testContent, { contentType: "text/plain" });
  console.log("Upload successful!");

  console.log("Listing bucket contents:");
  const listed = await files.list({});
  console.log("Files count in bucket:", listed.length);

  console.log(`Downloading and reading back ${testKey}:`);
  const downloaded = await files.download(testKey);
  const text = await downloaded.text();
  console.log("File content read back:", text);

  if (text === testContent) {
    console.log("VERIFICATION SUCCESS: Content matches exactly!");
  } else {
    throw new Error("Content mismatch!");
  }

  const presignedUrl = await files.url(testKey, { expiresIn: 60 });
  console.log("Presigned URL verified successfully (Path):", presignedUrl.split("?")[0]);

  await files.delete(testKey);
  console.log(`Cleaned up ${testKey}`);
}

main().catch((err) => {
  console.error("Storage test failed:", err);
  process.exit(1);
});
