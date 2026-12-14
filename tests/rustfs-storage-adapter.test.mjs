import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

function loadStorage(envOverrides = {}, s3Mock = {}) {
  const exports = {};
  const vmProcess = { ...process, env: { ...process.env } };
  for (const [k, v] of Object.entries(envOverrides)) {
    if (v === undefined) delete vmProcess.env[k];
    else vmProcess.env[k] = v;
  }

  class MockCommand {
    constructor(input) {
      this.input = input;
    }
  }

  const sentCommands = [];
  const defaultS3Client = class {
    async send(cmd) {
      sentCommands.push(cmd);
      if (s3Mock.onSend) return s3Mock.onSend(cmd);
      return {};
    }
  };

  const mocks = {
    "server-only": {},
    "files-sdk": { Files: class {} },
    "files-sdk/neon": { neon: () => ({}) },
    "@aws-sdk/client-s3": {
      S3Client: s3Mock.S3Client ?? defaultS3Client,
      PutObjectCommand: class extends MockCommand { constructor(i) { super(i); this.name = "PutObjectCommand"; } },
      GetObjectCommand: class extends MockCommand { constructor(i) { super(i); this.name = "GetObjectCommand"; } },
      DeleteObjectCommand: class extends MockCommand { constructor(i) { super(i); this.name = "DeleteObjectCommand"; } },
      DeleteObjectsCommand: class extends MockCommand { constructor(i) { super(i); this.name = "DeleteObjectsCommand"; } },
      ListObjectsV2Command: class extends MockCommand { constructor(i) { super(i); this.name = "ListObjectsV2Command"; } },
    },
    "@aws-sdk/s3-request-presigner": {
      getSignedUrl: async (_client, cmd, opts) =>
        `https://signed.test/${cmd.input.Bucket}/${cmd.input.Key}?exp=${opts?.expiresIn ?? 0}`,
    },
  };

  const code = ts.transpileModule(read("lib/server/neonStorage.ts"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;

  vm.runInNewContext(code, {
    module: { exports },
    exports,
    process: vmProcess,
    Buffer,
    Uint8Array,
    Blob,
    Map,
    Promise,
    console,
    require(id) {
      if (id in mocks) return mocks[id];
      throw new Error(`Unexpected require: ${id}`);
    },
  });

  return { mod: exports, sentCommands };
}

test("resolveRustfsTarget maps c1-document-uploads into andimap1sd prefix without double-prefixing", () => {
  const { mod } = loadStorage({ RUSTFS_ACCESS_KEY: "k", RUSTFS_SECRET_KEY: "s" });
  assert.equal(typeof mod.resolveRustfsTarget, "function");

  assert.deepEqual(
    JSON.parse(JSON.stringify(mod.resolveRustfsTarget("c1-document-uploads", "/sales/2026-12/a.xlsx"))),
    { bucket: "andimap1sd", key: "c1-document-uploads/sales/2026-12/a.xlsx", prefix: "c1-document-uploads/" }
  );

  assert.deepEqual(
    JSON.parse(JSON.stringify(mod.resolveRustfsTarget("c1-document-uploads", "c1-document-uploads/a.xlsx"))),
    { bucket: "andimap1sd", key: "c1-document-uploads/a.xlsx", prefix: "c1-document-uploads/" }
  );

  assert.deepEqual(
    JSON.parse(JSON.stringify(mod.resolveRustfsTarget("andimap1sd", "custom/a.xlsx"))),
    { bucket: "andimap1sd", key: "custom/a.xlsx", prefix: "" }
  );
});

test("RustFS adapter uploads Blob as Buffer, strips prefix on list, and skips empty deleteStorageFiles", async () => {
  const { mod, sentCommands } = loadStorage(
    { RUSTFS_ACCESS_KEY: "k", RUSTFS_SECRET_KEY: "s", AWS_ACCESS_KEY_ID: undefined, AWS_SECRET_ACCESS_KEY: undefined },
    {
      onSend: (cmd) => {
        if (cmd.name === "ListObjectsV2Command") {
          return {
            Contents: [
              { Key: "c1-document-uploads/sales/file1.xlsx" },
              { Key: "c1-document-uploads/sales/file2.xlsx" },
            ],
            IsTruncated: false,
          };
        }
        return {};
      },
    }
  );

  const blob = new Blob(["hello rustfs"], { type: "text/plain" });
  const uploaded = await mod.uploadStorageFile("sales/file1.xlsx", blob, "text/plain", "c1-document-uploads");
  assert.equal(uploaded.path, "sales/file1.xlsx");
  assert.equal(sentCommands[0].name, "PutObjectCommand");
  assert.equal(sentCommands[0].input.Bucket, "andimap1sd");
  assert.equal(sentCommands[0].input.Key, "c1-document-uploads/sales/file1.xlsx");
  assert.ok(Buffer.isBuffer(sentCommands[0].input.Body));

  const signed = await mod.getSignedStorageUrl("sales/file1.xlsx", 120, "c1-document-uploads");
  assert.equal(signed, "https://signed.test/andimap1sd/c1-document-uploads/sales/file1.xlsx?exp=120");

  const listed = await mod.listStorageFiles("sales/", "c1-document-uploads");
  assert.deepEqual(JSON.parse(JSON.stringify(listed)), ["sales/file1.xlsx", "sales/file2.xlsx"]);

  const countBeforeEmptyDelete = sentCommands.length;
  await mod.deleteStorageFiles([], "c1-document-uploads");
  assert.equal(sentCommands.length, countBeforeEmptyDelete);
});

test("RustFS adapter ignores leftover Neon AWS_ENDPOINT_URL_S3 and AWS_REGION when RUSTFS_ACCESS_KEY is set", async () => {
  let capturedConfig = null;
  class CapturingS3Client {
    constructor(config) {
      capturedConfig = config;
    }
    async send() {
      return {};
    }
  }

  const { mod } = loadStorage(
    {
      RUSTFS_ACCESS_KEY: "rustfs-key",
      RUSTFS_SECRET_KEY: "rustfs-secret",
      RUSTFS_ENDPOINT: undefined,
      RUSTFS_REGION: undefined,
      AWS_ACCESS_KEY_ID: "neon-key",
      AWS_SECRET_ACCESS_KEY: "neon-secret",
      AWS_ENDPOINT_URL_S3: "https://example.storage.ap-southeast-1.neon.tech",
      AWS_REGION: "aws-ap-southeast-1",
    },
    { S3Client: CapturingS3Client }
  );

  await mod.uploadStorageFile("sales/test.xlsx", Buffer.from("x"), "text/plain", "c1-document-uploads");
  assert.equal(capturedConfig.endpoint, "http://rustfs.ayutrans.id:9099");
  assert.equal(capturedConfig.region, "us-east-1");
  assert.equal(capturedConfig.credentials.accessKeyId, "rustfs-key");
});
