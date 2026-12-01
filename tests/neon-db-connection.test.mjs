import test from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

test("Neon database contains all active C1 tables without c1_mid_feed", async () => {
  const tables = await prisma.$queryRaw`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name LIKE 'c1_%'
    ORDER BY table_name;
  `;

  const tableNames = tables.map((t) => t.table_name);
  const expectedC1Tables = [
    "c1_assignment",
    "c1_company_sales_staging_rows",
    "c1_document_deletion_audit",
    "c1_document_uploads",
    "c1_document_validation_errors",
    "c1_follow_up_logs",
    "c1_macro_metric",
    "c1_mid_escalations",
    "c1_outstanding_staging_rows",
    "c1_overdue_alert",
    "c1_payment_transactions",
  ];

  for (const expected of expectedC1Tables) {
    assert.ok(
      tableNames.includes(expected),
      `Table ${expected} must exist in Neon PostgreSQL`
    );
  }

  assert.ok(!tableNames.includes("c1_mid_feed"), "Obsolete table c1_mid_feed must be dropped from Neon PostgreSQL");

  // Verify Prisma Model query works
  const count = await prisma.c1DocumentUpload.count();
  assert.equal(typeof count, "number");
});
