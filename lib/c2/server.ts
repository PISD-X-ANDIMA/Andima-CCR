import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { createClient as createSupabaseClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import { createClient as createSessionClient } from "@/utils/supabase/server";
import { prisma } from "@/lib/prisma";
import { verifySessionToken } from "@/lib/server/auth";
import { getCcrProfile } from "@/lib/server/authorization";
import { canDeleteEvidence, canValidate, isFatRole } from "@/lib/c2/roles";
import { parseCompanySalesReport } from "@/lib/c2/parser";
import { buildCostWorkbook, buildCostCsv } from "@/lib/c2/report";

const BUCKET = "c2-company-sales-reports";
const MAX_BYTES = 25 * 1024 * 1024;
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

function storageClient(session: Session): SupabaseClient {
  if (!session.user.id || !isFatRole(session.role)) throw new ApiError(403, "Akses ditolak.");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!key || !url) throw new ApiError(503, "SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi di server. Operasi Storage belum tersedia.");
  return createSupabaseClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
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

function companySqlFilter(company: string): Prisma.Sql {
  if (company === "ALL") return Prisma.empty;
  return isCustomerCode(company)
    ? Prisma.sql`AND customer_code = ${company}`
    : Prisma.sql`AND company_name = ${company}`;
}

async function companies(period: string, company = "ALL"): Promise<Row[]> {
  const comp = cleanCompanyParam(company);
  const compFilter = companySqlFilter(comp);

  const primary = serializeRows(
    await prisma.$queryRaw<Row[]>`
      SELECT * FROM public.vw_c2_company_monthly_summary_v2
      WHERE periode = ${period} ${compFilter}
      ORDER BY customer_code ASC
    `
  );
  if (primary.length > 0) return primary;

  const fallback = serializeRows(
    await prisma.$queryRaw<Row[]>`
      SELECT * FROM public.vw_c2_company_monthly_summary
      WHERE periode = ${period} ${compFilter}
      ORDER BY customer_code ASC
    `
  );
  if (fallback.length > 0) return fallback;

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
  return [...map.values()];
}

async function records(period: string, company = "ALL", dest = "ALL", uploadId?: string): Promise<Row[]> {
  const comp = cleanCompanyParam(company);
  const d = cleanDestParam(dest);

  const where: Prisma.c2_monthly_cost_recordsWhereInput = { periode: period };
  if (comp !== "ALL") {
    if (isCustomerCode(comp)) where.customer_code = comp;
    else where.company_name = comp;
  }
  if (d !== "ALL") where.dest = d;
  if (uploadId) where.upload_id = uploadId;

  const rows = await prisma.c2_monthly_cost_records.findMany({
    where,
    orderBy: { record_id: "asc" },
  });
  return serializeRows(rows);
}

async function validation(period: string): Promise<Row | null> {
  const row = await prisma.c2_period_validations.findUnique({
    where: { periode: period },
  });
  return row ? (serialize(row) as Row) : null;
}

async function unlocked(period: string) {
  if ((await validation(period))?.is_validated === true) {
    throw new ApiError(409, "Periode sudah divalidasi dan tidak dapat dimutasi.");
  }
}

async function history(period?: string): Promise<Row[]> {
  const periodFilter = period ? Prisma.sql`WHERE period_month = ${period}` : Prisma.empty;
  const primary = serializeRows(
    await prisma.$queryRaw<Row[]>`
      SELECT * FROM public.vw_c2_evidence_history_v2
      ${periodFilter}
      ORDER BY uploaded_at DESC, upload_id ASC
    `
  );
  if (primary.length > 0) return primary;

  const fallback = await prisma.c2_upload_history_logs.findMany({
    where: period ? { period_month: period } : undefined,
    orderBy: [{ uploaded_at: "desc" }, { upload_id: "asc" }],
  });
  return serializeRows(fallback);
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

  const viewRows = await prisma.$queryRaw<{ periode: string }[]>`
    SELECT DISTINCT periode FROM public.vw_c2_company_monthly_summary_v2 ORDER BY periode ASC
  `;
  let values = [...new Set(viewRows.map((row) => String(row.periode)).filter(Boolean))];

  if (!values.length) {
    const rawRecords = await prisma.c2_monthly_cost_records.findMany({
      distinct: ["periode"],
      select: { periode: true },
      orderBy: { periode: "asc" },
    });
    values = [...new Set(rawRecords.map((r) => String(r.periode)).filter(Boolean))];
  }

  if (!values.length) {
    const valRows = await prisma.c2_period_validations.findMany({
      distinct: ["periode"],
      select: { periode: true },
      orderBy: { periode: "asc" },
    });
    values = [...new Set(valRows.map((r) => String(r.periode)).filter(Boolean))];
  }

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
  const compFilter = companySqlFilter(company);
  const destFilter = dest !== "ALL" ? Prisma.sql`AND dest = ${dest}` : Prisma.empty;

  let rows = serializeRows(
    await prisma.$queryRaw<Row[]>`
      SELECT * FROM public.vw_c2_company_tax_tracing_v2
      WHERE periode = ${period!} ${compFilter} ${destFilter}
      ORDER BY customer_code ASC
    `
  );

  if (!rows.length && dest === "ALL") {
    rows = serializeRows(
      await prisma.$queryRaw<Row[]>`
        SELECT * FROM public.vw_c2_company_tax_tracing
        WHERE periode = ${period!} ${compFilter}
        ORDER BY customer_code ASC
      `
    );
  }

  const details = await records(period!, company, dest);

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
    const rows = serializeRows(
      await prisma.$queryRaw<Row[]>`
        SELECT * FROM public.vw_c2_evidence_history_v2
        WHERE upload_id = ${id}::uuid
        LIMIT 1
      `
    );
    const evidence = rows[0];
    if (!evidence) throw new ApiError(404, "Evidence Company Sales Report tidak ditemukan.");
    return ok({ evidence, records: await records(String(evidence.period_month), "ALL", "ALL", id) });
  })(request);
}

