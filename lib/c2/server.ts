import "server-only";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { type SupabaseClient, type User } from "@supabase/supabase-js";
import { createClient as createSessionClient } from "@/utils/supabase/server";
import { prisma } from "@/lib/prisma";
import { verifySessionToken } from "@/lib/server/auth";
import { getCcrProfile } from "@/lib/server/authorization";
import { canDeleteEvidence, canValidate, isFatRole } from "@/lib/c2/roles";
import { buildCostWorkbook, buildCostCsv } from "@/lib/c2/report";

const MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const EN_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

type Row = Record<string, unknown>;
type Session = { db: SupabaseClient | null; user: Pick<User, "id" | "email" | "user_metadata" | "app_metadata">; role: string };

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

function serialize(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === "bigint") return Number(value);
  if (value instanceof Date) return value.toISOString();
  if (Prisma.Decimal.isDecimal(value)) return value.toNumber();
  if (Array.isArray(value)) return value.map(serialize);
  if (typeof value === "object") {
    const out: Row = {};
    for (const [k, v] of Object.entries(value as Row)) {
      out[k] = serialize(v);
    }
    return out;
  }
  return value;
}

function serializeRows(rows: unknown[]): Row[] {
  return rows.map((row) => serialize(row) as Row);
}

function extractDbMessage(error: unknown): string {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    const metaMsg = typeof error.meta?.message === "string" ? error.meta.message : "";
    return metaMsg || error.message;
  }
  if (error instanceof Error) return error.message;
  return "Unknown database error";
}

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  const msg = extractDbMessage(error);
  const isUnique = error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
  if (isUnique || /sudah|dikunci|terkunci|duplikat|duplicate|diproses/i.test(msg)) {
    return new ApiError(409, msg);
  }
  if (/berwenang|hanya manager|permission denied/i.test(msg)) {
    return new ApiError(403, msg);
  }
  if (/tidak ditemukan|telah dihapus/i.test(msg)) {
    return new ApiError(404, msg);
  }
  if (/belum terdaftar|nominal kosong|tidak sesuai/i.test(msg)) {
    return new ApiError(422, msg);
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError || error instanceof Prisma.PrismaClientUnknownRequestError) {
    return new ApiError(503, `Operasi database gagal: ${msg}`);
  }
  return new ApiError(500, "Permintaan gagal diproses. Periksa konfigurasi dan log server.");
}

export function api(handler: (request: Request) => Promise<Response>) {
  return async (request: Request) => {
    try { return await handler(request); }
    catch (error) {
      const mapped = toApiError(error);
      if (!(error instanceof ApiError)) console.error("C2 API:", error instanceof Error ? error.message : "Unknown error");
      return NextResponse.json({ success: false, message: mapped.message }, { status: mapped.status, headers: { "Cache-Control": "no-store" } });
    }
  };
}

function ok(data: unknown, status = 200) {
  return NextResponse.json({ success: true, data: serialize(data) }, { status, headers: { "Cache-Control": "no-store" } });
}

