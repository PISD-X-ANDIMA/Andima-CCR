import { NextResponse } from "next/server";
import { requireSession } from "@/lib/server/http";
import { createAdminClient } from "@/lib/server/admin";
import { canUseCcr, getCcrProfile } from "@/lib/server/authorization";
import { getSignedStorageUrl } from "@/lib/server/neonStorage";
import { prisma } from "@/lib/prisma";

function timed(response: NextResponse, startedAt: number, phases: Record<string, number>) {
  const total = Math.round(performance.now() - startedAt);
  response.headers.set("Cache-Control", "no-store, max-age=0");
  response.headers.set("Server-Timing", [...Object.entries(phases).map(([name, value]) => `${name};dur=${Math.round(value)}`), `total;dur=${total}`].join(", "));
  return response;
}

function chunkArray<T>(items: T[], size = 50): T[][] {
  if (!items || !items.length) return [];
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const startedAt = performance.now();
  const authStarted = performance.now();
  const session = await requireSession();
  if (session.error) return timed(session.error, startedAt, { auth: performance.now() - authStarted });
  const profile = await getCcrProfile(session.client, session.user!.id, { includeOrgDetails: false });
  const authDuration = performance.now() - authStarted;
  if (!canUseCcr(profile)) return timed(NextResponse.json({ error: { code: "FORBIDDEN", message: "CCR access is required." } }, { status: 403 }), startedAt, { auth: authDuration });

  const { id } = await context.params;
  const databaseStarted = performance.now();
  const admin = createAdminClient();
  const { data: document, error: documentError } = await admin.from("c1_document_uploads").select("id, file_name, document_type, mime_type, file_size_bytes, storage_bucket, storage_path, uploaded_at, processed_at, validation_status, row_count, valid_row_count, invalid_row_count, error_summary").eq("id", id).maybeSingle();
  if (documentError) return timed(NextResponse.json({ error: { code: "DATABASE_ERROR", message: "Unable to load document preview." } }, { status: 500 }), startedAt, { auth: authDuration, db: performance.now() - databaseStarted });
  if (!document) return timed(NextResponse.json({ error: { code: "NOT_FOUND", message: "Document not found." } }, { status: 404 }), startedAt, { auth: authDuration, db: performance.now() - databaseStarted });

  const isSales = document.document_type === "COMPANY_SALES_REPORT";
  const [errorsResult, rowsResult] = await Promise.all([
    admin.from("c1_document_validation_errors").select("row_number, field_name, error_code, error_message, raw_value, severity").eq("document_id", id).order("row_number", { ascending: true }),
    admin.from(isSales ? "c1_company_sales_staging_rows" : "c1_outstanding_staging_rows").select("*").eq("document_id", id).order("row_number", { ascending: true }).limit(1000),
  ]);
  const customerIds = [...new Set((rowsResult.data ?? []).map((row: { c1_customer_id?: string | null }) => row.c1_customer_id).filter((value): value is string => Boolean(value)))];
  const customerChunks = chunkArray(customerIds, 50);
  const customerResults = customerChunks.length
    ? await Promise.all(
        customerChunks.map((chunk) =>
          admin
            .from("a1_customers")
            .select("id, company_code, company_name")
            .in("id", chunk)
        )
      )
    : [];
  const customerError = customerResults.find((r) => r.error)?.error;
  const customersData = customerResults
    .flatMap((r) => r.data ?? [])
    .map((row: { id: string; company_code?: string | null; company_name: string }) => ({
      customer_id: row.id,
      customer_code: row.company_code ?? "",
      customer_name: row.company_name,
    }));

  const databaseDuration = performance.now() - databaseStarted;

  let signedUrl: string | null = null;
  if (document.validation_status !== "rejected") {
    if (admin?.storage?.from) {
      const signed = await admin.storage.from(document.storage_bucket).createSignedUrl(document.storage_path, 300);
      if (signed.error) {
        return timed(NextResponse.json({ error: { code: "STORAGE_ERROR", message: "Unable to create document preview URL." } }, { status: 500 }), startedAt, { auth: authDuration, db: databaseDuration });
      }
      signedUrl = signed.data?.signedUrl ?? null;
    } else {
      try {
        signedUrl = await getSignedStorageUrl(document.storage_path, 300, document.storage_bucket || "c1-document-uploads");
      } catch {
        return timed(NextResponse.json({ error: { code: "STORAGE_ERROR", message: "Unable to create document preview URL." } }, { status: 500 }), startedAt, { auth: authDuration, db: databaseDuration });
      }
    }
  }

  if (errorsResult.error || rowsResult.error || customerError) return timed(NextResponse.json({ error: { code: "DATABASE_ERROR", message: "Unable to load document preview data." } }, { status: 500 }), startedAt, { auth: authDuration, db: databaseDuration });

  return timed(NextResponse.json({ data: { document, errors: errorsResult.data ?? [], rows: rowsResult.data ?? [], customers: customersData, signedUrl } }), startedAt, { auth: authDuration, db: databaseDuration });
}
