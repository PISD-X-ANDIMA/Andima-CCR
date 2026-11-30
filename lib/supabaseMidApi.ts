import "server-only";
import { prisma } from "@/lib/prisma";
import { getSupabaseClient } from "./supabaseApi";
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
        { pic: { contains: q, mode: "insensitive" } },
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
      pic: item.pic,
      judul_issue: item.judulIssue,
      deskripsi_issue: item.deskripsiIssue,
      date: item.date.toISOString(),
      priority: item.priority,
      status: item.status,
      due_date: item.dueDate ? item.dueDate.toISOString().slice(0, 10) : null,
      customer_name: item.customerName,
      c1_customer_id: item.c1CustomerId,
      outstanding_amount: item.outstandingAmount ? Number(item.outstandingAmount) : 0,
      days_overdue: item.daysOverdue ?? 0,
      follow_up_action: item.followUpAction,
      promise_date: item.promiseDate ? item.promiseDate.toISOString().slice(0, 10) : null,
      last_notes: item.lastNotes,
      assignment_id: item.logId,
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
      builder = builder.or(`invoice_id.ilike.%${q}%,judul_issue.ilike.%${q}%,customer_name.ilike.%${q}%,pic.ilike.%${q}%`);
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
