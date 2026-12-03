import "server-only";
import { prisma } from "@/lib/prisma";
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
  } catch (err) {
    console.error("Error fetching MID escalations:", err);
    return {
      data: [] as MidEscalationRecord[],
      total: 0,
      error: err instanceof Error ? err.message : "Database error",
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
  const { invoices } = await fetchOverdueAlertsFromSupabase({
    onlyOverdue30: query.onlyOverdue30 ?? false,
  });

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
    const logRows = await prisma.c1FollowUpLog.findMany({
      where: { invoiceId: { in: invoiceKeys } },
      orderBy: { assignedAt: "desc" },
      select: {
        logId: true,
        invoiceId: true,
        assignedTo: true,
        assignedBy: true,
        assignedAt: true,
        followUpStatus: true,
        notes: true,
        followUpAction: true,
        promiseDate: true,
        attachmentUrl: true,
        paymentAmount: true,
      },
    });

    const assignedByIds = [...new Set(logRows.map((r) => r.assignedBy).filter(Boolean))];
    const assignedToIds = [...new Set(logRows.map((r) => r.assignedTo).filter(Boolean))];
    const profileMap = new Map<string, { full_name: string; resolved_role: string }>();

    if (assignedByIds.length > 0 || assignedToIds.length > 0) {
      const orConditions: Array<Record<string, unknown>> = [];
      if (assignedByIds.length > 0) {
        orConditions.push({ authUserId: { in: assignedByIds } });
        orConditions.push({ id: { in: assignedByIds } });
      }
      if (assignedToIds.length > 0) {
        orConditions.push({ employeeId: { in: assignedToIds } });
      }

      const profiles = await prisma.b2Register.findMany({
        where: { OR: orConditions },
        select: {
          authUserId: true,
          id: true,
          employeeId: true,
          fullName: true,
          resolvedRole: true,
        },
      });

      for (const p of profiles) {
        const entry = {
          full_name: p.fullName || "Unknown",
          resolved_role: p.resolvedRole || "STAFF",
        };
        if (p.authUserId) profileMap.set(p.authUserId, entry);
        if (p.id) profileMap.set(p.id, entry);
        if (p.employeeId) profileMap.set(p.employeeId, entry);
      }
    }

    for (const row of logRows) {
      const byProfile = profileMap.get(row.assignedBy);
      const toProfile = profileMap.get(row.assignedTo);
      const item: MidOverdueLogItem = {
        log_id: row.logId,
        invoice_id: row.invoiceId,
        assigned_to: row.assignedTo,
        assigned_to_name: toProfile?.full_name || row.assignedTo,
        assigned_by: row.assignedBy,
        assigned_by_name: byProfile?.full_name || row.assignedBy,
        assigned_by_role: byProfile?.resolved_role || "STAFF",
        assigned_at: row.assignedAt.toISOString(),
        follow_up_status: row.followUpStatus,
        follow_up_action: row.followUpAction,
        promise_date: row.promiseDate ? row.promiseDate.toISOString().slice(0, 10) : null,
        notes: row.notes,
        payment_amount: row.paymentAmount !== null ? Number(row.paymentAmount) : null,
        attachment_url: row.attachmentUrl,
      };
      const key = row.invoiceId.trim().toLowerCase();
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
