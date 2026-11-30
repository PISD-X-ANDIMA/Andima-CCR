import test from "node:test";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

test("Prisma schema file defines all 12 C1 models and passes validation", () => {
  const schema = readFileSync("prisma/schema.prisma", "utf8");

  // Verify models are present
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
    "C1MidFeed",
  ];

  for (const model of requiredModels) {
    assert.match(schema, new RegExp(`model ${model}\\s*\\{`), `Model ${model} must exist in schema.prisma`);
  }

  // Run prisma validate
  const output = execSync("npx prisma validate", { encoding: "utf8" });
  assert.match(output, /is valid/, "Prisma validation must report schema is valid");
});
