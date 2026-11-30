import test from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { Files } from "files-sdk";
import { neon } from "files-sdk/neon";

test("C1 Pure Neon Architecture Verification", async (t) => {
  const prisma = new PrismaClient();

  await t.test("Neon Serverless Postgres has all 12 C1 models accessible via Prisma", async () => {
    // 1. C1DocumentUpload
    const docCount = await prisma.c1DocumentUpload.count();
    assert.equal(typeof docCount, "number");

    // 2. C1DocumentValidationError
    const errorCount = await prisma.c1DocumentValidationError.count();
    assert.equal(typeof errorCount, "number");

    // 3. C1CompanySalesStagingRow
    const salesCount = await prisma.c1CompanySalesStagingRow.count();
    assert.equal(typeof salesCount, "number");

    // 4. C1OutstandingStagingRow
    const outCount = await prisma.c1OutstandingStagingRow.count();
    assert.equal(typeof outCount, "number");

    // 5. C1OverdueAlert
    const alertCount = await prisma.c1OverdueAlert.count();
    assert.equal(typeof alertCount, "number");

    // 6. C1Assignment
    const assignCount = await prisma.c1Assignment.count();
    assert.equal(typeof assignCount, "number");

    // 7. C1FollowUpLog
    const logCount = await prisma.c1FollowUpLog.count();
    assert.equal(typeof logCount, "number");

    // 8. C1MidEscalation
    const escCount = await prisma.c1MidEscalation.count();
    assert.equal(typeof escCount, "number");

    // 9. C1PaymentTransaction
    const payCount = await prisma.c1PaymentTransaction.count();
    assert.equal(typeof payCount, "number");

    // 10. C1DocumentDeletionAudit
    const auditCount = await prisma.c1DocumentDeletionAudit.count();
    assert.equal(typeof auditCount, "number");

    // 11. C1MidFeed
    const feedCount = await prisma.c1MidFeed.count();
    assert.equal(typeof feedCount, "number");

    // 12. C1MacroMetric
    const macroCount = await prisma.c1MacroMetric.count();
    assert.equal(typeof macroCount, "number");
  });

  await t.test("Neon Serverless Postgres executes all C1 stored functions", async () => {
    // c1_list_managed_documents
    const listDocs = await prisma.$queryRawUnsafe(
      "SELECT public.c1_list_managed_documents(null, 'all', 'all', 1, 5) as res"
    );
    assert.ok(listDocs[0]?.res);
    assert.ok(Array.isArray(listDocs[0].res.data));
    assert.ok(listDocs[0].res.summary);

    // c1_get_sales_overview_analytics
    const salesRes = await prisma.$queryRawUnsafe(
      "SELECT public.c1_get_sales_overview_analytics('2026-01-01'::date, '2026-12-31'::date) as res"
    );
    assert.ok(salesRes[0]?.res);
    assert.ok(Array.isArray(salesRes[0].res.series));

    // c1_get_customer_analytics
    const custRes = await prisma.$queryRawUnsafe(
      "SELECT public.c1_get_customer_analytics(null, '', '', 'sales_profit', 'desc', 1, 5) as res"
    );
    assert.ok(custRes[0]?.res);
    assert.ok(Array.isArray(custRes[0].res.customers));

    // c1_refresh_overdue_alerts
    const overdueRes = await prisma.$queryRawUnsafe(
      "SELECT public.c1_refresh_overdue_alerts('2026-11-30'::date) as res"
    );
    assert.ok(overdueRes[0]?.res);
    assert.equal(typeof overdueRes[0].res.evaluated, "number");
  });

  await t.test("Neon Object Storage bucket c1-document-uploads is live with Files SDK", async () => {
    const files = new Files({ adapter: neon({ bucket: "c1-document-uploads" }) });
    const testKey = `pure-neon-verify-${Date.now()}.txt`;
    const testContent = "Pure Neon C1 Single Source of Truth Verification";

    // Upload
    await files.upload(testKey, testContent, {
      contentType: "text/plain",
    });

    // List
    const listRes = await files.list();
    const items = Array.isArray(listRes) ? listRes : listRes?.files || listRes?.items || [];
    const found = items.some((item) => (item.name || item.key || item.path || "").includes(testKey));
    assert.ok(found, "Uploaded file found in Neon Object Storage bucket c1-document-uploads");

    // Download / Read back
    const downloaded = await files.download(testKey);
    const content = typeof downloaded.text === "function" ? await downloaded.text() : downloaded.toString();
    assert.equal(content, testContent);

    // Presigned URL
    const url = await files.url(testKey, { expiresIn: 60 });
    assert.match(url, /^https:\/\//);

    // Delete
    await files.delete(testKey);
  });

  await prisma.$disconnect();
});
