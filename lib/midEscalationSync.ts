import "server-only";
import { prisma } from "@/lib/prisma";

export interface SyncFollowUpParams {
  logId?: string | null;
  invoiceId: string;
  followUpStatus?: string | null;
  followUpAction?: string | null;
  promiseDate?: string | null;
  notes?: string | null;
  assignedTo?: string | null;
  updatedBy?: string | null;
  paymentAmount?: number | null;
}

function mapStatusToMid(status?: string | null): string {
  const s = String(status ?? "").trim().toUpperCase();
  if (s === "COMPLETED" || s === "DONE" || s === "SETTLED") return "done";
  if (s === "IN_REVIEW" || s === "REVIEW" || s === "WAITING_APPROVAL") return "in_review";
  if (s === "PENDING" || s === "ASSIGNED") return "pending";
  return "in_progress";
}

function calculatePriority(daysOverdue: number): string {
  if (daysOverdue > 60) return "High";
  if (daysOverdue > 30) return "Medium";
  return "Low";
}

/**
 * Synchronizes follow-up log updates directly to c1_mid_escalations.
 * This runs directly using follow-up logs.
 * Safe execution ensures add/edit follow up in CCR never fails even if escalation sync encounters an issue.
 */
export async function syncFollowUpToMidEscalation(params: SyncFollowUpParams): Promise<void> {
  const cleanInvoiceId = params.invoiceId.trim();
  if (!cleanInvoiceId) return;

  try {
    // 1. Fetch overdue invoice context (alert, staging, customer)
    const alert = await prisma.c1OverdueAlert.findUnique({
      where: { invoiceId: cleanInvoiceId },
      select: {
        dueDate: true,
        daysOverdue: true,
        alertStatus: true,
        c1CustomerId: true,
      },
    });

    const staging = await prisma.c1OutstandingStagingRow.findFirst({
      where: { invoiceNumber: { equals: cleanInvoiceId, mode: "insensitive" } },
      select: {
        customerName: true,
        c1CustomerId: true,
        outstandingAmount: true,
        dueDate: true,
      },
      orderBy: { createdAt: "desc" },
    });

    let customerName = staging?.customerName || null;
    const c1CustomerId = alert?.c1CustomerId || staging?.c1CustomerId || null;

    if (!customerName && c1CustomerId) {
      const cust = await prisma.a1Customer.findUnique({
        where: { id: c1CustomerId },
        select: { companyName: true },
      });
      if (cust) customerName = cust.companyName;
    }

    const daysOverdue = alert?.daysOverdue ?? 0;
    const priority = calculatePriority(daysOverdue);
    const midStatus = mapStatusToMid(params.followUpStatus);
    const pic = params.assignedTo?.trim() || "STAFF";

    const invoiceDueDate = alert?.dueDate || staging?.dueDate || null;
    const effectiveDueDate = params.promiseDate
      ? new Date(params.promiseDate)
      : invoiceDueDate
      ? new Date(invoiceDueDate)
      : null;

    const deskripsiIssue = params.notes?.trim() || (params.followUpAction ? `Action: ${params.followUpAction}` : null);
    const judulIssue = `Invoice ${cleanInvoiceId} Overdue (${daysOverdue} hari)`;
    const outstandingAmount = staging?.outstandingAmount ? Number(staging.outstandingAmount) : 0;
    const promiseDateObj = params.promiseDate ? new Date(params.promiseDate) : null;

    await prisma.c1MidEscalation.upsert({
      where: { invoiceId: cleanInvoiceId },
      create: {
        invoiceId: cleanInvoiceId,
        pic,
        judulIssue,
        deskripsiIssue,
        priority,
        status: midStatus,
        dueDate: effectiveDueDate,
        customerName: customerName || "Pelanggan Tidak Diketahui",
        c1CustomerId,
        outstandingAmount,
        daysOverdue,
        followUpAction: params.followUpAction || null,
        promiseDate: promiseDateObj,
        lastNotes: params.notes?.trim() || null,
        logId: params.logId || null,
        date: new Date(),
      },
      update: {
        pic,
        judulIssue,
        deskripsiIssue,
        priority,
        status: midStatus,
        dueDate: effectiveDueDate,
        customerName: customerName || undefined,
        c1CustomerId: c1CustomerId || undefined,
        outstandingAmount,
        daysOverdue,
        followUpAction: params.followUpAction !== undefined ? params.followUpAction : undefined,
        promiseDate: promiseDateObj !== undefined ? promiseDateObj : undefined,
        lastNotes: params.notes !== undefined ? params.notes?.trim() || null : undefined,
        logId: params.logId || undefined,
        updatedAt: new Date(),
      },
    });
  } catch (error) {
    console.warn(`[mid-escalation-sync] Non-fatal error syncing invoice ${cleanInvoiceId}:`, error);
  }
}

/**
 * Recalculates c1_mid_escalations for an invoice when a follow-up log is deleted.
 */
