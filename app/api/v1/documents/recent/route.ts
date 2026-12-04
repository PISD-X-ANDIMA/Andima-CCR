import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/server/http";
import { prisma } from "@/lib/prisma";
import { canUpload, canUseCcr, getCcrProfile } from "@/lib/server/authorization";

function timed(response: NextResponse, startedAt: number, phases: Record<string, number>) {
  const total = Math.round(performance.now() - startedAt);
  response.headers.set("Cache-Control", "no-store, max-age=0");
  response.headers.set("Server-Timing", [...Object.entries(phases).map(([name, value]) => `${name};dur=${Math.round(value)}`), `total;dur=${total}`].join(", "));
  return response;
}

export async function GET(request: NextRequest) {
  const startedAt = performance.now();
  const authStarted = performance.now();
  const session = await requireSession();
  if (session.error) return timed(session.error, startedAt, { auth: performance.now() - authStarted });
  const profile = await getCcrProfile(session.client, session.user!.id, { includeOrgDetails: false });
  const authDuration = performance.now() - authStarted;
  if (!canUseCcr(profile)) return timed(NextResponse.json({ error: { code: "FORBIDDEN", message: "CCR access is required." } }, { status: 403 }), startedAt, { auth: authDuration });

  const params = request.nextUrl.searchParams;
  const pageValue = Number.parseInt(params.get("page") ?? "1", 10);
  const pageSizeValue = Number.parseInt(params.get("limit") ?? (params.get("view") === "overview" ? "5" : "10"), 10);
  const page = Number.isFinite(pageValue) ? Math.max(1, pageValue) : 1;
  const pageSize = Number.isFinite(pageSizeValue) ? Math.min(500, Math.max(1, pageSizeValue)) : 10;
  const rawType = params.get("document_type")?.trim().toLowerCase() ?? "all";
  const documentType = rawType === "sales" ? "COMPANY_SALES_REPORT" : rawType === "outstanding" ? "OUTSTANDING_REPORT" : rawType === "all" ? null : undefined;
  if (documentType === undefined) return timed(NextResponse.json({ error: { code: "INVALID_DOCUMENT_TYPE", message: "Invalid document type filter." } }, { status: 400 }), startedAt, { auth: authDuration });
  const fileType = params.get("file_type")?.trim().toLowerCase() ?? "all";
  if (!["all", "xlsx", "xls", "pdf"].includes(fileType)) return timed(NextResponse.json({ error: { code: "INVALID_FILE_TYPE", message: "Invalid file type filter." } }, { status: 400 }), startedAt, { auth: authDuration });
  const search = params.get("search")?.trim().slice(0, 100) ?? "";
  const databaseStarted = performance.now();
  let result: any = null;
  let error: any = null;
  try {
    const raw = await prisma.$queryRawUnsafe<any[]>(
      "SELECT public.c1_list_managed_documents($1, $2, $3, $4::integer, $5::integer) as data",
      search || null,
      documentType,
      fileType,
      page,
      pageSize
    );
    result = raw?.[0]?.data;
  } catch (neonErr: any) {
    error = neonErr;
  }
  const databaseDuration = performance.now() - databaseStarted;
  if (error && !result) {
    const missingManagementRpc = error.code === "PGRST202" || error.code === "42883" || String(error.message ?? "").includes("c1_list_managed_documents");
    if (missingManagementRpc) {
      return timed(NextResponse.json({ error: { code: "DOCUMENT_MANAGEMENT_NOT_READY", message: "Document management database setup is missing. Apply the latest database migration, then refresh this page." } }, { status: 503 }), startedAt, { auth: authDuration, db: databaseDuration });
    }
    console.error("Managed document listing failed", { code: error.code, message: error.message });
    return timed(NextResponse.json({ error: { code: "DATABASE_ERROR", message: "Unable to load documents. Please retry or contact support." } }, { status: 500 }), startedAt, { auth: authDuration, db: databaseDuration });
  }
  const payload = result as { data?: Array<Record<string, unknown>>; pagination?: unknown; summary?: unknown } | null;
  const rows = payload?.data ?? [];
  const docIds = rows.map((row) => String(row.id ?? "")).filter(Boolean);

  const periodMap = new Map<string, { start: string | null; end: string | null }>();
  if (docIds.length) {
    const [salesRanges, outRanges] = await Promise.all([
      prisma.c1CompanySalesStagingRow
        .groupBy({
          by: ["documentId"],
          where: { documentId: { in: docIds } },
          _min: { periodMonth: true },
          _max: { periodMonth: true },
        })
        .catch(() => []),
      prisma.c1OutstandingStagingRow
        .groupBy({
          by: ["documentId"],
          where: { documentId: { in: docIds } },
          _min: { dueDate: true, createDate: true },
          _max: { dueDate: true, createDate: true },
        })
        .catch(() => []),
    ]);

    for (const r of salesRanges) {
      const start = r._min.periodMonth ? r._min.periodMonth.toISOString().slice(0, 7) : null;
      const end = r._max.periodMonth ? r._max.periodMonth.toISOString().slice(0, 7) : null;
      periodMap.set(r.documentId, { start, end });
    }
    for (const r of outRanges) {
      const minDate = r._min.createDate ?? r._min.dueDate;
      const maxDate = r._max.createDate ?? r._max.dueDate;
      const start = minDate ? minDate.toISOString().slice(0, 7) : null;
      const end = maxDate ? maxDate.toISOString().slice(0, 7) : null;
      if (!periodMap.has(r.documentId)) {
        periodMap.set(r.documentId, { start, end });
      }
    }
  }

  const enrichedRows = rows.map((row) => {
    const range = periodMap.get(String(row.id ?? ""));
    return {
      ...row,
      data_period_start: range?.start ?? null,
      data_period_end: range?.end ?? null,
    };
  });

  return timed(NextResponse.json({
    data: enrichedRows,
    pagination: payload?.pagination ?? { page, page_size: pageSize, total_items: 0, total_pages: 1 },
    summary: payload?.summary ?? { total: 0, validated: 0, rejected: 0 },
    permissions: { can_manage_documents: canUpload(profile) },
  }), startedAt, { auth: authDuration, db: databaseDuration });
}
