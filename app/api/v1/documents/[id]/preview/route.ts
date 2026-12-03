import { NextResponse } from "next/server";
import { requireSession } from "@/lib/server/http";
import { canUseCcr, getCcrProfile } from "@/lib/server/authorization";
import { getSignedStorageUrl } from "@/lib/server/neonStorage";
import { prisma } from "@/lib/prisma";

function timed(response: NextResponse, startedAt: number, phases: Record<string, number>) {
  const total = Math.round(performance.now() - startedAt);
  response.headers.set("Cache-Control", "no-store, max-age=0");
  response.headers.set(
    "Server-Timing",
    [...Object.entries(phases).map(([name, value]) => `${name};dur=${Math.round(value)}`), `total;dur=${total}`].join(", ")
  );
  return response;
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const startedAt = performance.now();
  const authStarted = performance.now();
  const session = await requireSession();
  if (session.error) return timed(session.error, startedAt, { auth: performance.now() - authStarted });
  const profile = await getCcrProfile(null, session.user!.id, { includeOrgDetails: false });
  const authDuration = performance.now() - authStarted;
  if (!canUseCcr(profile)) {
    return timed(NextResponse.json({ error: { code: "FORBIDDEN", message: "CCR access is required." } }, { status: 403 }), startedAt, {
      auth: authDuration,
    });
  }

  const { id } = await context.params;
  const databaseStarted = performance.now();

  let doc;
  try {
    doc = await prisma.c1DocumentUpload.findUnique({ where: { id } });
  } catch {
    return timed(NextResponse.json({ error: { code: "DATABASE_ERROR", message: "Unable to load document preview." } }, { status: 500 }), startedAt, {
      auth: authDuration,
      db: performance.now() - databaseStarted,
    });
  }

  if (!doc) {
    return timed(NextResponse.json({ error: { code: "NOT_FOUND", message: "Document not found." } }, { status: 404 }), startedAt, {
      auth: authDuration,
      db: performance.now() - databaseStarted,
    });
  }

  const document = {
    id: doc.id,
    file_name: doc.fileName,
    document_type: doc.documentType,
    mime_type: doc.mimeType,
    file_size_bytes: Number(doc.fileSizeBytes),
    storage_bucket: doc.storageBucket,
    storage_path: doc.storagePath,
    uploaded_at: doc.uploadedAt.toISOString(),
    processed_at: doc.processedAt ? doc.processedAt.toISOString() : null,
    validation_status: doc.validationStatus,
    row_count: doc.rowCount,
    valid_row_count: doc.validRowCount,
    invalid_row_count: doc.invalidRowCount,
    error_summary: doc.errorSummary,
  };

  const isSales = doc.documentType === "COMPANY_SALES_REPORT";

  try {
    const [errorsRaw, salesRowsRaw, outRowsRaw] = await Promise.all([
      prisma.c1DocumentValidationError.findMany({
        where: { documentId: id },
        select: { rowNumber: true, fieldName: true, errorCode: true, errorMessage: true, rawValue: true, severity: true },
        orderBy: { rowNumber: "asc" },
      }),
      isSales
        ? prisma.c1CompanySalesStagingRow.findMany({
            where: { documentId: id },
            orderBy: { rowNumber: "asc" },
            take: 1000,
          })
        : Promise.resolve([]),
      !isSales
        ? prisma.c1OutstandingStagingRow.findMany({
            where: { documentId: id },
            orderBy: { rowNumber: "asc" },
            take: 1000,
          })
        : Promise.resolve([]),
    ]);

    const errors = errorsRaw.map((e) => ({
      row_number: e.rowNumber,
      field_name: e.fieldName,
      error_code: e.errorCode,
      error_message: e.errorMessage,
      raw_value: e.rawValue,
      severity: e.severity,
    }));

    const rows = isSales
      ? salesRowsRaw.map((r) => ({
          id: r.id,
          document_id: r.documentId,
          row_number: r.rowNumber,
          period_month: r.periodMonth.toISOString().slice(0, 10),
          customer_name: r.customerName,
          customer_id: r.customerId,
          c1_customer_id: r.c1CustomerId,
          revenue: Number(r.revenue),
          trucking_cost: Number(r.truckingCost),
          handling_cost: Number(r.handlingCost),
          storage_cost: Number(r.storageCost),
          other_operational_cost: Number(r.otherOperationalCost),
          total_cost: Number(r.totalCost),
          created_at: r.createdAt.toISOString(),
        }))
      : outRowsRaw.map((r) => ({
          id: r.id,
          document_id: r.documentId,
          row_number: r.rowNumber,
          invoice_number: r.invoiceNumber,
          customer_name: r.customerName,
          customer_id: r.customerId,
          c1_customer_id: r.c1CustomerId,
          outstanding_amount: Number(r.outstandingAmount),
          due_date: r.dueDate.toISOString().slice(0, 10),
          create_date: r.createDate ? r.createDate.toISOString().slice(0, 10) : null,
          job_number: r.jobNumber,
          mawb: r.mawb,
          bulk_close_status: "PENDING",
          created_at: r.createdAt.toISOString(),
        }));

    const customerIds = [...new Set(rows.map((row) => row.c1_customer_id).filter((value): value is string => Boolean(value)))];
    const customersRows = customerIds.length
      ? await prisma.a1Customer.findMany({
          where: { id: { in: customerIds } },
          select: { id: true, companyCode: true, companyName: true },
        })
      : [];

    const customersData = customersRows.map((row) => ({
      customer_id: row.id,
      customer_code: row.companyCode ?? "",
      customer_name: row.companyName,
    }));

    const databaseDuration = performance.now() - databaseStarted;

    let signedUrl: string | null = null;
    if (document.validation_status !== "rejected") {
      try {
        signedUrl = await getSignedStorageUrl(document.storage_path, 300, document.storage_bucket || "c1-document-uploads");
      } catch {
        return timed(NextResponse.json({ error: { code: "STORAGE_ERROR", message: "Unable to create document preview URL." } }, { status: 500 }), startedAt, {
          auth: authDuration,
          db: databaseDuration,
        });
      }
    }

    return timed(NextResponse.json({ data: { document, errors, rows, customers: customersData, signedUrl } }), startedAt, {
      auth: authDuration,
      db: databaseDuration,
    });
  } catch {
    return timed(NextResponse.json({ error: { code: "DATABASE_ERROR", message: "Unable to load document preview data." } }, { status: 500 }), startedAt, {
      auth: authDuration,
      db: performance.now() - databaseStarted,
    });
  }
}