async function authorize(request: Request, permission: "read" | "validate" | "delete" = "read"): Promise<Session> {
  if (!["GET", "HEAD"].includes(request.method)) {
    const origin = request.headers.get("origin");
    if ((origin && origin !== new URL(request.url).origin) || request.headers.get("sec-fetch-site") === "cross-site") {
      throw new ApiError(403, "Asal permintaan tidak diizinkan.");
    }
  }

  const cookieStore = await cookies();
  const authToken = cookieStore.get("auth_token")?.value;
  if (authToken) {
    const tokenSession = await verifySessionToken(authToken);
    if (tokenSession) {
      const profile = await getCcrProfile(null, tokenSession.userId, { includeOrgDetails: true });
      if (profile && profile.is_active) {
        const rawPositionRole = profile.position_title?.trim() || "";
        const resolvedRole = isFatRole(rawPositionRole)
          ? rawPositionRole
          : profile.resolved_role === "MANAGEMENT"
          ? "Manager of Accounting"
          : "";

        if (!resolvedRole || !isFatRole(resolvedRole)) {
          throw new ApiError(403, "Akun tidak memiliki peran FAT yang berwenang.");
        }
        if (permission === "validate" && !canValidate(resolvedRole)) {
          throw new ApiError(403, "Hanya manajer yang berwenang memvalidasi periode.");
        }
        if (permission === "delete" && !canDeleteEvidence(resolvedRole)) {
          throw new ApiError(403, "Hanya manajer yang berwenang menghapus evidence.");
        }
        return {
          db: null,
          user: {
            id: profile.auth_user_id,
            email: profile.email ?? undefined,
            user_metadata: { full_name: profile.full_name ?? undefined },
            app_metadata: { role: resolvedRole },
          },
          role: resolvedRole,
        };
      }
    }
  }

  let db: SupabaseClient;
  try { db = createSessionClient(cookieStore); }
  catch { throw new ApiError(503, "Konfigurasi publik Supabase belum lengkap."); }

  const { data, error } = await db.auth.getUser();
  if (error || !data.user) throw new ApiError(401, "Sesi tidak valid. Silakan masuk kembali.");

  const rawRole =
    data.user.app_metadata?.role ||
    data.user.user_metadata?.role ||
    data.user.user_metadata?.nama_posisi;

  const role = typeof rawRole === "string" ? rawRole : (process.env.NODE_ENV === "development" ? "Manager of Accounting" : "");

  if (!role || !isFatRole(role)) {
    throw new ApiError(403, "Akun tidak memiliki peran FAT yang berwenang.");
  }
  if (permission === "validate" && !canValidate(role)) throw new ApiError(403, "Hanya manajer yang berwenang memvalidasi periode.");
  if (permission === "delete" && !canDeleteEvidence(role)) throw new ApiError(403, "Hanya manajer yang berwenang menghapus evidence.");

  return { db, user: data.user, role };
}

function actorNameOf(session: Session, fallback = "Pengguna"): string {
  const fullName = session.user.user_metadata?.full_name;
  if (typeof fullName === "string" && fullName.trim()) return fullName.trim();
  return session.user.email || fallback;
}

function normalizeCompanyName(name: string): string {
  return name.trim().replace(/\./g, " ").replace(/\s+/g, " ").toLowerCase();
}

async function validateCompaniesAgainstA1(rows: Array<{ company_name?: unknown }>): Promise<void> {
  const a1Rows = await prisma.$queryRaw<{ company_name: string }[]>`
    SELECT company_name
    FROM public.a1_customers
    WHERE deleted_at IS NULL
      AND nullif(btrim(company_code), '') IS NOT NULL
      AND nullif(btrim(company_name), '') IS NOT NULL
  `;
  const allowed = new Set(a1Rows.map((r) => normalizeCompanyName(r.company_name)));
  const missingMap = new Map<string, string>();
  for (const row of rows) {
    const raw = typeof row.company_name === "string" ? row.company_name.trim() : "";
    if (!raw) continue;
    const norm = normalizeCompanyName(raw);
    if (!allowed.has(norm) && !missingMap.has(norm)) {
      missingMap.set(norm, raw);
    }
  }
  if (missingMap.size > 0) {
    const list = [...missingMap.values()];
    const preview = list.slice(0, 5).join(", ");
    const suffix = list.length > 5 ? ` (+${list.length - 5} lainnya)` : "";
    throw new ApiError(
      422,
      `Perusahaan berikut belum terdaftar di master customer (A1): ${preview}${suffix}. Hubungi tim terkait untuk mendaftarkannya terlebih dahulu.`
    );
  }
}

function textParam(value: unknown, name: string, max = 255, allowMultiline = false) {
  const forbidden = allowMultiline
    ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/
    : /[\u0000-\u001f]/;
  if (typeof value !== "string" || !value.trim() || value.trim().length > max || forbidden.test(value)) {
    throw new ApiError(400, `${name} tidak valid.`);
  }
  return value.trim();
}