export async function handleFollowUpLogDeletedFromMid(invoiceId: string): Promise<void> {
  const cleanInvoiceId = invoiceId.trim();
  if (!cleanInvoiceId) return;

  try {
    const latestLog = await prisma.c1FollowUpLog.findFirst({
      where: { invoiceId: { equals: cleanInvoiceId, mode: "insensitive" } },
      orderBy: { assignedAt: "desc" },
    });

    if (latestLog) {
      await syncFollowUpToMidEscalation({
        logId: latestLog.logId,
        invoiceId: cleanInvoiceId,
        followUpStatus: latestLog.followUpStatus,
        followUpAction: latestLog.followUpAction,
        promiseDate: latestLog.promiseDate ? latestLog.promiseDate.toISOString().slice(0, 10) : null,
        notes: latestLog.notes,
        assignedTo: latestLog.assignedTo,
        updatedBy: latestLog.updatedBy,
        paymentAmount: latestLog.paymentAmount ? Number(latestLog.paymentAmount) : 0,
      });
    } else {
      // No more follow up logs, reset status to pending and pic to Unassigned
      await prisma.c1MidEscalation.updateMany({
        where: { invoiceId: cleanInvoiceId },
        data: {
          pic: "Unassigned",
          status: "pending",
          deskripsiIssue: null,
          followUpAction: null,
          promiseDate: null,
          lastNotes: null,
          logId: null,
          updatedAt: new Date(),
        },
      });
    }
  } catch (error) {
    console.warn(`[mid-escalation-sync] Non-fatal error handling deletion for invoice ${cleanInvoiceId}:`, error);
  }
}

/**
 * Ensures overdue invoices evaluated in C1 appear in c1_mid_escalations.
 * Invoices with no follow-up logs start with status 'pending' and pic 'Unassigned'.
 */
export async function syncPendingOverdueToMidEscalations(): Promise<number> {
  try {
    const overdueAlerts = await prisma.c1OverdueAlert.findMany({
      where: { overdueAlert: true },
      select: {
        invoiceId: true,
        daysOverdue: true,
        dueDate: true,
        c1CustomerId: true,
      },
    });

    let synced = 0;
    for (const alert of overdueAlerts) {
      const cleanInvoiceId = alert.invoiceId.trim();
      const existing = await prisma.c1MidEscalation.findUnique({
        where: { invoiceId: cleanInvoiceId },
        select: { id: true, logId: true, status: true },
      });

      // If existing has a logId or is in progress/done, don't overwrite with pending
      if (existing && (existing.logId || existing.status !== "pending")) {
        continue;
      }

      // Check if there is an existing follow-up log in c1_follow_up_logs
      const latestLog = await prisma.c1FollowUpLog.findFirst({
        where: { invoiceId: { equals: cleanInvoiceId, mode: "insensitive" } },
        orderBy: { assignedAt: "desc" },
      });

      if (latestLog) {
        await syncFollowUpToMidEscalation({
          logId: latestLog.logId,
          invoiceId: cleanInvoiceId,
          followUpStatus: latestLog.followUpStatus,
          followUpAction: latestLog.followUpAction,
          promiseDate: latestLog.promiseDate ? latestLog.promiseDate.toISOString().slice(0, 10) : null,
          notes: latestLog.notes,
          assignedTo: latestLog.assignedTo,
          updatedBy: latestLog.updatedBy,
          paymentAmount: latestLog.paymentAmount ? Number(latestLog.paymentAmount) : 0,
        });
        synced++;
        continue;
      }

      // No log yet: create or update baseline pending escalation
      const staging = await prisma.c1OutstandingStagingRow.findFirst({
        where: { invoiceNumber: { equals: cleanInvoiceId, mode: "insensitive" } },
        select: { customerName: true, c1CustomerId: true, outstandingAmount: true, dueDate: true },
        orderBy: { createdAt: "desc" },
      });

      let customerName = staging?.customerName || null;
      const c1CustomerId = alert.c1CustomerId || staging?.c1CustomerId || null;
      if (!customerName && c1CustomerId) {
        const cust = await prisma.a1Customer.findUnique({
          where: { id: c1CustomerId },
          select: { companyName: true },
        });
        if (cust) customerName = cust.companyName;
      }

      const priority = calculatePriority(alert.daysOverdue);
      const effectiveDueDate = alert.dueDate || staging?.dueDate || null;
      const outstandingAmount = staging?.outstandingAmount ? Number(staging.outstandingAmount) : 0;
      const judulIssue = `Invoice ${cleanInvoiceId} Overdue (${alert.daysOverdue} hari)`;

      await prisma.c1MidEscalation.upsert({
        where: { invoiceId: cleanInvoiceId },
        create: {
          invoiceId: cleanInvoiceId,
          pic: "Unassigned",
          judulIssue,
          deskripsiIssue: null,
          priority,
          status: "pending",
          dueDate: effectiveDueDate,
          customerName: customerName || "Pelanggan Tidak Diketahui",
          c1CustomerId,
          outstandingAmount,
          daysOverdue: alert.daysOverdue,
          date: new Date(),
        },
        update: {
          priority,
          dueDate: effectiveDueDate,
          customerName: customerName || undefined,
          c1CustomerId: c1CustomerId || undefined,
          outstandingAmount,
          daysOverdue: alert.daysOverdue,
          updatedAt: new Date(),
        },
      });
      synced++;
    }

    return synced;
  } catch (error) {
    console.warn("[mid-escalation-sync] Non-fatal error in syncPendingOverdueToMidEscalations:", error);
    return 0;
  }
}
