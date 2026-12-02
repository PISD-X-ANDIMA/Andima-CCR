import "server-only";
import { prisma } from "@/lib/prisma";
import { getSupabaseClient } from "./supabaseApi";
import { createAdminClient } from "@/lib/server/admin";
import { calculateOverdueKpi, fetchOverdueAlertsFromSupabase } from "@/lib/supabaseOverdueApi";
import { MidEscalationRecord } from "@/types/overdue";

export interface MidEscalationsQuery {
  status?: string;
  priority?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export async function fetchMidEscalationsFromSupabase(query: MidEscalationsQuery = {}) {
  const page = Math.max(1, query.page ?? 1);
  const limit = Math.min(100, Math.max(1, query.limit ?? 20));
  const skip = (page - 1) * limit;

  try {
    const where: Record<string, unknown> = {};
    if (query.status && query.status !== "all") {
      where.status = { equals: query.status, mode: "insensitive" };
    }
    if (query.priority && query.priority !== "all") {
      where.priority = { equals: query.priority, mode: "insensitive" };
    }
    if (query.search && query.search.trim()) {
      const q = query.search.trim();
      where.OR = [
        { invoiceId: { contains: q, mode: "insensitive" } },
        { judulIssue: { contains: q, mode: "insensitive" } },
        { customerName: { contains: q, mode: "insensitive" } },
        { staffName: { contains: q, mode: "insensitive" } },
      ];
    }

    const [items, total] = await Promise.all([
      prisma.c1MidEscalation.findMany({
        where,
        orderBy: { date: "desc" },
        skip,
        take: limit,
      }),
      prisma.c1MidEscalation.count({ where }),
    ]);

    const formatted: MidEscalationRecord[] = items.map((item) => ({
      id: item.id,
      invoice_id: item.invoiceId,
      staff_name: item.staffName,
      judul_issue: item.judulIssue,
      deskripsi_issue: item.deskripsiIssue,
      date: item.date.toISOString(),
      priority: item.priority,
      status: item.status,
      customer_name: item.customerName,
      a1_customer_id: item.a1CustomerId,
      outstanding_amount: item.outstandingAmount ? Number(item.outstandingAmount) : 0,
      days_overdue: item.daysOverdue ?? 0,
      follow_up_action: item.followUpAction,
      promise_date: item.promiseDate ? item.promiseDate.toISOString().slice(0, 10) : null,
      last_notes: item.lastNotes,
      log_id: item.logId,
      created_at: item.createdAt.toISOString(),
      updated_at: item.updatedAt.toISOString(),
    }));

    return {
      data: formatted,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  } catch {
    // fallback to supabase client
    const supabase = getSupabaseClient();
    const offset = (page - 1) * limit;

    let builder = supabase
      .from("c1_mid_escalations")
      .select("*", { count: "exact" });

    if (query.status && query.status !== "all") {
      builder = builder.eq("status", query.status);
    }
    if (query.priority && query.priority !== "all") {
      builder = builder.eq("priority", query.priority);
    }
    if (query.search && query.search.trim()) {
      const q = query.search.trim();
      builder = builder.or(`invoice_id.ilike.%${q}%,judul_issue.ilike.%${q}%,customer_name.ilike.%${q}%,staff_name.ilike.%${q}%`);
    }

    const { data, count, error } = await builder
      .order("date", { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) {
      console.error("Error fetching MID escalations:", error);
      return { data: [] as MidEscalationRecord[], total: 0, error: error.message };
    }

    return {
      data: (data ?? []) as MidEscalationRecord[],
      total: count ?? 0,
      page,
      limit,
      totalPages: Math.ceil((count ?? 0) / limit) || 1,
    };
  }
}

export interface MidOverdueQuery {
  invoiceId?: string;
  search?: string;
  status?: string;
  agingBucket?: string;
  onlyOverdue30?: boolean;
  page?: number;
  limit?: number;
}

export interface MidOverdueLogItem {
  log_id: string;
  invoice_id: string;
  assigned_to: string;
  assigned_to_name: string;
  assigned_by: string;
  assigned_by_name: string;
  assigned_by_role: string;
  assigned_at: string;
  follow_up_status: string;
  follow_up_action: string | null;
  promise_date: string | null;
  notes: string | null;
  payment_amount: number | null;
  attachment_url: string | null;
}

function matchesFilter(value: string | undefined, expected: string) {
  return !value || value === "all" || value.toLowerCase() === expected.toLowerCase();
}

export async function fetchMidOverdueInvoicesWithLogs(query: MidOverdueQuery = {}) {
  const page = Math.max(1, query.page ?? 1);
  const limit = Math.min(100, Math.max(1, query.limit ?? 20));
  const admin = createAdminClient();
  const { invoices } = await fetchOverdueAlertsFromSupabase(
    { onlyOverdue30: query.onlyOverdue30 ?? false },
    admin
  );

  const search = query.search?.trim().toLowerCase() ?? "";
  const status = query.status?.trim().toLowerCase() ?? "";
  const agingBucket = query.agingBucket?.trim() ?? "";
  const targetInvoiceId = query.invoiceId?.trim().toLowerCase() ?? "";

  const filtered = invoices.filter((invoice) => {
    const invoiceMatches =
      !targetInvoiceId ||
      invoice.id.trim().toLowerCase() === targetInvoiceId ||
      invoice.invoice_number.trim().toLowerCase() === targetInvoiceId;
    const searchMatches =
      !search ||
      [invoice.invoice_number, invoice.customer_name, invoice.npwp].some((value) =>
        value.toLowerCase().includes(search)
      );
    const statusMatches =
      matchesFilter(status, "semua status") ||
      status === "all" ||
      invoice.risk_status.toLowerCase() === status;
    const agingMatches =
      !agingBucket ||
      agingBucket === "Semua Bucket" ||
      agingBucket === "All Buckets" ||
      agingBucket === "all" ||
      ((agingBucket === "1 - 30 Hari" || agingBucket === "1 - 30 Days") &&
        invoice.days_overdue >= 1 &&
        invoice.days_overdue <= 30) ||
      ((agingBucket === "31 - 60 Hari" || agingBucket === "31 - 60 Days") &&
        invoice.days_overdue >= 31 &&
        invoice.days_overdue <= 60) ||
      ((agingBucket === "> 60 Hari" || agingBucket === "> 60 Days") && invoice.days_overdue > 60);
    return invoiceMatches && searchMatches && statusMatches && agingMatches;
  });

  const total = filtered.length;
  const totalPages = Math.ceil(total / limit) || 1;
  const start = (page - 1) * limit;
  const paginated = filtered.slice(start, start + limit);

  const invoiceKeys = [
    ...new Set(
      paginated.flatMap((inv) => [inv.id, inv.invoice_number]).filter((v): v is string => Boolean(v))
    ),
  ];

  const logsByInvoice = new Map<string, MidOverdueLogItem[]>();
  if (invoiceKeys.length > 0) {
    const { data: logRows } = await admin
      .from("c1_follow_up_logs")
      .select(
        "log_id, invoice_id, assigned_to, assigned_by, assigned_at, follow_up_status, notes, follow_up_action, promise_date, attachment_url, payment_amount"
      )
      .in("invoice_id", invoiceKeys)
      .order("assigned_at", { ascending: false });

    const rows = (logRows ?? []) as Array<{
      log_id: string;
      invoice_id: string;
      assigned_to: string;
      assigned_by: string;
      assigned_at: string;
      follow_up_status: string;
      notes: string | null;
      follow_up_action: string | null;
      promise_date: string | null;
      attachment_url: string | null;
      payment_amount: number | null;
    }>;

    const assignedByIds = [...new Set(rows.map((r) => r.assigned_by).filter(Boolean))];
    const assignedToIds = [...new Set(rows.map((r) => r.assigned_to).filter(Boolean))];
    const orClauses: string[] = [];
    if (assignedByIds.length) {
      orClauses.push(`auth_user_id.in.(${assignedByIds.join(",")})`);
      orClauses.push(`id.in.(${assignedByIds.join(",")})`);
    }
    if (assignedToIds.length) {
      orClauses.push(`employee_id.in.(${assignedToIds.join(",")})`);
    }

    const profileMap = new Map<string, { full_name: string; resolved_role: string }>();
    if (orClauses.length) {
      const { data: profiles } = await admin
        .from("b2_register")
        .select("auth_user_id, id, employee_id, full_name, resolved_role")
        .or(orClauses.join(","));

      for (const p of (profiles ?? []) as Array<{
        auth_user_id?: string | null;
        id?: string | null;
        employee_id?: string | null;
        full_name?: string | null;
        resolved_role?: string | null;
      }>) {
        const entry = {
          full_name: p.full_name || "Unknown",
          resolved_role: p.resolved_role || "STAFF",
        };
        if (p.auth_user_id) profileMap.set(p.auth_user_id, entry);
        if (p.id) profileMap.set(p.id, entry);
        if (p.employee_id) profileMap.set(p.employee_id, entry);
      }
    }

    for (const row of rows) {
      const byProfile = profileMap.get(row.assigned_by);
      const toProfile = profileMap.get(row.assigned_to);
      const item: MidOverdueLogItem = {
        log_id: row.log_id,
        invoice_id: row.invoice_id,
        assigned_to: row.assigned_to,
        assigned_to_name: toProfile?.full_name || row.assigned_to,
        assigned_by: row.assigned_by,
        assigned_by_name: byProfile?.full_name || row.assigned_by,
        assigned_by_role: byProfile?.resolved_role || "STAFF",
        assigned_at: row.assigned_at,
        follow_up_status: row.follow_up_status,
        follow_up_action: row.follow_up_action,
        promise_date: row.promise_date,
        notes: row.notes,
        payment_amount: row.payment_amount !== null ? Number(row.payment_amount) : null,
        attachment_url: row.attachment_url,
      };
      const key = row.invoice_id.trim().toLowerCase();
      const bucket = logsByInvoice.get(key) ?? [];
      bucket.push(item);
      logsByInvoice.set(key, bucket);
    }
  }

  const enriched = paginated.map((invoice) => {
    const logs =
      logsByInvoice.get(invoice.id.trim().toLowerCase()) ??
      logsByInvoice.get(invoice.invoice_number.trim().toLowerCase()) ??
      [];
    return {
      ...invoice,
      logs,
      latest_log: logs[0] ?? null,
    };
  });

  return {
    data: enriched,
    kpiSummary: calculateOverdueKpi(filtered),
    total,
    page,
    limit,
    totalPages,
  };
}
