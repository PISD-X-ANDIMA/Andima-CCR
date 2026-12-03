import "server-only";

import { prisma } from "@/lib/prisma";
import type { OverdueInvoiceItem, OverdueKpiSummary, RiskStatus } from "@/types/overdue";
import {
  syncFollowUpToMidEscalation,
  handleFollowUpLogDeletedFromMid,
  syncPendingOverdueToMidEscalations,
} from "./midEscalationSync";

function normalizeFollowUpStatusValue(status?: string | null): "pending" | "in_progress" | "promise_to_pay" | "completed" {
  const s = String(status ?? "").trim().toLowerCase();
  if (s === "completed" || s === "done" || s === "settled") return "completed";
  if (s === "promise_to_pay") return "promise_to_pay";
  if (s === "pending") return "pending";
  return "in_progress";
}

export function describeSupabaseError(error: unknown) {
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object") {
    const value = error as { message?: unknown; code?: unknown; details?: unknown; hint?: unknown };
    const message = typeof value.message === "string" ? value.message : "Database operation failed.";
    const code = value.code ? ` [${String(value.code)}]` : "";
    const details = value.details ? ` ${String(value.details)}` : "";
    const hint = value.hint ? ` Hint: ${String(value.hint)}` : "";
    return `${message}${code}${details}${hint}`;
  }
  return String(error ?? "Database operation failed.");
}

export type OverdueQueryOptions = {
  startDate?: string;
  endDateExclusive?: string;
  onlyOverdue30?: boolean;
};

type StagingOutstanding = {
  created_at: string;
  invoice_number: string;
  customer_id: string | null;
  c1_customer_id: string | null;
  customer_name: string;
  outstanding_amount: number | string;
  due_date: string;
  job_number?: string | null;
  mawb?: string | null;
};

type AlertRow = {
  invoice_id: string;
  customer_id: string | null;
  c1_customer_id: string | null;
  due_date: string;
  evaluation_date: string;
  days_overdue: number;
  overdue_alert: boolean;
  alert_status: string;
};

type AssignmentRow = {
  invoice_id: string;
  assigned_to: string;
  assigned_at: string;
  follow_up_status: string;
};

type CustomerIdentity = {
  customer_id: string;
  customer_name: string | null;
  pic_name: string | null;
  pic_phone: string | null;
  branch: string | null;
  npwp: string | null;
};

function normalizeCompanyName(value?: string | null) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

const MS_PER_DAY = 86_400_000;

function dateOnly(value: Date) {
  return value.toISOString().slice(0, 10);
}

/** Calendar-day difference, independent of the server's local timezone. */
export function calculateDaysOverdue(dueDate: string, currentDate = new Date()) {
  const due = Date.parse(`${dueDate}T00:00:00.000Z`);
  const current = Date.parse(`${dateOnly(currentDate)}T00:00:00.000Z`);
  if (!Number.isFinite(due) || !Number.isFinite(current)) return 0;
  return Math.max(0, Math.floor((current - due) / MS_PER_DAY));
}

export function normalizeRiskStatus(status?: string | null, daysOverdue = 0): RiskStatus {
  const s = String(status ?? "").trim().toUpperCase();
  if (s === "LEGAL ESCALATION" || s === "HIGH RISK" || s === "CRITICAL") return "High Risk";
  if (s === "MEDIUM RISK") return "Medium Risk";
  if (s === "WATCHLIST") return "Watchlist";
  if (s === "NEGOTIATION" || s === "NEGOSIASI") return "Negotiation";
  return overdueRiskStatus(daysOverdue);
}

export function overdueRiskStatus(daysOverdue: number): RiskStatus {
  if (daysOverdue > 60) return "High Risk";
  if (daysOverdue > 30) return "Medium Risk";
  return "Watchlist";
}