function storagePath(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw || raw.startsWith("/") || raw.includes("..") || raw.includes(":") || raw.includes("\\")) return null;
  return raw.startsWith(`${BUCKET}/`) ? raw.slice(BUCKET.length + 1) : raw;
}

export async function deleteEvidence(request: Request, uploadId: string) {
  return api(async (req) => {
    const session = await authorize(req, "delete");
    const id = uuid(uploadId);
    const storage = storageClient(session);

    const existingRows = await prisma.$queryRaw<{ period_month: string }[]>`
      SELECT period_month FROM public.vw_c2_evidence_history_v2
      WHERE upload_id = ${id}::uuid
      LIMIT 1
    `;
    const existing = existingRows[0];
    if (!existing) throw new ApiError(404, "Evidence Company Sales Report tidak ditemukan.");
    await unlocked(existing.period_month);

    const rpcRows = await prisma.$queryRaw<{ result: Row }[]>`
      SELECT public.c2_delete_upload(
        ${id}::uuid,
        ${session.user.id}::uuid,
        ${session.role}::text
      ) AS result
    `;
    const resultData = (rpcRows[0]?.result ?? {}) as Row;

    const path = storagePath(resultData.file_path);
    let warning: string | null = null;
    if (path) {
      const removed = await storage.storage.from(BUCKET).remove([path]);
      if (removed.error) warning = "Data dan audit penghapusan telah tersimpan; berkas Storage gagal dibersihkan. Administrator perlu menghapus objek yang tercatat di audit.";
    } else {
      warning = "Data dan audit penghapusan telah tersimpan; lokasi berkas lama tidak berada dalam bucket revisi dan perlu diperiksa administrator.";
    }
    return ok({ ...resultData, warning });
  })(request);
}

