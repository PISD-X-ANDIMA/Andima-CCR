import { checkOrigin, requireSession } from "@/lib/server/http";
import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { describeDatabaseError, evaluateOverdueAlerts } from "@/lib/overdueApi";
import { getCcrProfile, canUpload } from "@/lib/server/authorization";
import { normalize, validateRows } from "@/lib/documentUploadValidation";
import { parseDocumentRows, parseFailureMessage } from "@/lib/server/documentUploadParser";
import { uploadStorageFile, deleteStorageFile } from "@/lib/server/neonStorage";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ALLOWED_EXTENSIONS = new Set(["xlsx", "xls", "pdf"]);
type ValidationError = import("@/lib/documentUploadValidation").ValidationError;
type PersistedUploadRow = Record<string, unknown> & {
  customer_id?: string | null;
  customer_name?: string;
  customer_code?: string | null;
  c1_customer_id?: string | null;
  create_date?: string | null;
  job_number?: string | null;
  mawb?: string | null;
};

function jsonError(message: string, status: number, code: string, errors: ValidationError[] = [], extra: Record<string, unknown> = {}) {
  return NextResponse.json({ error: { code, message, errors, ...extra } }, { status });
}

function withTiming(response: NextResponse, startedAt: number, phases: Record<string, number>) {
  const total = Math.round(performance.now() - startedAt);
  response.headers.set("Server-Timing", [...Object.entries(phases).map(([name, duration]) => `${name};dur=${Math.round(duration)}`), `total;dur=${total}`].join(", "));
  response.headers.set("X-Upload-Duration-Ms", String(total));
  return response;
}

async function getCustomerMap() {
  try {
    const customers = await prisma.a1Customer.findMany({
      where: { deletedAt: null },
      select: { id: true, companyName: true, companyCode: true },
    });
    const map = new Map<string, string>();
    for (const row of customers) {
      if (row.companyName) map.set(normalize(row.companyName), row.id);
      if (row.companyCode) map.set(normalize(row.companyCode), row.id);
    }
    return map;
  } catch {
    return new Map<string, string>();
  }
}