export function calculateOverdueKpi(invoices: OverdueInvoiceItem[]): OverdueKpiSummary {
  const total = invoices.reduce((sum, invoice) => sum + invoice.amount_overdue, 0);
  const critical = invoices.filter((invoice) => invoice.days_overdue > 60);
  const unassigned = invoices.filter((invoice) => !invoice.pic_assigned);
  const averageDays = invoices.length ? invoices.reduce((sum, invoice) => sum + invoice.days_overdue, 0) / invoices.length : 0;
  const customerTotals = new Map<string, { name: string; outstanding: number; invoiceCount: number }>();
  let oldestInvoice: OverdueInvoiceItem | null = null;

  for (const invoice of invoices) {
    if (!oldestInvoice || invoice.days_overdue > oldestInvoice.days_overdue) {
      oldestInvoice = invoice;
    }
    const customerId = invoice.customer_id?.trim().toLowerCase();
    const customerName = invoice.customer_name?.trim() || "Pelanggan tidak tersedia";
    const key = customerId ? `id:${customerId}` : `name:${customerName.toLowerCase()}`;
    const current = customerTotals.get(key);
    if (current) {
      current.outstanding += invoice.amount_overdue;
      current.invoiceCount += 1;
    } else {
      customerTotals.set(key, { name: customerName, outstanding: invoice.amount_overdue, invoiceCount: 1 });
    }
  }
  const topContributingCustomer =
    [...customerTotals.values()].sort(
      (left, right) => right.outstanding - left.outstanding || right.invoiceCount - left.invoiceCount || left.name.localeCompare(right.name)
    )[0] ?? null;
  const highRiskOutstanding = invoices
    .filter((invoice) => invoice.risk_status === "High Risk" || invoice.risk_status === "HIGH RISK")
    .reduce((sum, invoice) => sum + invoice.amount_overdue, 0);

  return {
    totalOverdueInvoices: invoices.length,
    totalOverdueAmount: total,
    oldestInvoiceDays: oldestInvoice ? oldestInvoice.days_overdue : 0,
    oldestInvoiceNumber: oldestInvoice ? oldestInvoice.invoice_number : null,
    oldestInvoiceCustomer: oldestInvoice ? oldestInvoice.customer_name : null,
    activeCasesCount: customerTotals.size,
    totalActiveCustomers: customerTotals.size,
    highRiskOutstanding,
    topContributingCustomer,
    totalOverdueValue: total,
    totalOverdueValueGrowth: 0,
    affectedInvoicesCount: invoices.length,
    criticalAgingValue: critical.reduce((sum, invoice) => sum + invoice.amount_overdue, 0),
    criticalAgingPercent: total ? (critical.reduce((sum, invoice) => sum + invoice.amount_overdue, 0) / total) * 100 : 0,
    criticalDebtorsCount: critical.length,
    avgDsoDelay: Math.round(averageDays * 100) / 100,
    slaDiff: Math.max(0, Math.round((averageDays - 30) * 100) / 100),
    targetRecoveryDays: critical.length ? 5 : 0,
    unassignedPicCount: unassigned.length,
    unassignedFloatingValue: unassigned.reduce((sum, invoice) => sum + invoice.amount_overdue, 0),
  };
}