export const upload = api(async (request) => {
  const session = await authorize(request);
  const storage = storageClient(session);
  const declaredLength = Number(request.headers.get("content-length"));
  if (declaredLength > MAX_BYTES + 1024 * 1024) throw new ApiError(413, "Ukuran berkas maksimum 25 MB.");
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new ApiError(400, "Berkas wajib dilampirkan.");
  if (!file.size || file.size > MAX_BYTES) throw new ApiError(413, "Berkas harus berukuran 1 byte sampai 25 MB.");
  const ext = file.name.split(".").pop()?.toLowerCase();
  const accepted = ext === "csv" ? ["text/csv", "application/vnd.ms-excel", "text/plain"] : ext === "xlsx" ? ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"] : [];
  if (!accepted.length || (file.type && !accepted.includes(file.type))) throw new ApiError(415, "Hanya CSV atau XLSX dengan tipe berkas yang sesuai dapat diunggah.");
  const rawPeriod = form.get("period");
  const requestedPeriod = rawPeriod ? periodValue(rawPeriod) : undefined;
  const bytes = Buffer.from(await file.arrayBuffer());
  let parsed: Awaited<ReturnType<typeof parseCompanySalesReport>>;
  try { parsed = await parseCompanySalesReport(bytes, file.name, requestedPeriod); }
  catch (error) { throw new ApiError(422, error instanceof Error ? error.message : "Isi Company Sales Report tidak valid."); }

  await unlocked(parsed.period);
  await validateCompaniesAgainstA1(parsed.rows);

  const hash = createHash("sha256").update(bytes).digest("hex");
  const duplicate = await prisma.c2_upload_history_logs.findFirst({
    where: { period_month: parsed.period, file_sha256: hash },
    select: { upload_id: true },
  });
  if (duplicate) throw new ApiError(409, "Berkas yang sama sudah disimpan untuk periode ini.");

  const draftId = randomUUID();
  const filename = file.name.replace(/[^\p{L}\p{N}._ -]/gu, "_").replace(/^\.+/, "").slice(-200) || `company_sales_report.${ext}`;
  const path = `${session.user.id}/${draftId}/${filename}`;
  const stored = await storage.storage.from(BUCKET).upload(path, bytes, { contentType: ext === "csv" ? "text/csv" : accepted[0], upsert: false });
  if (stored.error) throw new ApiError(503, `Berkas gagal disimpan ke Storage: ${stored.error.message}`);

  try {
    await prisma.c2_upload_drafts.create({
      data: {
        draft_id: draftId,
        owner_id: session.user.id,
        file_name: filename,
        file_size_bytes: BigInt(file.size),
        file_path: path,
        file_sha256: hash,
        period_month: parsed.period,
        row_count: parsed.rows.length,
        status: "PENDING",
      },
    });
  } catch (err) {
    const cleanup = await storage.storage.from(BUCKET).remove([path]);
    if (cleanup.error) console.error("C2 orphan draft cleanup failed:", draftId);
    throw err;
  }

  return ok({ draftId, upload_id: draftId, period: parsed.period, records: parsed.rows, headers: parsed.headers, totals: parsed.totals, warnings: parsed.warnings }, 201);
});

export const confirmUpload = api(async (request) => {
  const session = await authorize(request);
  const payload = await body(request);
  if (payload.records || payload.rows || payload.transactions) throw new ApiError(400, "Konfirmasi hanya menerima ID draft; rincian dibaca ulang dari berkas server.");
  const id = uuid(payload.draftId ?? payload.upload_id);
  const storage = storageClient(session);

  const draft = await prisma.c2_upload_drafts.findFirst({
    where: { draft_id: id, owner_id: session.user.id },
  });
  if (!draft) throw new ApiError(404, "Draft milik akun ini tidak ditemukan.");
  if (draft.status === "COMMITTED") return ok({ upload_id: draft.committed_upload_id, inserted_rows: draft.row_count, already_committed: true });

  await unlocked(draft.period_month);
  const path = storagePath(draft.file_path);
  if (!path || !path.startsWith(`${session.user.id}/${id}/`)) throw new ApiError(409, "Lokasi berkas draft tidak sesuai pemilik.");
  const downloaded = await storage.storage.from(BUCKET).download(path);
  if (downloaded.error || !downloaded.data) throw new ApiError(503, "Berkas draft tidak dapat dibaca dari Storage.");
  if (downloaded.data.size !== Number(draft.file_size_bytes) || downloaded.data.size > MAX_BYTES) throw new ApiError(409, "Ukuran berkas draft berubah.");
  const bytes = Buffer.from(await downloaded.data.arrayBuffer());
  if (createHash("sha256").update(bytes).digest("hex") !== draft.file_sha256) throw new ApiError(409, "Hash berkas draft tidak sesuai pratinjau.");

  let parsed: Awaited<ReturnType<typeof parseCompanySalesReport>>;
  try { parsed = await parseCompanySalesReport(bytes, draft.file_name, draft.period_month); }
  catch (error) { throw new ApiError(422, error instanceof Error ? error.message : "Berkas draft tidak valid."); }
  if (parsed.rows.length !== draft.row_count || parsed.period !== draft.period_month) throw new ApiError(409, "Isi draft tidak sesuai pratinjau.");

  const actorName = actorNameOf(session, "Pengguna");
  const rpcRows = await prisma.$queryRaw<{ result: Row }[]>`
    SELECT public.c2_commit_upload(
      ${id}::uuid,
      ${JSON.stringify(parsed.rows)}::jsonb,
      ${actorName}::text,
      ${session.role}::text
    ) AS result
  `;
  return ok(rpcRows[0]?.result ?? null);
});