export async function POST(request: NextRequest) {
  const originError = checkOrigin(request);
  if (originError) return originError;
  const startedAt = performance.now();
  const phaseStarted = performance.now();

  const session = await requireSession();
  const authDuration = performance.now() - phaseStarted;
  if (session.error || !session.user) {
    return withTiming(jsonError("Authentication is required.", 401, "UNAUTHENTICATED"), startedAt, { auth: authDuration });
  }

  const profile = await getCcrProfile(null, session.user.id);
  if (!canUpload(profile)) {
    return withTiming(jsonError("Only CCR staff users can upload documents.", 403, "FORBIDDEN"), startedAt, { auth: authDuration });
  }
  const userId = session.user.id;

  const form = await request.formData();
  const file = form.get("file");
  const documentType = form.get("document_type");
  if (!(file instanceof File) || (documentType !== "COMPANY_SALES_REPORT" && documentType !== "OUTSTANDING_REPORT")) {
    return withTiming(jsonError("File and document type are required.", 400, "INVALID_REQUEST"), startedAt, { auth: authDuration });
  }
  if (file.size > MAX_FILE_SIZE) {
    return withTiming(jsonError("File tidak boleh lebih dari 5 MB.", 413, "FILE_TOO_LARGE"), startedAt, { auth: authDuration });
  }
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!ALLOWED_EXTENSIONS.has(extension)) {
    return withTiming(jsonError("Format file tidak didukung.", 422, "UNSUPPORTED_FORMAT"), startedAt, { auth: authDuration });
  }

  let rows: unknown[][];
  let customerMap = new Map<string, string>();
  let result: ReturnType<typeof validateRows>;
  const parseStarted = performance.now();
  try {
    rows = await parseDocumentRows(file, documentType);
    try {
      customerMap = await getCustomerMap();
    } catch (error) {
      console.warn("[document-upload] A1 customer lookup unavailable; proceeding with C1 resolution", error);
    }
    result = validateRows(rows, documentType, customerMap);
  } catch (error) {
    const parseCode =
      error && typeof error === "object" && "message" in error && typeof error.message === "string"
        ? error.message
        : "PARSING_FAILED";
    const parseError: ValidationError = { field: "file", code: parseCode, message: parseFailureMessage(parseCode) };
    const bytes = Buffer.from(await file.arrayBuffer());
    const checksum = createHash("sha256").update(bytes).digest("hex");
    const storagePath = `${userId}/${crypto.randomUUID()}/${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;

    const rejectedDoc = await prisma.c1DocumentUpload
      .create({
        data: {
          fileName: file.name,
          documentType,
          storagePath,
          mimeType: file.type || "application/octet-stream",
          fileSizeBytes: file.size,
          checksum,
          uploaderUserId: userId,
          validationStatus: "rejected",
          processingStartedAt: new Date(),
          processedAt: new Date(),
          rowCount: 0,
          validRowCount: 0,
          invalidRowCount: 0,
          errorSummary: parseError.message,
        },
        select: { id: true },
      })
      .catch(() => null);

    if (rejectedDoc?.id) {
      await prisma.c1DocumentValidationError
        .create({
          data: {
            documentId: rejectedDoc.id,
            rowNumber: null,
            fieldName: parseError.field,
            errorCode: parseError.code,
            errorMessage: parseError.message,
            rawValue: null,
            severity: "ERROR",
          },
        })
        .catch(() => {});
    }

    return withTiming(
      jsonError(parseError.message, 422, "VALIDATION_FAILED", [parseError], {
        documentId: rejectedDoc?.id,
      }),
      startedAt,
      { auth: authDuration, parse: performance.now() - parseStarted }
    );
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const checksum = createHash("sha256").update(bytes).digest("hex");
  const storagePath = `${userId}/${crypto.randomUUID()}/${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;

  let document: { id: string };
  try {
    document = await prisma.c1DocumentUpload.create({
      data: {
        fileName: file.name,
        documentType,
        storagePath,
        mimeType: file.type || "application/octet-stream",
        fileSizeBytes: file.size,
        checksum,
        uploaderUserId: userId,
        validationStatus: "processing",
        processingStartedAt: new Date(),
      },
      select: { id: true },
    });
  } catch {
    return withTiming(jsonError("Unable to create upload record.", 500, "DOCUMENT_CREATE_FAILED"), startedAt, {
      auth: authDuration,
      parse: performance.now() - parseStarted,
    });
  }

  const validationErrors = [...result.errors];
  const validationWarnings = [...result.warnings];
  if (!result.rows.length) {
    validationErrors.push({ field: "file", code: "NO_VALID_ROWS", message: "Tidak ada baris valid dalam file." });
  }
  const auditRows = [
    ...validationErrors.map((validationError) => ({
      documentId: document.id,
      rowNumber: validationError.row ?? null,
      fieldName: validationError.field,
      errorCode: validationError.code,
      errorMessage: validationError.message,
      rawValue: validationError.rawValue ?? null,
      severity: "ERROR",
    })),
    ...validationWarnings.map((validationWarning) => ({
      documentId: document.id,
      rowNumber: validationWarning.row ?? null,
      fieldName: validationWarning.field,
      errorCode: validationWarning.code,
      errorMessage: validationWarning.message,
      rawValue: validationWarning.rawValue ?? null,
      severity: "WARNING",
    })),
  ];
  if (auditRows.length) {
    await prisma.c1DocumentValidationError.createMany({ data: auditRows });
  }
  if (validationErrors.length) {
    await prisma.c1DocumentUpload.update({
      where: { id: document.id },
      data: {
        validationStatus: "rejected",
        processedAt: new Date(),
        rowCount: Math.max(0, rows.length - 1),
        validRowCount: result.rows.length,
        invalidRowCount: Math.max(0, rows.length - 1 - result.rows.length),
        errorSummary: "Validation failed.",
      },
    });
    return withTiming(jsonError("Validasi dokumen gagal.", 422, "VALIDATION_FAILED", validationErrors, { documentId: document.id }), startedAt, {
      auth: authDuration,
      parse: performance.now() - parseStarted,
      validation: 0,
    });
  }

  try {
    await uploadStorageFile(storagePath, bytes, file.type || "application/octet-stream", "c1-document-uploads");
  } catch (storageError) {
    console.error("Document storage upload failed:", storageError instanceof Error ? storageError.message : storageError);
    await prisma.c1DocumentUpload.update({
      where: { id: document.id },
      data: { validationStatus: "rejected", processedAt: new Date(), errorSummary: "Storage upload failed." },
    });
    return withTiming(jsonError("Unable to store uploaded file.", 500, "STORAGE_FAILED"), startedAt, {
      auth: authDuration,
      parse: performance.now() - parseStarted,
      storage: 0,
    });
  }

  try {
    const sourceRows = result.rows as PersistedUploadRow[];
    const resolveRaw = await prisma.$queryRawUnsafe<Array<{ data: unknown }>>(
      "SELECT public.c1_resolve_uploaded_customers($1::uuid, $2::jsonb) AS data",
      document.id,
      JSON.stringify(sourceRows.map((row) => ({ customer_name: row.customer_name, customer_code: row.customer_code ?? null })))
    );
    const resolvedCustomers = resolveRaw?.[0]?.data as
      | { items?: Array<{ requested_customer_name?: string; requested_customer_code?: string | null; customer_name: string; customer_code?: string | null; c1_customer_id: string }> }
      | undefined;

    const resolvedItems = resolvedCustomers?.items ?? [];
    const customerByCode = new Map<string, (typeof resolvedItems)[number]>();
    const customerByName = new Map<string, (typeof resolvedItems)[number]>();
    for (const customer of resolvedItems) {
      const codeKey = customer.requested_customer_code ?? customer.customer_code;
      const nameKey = customer.requested_customer_name ?? customer.customer_name;
      if (codeKey) customerByCode.set(normalize(codeKey), customer);
      if (nameKey) customerByName.set(normalize(nameKey), customer);
      if (customer.customer_name) customerByName.set(normalize(customer.customer_name), customer);
      if (customer.customer_code) customerByCode.set(normalize(customer.customer_code), customer);
    }

    for (const row of sourceRows) {
      const name = String(row.customer_name ?? "").trim();
      const code = row.customer_code ? String(row.customer_code).trim() : null;
      let resolved = (code ? customerByCode.get(normalize(code)) : null) ?? customerByName.get(normalize(name));
      if (!resolved?.c1_customer_id && name) {
        const generatedCode = code || `UPLOAD-${document.id.slice(0, 8)}-${normalize(name).slice(0, 20)}`;
        const insertedCust = await prisma.a1Customer
          .create({
            data: { companyCode: generatedCode, companyName: name },
            select: { id: true, companyName: true, companyCode: true },
          })
          .catch(() => null);
        if (insertedCust) {
          resolved = {
            requested_customer_name: name,
            requested_customer_code: code,
            customer_name: insertedCust.companyName,
            customer_code: insertedCust.companyCode,
            c1_customer_id: insertedCust.id,
          };
          customerByName.set(normalize(name), resolved);
          if (code) customerByCode.set(normalize(code), resolved);
        }
      }
    }

    if (documentType === "OUTSTANDING_REPORT") {
      await prisma.c1OutstandingStagingRow.createMany({
        data: sourceRows.map((row, idx) => {
          const resolvedCustomer =
            (row.customer_code ? customerByCode.get(normalize(row.customer_code)) : null) ??
            customerByName.get(normalize(row.customer_name ?? ""));
          if (!resolvedCustomer?.c1_customer_id) {
            throw new Error(`Unable to resolve C1 customer for row ${row.row_number ?? idx + 1}.`);
          }
          return {
            documentId: document.id,
            rowNumber: Number(row.row_number ?? idx + 1),
            invoiceNumber: String(row.invoice_number ?? ""),
            customerName: resolvedCustomer.customer_name,
            customerId: row.customer_id ?? null,
            c1CustomerId: resolvedCustomer.c1_customer_id,
            outstandingAmount: Number(row.outstanding_amount ?? 0),
            dueDate: new Date(`${String(row.due_date)}T00:00:00.000Z`),
            createDate: row.create_date ? new Date(`${String(row.create_date)}T00:00:00.000Z`) : null,
            jobNumber: row.job_number ?? null,
            mawb: row.mawb ?? null,
          };
        }),
      });
    } else {
      await prisma.c1CompanySalesStagingRow.createMany({
        data: sourceRows.map((row, idx) => {
          const resolvedCustomer =
            (row.customer_code ? customerByCode.get(normalize(row.customer_code)) : null) ??
            customerByName.get(normalize(row.customer_name ?? ""));
          if (!resolvedCustomer?.c1_customer_id) {
            throw new Error(`Unable to resolve C1 customer for row ${row.row_number ?? idx + 1}.`);
          }
          const truckingCost = Number(row.trucking_cost ?? 0);
          const handlingCost = Number(row.handling_cost ?? 0);
          const storageCost = Number(row.storage_cost ?? 0);
          const otherOperationalCost = Number(row.other_operational_cost ?? 0);
          const totalCost = Number(
            row.total_cost ?? (truckingCost + handlingCost + storageCost + otherOperationalCost)
          );
          return {
            documentId: document.id,
            rowNumber: Number(row.row_number ?? idx + 1),
            periodMonth: new Date(`${String(row.period_month).length === 7 ? `${String(row.period_month)}-01` : String(row.period_month)}T00:00:00.000Z`),
            customerName: resolvedCustomer.customer_name,
            customerId: row.customer_id ?? null,
            c1CustomerId: resolvedCustomer.c1_customer_id,
            revenue: Number(row.revenue ?? 0),
            truckingCost,
            handlingCost,
            storageCost,
            otherOperationalCost,
            totalCost,
          };
        }),
      });
    }

    const finalized = await prisma.c1DocumentUpload.updateMany({
      where: {
        id: document.id,
        uploaderUserId: userId,
        validationStatus: "processing",
      },
      data: {
        validationStatus: "validated",
        processedAt: new Date(),
        rowCount: result.rows.length,
        validRowCount: result.rows.length,
        invalidRowCount: 0,
      },
    });
    if (finalized.count === 0) throw new Error("Document cannot be finalized.");

    const uploadWarnings = [...validationWarnings];
    if (documentType === "OUTSTANDING_REPORT") {
      try {
        await evaluateOverdueAlerts(new Date());
      } catch (error) {
        console.error("[document-upload] overdue evaluation failed after upload", {
          documentId: document.id,
          message: describeDatabaseError(error),
        });
        uploadWarnings.push({
          field: "overdue",
          code: "OVERDUE_EVALUATION_FAILED",
          message: "Data outstanding tersimpan, tetapi overdue alert akan diperbarui pada refresh berikutnya.",
        });
      }
    }

    return withTiming(
      NextResponse.json(
        {
          data: {
            documentId: document.id,
            documentType,
            validationStatus: "validated",
            rowCount: result.rows.length,
            validRowCount: result.rows.length,
            invalidRowCount: 0,
            errors: [],
            warnings: uploadWarnings,
            unmatchedCustomerCount: 0,
          },
        },
        { status: 201 }
      ),
      startedAt,
      { auth: authDuration, parse: performance.now() - parseStarted, persistence: 0 }
    );
  } catch (error) {
    await deleteStorageFile(storagePath, "c1-document-uploads").catch(() => {});
    await prisma.c1CompanySalesStagingRow.deleteMany({ where: { documentId: document.id } }).catch(() => {});
    await prisma.c1OutstandingStagingRow.deleteMany({ where: { documentId: document.id } }).catch(() => {});
    await prisma
      .$queryRawUnsafe("SELECT public.c1_cleanup_unreferenced_upload_customers($1::uuid)", document.id)
      .catch(() => {});
    const message = describeDatabaseError(error);
    console.error("[document-upload] processing failed", { documentId: document.id, message });
    await prisma.c1DocumentUpload
      .update({
        where: { id: document.id },
        data: { validationStatus: "rejected", processedAt: new Date(), errorSummary: message.slice(0, 500) },
      })
      .catch(() => {});
    return withTiming(
      jsonError("File gagal diproses. Data dashboard tidak diubah.", 500, "PROCESSING_FAILED", [{ field: "file", code: "PROCESSING_FAILED", message }]),
      startedAt,
      { auth: authDuration, parse: performance.now() - parseStarted, persistence: 0 }
    );
  }
}