async function readValidatedOutstanding(): Promise<StagingOutstanding[]> {
  const stagingRows = await prisma.c1OutstandingStagingRow.findMany({
    where: {
      document: { validationStatus: "validated" },
      outstandingAmount: { gt: 0 },
    },
    select: {
      invoiceNumber: true,
      customerId: true,
      c1CustomerId: true,
      customerName: true,
      outstandingAmount: true,
      dueDate: true,
      createdAt: true,
      jobNumber: true,
      mawb: true,
    },
    orderBy: { dueDate: "asc" },
  });

  const rows: StagingOutstanding[] = stagingRows.map((r) => ({
    invoice_number: r.invoiceNumber,
    customer_id: r.customerId,
    c1_customer_id: r.c1CustomerId,
    customer_name: r.customerName,
    outstanding_amount: Number(r.outstandingAmount),
    due_date: r.dueDate.toISOString().slice(0, 10),
    created_at: r.createdAt.toISOString(),
    job_number: r.jobNumber,
    mawb: r.mawb,
  }));

  const validByJob = new Map<string, { customer_name: string; customer_id: string | null; c1_customer_id: string | null }>();
  const validByMawb = new Map<string, { customer_name: string; customer_id: string | null; c1_customer_id: string | null }>();
  for (const row of rows) {
    const hasValidCustomer = Boolean(row.customer_name && row.customer_name.trim().toLowerCase() !== "tidak ditemukan");
    if (!hasValidCustomer) continue;
    const jobKey = row.job_number?.trim().toLowerCase();
    const mawbKey = row.mawb?.trim().toLowerCase();
    if (jobKey && jobKey !== "-") validByJob.set(jobKey, { customer_name: row.customer_name, customer_id: row.customer_id, c1_customer_id: row.c1_customer_id });
    if (mawbKey && mawbKey !== "-") validByMawb.set(mawbKey, { customer_name: row.customer_name, customer_id: row.customer_id, c1_customer_id: row.c1_customer_id });
  }

  const latestByInvoice = new Map<string, StagingOutstanding>();
  for (const rawRow of rows) {
    let row = rawRow;
    const hasValidCustomer = Boolean(row.customer_name && row.customer_name.trim().toLowerCase() !== "tidak ditemukan");
    if (!hasValidCustomer) {
      const jobKey = row.job_number?.trim().toLowerCase();
      const mawbKey = row.mawb?.trim().toLowerCase();
      const match = (jobKey && validByJob.get(jobKey)) || (mawbKey && validByMawb.get(mawbKey));
      if (match) {
        row = {
          ...row,
          customer_name: match.customer_name,
          customer_id: row.customer_id ?? match.customer_id,
          c1_customer_id: row.c1_customer_id ?? match.c1_customer_id,
        };
      }
    }

    const key = row.invoice_number.trim().toLowerCase();
    const previous = latestByInvoice.get(key);
    const rowHasValid = Boolean(row.customer_name && row.customer_name.trim().toLowerCase() !== "tidak ditemukan");
    const prevHasValid = Boolean(previous?.customer_name && previous.customer_name.trim().toLowerCase() !== "tidak ditemukan");

    if (!previous) {
      latestByInvoice.set(key, row);
    } else if (rowHasValid && !prevHasValid) {
      latestByInvoice.set(key, row);
    } else if (!rowHasValid && prevHasValid) {
      latestByInvoice.set(key, {
        ...row,
        customer_name: previous.customer_name,
        customer_id: row.customer_id ?? previous.customer_id,
        c1_customer_id: row.c1_customer_id ?? previous.c1_customer_id,
      });
    } else if (row.created_at > previous.created_at) {
      latestByInvoice.set(key, row);
    }
  }
  return [...latestByInvoice.values()];
}

export async function evaluateOverdueAlertsInSupabase(currentDate = new Date(), _client?: unknown) {
  const evaluationDate = dateOnly(currentDate);

  const rawResult = await prisma.$queryRawUnsafe<Array<{ result: unknown }>>(
    "SELECT public.c1_refresh_overdue_alerts($1::date) as result",
    evaluationDate
  );
  const result = rawResult?.[0]?.result as { evaluated?: number; overdue?: number; deleted?: number; evaluationDate?: string } | null;
  await syncPendingOverdueToMidEscalations();
  return {
    evaluated: Number(result?.evaluated ?? 0),
    overdue: Number(result?.overdue ?? 0),
    deleted: Number(result?.deleted ?? 0),
    evaluationDate: result?.evaluationDate ?? evaluationDate,
  };
}

function toInvoice(
  row: AlertRow,
  staging: StagingOutstanding | undefined,
  assignment: AssignmentRow | undefined,
  customers: Map<string, CustomerIdentity>,
  customersByName: Map<string, CustomerIdentity[]>
): OverdueInvoiceItem {
  const days = row.days_overdue;
  const assignedTo = assignment?.assigned_to;
  const customerId = row.c1_customer_id ?? staging?.c1_customer_id ?? row.customer_id ?? staging?.customer_id ?? null;
  const c1CustomerId = row.c1_customer_id ?? staging?.c1_customer_id ?? null;
  const linkedCustomer = c1CustomerId ? customers.get(c1CustomerId) : undefined;
  const companyNameMatches = customersByName.get(normalizeCompanyName(staging?.customer_name)) ?? [];
  const customer = linkedCustomer ?? (companyNameMatches.length === 1 ? companyNameMatches[0] : undefined);
  const customerName =
    customer?.customer_name?.trim() ||
    (staging?.customer_name && staging.customer_name.trim().toLowerCase() !== "tidak ditemukan" ? staging.customer_name.trim() : null) ||
    "Customer unavailable";

  const contactName = customer?.pic_name?.trim() || "Contact not available";
  const contactPhone = customer?.pic_phone?.trim() || "Contact not available";

  return {
    id: row.invoice_id,
    invoice_number: row.invoice_id,
    customer_id: customerId ?? "",
    customer_name: customerName,
    npwp: customer?.npwp || "-",
    branch: "",
    branch_code: "",
    due_date: row.due_date,
    amount_overdue: Number(staging?.outstanding_amount ?? 0),
    payment_note: undefined,
    days_overdue: days,
    risk_status: normalizeRiskStatus(row.alert_status, days),
    pic_assigned: assignedTo,
    pic_initials: assignedTo ? assignedTo.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase() : undefined,
    action_type: days > 90 ? "SP-3" : days >= 60 ? "SP-2" : days >= 30 ? "SP-1" : "ASSIGN",
    contact_person: {
      name: contactName,
      role: customer?.pic_name || customer?.pic_phone ? "Customer PIC" : "Contact not available",
      phone: contactPhone,
    },
    last_log: { date: "-", time: "-", text: "No collection log yet.", logged_by: "-" },
    route: "",
  };
}