function periodValue(value: unknown): string {
  const period = textParam(value, "Periode", 50);
  const iso = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(period);
  if (iso) return `${MONTHS[Number(iso[2]) - 1]} ${iso[1]}`;

  const index = MONTHS.findIndex((month) => new RegExp(`^${month} \\d{4}$`, "i").test(period));
  if (index >= 0) return `${MONTHS[index]} ${period.slice(-4)}`;

  const enIndex = EN_MONTHS.findIndex((month) => new RegExp(`^${month} \\d{4}$`, "i").test(period));
  if (enIndex >= 0) return `${MONTHS[enIndex]} ${period.slice(-4)}`;

  return period;
}

function isAll(val?: string | null): boolean {
  if (!val) return true;
  const s = val.trim().toLowerCase();
  return s === "all" || s === "" || s.startsWith("semua");
}

function cleanCompanyParam(raw: string): string {
  const val = raw.trim();
  if (isAll(val)) return "ALL";
  if (val.includes(" · ")) {
    return val.split(" · ")[1].trim();
  }
  return val;
}

function cleanDestParam(raw: string): string {
  const val = raw.trim();
  if (isAll(val)) return "ALL";
  return val;
}

function filters(request: Request, requirePeriod = true) {
  const params = new URL(request.url).searchParams;
  const raw = params.get("period");
  const rawCompany = params.get("company") || "ALL";
  const rawDest = params.get("dest") || "ALL";

  return {
    period: raw ? periodValue(raw) : requirePeriod ? periodValue(raw) : undefined,
    company: cleanCompanyParam(rawCompany),
    dest: cleanDestParam(rawDest),
  };
}

async function body(request: Request): Promise<Row> {
  try {
    const result: unknown = await request.json();
    if (!result || typeof result !== "object" || Array.isArray(result)) throw new Error();
    return result as Row;
  } catch { throw new ApiError(400, "Body JSON tidak valid."); }
}

function uuid(value: unknown) {
  const id = textParam(value, "ID", 36);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) throw new ApiError(400, "ID harus UUID yang valid.");
  return id;
}

function isCustomerCode(company: string) {
  return /^(CUST|CMP|SEED-CUST|UPLOAD)-/i.test(company);
}

function parsePeriodBounds(period: string): { startMonth: Date; endMonth: Date } | null {
  const cleanPeriod = String(period || "").trim();
  let targetYear = 0;
  let targetMonth = -1;
  const ymMatch = /^(\d{4})-(\d{2})$/.exec(cleanPeriod);
  if (ymMatch) {
    targetYear = Number(ymMatch[1]);
    targetMonth = Number(ymMatch[2]) - 1;
  } else {
    const parts = cleanPeriod.split(/\s+/);
    const mName = parts[0] || "";
    const yNum = Number(parts[1] || 0);
    const idIdx = MONTHS.findIndex((m) => m.toLowerCase() === mName.toLowerCase());
    const enIdx = EN_MONTHS.findIndex((m) => m.toLowerCase() === mName.toLowerCase());
    const resolvedIdx = idIdx >= 0 ? idIdx : enIdx;
    if (resolvedIdx >= 0 && yNum > 0) {
      targetYear = yNum;
      targetMonth = resolvedIdx;
    }
  }
  if (targetYear <= 0 || targetMonth < 0) return null;
  return {
    startMonth: new Date(Date.UTC(targetYear, targetMonth, 1)),
    endMonth: new Date(Date.UTC(targetYear, targetMonth + 1, 1)),
  };
}

