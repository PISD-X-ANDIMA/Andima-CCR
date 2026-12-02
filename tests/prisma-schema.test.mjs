import test from "node:test";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

test("Prisma schema file defines all active C1 models without C1MidFeed and passes validation", () => {
  const schema = readFileSync("prisma/schema.prisma", "utf8");

  // Verify active models are present
  const requiredModels = [
    "User",
    "B2Register",
    "A1Customer",
    "C1MacroMetric",
    "C1DocumentUpload",
    "C1DocumentValidationError",
    "C1CompanySalesStagingRow",
    "C1OutstandingStagingRow",
    "C1OverdueAlert",
    "C1Assignment",
    "C1FollowUpLog",
    "C1MidEscalation",
    "C1PaymentTransaction",
    "C1DocumentDeletionAudit",
  ];

  for (const model of requiredModels) {
    assert.match(schema, new RegExp(`model ${model}\\s*\\{`), `Model ${model} must exist in schema.prisma`);
  }

  assert.doesNotMatch(schema, /model C1MidFeed\s*\{/, "Obsolete C1MidFeed model must be removed");
  assert.match(schema, /model C1MidEscalation\s*\{[\s\S]*staffName\s+String[\s\S]*a1CustomerId\s+String\?/);
  assert.doesNotMatch(schema, /model C1MidEscalation\s*\{[\s\S]*(c1_customer_id|@map\("pic"\)|due_date)/);

  // Run prisma validate
  const output = execSync("npx prisma validate", { encoding: "utf8" });
  assert.match(output, /is valid/, "Prisma validation must report schema is valid");
});

test("Prisma schema and package.json are configured for Vercel serverless builds", () => {
  const schema = readFileSync("prisma/schema.prisma", "utf8");
  assert.match(schema, /binaryTargets\s*=\s*\["native",\s*"rhel-openssl-3\.0\.x"\]/);

  const pkg = JSON.parse(readFileSync("package.json", "utf8"));
  assert.equal(pkg.scripts.postinstall, "prisma generate");
  assert.match(pkg.scripts.build, /^prisma generate\s*&&\s*next build$/);
});

test("lib/prisma.ts normalizes Neon pooler URLs and caches singleton unconditionally", async () => {
  const vm = await import("node:vm");
  const ts = (await import("typescript")).default;
  const source = readFileSync("lib/prisma.ts", "utf8");
  assert.doesNotMatch(source, /if\s*\(\s*process\.env\.NODE_ENV\s*!==\s*["']production["']\s*\)\s*globalForPrisma\.prisma/);

  const exports = {};
  const mocks = {
    "@prisma/client": {
      PrismaClient: class FakePrismaClient {
        constructor(options) {
          this.options = options;
        }
      },
    },
  };
  vm.runInNewContext(
    ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
    {
      exports,
      require: (name) => mocks[name] ?? (() => { throw new Error(`Missing mock: ${name}`); })(),
      process: { env: { NODE_ENV: "production" } },
      globalThis: {},
      URL,
    }
  );

  assert.equal(typeof exports.normalizeNeonPoolerUrl, "function");

  const pooled = exports.normalizeNeonPoolerUrl(
    "postgresql://u:p@ep-example-pooler.c-5.aws.neon.tech/neondb?sslmode=require&channel_binding=require"
  );
  const parsedPooled = new URL(pooled);
  assert.equal(parsedPooled.searchParams.get("pgbouncer"), "true");
  assert.equal(parsedPooled.searchParams.get("connect_timeout"), "15");
  assert.equal(parsedPooled.searchParams.get("pool_timeout"), "15");
  assert.equal(parsedPooled.searchParams.get("sslmode"), "require");
  assert.equal(parsedPooled.searchParams.get("channel_binding"), null);

  const direct = "postgresql://u:p@ep-example.c-5.aws.neon.tech/neondb?sslmode=require";
  assert.equal(exports.normalizeNeonPoolerUrl(direct), direct);
  assert.equal(exports.normalizeNeonPoolerUrl(undefined), undefined);
  assert.equal(exports.normalizeNeonPoolerUrl(""), undefined);
});

test("vercel.json configures Next.js framework and pnpm build command", () => {
  const vercel = JSON.parse(readFileSync("vercel.json", "utf8"));
  assert.equal(vercel.framework, "nextjs");
  assert.equal(vercel.buildCommand, "pnpm run build");
});