export async function fetchOverdueAlertsFromSupabase(options: OverdueQueryOptions = {}, _client?: unknown) {
  const dueDateFilter: { gte?: Date; lt?: Date } = {};
  if (options.startDate) dueDateFilter.gte = new Date(`${options.startDate}T00:00:00.000Z`);
  if (options.endDateExclusive) dueDateFilter.lt = new Date(`${options.endDateExclusive}T00:00:00.000Z`);

  const [alertsRaw, assignmentsRaw, completedLogsRaw, stagingRows] = await Promise.all([
    prisma.c1OverdueAlert.findMany({
      where: {
        daysOverdue: options.onlyOverdue30 !== false ? { gt: 30 } : { gt: 0 },
        ...(Object.keys(dueDateFilter).length ? { dueDate: dueDateFilter } : {}),
      },
      orderBy: { dueDate: "asc" },
    }),
    prisma.c1Assignment
      .findMany({
        select: { invoiceId: true, assignedTo: true, assignedAt: true, followUpStatus: true },
        orderBy: { assignedAt: "desc" },
      })
      .catch(() => []),
    prisma.c1FollowUpLog
      .findMany({
        where: { followUpStatus: { in: ["completed", "COMPLETED"] } },
        select: { invoiceId: true },
      })
      .catch(() => []),
    readValidatedOutstanding(),
  ]);

  const completedInvoiceIds = new Set(completedLogsRaw.map((log) => log.invoiceId.trim().toLowerCase()));
  const stagingByInvoice = new Map(stagingRows.map((row) => [row.invoice_number.trim().toLowerCase(), row]));

  const latestAssignments = new Map<string, AssignmentRow>();
  for (const assignment of assignmentsRaw) {
    if (!latestAssignments.has(assignment.invoiceId)) {
      latestAssignments.set(assignment.invoiceId, {
        invoice_id: assignment.invoiceId,
        assigned_to: assignment.assignedTo,
        assigned_at: assignment.assignedAt.toISOString(),
        follow_up_status: assignment.followUpStatus,
      });
    }
  }

  const alertsList: AlertRow[] = alertsRaw.map((a) => ({
    invoice_id: a.invoiceId,
    customer_id: a.customerId,
    c1_customer_id: a.c1CustomerId,
    due_date: a.dueDate.toISOString().slice(0, 10),
    evaluation_date: a.evaluationDate.toISOString().slice(0, 10),
    days_overdue: a.daysOverdue,
    overdue_alert: a.overdueAlert,
    alert_status: a.alertStatus,
  }));

  const customerIds = [
    ...new Set(
      alertsList.flatMap((alert) => {
        const staging = stagingByInvoice.get(alert.invoice_id.trim().toLowerCase());
        return [alert.c1_customer_id, staging?.c1_customer_id].filter((id): id is string => Boolean(id));
      })
    ),
  ];

  const customers = new Map<string, CustomerIdentity>();
  const storeCustomer = (row: { id: string; companyName: string | null; picName: string | null; picPhone: string | null }) => {
    customers.set(row.id, {
      customer_id: row.id,
      customer_name: row.companyName,
      pic_name: row.picName,
      pic_phone: row.picPhone,
      branch: null,
      npwp: null,
    });
  };

  if (customerIds.length) {
    const rows = await prisma.a1Customer.findMany({
      where: { deletedAt: null, id: { in: customerIds } },
      select: { id: true, companyName: true, picName: true, picPhone: true },
    });
    rows.forEach(storeCustomer);
  }

  const needsNameFallback = alertsList.some((alert) => {
    const staging = stagingByInvoice.get(alert.invoice_id.trim().toLowerCase());
    const customerId = alert.c1_customer_id ?? staging?.c1_customer_id;
    return !customerId || !customers.has(customerId);
  });
  if (needsNameFallback) {
    const allCustomers = await prisma.a1Customer.findMany({
      where: { deletedAt: null },
      select: { id: true, companyName: true, picName: true, picPhone: true },
      orderBy: { id: "asc" },
    });
    allCustomers.forEach(storeCustomer);
  }

  const customersByName = new Map<string, CustomerIdentity[]>();
  for (const customer of customers.values()) {
    const key = normalizeCompanyName(customer.customer_name);
    if (!key) continue;
    const matches = customersByName.get(key) ?? [];
    matches.push(customer);
    customersByName.set(key, matches);
  }

  const invoices = alertsList
    .filter((alert) => !completedInvoiceIds.has(alert.invoice_id.trim().toLowerCase()))
    .map((alert) =>
      toInvoice(
        alert,
        stagingByInvoice.get(alert.invoice_id.trim().toLowerCase()),
        latestAssignments.get(alert.invoice_id),
        customers,
        customersByName
      )
    )
    .sort((a, b) => a.due_date.localeCompare(b.due_date) || a.invoice_number.localeCompare(b.invoice_number));

  return { invoices, kpi: calculateOverdueKpi(invoices), fromDb: true };
}

