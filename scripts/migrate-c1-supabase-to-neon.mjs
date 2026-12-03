import { createClient } from "@supabase/supabase-js";
import { PrismaClient } from "@prisma/client";
import { Files } from "files-sdk";
import { neon } from "files-sdk/neon";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const prisma = new PrismaClient();
const neonStorage = new Files({ adapter: neon({ bucket: "c1-document-uploads" }) });

async function migrateTable(name, fetchQuery, insertFn) {
  console.log(`\n--- Migrating ${name} ---`);
  let offset = 0;
  const limit = 500;
  let total = 0;

  while (true) {
    const { data, error } = await fetchQuery(offset, limit);
    if (error) {
      console.error(`Error fetching ${name}:`, error.message);
      break;
    }
    if (!data || data.length === 0) break;

    await insertFn(data);
    total += data.length;
    console.log(`Migrated ${total} records in ${name}...`);

    if (data.length < limit) break;
    offset += limit;
  }
  console.log(`Total migrated in ${name}: ${total}`);
  return total;
}

async function migrateStorage() {
  console.log("\n--- Migrating Files in Storage (c1-document-uploads) ---");

  async function listAll(prefix = "") {
    const { data, error } = await supabase.storage.from("c1-document-uploads").list(prefix, { limit: 1000 });
    if (error) throw error;
    const files = [];
    for (const item of data || []) {
      const fullPath = prefix ? `${prefix}/${item.name}` : item.name;
      if (item.id === null || !item.metadata) {
        files.push(...(await listAll(fullPath)));
      } else {
        files.push(fullPath);
      }
    }
    return files;
  }

  const allFiles = await listAll();
  console.log(`Found ${allFiles.length} files in Supabase Storage to transfer.`);

  let successCount = 0;
  for (const filePath of allFiles) {
    try {
      const { data, error } = await supabase.storage.from("c1-document-uploads").download(filePath);
      if (error || !data) {
        console.warn(`Failed to download ${filePath} from Supabase:`, error?.message);
        continue;
      }

      const buffer = Buffer.from(await data.arrayBuffer());
      const contentType = data.type || "application/octet-stream";

      await neonStorage.upload(filePath, buffer, { contentType });
      successCount++;
      console.log(`Transferred file [${successCount}/${allFiles.length}]: ${filePath} (${(buffer.length / 1024).toFixed(1)} KB)`);
    } catch (err) {
      console.error(`Error transferring ${filePath}:`, err instanceof Error ? err.message : err);
    }
  }

  console.log(`Successfully transferred ${successCount}/${allFiles.length} files to Neon Object Storage!`);
}

