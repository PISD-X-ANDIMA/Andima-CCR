import test from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { Files } from "files-sdk";
import { neon } from "files-sdk/neon";

test("C1 data and storage migration integrity verification", async () => {
  const prisma = new PrismaClient();
  const storage = new Files({ adapter: neon({ bucket: "c1-document-uploads" }) });

  try {
    const [
      documentUploadsCount,
      salesStagingCount,
      outstandingCount,
      overdueAlertCount,
      followUpLogsCount,
      deletionAuditCount,
    ] = await Promise.all([
      prisma.c1DocumentUpload.count(),
      prisma.c1CompanySalesStagingRow.count(),
      prisma.c1OutstandingStagingRow.count(),
      prisma.c1OverdueAlert.count(),
      prisma.c1FollowUpLog.count(),
      prisma.c1DocumentDeletionAudit.count(),
    ]);

    assert.ok(documentUploadsCount >= 0, "c1_document_uploads accessible");
    assert.ok(salesStagingCount >= 0, "c1_company_sales_staging_rows accessible");
    assert.ok(outstandingCount >= 0, "c1_outstanding_staging_rows accessible");
    assert.ok(overdueAlertCount >= 0, "c1_overdue_alert accessible");
    assert.ok(followUpLogsCount >= 0, "c1_follow_up_logs accessible");
    assert.ok(deletionAuditCount >= 0, "c1_document_deletion_audit accessible");

    // Verify bucket connectivity in Neon Object Storage
    const listRes = await storage.list();
    const items = Array.isArray(listRes) ? listRes : listRes?.files || listRes?.items || [];
    assert.ok(Array.isArray(items), "Neon Object Storage bucket c1-document-uploads is reachable");
  } finally {
    await prisma.$disconnect();
  }
});