export async function assignPicInSupabase(invoiceId: string, assignedTo: string, assignedBy: string, notes?: string) {
  const cleanInvoiceId = invoiceId.trim();
  const cleanAssignedTo = assignedTo.trim();
  if (!cleanInvoiceId || !cleanAssignedTo) return { success: false, error: "Invoice and PIC are required." };

  const alert = await prisma.c1OverdueAlert.findUnique({
    where: { invoiceId: cleanInvoiceId },
    select: { invoiceId: true, overdueAlert: true },
  });
  if (!alert) return { success: false, error: "Overdue invoice not found." };
  if (!alert.overdueAlert) return { success: false, error: "Invoice has not exceeded 30-day overdue threshold." };

  const existingAssignment = await prisma.c1Assignment.findFirst({
    where: { invoiceId: cleanInvoiceId },
    orderBy: { assignedAt: "desc" },
  });

  if (
    existingAssignment &&
    existingAssignment.assignedTo === cleanAssignedTo &&
    existingAssignment.followUpStatus === "ASSIGNED" &&
    Date.now() - existingAssignment.assignedAt.getTime() < 60_000
  ) {
    return {
      success: true,
      record: {
        assignment_id: existingAssignment.assignmentId,
        invoice_id: existingAssignment.invoiceId,
        assigned_to: existingAssignment.assignedTo,
        assigned_by: existingAssignment.assignedBy,
        assigned_at: existingAssignment.assignedAt.toISOString(),
        follow_up_status: existingAssignment.followUpStatus,
        notes: existingAssignment.notes,
        follow_up_action: existingAssignment.followUpAction,
        promise_date: existingAssignment.promiseDate ? existingAssignment.promiseDate.toISOString().slice(0, 10) : null,
        attachment_url: existingAssignment.attachmentUrl,
        updated_by: existingAssignment.updatedBy,
        created_at: existingAssignment.createdAt.toISOString(),
        payment_amount: existingAssignment.paymentAmount ? Number(existingAssignment.paymentAmount) : 0,
      },
    };
  }

  const created = await prisma.c1Assignment.create({
    data: {
      invoiceId: cleanInvoiceId,
      assignedTo: cleanAssignedTo,
      assignedBy,
      followUpStatus: "ASSIGNED",
      notes: notes?.trim() || null,
    },
  });

  return {
    success: true,
    record: {
      assignment_id: created.assignmentId,
      invoice_id: created.invoiceId,
      assigned_to: created.assignedTo,
      assigned_by: created.assignedBy,
      assigned_at: created.assignedAt.toISOString(),
      follow_up_status: created.followUpStatus,
      notes: created.notes,
      follow_up_action: created.followUpAction,
      promise_date: created.promiseDate ? created.promiseDate.toISOString().slice(0, 10) : null,
      attachment_url: created.attachmentUrl,
      updated_by: created.updatedBy,
      created_at: created.createdAt.toISOString(),
      payment_amount: created.paymentAmount ? Number(created.paymentAmount) : 0,
    },
  };
}