async function companies(period: string, company = "ALL"): Promise<Row[]> {
  const comp = cleanCompanyParam(company);
  const recs = await records(period, comp, "ALL");
  if (!recs.length) return [];
  const map = new Map<string, Row>();
  for (const r of recs) {
    const code = String(r.customer_code || "CUST-0000");
    if (!map.has(code)) {
      map.set(code, {
        customer_code: code,
        company_name: r.company_name,
        periode: period,
        total_jobs_count: 0,
        sum_invoice_nominal: 0,
        sum_sub_total: 0,
        sum_vat: 0,
        sum_pph23: 0,
        sum_tax_cost: 0,
        sum_others: 0,
        sum_dip_iata: 0,
        sum_others_dip_iata: 0,
        sum_total_cost: 0,
        sum_profit: 0,
        company_share_pct: 0,
      });
    }
    const item = map.get(code)!;
    item.total_jobs_count = Number(item.total_jobs_count) + 1;
    item.sum_invoice_nominal = Number(item.sum_invoice_nominal) + Number(r.invoice_nominal || 0);
    item.sum_sub_total = Number(item.sum_sub_total) + Number(r.sub_total || 0);
    item.sum_vat = Number(item.sum_vat) + Number(r.vat_amount || 0);
    item.sum_pph23 = Number(item.sum_pph23) + Number(r.pph23_amount || 0);
    item.sum_tax_cost = Number(item.sum_vat) + Number(item.sum_pph23);
    item.sum_others = Number(item.sum_others) + Number(r.others_cost || 0);
    item.sum_dip_iata = Number(item.sum_dip_iata) + Number(r.dip_iata_cost || 0);
    item.sum_others_dip_iata = Number(item.sum_others) + Number(item.sum_dip_iata);
    item.sum_total_cost = Number(item.sum_total_cost) + Number(r.total_cost || 0);
    item.sum_profit = Number(item.sum_profit) + Number(r.profit_amount || 0);
  }
  const totalCost = [...map.values()].reduce((acc, c) => acc + Number(c.sum_total_cost), 0);
  for (const item of map.values()) {
    item.company_share_pct = totalCost > 0 ? Number(((Number(item.sum_total_cost) / totalCost) * 100).toFixed(2)) : 0;
  }
  return [...map.values()].sort((a, b) => String(a.customer_code).localeCompare(String(b.customer_code)));
}

async function records(period: string, company = "ALL", dest = "ALL", uploadId?: string): Promise<Row[]> {
  const comp = cleanCompanyParam(company);
  const d = cleanDestParam(dest);
  if (d !== "ALL" && d.toUpperCase() !== "ALL") {
    return [];
  }

  const bounds = parsePeriodBounds(period);
  if (!bounds && !uploadId) return [];

  const [c1Rows, a1Customers] = await Promise.all([
    prisma.c1CompanySalesStagingRow.findMany({
      where: {
        ...(bounds ? { periodMonth: { gte: bounds.startMonth, lt: bounds.endMonth } } : {}),
        ...(uploadId ? { documentId: uploadId } : {}),
        document: { validationStatus: "validated" },
        ...(comp !== "ALL" && !isCustomerCode(comp) ? { customerName: comp } : {}),
      },
      orderBy: [{ customerName: "asc" }, { rowNumber: "asc" }],
    }),
    prisma.a1Customer.findMany({
      where: { deletedAt: null },
      select: { id: true, companyName: true, companyCode: true },
    }),
  ]);

  const codeById = new Map<string, string>();
  const codeByName = new Map<string, string>();
  for (const c of a1Customers) {
    if (c.companyCode) {
      codeById.set(c.id, c.companyCode);
      codeByName.set(c.companyName.trim().toLowerCase(), c.companyCode);
    }
  }

  const mapped = c1Rows.map((item) => {
    const subTotal = Number(item.truckingCost || 0);
    const vatAmount = Number(item.handlingCost || 0);
    const pph23Amount = Number(item.storageCost || 0);
    const othersCost = Number(item.otherOperationalCost || 0);
    const totalCost = Number(item.totalCost ?? subTotal + vatAmount + pph23Amount + othersCost);
    const revenue = Number(item.revenue || 0);
    const code =
      (item.c1CustomerId ? codeById.get(item.c1CustomerId) : undefined) ??
      codeByName.get(item.customerName.trim().toLowerCase()) ??
      `ROW-${item.rowNumber}`;
    return {
      record_id: item.id,
      upload_id: item.documentId,
      periode: period,
      job_number: `ROW-${item.rowNumber}`,
      company_name: item.customerName,
      customer_code: code,
      mawb_no: "-",
      cw: 0,
      dest: "ALL",
      invoice_nominal: revenue,
      sub_total: subTotal,
      vat_amount: vatAmount,
      pph23_amount: pph23Amount,
      others_cost: othersCost,
      dip_iata_cost: 0,
      total_cost: totalCost,
      profit_amount: revenue - totalCost,
    };
  });

  if (comp !== "ALL" && isCustomerCode(comp)) {
    return mapped.filter((r) => String(r.customer_code).toLowerCase() === comp.toLowerCase());
  }
  return mapped;
}

