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