export async function recordSettlementPaymentInSupabase(params: {
  invoiceId: string;
  assignmentId: string;
  amount: number;
  enteredBy: string;
  paymentDate?: string;
}) {
  const cleanInvoiceId = params.invoiceId.trim();
  const paymentDate = params.paymentDate || dateOnly(new Date());
  const refNo = `SETTLE-${params.assignmentId}`;

  const staging = await prisma.c1OutstandingStagingRow.findFirst({
    where: {
      document: { validationStatus: "validated" },
      invoiceNumber: { equals: cleanInvoiceId, mode: "insensitive" },
    },
    orderBy: { createdAt: "desc" },
    select: {
      invoiceNumber: true,
      customerId: true,
      c1CustomerId: true,
      customerName: true,
      outstandingAmount: true,
    },
  });

  let targetCustomerId = staging?.c1CustomerId || staging?.customerId || null;
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  let resolvedCustId: string | null = null;
  if (targetCustomerId && UUID_RE.test(String(targetCustomerId))) {
    const custRow = await prisma.a1Customer.findUnique({ where: { id: targetCustomerId }, select: { id: true } });
    resolvedCustId = custRow?.id ?? null;
  }

  if (!resolvedCustId && staging?.customerName) {
    const custByName = await prisma.a1Customer.findFirst({
      where: { companyName: { equals: staging.customerName.trim(), mode: "insensitive" } },
      select: { id: true },
    });
    resolvedCustId = custByName?.id ?? null;
  }

  if (!resolvedCustId) {
    const anyCust = await prisma.a1Customer.findFirst({ select: { id: true } });
    resolvedCustId = anyCust?.id ?? null;
  }

  targetCustomerId = resolvedCustId;
  const finalAmount = Math.max(1, params.amount > 0 ? params.amount : Number(staging?.outstandingAmount || 1));

  const existingPayment = await prisma.c1PaymentTransaction.findFirst({
    where: { referenceNote: refNo },
    select: { paymentId: true },
  });

  if (existingPayment) {
    await prisma.c1PaymentTransaction.update({
      where: { paymentId: existingPayment.paymentId },
      data: {
        amount: finalAmount,
        paymentDate: new Date(`${paymentDate}T00:00:00.000Z`),
      },
    });
  } else if (targetCustomerId) {
    await prisma.c1PaymentTransaction.create({
      data: {
        invoiceNumber: cleanInvoiceId,
        customerId: targetCustomerId,
        amount: finalAmount,
        paymentDate: new Date(`${paymentDate}T00:00:00.000Z`),
        referenceNote: refNo,
        recordedBy: params.enteredBy,
      },
    });
  }

  await prisma.c1OverdueAlert.deleteMany({
    where: { invoiceId: { equals: cleanInvoiceId, mode: "insensitive" } },
  });
}

export async function reverseSettlementPaymentInSupabase(assignmentId: string, invoiceId?: string) {
  const refNo = `SETTLE-${assignmentId}`;

  await prisma.c1PaymentTransaction.deleteMany({
    where: { referenceNote: refNo },
  });

  if (invoiceId) {
    const cleanInvoiceId = invoiceId.trim();
    const remainingCompleted = await prisma.c1FollowUpLog.findFirst({
      where: {
        invoiceId: { equals: cleanInvoiceId, mode: "insensitive" },
        followUpStatus: { in: ["completed", "COMPLETED"] },
        logId: { not: assignmentId },
      },
      select: { logId: true },
    });

    if (!remainingCompleted) {
      try {
        await evaluateOverdueAlertsInSupabase();
      } catch (err) {
        console.error("Failed to re-evaluate overdue alerts after reversal", err);
      }
    }
  }
}

export async function deleteFollowUpProgressInSupabase(params: {
  assignmentId: string;
  invoiceId: string;
  updatedBy: string;
}) {
  const cleanAssignmentId = params.assignmentId.trim();
  const cleanInvoiceId = params.invoiceId.trim();
  if (!cleanAssignmentId || !cleanInvoiceId) {
    return { success: false, error: "Assignment ID and Invoice ID are required." };
  }

  const existing = await prisma.c1FollowUpLog.findFirst({
    where: {
      logId: cleanAssignmentId,
      invoiceId: { equals: cleanInvoiceId, mode: "insensitive" },
    },
    select: { logId: true, invoiceId: true, followUpStatus: true, paymentAmount: true },
  });

  if (!existing) {
    return { success: false, error: "Follow-up log not found." };
  }

  if (String(existing.followUpStatus ?? "").trim().toLowerCase() === "completed") {
    await reverseSettlementPaymentInSupabase(cleanAssignmentId, cleanInvoiceId);
  }

  await prisma.c1FollowUpLog.delete({
    where: { logId: cleanAssignmentId },
  });

  await handleFollowUpLogDeletedFromMid(cleanInvoiceId);
  return { success: true };
}