async function main() {
  console.log("=== STARTING FULL C1 DATA & STORAGE MIGRATION TO NEON ===");

  // 1. Migrate c1_document_uploads
  await migrateTable(
    "c1_document_uploads",
    (offset, limit) =>
      supabase.from("c1_document_uploads").select("*").order("uploaded_at", { ascending: true }).range(offset, offset + limit - 1),
    async (rows) => {
      for (const row of rows) {
        await prisma.c1DocumentUpload.upsert({
          where: { id: row.id },
          update: {
            fileName: row.file_name,
            documentType: row.document_type,
            storageBucket: row.storage_bucket,
            storagePath: row.storage_path,
            mimeType: row.mime_type,
            fileSizeBytes: BigInt(row.file_size_bytes),
            checksum: row.checksum,
            validationStatus: row.validation_status,
            rowCount: row.row_count,
            validRowCount: row.valid_row_count,
            invalidRowCount: row.invalid_row_count,
            errorSummary: row.error_summary,
            processedAt: row.processed_at ? new Date(row.processed_at) : null,
            processingStartedAt: row.processing_started_at ? new Date(row.processing_started_at) : null,
          },
          create: {
            id: row.id,
            fileName: row.file_name,
            documentType: row.document_type,
            storageBucket: row.storage_bucket,
            storagePath: row.storage_path,
            mimeType: row.mime_type,
            fileSizeBytes: BigInt(row.file_size_bytes),
            checksum: row.checksum,
            validationStatus: row.validation_status,
            rowCount: row.row_count,
            validRowCount: row.valid_row_count,
            invalidRowCount: row.invalid_row_count,
            errorSummary: row.error_summary,
            uploadedAt: new Date(row.uploaded_at),
            processedAt: row.processed_at ? new Date(row.processed_at) : null,
            processingStartedAt: row.processing_started_at ? new Date(row.processing_started_at) : null,
          },
        });
      }
    }
  );

  // 2. Migrate c1_company_sales_staging_rows
  await migrateTable(
    "c1_company_sales_staging_rows",
    (offset, limit) =>
      supabase.from("c1_company_sales_staging_rows").select("*").order("id", { ascending: true }).range(offset, offset + limit - 1),
    async (rows) => {
      for (const row of rows) {
        await prisma.c1CompanySalesStagingRow.upsert({
          where: {
            id: row.id,
          },
          update: {
            revenue: row.revenue,
            truckingCost: row.trucking_cost || 0,
            handlingCost: row.handling_cost || 0,
            storageCost: row.storage_cost || 0,
            otherOperationalCost: row.other_operational_cost || 0,
            totalCost: Number(
              row.total_cost ??
                (Number(row.trucking_cost ?? 0) +
                  Number(row.handling_cost ?? 0) +
                  Number(row.storage_cost ?? 0) +
                  Number(row.other_operational_cost ?? 0))
            ),
          },
          create: {
            id: row.id,
            documentId: row.document_id,
            rowNumber: row.row_number,
            periodMonth: new Date(row.period_month),
            customerName: row.customer_name,
            c1CustomerId: row.c1_customer_id,
            revenue: row.revenue,
            truckingCost: row.trucking_cost || 0,
            handlingCost: row.handling_cost || 0,
            storageCost: row.storage_cost || 0,
            otherOperationalCost: row.other_operational_cost || 0,
            totalCost: Number(
              row.total_cost ??
                (Number(row.trucking_cost ?? 0) +
                  Number(row.handling_cost ?? 0) +
                  Number(row.storage_cost ?? 0) +
                  Number(row.other_operational_cost ?? 0))
            ),
            createdAt: new Date(row.created_at),
          },
        });
      }
    }
  );

  // 3. Migrate c1_outstanding_staging_rows
  await migrateTable(
    "c1_outstanding_staging_rows",
    (offset, limit) =>
      supabase.from("c1_outstanding_staging_rows").select("*").order("id", { ascending: true }).range(offset, offset + limit - 1),
    async (rows) => {
      for (const row of rows) {
        await prisma.c1OutstandingStagingRow.upsert({
          where: {
            id: row.id,
          },
          update: {
            outstandingAmount: row.outstanding_amount,
            dueDate: new Date(row.due_date),
          },
          create: {
            id: row.id,
            documentId: row.document_id,
            rowNumber: row.row_number,
            createDate: row.create_date ? new Date(row.create_date) : null,
            invoiceNumber: row.invoice_number,
            customerName: row.customer_name,
            c1CustomerId: row.c1_customer_id,
            jobNumber: row.job_number,
            mawb: row.mawb,
            outstandingAmount: row.outstanding_amount,
            dueDate: new Date(row.due_date),
            createdAt: new Date(row.created_at),
          },
        });
      }
    }
  );

  // 4. Migrate c1_overdue_alert
  await migrateTable(
    "c1_overdue_alert",
    (offset, limit) =>
      supabase.from("c1_overdue_alert").select("*").order("alert_id", { ascending: true }).range(offset, offset + limit - 1),
    async (rows) => {
      for (const row of rows) {
        await prisma.c1OverdueAlert.upsert({
          where: {
            invoiceId: row.invoice_id,
          },
          update: {
            dueDate: new Date(row.due_date),
            evaluationDate: new Date(row.evaluation_date),
            daysOverdue: row.days_overdue,
            overdueAlert: row.overdue_alert,
            alertStatus: row.alert_status,
          },
          create: {
            alertId: row.alert_id,
            invoiceId: row.invoice_id,
            c1CustomerId: row.c1_customer_id,
            dueDate: new Date(row.due_date),
            evaluationDate: new Date(row.evaluation_date),
            daysOverdue: row.days_overdue,
            overdueAlert: row.overdue_alert,
            alertStatus: row.alert_status,
            createdAt: new Date(row.created_at),
            updatedAt: new Date(row.updated_at || row.created_at),
          },
        });
      }
    }
  );

  // 5. Migrate c1_follow_up_logs
  await migrateTable(
    "c1_follow_up_logs",
    (offset, limit) =>
      supabase.from("c1_follow_up_logs").select("*").order("log_id", { ascending: true }).range(offset, offset + limit - 1),
    async (rows) => {
      for (const row of rows) {
        await prisma.c1FollowUpLog.upsert({
          where: {
            logId: row.log_id,
          },
          update: {
            followUpStatus: row.follow_up_status,
            notes: row.notes,
            followUpAction: row.follow_up_action,
            promiseDate: row.promise_date ? new Date(row.promise_date) : null,
            attachmentUrl: row.attachment_url,
            paymentAmount: row.payment_amount || 0,
          },
          create: {
            logId: row.log_id,
            invoiceId: row.invoice_id,
            assignedTo: row.assigned_to || "STAFF",
            assignedBy: row.assigned_by,
            assignedAt: new Date(row.assigned_at),
            followUpStatus: row.follow_up_status,
            notes: row.notes,
            followUpAction: row.follow_up_action,
            promiseDate: row.promise_date ? new Date(row.promise_date) : null,
            attachmentUrl: row.attachment_url,
            updatedBy: row.updated_by,
            paymentAmount: row.payment_amount || 0,
            createdAt: new Date(row.created_at || row.assigned_at),
          },
        });
      }
    }
  );

  // 6. Migrate c1_document_deletion_audit
  await migrateTable(
    "c1_document_deletion_audit",
    (offset, limit) =>
      supabase.from("c1_document_deletion_audit").select("*").order("audit_id", { ascending: true }).range(offset, offset + limit - 1),
    async (rows) => {
      for (const row of rows) {
        await prisma.c1DocumentDeletionAudit.upsert({
          where: {
            auditId: row.audit_id,
          },
          update: {
            storageCleanupStatus: row.storage_cleanup_status,
            recalculationStatus: row.recalculation_status,
          },
          create: {
            auditId: row.audit_id,
            documentId: row.document_id,
            fileName: row.file_name,
            documentType: row.document_type,
            validationStatus: row.validation_status,
            uploaderUserId: row.uploader_user_id,
            deletedBy: row.deleted_by,
            deletedByRole: row.deleted_by_role || "STAFF",
            deletedAt: new Date(row.deleted_at),
            storageBucket: row.storage_bucket,
            storagePath: row.storage_path,
            storageCleanupStatus: row.storage_cleanup_status || "complete",
            storageCleanupError: row.storage_cleanup_error,
            recalculationStatus: row.recalculation_status || "complete",
          },
        });
      }
    }
  );

  // 7. Migrate all storage files
  await migrateStorage();

  console.log("\n=== ALL C1 DATA AND STORAGE MIGRATION COMPLETED SUCCESSFULLY! ===");
}

main()
  .catch((err) => {
    console.error("Migration fatal error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
