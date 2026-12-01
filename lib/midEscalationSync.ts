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

async function resolveValidA1Customer(
  candidateIds: Array<string | null | undefined>,
  fallbackName: string | null
): Promise<{ a1CustomerId: string | null; customerName: string | null }> {
  let customerName = fallbackName;
  for (const candidateId of candidateIds) {
    if (!candidateId) continue;
    const cust = await prisma.a1Customer.findUnique({
      where: { id: candidateId },
      select: { id: true, companyName: true },
    });
    if (cust) {
      return {
        a1CustomerId: cust.id,
        customerName: customerName || cust.companyName,
      };
    }
  }
  return { a1CustomerId: null, customerName };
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
    const alert = await prisma.c1OverdueAlert.findUnique({
      where: { invoiceId: cleanInvoiceId },
      select: {
        daysOverdue: true,
        alertStatus: true,
        customerId: true,
        c1CustomerId: true,
      },
    });

    const staging = await prisma.c1OutstandingStagingRow.findFirst({
      where: { invoiceNumber: { equals: cleanInvoiceId, mode: "insensitive" } },
      select: {
        customerName: true,
        customerId: true,
        c1CustomerId: true,
        outstandingAmount: true,
      },
      orderBy: { createdAt: "desc" },
    });

    const { a1CustomerId, customerName } = await resolveValidA1Customer(
      [alert?.c1CustomerId, alert?.customerId, staging?.c1CustomerId, staging?.customerId],
      staging?.customerName || null
    );

    const daysOverdue = alert?.daysOverdue ?? 0;
    const priority = calculatePriority(daysOverdue);
    const midStatus = mapStatusToMid(params.followUpStatus);
    const staffName = params.assignedTo?.trim() || "STAFF";

    const deskripsiIssue = params.notes?.trim() || (params.followUpAction ? `Action: ${params.followUpAction}` : null);
    const judulIssue = `Invoice ${cleanInvoiceId} Overdue (${daysOverdue} hari)`;
    const outstandingAmount = staging?.outstandingAmount ? Number(staging.outstandingAmount) : 0;
    const promiseDateObj = params.promiseDate ? new Date(params.promiseDate) : null;

    await prisma.c1MidEscalation.upsert({
      where: { invoiceId: cleanInvoiceId },
      create: {
        invoiceId: cleanInvoiceId,
        staffName,
        judulIssue,
        deskripsiIssue,
        priority,
        status: midStatus,
        customerName: customerName || "Pelanggan Tidak Diketahui",
        a1CustomerId,
        outstandingAmount,
        daysOverdue,
        followUpAction: params.followUpAction || null,
        promiseDate: promiseDateObj,
        lastNotes: params.notes?.trim() || null,
        logId: params.logId || null,
        date: new Date(),
      },
      update: {
        staffName,
        judulIssue,
        deskripsiIssue,
        priority,
        status: midStatus,
        customerName: customerName || undefined,
        a1CustomerId: a1CustomerId || undefined,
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
      await prisma.c1MidEscalation.updateMany({
        where: { invoiceId: cleanInvoiceId },
        data: {
          staffName: "Unassigned",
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
 * Removes escalations whose invoices no longer exist in any validated outstanding report rows.
 */
export async function pruneOrphanedMidEscalations(): Promise<number> {
  try {
    const result = await prisma.$executeRawUnsafe(`
      delete from public.c1_mid_escalations m
      where not exists (
        select 1
        from public.c1_outstanding_staging_rows r
        join public.c1_document_uploads d on d.id = r.document_id
        where d.validation_status = 'validated'
          and lower(trim(r.invoice_number)) = lower(trim(m.invoice_id))
      );
    `);
    return Number(result ?? 0);
  } catch (error) {
    console.warn("[mid-escalation-sync] Non-fatal error pruning orphaned escalations:", error);
    return 0;
  }
}

/**
 * Ensures overdue invoices evaluated in C1 appear in c1_mid_escalations
 * and prunes escalations from deleted documents.
 */
export async function syncPendingOverdueToMidEscalations(): Promise<number> {
  try {
    await pruneOrphanedMidEscalations();

    const overdueAlerts = await prisma.c1OverdueAlert.findMany({
      where: { daysOverdue: { gt: 0 } },
      select: {
        invoiceId: true,
        daysOverdue: true,
        customerId: true,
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

      if (existing && (existing.logId || existing.status !== "pending")) {
        continue;
      }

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

      const staging = await prisma.c1OutstandingStagingRow.findFirst({
        where: { invoiceNumber: { equals: cleanInvoiceId, mode: "insensitive" } },
        select: { customerName: true, customerId: true, c1CustomerId: true, outstandingAmount: true },
        orderBy: { createdAt: "desc" },
      });

      const { a1CustomerId, customerName } = await resolveValidA1Customer(
        [alert.c1CustomerId, alert.customerId, staging?.c1CustomerId, staging?.customerId],
        staging?.customerName || null
      );

      const priority = calculatePriority(alert.daysOverdue);
      const outstandingAmount = staging?.outstandingAmount ? Number(staging.outstandingAmount) : 0;
      const judulIssue = `Invoice ${cleanInvoiceId} Overdue (${alert.daysOverdue} hari)`;

      await prisma.c1MidEscalation.upsert({
        where: { invoiceId: cleanInvoiceId },
        create: {
          invoiceId: cleanInvoiceId,
          staffName: "Unassigned",
          judulIssue,
          deskripsiIssue: null,
          priority,
          status: "pending",
          customerName: customerName || "Pelanggan Tidak Diketahui",
          a1CustomerId,
          outstandingAmount,
          daysOverdue: alert.daysOverdue,
          date: new Date(),
        },
        update: {
          priority,
          customerName: customerName || undefined,
          a1CustomerId: a1CustomerId || undefined,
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