function serializeFollowUpLog(row: {
  logId: string;
  invoiceId: string;
  assignedTo: string;
  assignedBy: string;
  assignedAt: Date;
  followUpStatus: string;
  notes: string | null;
  followUpAction: string | null;
  promiseDate: Date | null;
  attachmentUrl: string | null;
  updatedBy: string | null;
  createdAt: Date;
  paymentAmount: unknown;
}) {
  return {
    log_id: row.logId,
    invoice_id: row.invoiceId,
    assigned_to: row.assignedTo,
    assigned_by: row.assignedBy,
    assigned_at: row.assignedAt.toISOString(),
    follow_up_status: row.followUpStatus,
    notes: row.notes,
    follow_up_action: row.followUpAction,
    promise_date: row.promiseDate ? row.promiseDate.toISOString().slice(0, 10) : null,
    attachment_url: row.attachmentUrl,
    updated_by: row.updatedBy,
    created_at: row.createdAt.toISOString(),
    payment_amount: row.paymentAmount !== null && row.paymentAmount !== undefined ? Number(row.paymentAmount) : 0,
  };
}

export async function recordFollowUpProgressInSupabase(params: {
  invoiceId: string;
  followUpStatus: string;
  followUpAction?: string | null;
  promiseDate?: string | null;
  notes?: string | null;
  attachmentUrl?: string | null;
  paymentAmount?: number | null;
  updatedBy: string;
  assignedTo?: string | null;
}) {
  const cleanInvoiceId = params.invoiceId.trim();
  if (!cleanInvoiceId) return { success: false, error: "Invoice ID is required." };

  const assignedTo = params.assignedTo?.trim() || "STAFF";
  const normalizedStatus = normalizeFollowUpStatusValue(params.followUpStatus);

  const created = await prisma.c1FollowUpLog.create({
    data: {
      invoiceId: cleanInvoiceId,
      assignedTo,
      assignedBy: params.updatedBy,
      followUpStatus: normalizedStatus,
      followUpAction: params.followUpAction || null,
      promiseDate: params.promiseDate ? new Date(`${params.promiseDate}T00:00:00.000Z`) : null,
      notes: params.notes?.trim() || null,
      attachmentUrl: params.attachmentUrl || null,
      updatedBy: params.updatedBy,
      paymentAmount: params.paymentAmount ? Number(params.paymentAmount) : 0,
    },
  });

  const data = serializeFollowUpLog(created);

  if (normalizedStatus === "completed") {
    try {
      await recordSettlementPaymentInSupabase({
        invoiceId: cleanInvoiceId,
        assignmentId: data.log_id,
        amount: Number(data.payment_amount) || 0,
        enteredBy: params.updatedBy,
      });
    } catch (settleErr) {
      console.error("Failed to record settlement payment:", settleErr);
    }
  }

  await syncFollowUpToMidEscalation({
    logId: data.log_id,
    invoiceId: cleanInvoiceId,
    followUpStatus: data.follow_up_status,
    followUpAction: data.follow_up_action,
    promiseDate: data.promise_date,
    notes: data.notes,
    assignedTo: data.assigned_to,
    updatedBy: data.updated_by,
    paymentAmount: Number(data.payment_amount) || 0,
  });

  return { success: true, record: data };
}