async function validation(period: string): Promise<Row | null> {
  const bounds = parsePeriodBounds(period);
  if (!bounds) return null;
  const rows = await records(period, "ALL", "ALL");
  if (!rows.length) {
    return {
      periode: period,
      is_validated: false,
      validation_status: "Terbuka",
    };
  }
  return {
    periode: period,
    is_validated: true,
    validation_status: "Tervalidasi",
  };
}

async function history(period?: string): Promise<Row[]> {
  const bounds = period ? parsePeriodBounds(period) : null;
  const [docs, docPeriods] = await Promise.all([
    prisma.c1DocumentUpload.findMany({
      where: {
        documentType: "COMPANY_SALES_REPORT",
        validationStatus: "validated",
      },
      orderBy: [{ uploadedAt: "desc" }],
    }),
    prisma.c1CompanySalesStagingRow.groupBy({
      by: ["documentId", "periodMonth"],
      where: bounds ? { periodMonth: { gte: bounds.startMonth, lt: bounds.endMonth } } : undefined,
    }),
  ]);

  const periodByDoc = new Map<string, Date>();
  for (const row of docPeriods) {
    if (!periodByDoc.has(row.documentId)) {
      periodByDoc.set(row.documentId, row.periodMonth);
    }
  }

  const filteredDocs = bounds ? docs.filter((doc) => periodByDoc.has(doc.id)) : docs;

  return serializeRows(
    filteredDocs.map((doc) => {
      const pm = periodByDoc.get(doc.id);
      const periodLabel = pm
        ? `${MONTHS[new Date(pm).getUTCMonth()] || MONTHS[0]} ${new Date(pm).getUTCFullYear()}`
        : period || "-";
      return {
        upload_id: doc.id,
        file_name: doc.fileName,
        file_size_bytes: doc.fileSizeBytes,
        period_month: periodLabel,
        uploaded_by_name: doc.uploaderUserId || "Andima User",
        total_rows: doc.validRowCount ?? doc.rowCount ?? 0,
        status: "Tervalidasi",
        uploaded_at: doc.uploadedAt,
      };
    })
  );
}

function sum(rows: Row[], field: string) {
  let cents = 0;
  for (const row of rows) {
    const raw = row[field];
    const val = raw == null || raw === "" ? 0 : Number(raw);
    if (!Number.isFinite(val)) continue;
    cents += Math.round(val * 100);
    if (!Number.isSafeInteger(cents)) throw new ApiError(422, "Nilai agregat melebihi presisi aman aplikasi.");
  }
  return cents / 100;
}

function kpis(rows: Row[]) {
  return {
    total_customers: rows.length, active_customers: rows.length,
    total_sub_total: sum(rows, "sum_sub_total"), total_tax: sum(rows, "sum_tax_cost"),
    total_cost: sum(rows, "sum_total_cost"), total_profit: sum(rows, "sum_profit"),
    total_others: sum(rows, "sum_others_dip_iata"),
  };
}

export const me = api(async (request) => {
  const session = await authorize(request);
  return ok({
    id: session.user.id,
    name: actorNameOf(session, session.user.id),
    role: session.role,
    canValidate: canValidate(session.role),
    canDelete: canDeleteEvidence(session.role),
  });
});

