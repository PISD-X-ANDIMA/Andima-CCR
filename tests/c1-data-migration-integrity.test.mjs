import test from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { Files } from "files-sdk";
import { neon } from "files-sdk/neon";

test("C1 data and storage migration integrity verification", async () => {
  const prisma = new PrismaClient();
  const storage = new Files({ adapter: neon({ bucket: "c1-document-uploads" }) });

  try {
    const documentUploadsCount = await prisma.c1DocumentUpload.count({
      where: { storagePath: { not: { startsWith: "seed/" } } },
    });
    const salesStagingCount = await prisma.c1CompanySalesStagingRow.count({
      where: { document: { storagePath: { not: { startsWith: "seed/" } } } },
    });
    const outstandingCount = await prisma.c1OutstandingStagingRow.count({
      where: { document: { storagePath: { not: { startsWith: "seed/" } } } },
    });
    const overdueAlertCount = await prisma.c1OverdueAlert.count({
      where: { invoiceId: { not: { startsWith: "INV-SEED-" } } },
    });
    const followUpLogsCount = await prisma.c1FollowUpLog.count({
      where: { invoiceId: { not: { startsWith: "INV-SEED-" } } },
    });
    const deletionAuditCount = await prisma.c1DocumentDeletionAudit.count();

    assert.equal(documentUploadsCount, 5, "c1_document_uploads count matches");
    assert.equal(salesStagingCount, 1379, "c1_company_sales_staging_rows count matches");
    assert.equal(outstandingCount, 307, "c1_outstanding_staging_rows count matches");
    assert.equal(overdueAlertCount, 307, "c1_overdue_alert count matches");
    assert.equal(followUpLogsCount, 3, "c1_follow_up_logs count matches");
    assert.equal(deletionAuditCount, 28, "c1_document_deletion_audit count matches");

    // Verify storage file existence in Neon
    const fileRes = await storage.download("46ad2b80-fcfa-4bcf-93e2-26d9fb270ef4/0727cf74-aa26-4adb-af82-828fe3a56fa0/company_sales_report_2026-06__1_.pdf");
    assert.ok(fileRes, "Sample PDF file exists in Neon storage");
    const buffer = await fileRes.arrayBuffer();
    assert.ok(buffer.byteLength > 0, "Sample PDF file size is greater than 0");
  } finally {
    await prisma.$disconnect();
  }
});