export async function updateFollowUpProgressInSupabase(params: {
  assignmentId: string;
  invoiceId?: string;
  followUpStatus?: string;
  followUpAction?: string | null;
  promiseDate?: string | null;
  notes?: string | null;
  attachmentUrl?: string | null;
  paymentAmount?: number | null;
  updatedBy: string;
  assignedTo?: string | null;
}) {
  const cleanAssignmentId = params.assignmentId.trim();
  if (!cleanAssignmentId) return { success: false, error: "Assignment ID is required." };

  const updateData: Record<string, unknown> = {
    updatedBy: params.updatedBy,
  };

  const normalizedUpdateStatus = params.followUpStatus !== undefined ? normalizeFollowUpStatusValue(params.followUpStatus) : undefined;
  if (normalizedUpdateStatus !== undefined) updateData.followUpStatus = normalizedUpdateStatus;
  if (params.followUpAction !== undefined) updateData.followUpAction = params.followUpAction;
  if (params.promiseDate !== undefined) {
    updateData.promiseDate = params.promiseDate ? new Date(`${params.promiseDate}T00:00:00.000Z`) : null;
  }
  if (params.notes !== undefined) updateData.notes = params.notes?.trim() || null;
  if (params.attachmentUrl !== undefined) updateData.attachmentUrl = params.attachmentUrl;
  if (params.paymentAmount !== undefined) updateData.paymentAmount = params.paymentAmount ? Number(params.paymentAmount) : 0;
  if (params.assignedTo !== undefined && params.assignedTo?.trim()) updateData.assignedTo = params.assignedTo.trim();

  if (params.invoiceId?.trim()) {
    const existing = await prisma.c1FollowUpLog.findFirst({
      where: { logId: cleanAssignmentId, invoiceId: params.invoiceId.trim() },
      select: { logId: true },
    });
    if (!existing) throw new Error("Follow-up log not found.");
  }

  const updated = await prisma.c1FollowUpLog.update({
    where: { logId: cleanAssignmentId },
    data: updateData,
  });

  const data = serializeFollowUpLog(updated);

  if (normalizedUpdateStatus === "completed") {
    try {
      await recordSettlementPaymentInSupabase({
        invoiceId: data.invoice_id,
        assignmentId: data.log_id,
        amount: Number(data.payment_amount) || 0,
        enteredBy: params.updatedBy,
      });
    } catch (settleErr) {
      console.error("Failed to update settlement payment:", settleErr);
    }
  } else if (normalizedUpdateStatus) {
    try {
      await reverseSettlementPaymentInSupabase(cleanAssignmentId, data.invoice_id);
    } catch (revErr) {
      console.error("Failed to reverse settlement payment:", revErr);
    }
  }

  await syncFollowUpToMidEscalation({
    logId: data.log_id,
    invoiceId: data.invoice_id,
    followUpStatus: data.follow_up_status,
    followUpAction: data.follow_up_action,
    promiseDate: data.promise_date,
    notes: data.notes,
    assignedTo: data.assigned_to,
    updatedBy: data.updated_by,
    paymentAmount: Number(data.payment_amount) || 0,
  });

  return { success: true, record: data };
}

export async function fetchAssignmentHistoryInSupabase(invoiceId: string) {
  try {
    const [assignmentRows, logRows] = await Promise.all([
      prisma.c1Assignment.findMany({
        where: { invoiceId },
        orderBy: { assignedAt: "desc" },
      }),
      prisma.c1FollowUpLog.findMany({
        where: { invoiceId },
        orderBy: { assignedAt: "desc" },
      }),
    ]);

    const assignmentEvents = assignmentRows.map((row) => ({
      assignment_id: row.assignmentId,
      invoice_id: row.invoiceId,
      assigned_to: row.assignedTo,
      assigned_by: row.assignedBy,
      assigned_at: row.assignedAt.toISOString(),
      follow_up_status: row.followUpStatus,
      notes: row.notes,
      created_at: row.createdAt.toISOString(),
      event_type: "ASSIGNMENT",
      log_id: null,
      follow_up_action: null,
      promise_date: null,
      attachment_url: null,
      updated_by: null,
      payment_amount: null,
    }));

    const followUpEvents = logRows.map((row) => ({
      ...serializeFollowUpLog(row),
      event_type: "FOLLOW_UP",
      assignment_id: row.logId,
    }));

    const rows = [...assignmentEvents, ...followUpEvents].sort(
      (a, b) => new Date(b.assigned_at).getTime() - new Date(a.assigned_at).getTime()
    );

    const deduplicated: Array<(typeof rows)[number]> = [];
    for (const row of rows) {
      const prev = deduplicated[deduplicated.length - 1];
      if (
        row.event_type === "ASSIGNMENT" &&
        prev &&
        prev.event_type === "ASSIGNMENT" &&
        prev.assigned_to === row.assigned_to &&
        prev.follow_up_status === row.follow_up_status &&
        Math.abs(new Date(prev.assigned_at).getTime() - new Date(row.assigned_at).getTime()) < 60_000
      ) {
        continue;
      }
      deduplicated.push(row);
    }

    return deduplicated;
  } catch {
    return [];
  }
}