export const periods = api(async (request) => {
  await authorize(request);
  const c1Periods = await prisma.c1CompanySalesStagingRow.findMany({
    distinct: ["periodMonth"],
    where: { document: { validationStatus: "validated" } },
    select: { periodMonth: true },
    orderBy: { periodMonth: "desc" },
  });
  const values = [
    ...new Set(
      c1Periods.map((row) => {
        const d = new Date(row.periodMonth);
        return `${MONTHS[d.getUTCMonth()] || MONTHS[0]} ${d.getUTCFullYear()}`;
      })
    ),
  ];

  const ordinal = (period: string) => {
    const clean = period.trim();
    const parts = clean.split(" ");
    const m = parts[0];
    const y = parts[1] || "";
    let idx = MONTHS.indexOf(m);
    if (idx < 0) idx = EN_MONTHS.indexOf(m);
    return Number(y.slice(-4) || 0) * 12 + (idx >= 0 ? idx : 0);
  };

  return ok(values.sort((a, b) => ordinal(b) - ordinal(a)));
});

export const dashboard = api(async (request) => {
  await authorize(request);
  const { period, company } = filters(request);
  const [rows, state] = await Promise.all([companies(period!, company), validation(period!)]);
  return ok({ companies: rows, kpis: kpis(rows), validation: state });
});

export const customerList = api(async (request) => {
  await authorize(request);
  const { period, company } = filters(request);
  const [summary, details] = await Promise.all([companies(period!, company), records(period!, company)]);
  return ok({ companies: summary, records: details });
});

export const taxTracing = api(async (request) => {
  await authorize(request);
  const { period, company, dest } = filters(request);
  const details = await records(period!, company, dest);
  let rows: Row[] = [];

  if (!rows.length && details.length > 0) {
    const groupMap = new Map<string, Row>();
    for (const r of details) {
      const code = String(r.customer_code || "CUST-0000");
      if (!groupMap.has(code)) {
        groupMap.set(code, {
          customer_code: code,
          company_name: r.company_name,
          periode: period,
          dest: r.dest,
          job_count: 0,
          total_sub_total: 0,
          total_vat_11: 0,
          total_pph_23: 0,
          total_others_only: 0,
          total_dip_iata: 0,
          total_others: 0,
          total_cost: 0,
        });
      }
      const g = groupMap.get(code)!;
      g.job_count = Number(g.job_count) + 1;
      g.total_sub_total = Number(g.total_sub_total) + Number(r.sub_total || 0);
      g.total_vat_11 = Number(g.total_vat_11) + Number(r.vat_amount || 0);
      g.total_pph_23 = Number(g.total_pph_23) + Number(r.pph23_amount || 0);
      g.total_others_only = Number(g.total_others_only) + Number(r.others_cost || 0);
      g.total_dip_iata = Number(g.total_dip_iata) + Number(r.dip_iata_cost || 0);
      g.total_others = Number(g.total_others_only) + Number(g.total_dip_iata);
      g.total_cost = Number(g.total_cost) + Number(r.total_cost || 0);
    }
    rows = [...groupMap.values()];
  }

  for (const r of rows) {
    r.total_sub_total = Number(r.total_sub_total ?? r.sub_total ?? 0);
    r.total_vat_11 = Number(r.total_vat_11 ?? r.vat_amount ?? 0);
    r.total_pph_23 = Number(r.total_pph_23 ?? r.pph23_amount ?? 0);
    r.total_others_only = Number(r.total_others_only ?? r.others_cost ?? 0);
    r.total_dip_iata = Number(r.total_dip_iata ?? r.dip_iata_cost ?? 0);
    r.total_others = Number(r.total_others ?? (Number(r.total_others_only) + Number(r.total_dip_iata)));
    r.total_cost = Number(r.total_cost ?? 0);
    r.job_count = Number(r.job_count ?? 1);
  }

  const groups = new Map<string, Row[]>();
  for (const row of rows) {
    const key = String(row.customer_code);
    groups.set(key, [...(groups.get(key) || []), row]);
  }

  const fields = [
    "job_count",
    "total_sub_total",
    "total_vat_11",
    "total_pph_23",
    "total_others_only",
    "total_dip_iata",
    "total_others",
    "total_cost",
  ];

  const grouped = [...groups.entries()].map(([code, group]) => ({
    customer_code: code,
    company_name: group[0].company_name,
    periode: period,
    ...Object.fromEntries(fields.map((field) => [field, sum(group, field)])),
  }));

  return ok({
    companies: grouped,
    records: details,
    totals: {
      sub_total: sum(rows, "total_sub_total"),
      vat_amount: sum(rows, "total_vat_11"),
      pph23_amount: sum(rows, "total_pph_23"),
      others_cost: sum(rows, "total_others_only"),
      dip_iata_cost: sum(rows, "total_dip_iata"),
      total_cost: sum(rows, "total_cost"),
    },
  });
});

