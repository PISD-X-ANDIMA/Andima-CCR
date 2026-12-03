import test from "node:test";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";

test("C1 database seeding and migration test suite", async (t) => {
  const prisma = new PrismaClient();

  await t.test("running scripts/seed-c1-data.mjs completes successfully and idempotently", async () => {
    // Run seeder first time
    const firstOutput = execSync("node --env-file=.env scripts/seed-c1-data.mjs", { encoding: "utf8" });
    assert.match(firstOutput, /SEEDING COMPLETE/i);

    // Verify seeded customer exists
    const seedCust = await prisma.a1Customer.findFirst({
      where: { companyCode: "SEED-CUST-001" },
    });
    assert.ok(seedCust, "Found SEED-CUST-001 in a1_customers");

    // Verify seeded documents exist
    const seedSalesDoc = await prisma.c1DocumentUpload.findFirst({
      where: { fileName: "seed_sales_report_2026.xlsx" },
    });
    assert.ok(seedSalesDoc, "Found seed sales document in c1_document_uploads");
    assert.equal(seedSalesDoc.validationStatus, "validated");

    const seedOutDoc = await prisma.c1DocumentUpload.findFirst({
      where: { fileName: "seed_outstanding_report_2026.xlsx" },
    });
    assert.ok(seedOutDoc, "Found seed outstanding document in c1_document_uploads");
    assert.equal(seedOutDoc.validationStatus, "validated");

    // Verify staging rows exist
    const salesCount = await prisma.c1CompanySalesStagingRow.count({
      where: { documentId: seedSalesDoc.id },
    });
    assert.ok(salesCount >= 1, "Seed sales staging rows exist");

    const outCount = await prisma.c1OutstandingStagingRow.count({
      where: { documentId: seedOutDoc.id },
    });
    assert.ok(outCount >= 1, "Seed outstanding staging rows exist");

    // Re-run seeder to verify idempotency (must not crash with unique constraint violations)
    const secondOutput = execSync("node --env-file=.env scripts/seed-c1-data.mjs", { encoding: "utf8" });
    assert.match(secondOutput, /SEEDING COMPLETE/i);
  });

  await prisma.$disconnect();
});