export const validationSummary = api(async (request) => {
  await authorize(request);
  const { period } = filters(request);
  const [state, rows, uploads] = await Promise.all([validation(period!), companies(period!), history(period!)]);
  return ok({ validation: state, companies: rows, totals: kpis(rows), history: uploads });
});

export const validatePeriod = api(async (request) => {
  const session = await authorize(request, "validate");
  const payload = await body(request);
  const period = periodValue(payload.period);
  const notes = textParam(payload.notes, "Catatan validasi", 1000, true);
  await unlocked(period);

  const actorName = actorNameOf(session, "Manager");
  const rpcRows = await prisma.$queryRaw<{ result: Row }[]>`
    SELECT public.c2_validate_period(
      ${period}::text,
      ${notes}::text,
      ${session.user.id}::uuid,
      ${actorName}::text,
      ${session.role}::text
    ) AS result
  `;
  return ok(rpcRows[0]?.result ?? null);
});

export const validationAudit = api(async (request) => {
  await authorize(request);
  const { period } = filters(request);
  const rows = await prisma.c2_validation_audit_logs.findMany({
    where: { periode: period! },
    orderBy: [{ action_timestamp: "desc" }, { log_id: "asc" }],
  });
  return ok(serializeRows(rows));
});

async function reportData(period: string, company: string) {
  const state = await validation(period);
  if (state?.is_validated !== true) throw new ApiError(409, "Laporan hanya tersedia untuk periode yang telah divalidasi.");
  const [rows, uploads, details] = await Promise.all([companies(period, company), history(period), records(period, company)]);
  if (!rows.length) throw new ApiError(404, "Data laporan untuk filter ini tidak ditemukan.");
  let evidence = uploads;
  if (company !== "ALL") {
    const ids = new Set(details.map((row) => row.upload_id));
    evidence = uploads.filter((row) => ids.has(row.upload_id));
  }
  return { companies: rows, records: details, evidence, validation: state, period, company };
}

export const reportPreview = api(async (request) => {
  await authorize(request);
  const { period, company } = filters(request);
  return ok(await reportData(period!, company));
});

export const reportExport = api(async (request) => {
  const session = await authorize(request);
  const { period, company } = filters(request);
  const data = await reportData(period!, company);
  const buffer = await buildCostWorkbook(data);
  await prisma.c2_report_history.create({
    data: {
      report_type: "Monthly Cost 3-Sheet Financial Report",
      periode: period!,
      company_filter: company,
      data_summary: `${data.companies.length} perusahaan`,
      generated_by: actorNameOf(session, session.user.id),
      generated_by_user_id: session.user.id,
      status: "Siap",
    },
  });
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
  const { period } = filters(request, false);
  const rows = await prisma.c2_report_history.findMany({
    where: period ? { periode: period } : undefined,
    orderBy: [{ created_at: "desc" }, { report_id: "asc" }],
  });
  return ok(serializeRows(rows));
});

export const reportCsvExport = api(async (request) => {
  const session = await authorize(request);
  const { period, company } = filters(request);
  const data = await reportData(period!, company);
  const details = data.records;
  let buffer: Buffer;
  try { buffer = await buildCostCsv(details, period!); }
  catch (error) { throw new ApiError(422, error instanceof Error ? error.message : "Format rincian CSV tidak valid."); }
  await prisma.c2_report_history.create({
    data: {
      report_type: "Company Sales Report CSV (14 Columns)",
      periode: period!,
      company_filter: company,
      data_summary: `${details.length} rincian`,
      generated_by: actorNameOf(session, session.user.id),
      generated_by_user_id: session.user.id,
      status: "Siap",
    },
  });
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