export const evidenceHistory = api(async (request) => {
  await authorize(request);
  return ok(await history(filters(request, false).period));
});

export async function evidenceDetail(request: Request, uploadId: string) {
  return api(async (req) => {
    await authorize(req);
    const id = uuid(uploadId);
    const uploads = await history();
    const evidence = uploads.find((item) => item.upload_id === id);
    if (!evidence) throw new ApiError(404, "Evidence Company Sales Report tidak ditemukan.");
    return ok({ evidence, records: await records(String(evidence.period_month), "ALL", "ALL", id) });
  })(request);
}

export async function deleteEvidence(request: Request, _uploadId: string) {
  return api(async (req) => {
    await authorize(req, "delete");
    throw new ApiError(410, "Pengelolaan dokumen kini menggunakan Upload Documents C1 (/uploaded-documents).");
  })(request);
}

export const upload = api(async (request) => {
  await authorize(request);
  throw new ApiError(410, "Unggah dokumen kini menggunakan Upload Documents C1 (/uploaded-documents).");
});

export const confirmUpload = api(async (request) => {
  await authorize(request);
  throw new ApiError(410, "Konfirmasi dokumen kini menggunakan Upload Documents C1 (/uploaded-documents).");
});

export const validationSummary = api(async (request) => {
  await authorize(request);
  const { period } = filters(request);
  const [state, rows, uploads] = await Promise.all([validation(period!), companies(period!), history(period!)]);
  return ok({ validation: state, companies: rows, totals: kpis(rows), history: uploads });
});

export const validatePeriod = api(async (request) => {
  await authorize(request, "validate");
  throw new ApiError(410, "Validasi dokumen kini mengikuti status validated pada Upload Documents C1.");
});

export const validationAudit = api(async (request) => {
  await authorize(request);
  return ok([]);
});

async function reportData(period: string, company: string) {
  const state = await validation(period);
  const [rows, uploads, details] = await Promise.all([companies(period, company), history(period), records(period, company)]);
  if (!rows.length) throw new ApiError(404, "Data laporan untuk filter ini tidak ditemukan.");
  let evidence = uploads;
  if (company !== "ALL") {
    const ids = new Set(details.map((row) => row.upload_id));
    evidence = uploads.filter((row) => ids.has(row.upload_id));
  }
  return {
    companies: rows,
    records: details,
    evidence,
    validation: state ?? { periode: period, is_validated: false, validation_status: "Terbuka" },
    period,
    company,
  };
}

export const reportPreview = api(async (request) => {
  await authorize(request);
  const { period, company } = filters(request);
  return ok(await reportData(period!, company));
});

export const reportExport = api(async (request) => {
  await authorize(request);
  const { period, company } = filters(request);
  const data = await reportData(period!, company);
  const buffer = await buildCostWorkbook(data);
  const filename = `company-sales-report-${period!.replace(/ /g, "-")}.xlsx`;
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
});

export const reportHistory = api(async (request) => {
  await authorize(request);
  return ok([]);
});

export const reportCsvExport = api(async (request) => {
  await authorize(request);
  const { period, company } = filters(request);
  const data = await reportData(period!, company);
  const details = data.records;
  let buffer: Buffer;
  try { buffer = await buildCostCsv(details, period!); }
  catch (error) { throw new ApiError(422, error instanceof Error ? error.message : "Format rincian CSV tidak valid."); }
  const filename = `company-sales-report-${period!.replace(/ /g, "-")}.csv`;
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
});

export const retired = api(async (request) => {
  await authorize(request);
  throw new ApiError(410, "Fitur exception/closing/export lama telah dipensiunkan. Gunakan API revisi cost-tax, cost-validation, atau cost-report.");
});