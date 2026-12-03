import "server-only";
import { prisma } from "@/lib/prisma";
import {
  CustomerAnalyticsItem,
  CustomerCodeDetail,
  CustomerCodeOutstandingRow,
  CustomerCodeSalesRow,
  CustomerTransactionItem,
  InvoiceDetail,
  KpiSummary,
} from "@/types/customer";
import { INITIAL_KPI_SUMMARY } from "./customerData";

export type CustomerAnalyticsQuery = {
  branch?: string | null;
  search?: string | null;
  paymentCycle?: string | null;
  sortBy?: string;
  sortOrder?: string;
  page?: number;
  limit?: number;
};

function fallbackCustomerAnalytics(options: CustomerAnalyticsQuery) {
  const page = Math.max(1, options.page ?? 1);
  const limit = Math.max(1, options.limit ?? 5);
  const kpi: KpiSummary = {
    ...INITIAL_KPI_SUMMARY,
    totalCustomers: 0,
    totalActiveCustomers: 0,
    totalRevenue: 0,
    totalCost: 0,
    currentMonthCost: 0,
    currentMonthSalesProfit: 0,
    totalOutstanding: 0,
    overdueOutstanding: 0,
    period: null,
    highRiskOutstanding: 0,
    highRiskAccountCount: 0,
    topContributingCustomer: undefined,
  };
  void page;
  void limit;
  return { customers: [] as CustomerAnalyticsItem[], kpi, totalItems: 0, fromDb: false };
}

function normalizeCustomerAnalyticsKpi(value: unknown): KpiSummary {
  const raw = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const numberOrFallback = (candidate: unknown, fallback: number | undefined) => {
    if (typeof candidate === "number" && Number.isFinite(candidate)) return candidate;
    if (typeof candidate === "string" && candidate.trim() !== "" && Number.isFinite(Number(candidate))) return Number(candidate);
    return fallback;
  };

  return {
    ...INITIAL_KPI_SUMMARY,
    totalCustomers: numberOrFallback(raw.totalCustomers, numberOrFallback(raw.totalActiveCustomers, 0)),
    totalRevenue: numberOrFallback(raw.totalRevenue, 0),
    totalCost: numberOrFallback(raw.totalCost, 0),
    currentMonthCost: numberOrFallback(raw.currentMonthCost, numberOrFallback(raw.totalCost, 0)),
    currentMonthSalesProfit: numberOrFallback(raw.currentMonthSalesProfit, 0),
    totalOutstanding: numberOrFallback(raw.totalOutstanding, 0),
    overdueOutstanding: numberOrFallback(raw.overdueOutstanding, 0),
    period: typeof raw.period === "string" ? raw.period : null,
    totalActiveCustomers: numberOrFallback(raw.totalActiveCustomers, 0),
    branchBreakdown: raw.branchBreakdown as KpiSummary["branchBreakdown"],
    averagePaymentCycle: numberOrFallback(raw.averagePaymentCycle, 0),
    paymentCycleDiffVsQ2: numberOrFallback(raw.paymentCycleDiffVsQ2, 0),
    highRiskOutstanding: numberOrFallback(raw.highRiskOutstanding, 0),
    highRiskAccountCount: numberOrFallback(raw.highRiskAccountCount, 0),
    highRiskGrowthPercent: numberOrFallback(raw.highRiskGrowthPercent, 0),
    topContributingCustomer: raw.topContributingCustomer as KpiSummary["topContributingCustomer"],
  };
}

/** Fetch company-level customer analytics from the validated C1 routine in Neon. */
export async function fetchCustomerAnalyticsFromSupabase(options: CustomerAnalyticsQuery = {}) {
  try {
    const rawRes = await prisma.$queryRawUnsafe<Array<{ data: unknown }>>(
      "SELECT public.c1_get_customer_analytics($1, $2, $3, $4, $5, $6::integer, $7::integer) as data",
      options.branch ?? null,
      options.search ?? "",
      options.paymentCycle ?? "",
      options.sortBy ?? "sales_profit",
      options.sortOrder ?? "desc",
      options.page ?? 1,
      options.limit ?? 5
    );
    const data = rawRes?.[0]?.data;
    if (data && typeof data === "object" && Array.isArray((data as { customers?: unknown }).customers)) {
      const result = data as { customers: CustomerAnalyticsItem[]; kpi?: unknown; total_items?: number };
      return {
        customers: result.customers,
        kpi: normalizeCustomerAnalyticsKpi(result.kpi),
        totalItems: Number(result.total_items) || 0,
        fromDb: true,
      };
    }
    return fallbackCustomerAnalytics(options);
  } catch (error) {
    console.error("Error querying Neon customer analytics:", error);
    return fallbackCustomerAnalytics(options);
  }
}

/** Fetch one canonical company from the same validated C1 analytics aggregate. */
export async function fetchCustomerAnalyticsItemFromSupabase(customerId: string) {
  const result = await fetchCustomerAnalyticsFromSupabase({
    search: customerId,
    sortBy: "customer_name",
    sortOrder: "asc",
    page: 1,
    limit: 1,
  });
  const direct = result.customers.find(
    (customer) => (customer.company_group_id ?? customer.customer_id ?? customer.id) === customerId
  );
  if (direct) return direct;

  const canonical = await resolveCanonicalCustomer(customerId);
  if (!canonical) return null;
  const canonicalResult = await fetchCustomerAnalyticsFromSupabase({
    search: canonical.customerId,
    sortBy: "customer_name",
    sortOrder: "asc",
    page: 1,
    limit: 1,
  });
  return (
    canonicalResult.customers.find(
      (customer) => (customer.company_group_id ?? customer.customer_id ?? customer.id) === canonical.customerId
    ) ?? null
  );
}

type CustomerInvoice = InvoiceDetail & {
  customer_code?: string | null;
  job_number?: string | null;
  mawb?: string | null;
  payments?: Array<{ payment_id: string; amount: number; payment_date: string; reference_no: string }>;
};

type CustomerMasterRow = {
  customer_id: string;
  customer_name: string | null;
  customer_code?: string | null;
  company_name_key?: string | null;
  active_status?: boolean | null;
};

type CanonicalCustomer = {
  customerId: string;
  customerName: string | null;
  memberIds: string[];
  members: CustomerMasterRow[];
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function companyNameKey(value: unknown) {
  return String(value ?? "")
    .replace(/\b\d{2,4}[-\s]+\d{3,6}(?:[-\s]*\d{3,6})?\b/gi, " ")
    .replace(/\b(?=[a-z0-9]*[a-z])(?=[a-z0-9]*\d)[a-z0-9]{4,}\b/gi, " ")
    .replace(/\b\d{4,}\b/gi, " ")
    .replace(/[-/ ]+$|^[-/ ]+/g, "")
    .replace(/[^a-z0-9]+/gi, " ")
    .trim()
    .replace(/\s+/g, " ")
    .toUpperCase();
}

/** Resolve IDs emitted by both the current and legacy customer analytics routines. */
async function resolveCanonicalCustomer(requestedId: string): Promise<CanonicalCustomer | null> {
  const normalized = requestedId.trim();
  if (!normalized) return null;

  const masterRows = await prisma.a1Customer.findMany({
    where: { deletedAt: null },
    select: { id: true, companyName: true, companyCode: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });

  const rows: CustomerMasterRow[] = masterRows.map((row) => ({
    customer_id: String(row.id),
    customer_name: row.companyName ?? null,
    customer_code: row.companyCode ?? null,
    company_name_key: companyNameKey(row.companyName),
    active_status: true,
  }));

  let selected =
    rows.find((row) => UUID_PATTERN.test(normalized) && String(row.customer_id) === normalized) ??
    rows.find((row) => String(row.customer_code ?? "").toLowerCase() === normalized.toLowerCase());

  if (!selected) {
    const legacyMatch = /^CUST-(\d+)$/i.exec(normalized);
    const displayRank = legacyMatch ? Number(legacyMatch[1]) : 0;
    selected = Number.isSafeInteger(displayRank) && displayRank > 0 ? rows[displayRank - 1] : undefined;
  }
  if (!selected) return null;

  const key = String(selected.company_name_key || companyNameKey(selected.customer_name));
  const members = rows.filter((row) => String(row.company_name_key || companyNameKey(row.customer_name)) === key);
  const canonicalMember = members[0] ?? selected;

  return {
    customerId: String(canonicalMember.customer_id),
    customerName: canonicalMember.customer_name ?? null,
    memberIds: members.map((row) => String(row.customer_id)),
    members,
  };
}

const CUSTOMER_IDENTIFIER_PATTERN = /\b(?:\d{2,4}[-\s]+\d{3,6}(?:[-\s]*\d{3,6})?|[A-Za-z0-9]*\d[A-Za-z0-9]*|\d{4,})\b/gi;

function codeMatchesMember(code: string, member: CustomerMasterRow) {
  const normalizedCode = code.trim().toLowerCase();
  if (!normalizedCode) return false;
  if (String(member.customer_code ?? "").trim().toLowerCase() === normalizedCode) return true;
  return [...String(member.customer_name ?? "").matchAll(CUSTOMER_IDENTIFIER_PATTERN)].some(
    (match) => match[0].toLowerCase() === normalizedCode
  );
}

function numeric(value: unknown) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function chunkArray<T>(items: T[], size = 50): T[][] {
  if (!items || !items.length) return [];
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

async function validatedDocumentIds(documentType: "COMPANY_SALES_REPORT" | "OUTSTANDING_REPORT") {
  const docs = await prisma.c1DocumentUpload.findMany({
    where: { validationStatus: "validated", documentType },
    select: { id: true },
  });
  return docs.map((row) => row.id);
}

/** Fetch all validated Sales/Outstanding rows for one clickable customer code. */
export async function fetchCustomerCodeDetailFromSupabase(customerId: string, code: string): Promise<CustomerCodeDetail | null> {
  const canonical = await resolveCanonicalCustomer(customerId);
  const normalizedCode = code.trim();
  if (!canonical || !normalizedCode) return null;

  let members = canonical.members.filter((member) => codeMatchesMember(normalizedCode, member));
  if (!members.length) members = canonical.members;
  if (!members.length) return null;
  const memberIds = members.map((member) => String(member.customer_id));
  const aliases = members.map((member) => ({
    customer_id: String(member.customer_id),
    customer_code: member.customer_code ?? null,
    customer_name: member.customer_name ?? "",
  }));

  const [salesDocumentIds, outstandingDocumentIds] = await Promise.all([
    validatedDocumentIds("COMPANY_SALES_REPORT"),
    validatedDocumentIds("OUTSTANDING_REPORT"),
  ]);

  const salesRows: CustomerCodeSalesRow[] = [];
  if (salesDocumentIds.length && memberIds.length) {
    const rawSales = await prisma.c1CompanySalesStagingRow.findMany({
      where: {
        documentId: { in: salesDocumentIds },
        c1CustomerId: { in: memberIds },
      },
      orderBy: [{ periodMonth: "desc" }, { rowNumber: "asc" }],
    });
    const seenSalesRows = new Set<string>();
    for (const row of rawSales) {
      const rowKey = String(row.id ?? `${row.documentId}:${row.rowNumber}`);
      if (seenSalesRows.has(rowKey)) continue;
      seenSalesRows.add(rowKey);
      const totalCost = numeric(row.totalCost);
      salesRows.push({
        id: String(row.id),
        document_id: String(row.documentId),
        row_number: Number(row.rowNumber) || 0,
        period_month: row.periodMonth.toISOString().slice(0, 10),
        customer_name: String(row.customerName ?? ""),
        customer_id: row.customerId ? String(row.customerId) : null,
        c1_customer_id: row.c1CustomerId ? String(row.c1CustomerId) : null,
        revenue: numeric(row.revenue),
        sub_total: numeric(row.truckingCost),
        trucking_cost: numeric(row.truckingCost),
        vat: numeric(row.handlingCost),
        handling_cost: numeric(row.handlingCost),
        pph_23: numeric(row.storageCost),
        storage_cost: numeric(row.storageCost),
        others_dip_cost: numeric(row.otherOperationalCost),
        other_operational_cost: numeric(row.otherOperationalCost),
        total_cost: totalCost,
        sales_profit: numeric(row.revenue) - totalCost,
      });
    }
  }

  const outstandingRows: CustomerCodeOutstandingRow[] = [];
  if (outstandingDocumentIds.length && memberIds.length) {
    const rawOutstanding = await prisma.c1OutstandingStagingRow.findMany({
      where: {
        documentId: { in: outstandingDocumentIds },
        c1CustomerId: { in: memberIds },
      },
      orderBy: [{ createdAt: "desc" }, { dueDate: "asc" }, { rowNumber: "asc" }],
    });
    const seenInvoices = new Set<string>();
    for (const row of rawOutstanding) {
      const invoiceKey = String(row.invoiceNumber ?? "").trim().toLowerCase();
      const rowKey = String(row.id ?? `${row.documentId}:${row.rowNumber}`);
      if (invoiceKey ? seenInvoices.has(invoiceKey) : seenInvoices.has(rowKey)) continue;
      if (invoiceKey) seenInvoices.add(invoiceKey);
      else seenInvoices.add(rowKey);
      outstandingRows.push({
        id: String(row.id),
        document_id: String(row.documentId),
        row_number: Number(row.rowNumber) || 0,
        invoice_number: String(row.invoiceNumber ?? ""),
        customer_name: String(row.customerName ?? ""),
        customer_id: row.customerId ? String(row.customerId) : null,
        c1_customer_id: row.c1CustomerId ? String(row.c1CustomerId) : null,
        outstanding_amount: numeric(row.outstandingAmount),
        due_date: row.dueDate.toISOString().slice(0, 10),
        create_date: row.createDate ? row.createDate.toISOString().slice(0, 10) : null,
        job_number: row.jobNumber ? String(row.jobNumber) : null,
        mawb: row.mawb ? String(row.mawb) : null,
        bulk_close_status: "PENDING",
      });
    }
    outstandingRows.sort((left, right) => left.due_date.localeCompare(right.due_date) || left.row_number - right.row_number);
  }

  return {
    company_group_id: canonical.customerId,
    customer_id: canonical.customerId,
    code: normalizedCode,
    aliases,
    sales_rows: salesRows,
    outstanding_rows: outstandingRows,
  };
}

async function validatedOutstandingRows(requestedCustomerId: string) {
  const customer = await resolveCanonicalCustomer(requestedCustomerId);
  if (!customer) return { customer: null, rows: [] as any[] };
  const documentIds = await validatedDocumentIds("OUTSTANDING_REPORT");
  if (!documentIds.length) return { customer, rows: [] as any[] };

  let rows = customer.memberIds.length
    ? await prisma.c1OutstandingStagingRow.findMany({
        where: {
          documentId: { in: documentIds },
          OR: [{ c1CustomerId: { in: customer.memberIds } }, { customerId: { in: customer.memberIds } }],
        },
        orderBy: { createdAt: "desc" },
      })
    : [];

  if (!rows.length && customer.customerName) {
    rows = await prisma.c1OutstandingStagingRow.findMany({
      where: {
        documentId: { in: documentIds },
        customerName: { equals: customer.customerName, mode: "insensitive" },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  return {
    customer,
    rows: rows.map((row) => ({
      id: row.id,
      document_id: row.documentId,
      invoice_number: row.invoiceNumber,
      customer_name: row.customerName,
      customer_id: row.customerId,
      c1_customer_id: row.c1CustomerId,
      outstanding_amount: Number(row.outstandingAmount),
      due_date: row.dueDate.toISOString().slice(0, 10),
      create_date: row.createDate ? row.createDate.toISOString().slice(0, 10) : null,
      job_number: row.jobNumber,
      mawb: row.mawb,
      bulk_close_status: "PENDING",
      created_at: row.createdAt.toISOString(),
    })),
  };
}

/** Fetch the latest validated outstanding invoice rows for one canonical company. */
export async function fetchInvoicesFromSupabase(
  customerId: string,
  options: { includeClosed?: boolean; overdueOnly?: boolean; asOf?: string } = {}
) {
  try {
    const result = await validatedOutstandingRows(customerId);
    if (!result.customer) return [];
    const rows = result.rows;
    const latest = new Map<string, any>();
    for (const row of rows) {
      const key = String(row.invoice_number ?? "").trim().toLowerCase();
      if (key && !latest.has(key)) latest.set(key, row);
    }
    let invoices = Array.from(latest.values());
    if (!options.includeClosed) invoices = invoices.filter((row) => (row.bulk_close_status ?? "PENDING") === "PENDING");

    const paymentRows = result.customer.memberIds.length
      ? await prisma.c1PaymentTransaction
          .findMany({
            where: { customerId: { in: result.customer.memberIds } },
            orderBy: { paymentDate: "desc" },
            select: { paymentId: true, invoiceNumber: true, amount: true, paymentDate: true, referenceNote: true },
          })
          .catch(() => [])
      : [];

    const paymentsByInvoice = new Map<string, Array<{ payment_id: string; amount: number; payment_date: string; reference_no: string }>>();
    for (const payment of paymentRows) {
      const key = String(payment.invoiceNumber).trim().toLowerCase();
      const list = paymentsByInvoice.get(key) ?? [];
      list.push({
        payment_id: payment.paymentId,
        amount: Number(payment.amount) || 0,
        payment_date: payment.paymentDate.toISOString().slice(0, 10),
        reference_no: payment.referenceNote ?? "",
      });
      paymentsByInvoice.set(key, list);
    }

    const mappedInvoices = invoices.map((row): CustomerInvoice => {
      const payments = paymentsByInvoice.get(String(row.invoice_number).trim().toLowerCase()) ?? [];
      const paidAmount = payments.reduce((sum, payment) => sum + payment.amount, 0);
      const outstanding = Number(row.outstanding_amount) || 0;
      return {
        invoice_id: String(row.id),
        customer_id: result.customer!.customerId,
        invoice_number: row.invoice_number,
        bl_number: row.mawb ?? undefined,
        description: row.job_number ?? undefined,
        due_date: row.due_date,
        amount: outstanding + paidAmount,
        paid_amount: paidAmount,
        remaining_amount: Math.max(outstanding - paidAmount, 0),
        payment_date: payments[0]?.payment_date,
        payment_status: outstanding - paidAmount <= 0 ? "PAID" : paidAmount > 0 ? "PARTIAL" : "UNPAID",
        bulk_close_status: row.bulk_close_status ?? "PENDING",
        created_at: row.created_at,
        payments,
      };
    });
    if (!options.overdueOnly) return mappedInvoices;
    const asOf = options.asOf ?? new Date().toISOString().slice(0, 10);
    return mappedInvoices.filter(
      (invoice) => invoice.bulk_close_status === "PENDING" && invoice.due_date < asOf && Number(invoice.remaining_amount ?? 0) > 0
    );
  } catch (error) {
    console.error(`Error querying Neon invoices for ${customerId}:`, error);
    throw error;
  }
}

export async function fetchCustomerTransactionsFromSupabase(customerId: string): Promise<CustomerTransactionItem[]> {
  try {
    const canonical = await resolveCanonicalCustomer(customerId);
    if (!canonical || !canonical.memberIds.length) return [];

    const [salesDocIds, outstandingDocIds] = await Promise.all([
      validatedDocumentIds("COMPANY_SALES_REPORT"),
      validatedDocumentIds("OUTSTANDING_REPORT"),
    ]);

    const transactions: CustomerTransactionItem[] = [];

    if (outstandingDocIds.length) {
      const [rawOutstandingPrimary, paymentRows] = await Promise.all([
        prisma.c1OutstandingStagingRow.findMany({
          where: {
            documentId: { in: outstandingDocIds },
            OR: [{ c1CustomerId: { in: canonical.memberIds } }, { customerId: { in: canonical.memberIds } }],
          },
          orderBy: [{ createdAt: "desc" }, { dueDate: "asc" }, { rowNumber: "asc" }],
        }),
        prisma.c1PaymentTransaction
          .findMany({
            where: { customerId: { in: canonical.memberIds } },
            orderBy: { paymentDate: "desc" },
            select: { paymentId: true, invoiceNumber: true, amount: true, paymentDate: true, referenceNote: true },
          })
          .catch(() => []),
      ]);
      const rawOutstanding =
        rawOutstandingPrimary.length || !canonical.customerName
          ? rawOutstandingPrimary
          : await prisma.c1OutstandingStagingRow.findMany({
              where: {
                documentId: { in: outstandingDocIds },
                customerName: { equals: canonical.customerName, mode: "insensitive" },
              },
              orderBy: [{ createdAt: "desc" }, { dueDate: "asc" }, { rowNumber: "asc" }],
            });

      const paymentsByInvoice = new Map<string, Array<{ payment_id: string; amount: number; payment_date: string; reference_no: string }>>();
      for (const payment of paymentRows) {
        const key = String(payment.invoiceNumber).trim().toLowerCase();
        const list = paymentsByInvoice.get(key) ?? [];
        list.push({
          payment_id: payment.paymentId,
          amount: Number(payment.amount) || 0,
          payment_date: payment.paymentDate.toISOString().slice(0, 10),
          reference_no: payment.referenceNote ?? "",
        });
        paymentsByInvoice.set(key, list);
      }

      const seenInvoices = new Set<string>();
      for (const row of rawOutstanding) {
        const invKey = String(row.invoiceNumber ?? "").trim().toLowerCase();
        if (invKey && seenInvoices.has(invKey)) continue;
        if (invKey) seenInvoices.add(invKey);

        const payments = paymentsByInvoice.get(invKey) ?? [];
        const paidAmount = payments.reduce((sum, p) => sum + p.amount, 0);
        const outstanding = numeric(row.outstandingAmount);
        const remaining = Math.max(outstanding - paidAmount, 0);
        const status: CustomerTransactionItem["status"] =
          remaining <= 0
            ? "PAID"
            : paidAmount > 0
              ? "PARTIAL"
              : "UNPAID";

        transactions.push({
          id: String(row.id),
          invoice_id: String(row.id),
          source: "OUTSTANDING_REPORT",
          invoice_number: String(row.invoiceNumber ?? ""),
          customer_name: String(row.customerName ?? canonical.customerName ?? ""),
          customer_id: canonical.customerId,
          code: String(row.invoiceNumber ?? ""),
          amount: outstanding + paidAmount,
          paid_amount: paidAmount,
          remaining_amount: remaining,
          date: row.dueDate.toISOString().slice(0, 10),
          due_date: row.dueDate.toISOString().slice(0, 10),
          job_number: row.jobNumber ? String(row.jobNumber) : null,
          mawb: row.mawb ? String(row.mawb) : null,
          status,
          payment_status: status,
        });
      }
    }

    if (salesDocIds.length) {
      const rawSalesPrimary = await prisma.c1CompanySalesStagingRow.findMany({
        where: {
          documentId: { in: salesDocIds },
          OR: [{ c1CustomerId: { in: canonical.memberIds } }, { customerId: { in: canonical.memberIds } }],
        },
        orderBy: [{ periodMonth: "desc" }, { rowNumber: "asc" }],
      });
      const rawSales =
        rawSalesPrimary.length || !canonical.customerName
          ? rawSalesPrimary
          : await prisma.c1CompanySalesStagingRow.findMany({
              where: {
                documentId: { in: salesDocIds },
                customerName: { equals: canonical.customerName, mode: "insensitive" },
              },
              orderBy: [{ periodMonth: "desc" }, { rowNumber: "asc" }],
            });

      for (const row of rawSales) {
        const totalCost = numeric(row.totalCost);
        const revenue = numeric(row.revenue);
        const period = row.periodMonth.toISOString().slice(0, 10);
        transactions.push({
          id: String(row.id),
          invoice_id: String(row.id),
          source: "COMPANY_SALES_REPORT",
          invoice_number: `SALES-${period.slice(0, 7)}-${row.rowNumber}`,
          customer_name: String(row.customerName ?? canonical.customerName ?? ""),
          customer_id: canonical.customerId,
          code: period.slice(0, 7),
          amount: revenue,
          date: period,
          due_date: period,
          status: "SALES",
          payment_status: "SALES",
          sub_total: numeric(row.truckingCost),
          vat: numeric(row.handlingCost),
          pph_23: numeric(row.storageCost),
          others_dip: numeric(row.otherOperationalCost),
          total_cost: totalCost,
          sales_profit: revenue - totalCost,
        });
      }
    }

    transactions.sort((a, b) => b.date.localeCompare(a.date));
    return transactions;
  } catch (error) {
    console.error(`Error querying customer transactions for ${customerId}:`, error);
    return [];
  }
}

export async function recordPaymentInSupabase(input: {
  customerId: string;
  invoiceNumber: string;
  amount: number;
  paymentDate: string;
  referenceNo: string;
  enteredBy: string;
}) {
  const invoices = await fetchInvoicesFromSupabase(input.customerId, { includeClosed: true });
  const invoice = invoices.find((item) => item.invoice_number.trim().toLowerCase() === input.invoiceNumber.trim().toLowerCase());
  if (!invoice) return { success: false as const, code: "INVOICE_NOT_FOUND", message: "Invoice tidak ditemukan pada data tervalidasi." };
  const remaining = Number(invoice.remaining_amount ?? invoice.amount);
  if (!Number.isFinite(input.amount) || input.amount <= 0)
    return { success: false as const, code: "INVALID_AMOUNT", message: "Nominal pembayaran harus lebih besar dari nol." };
  if (input.amount > remaining)
    return { success: false as const, code: "PAYMENT_EXCEEDS_OUTSTANDING", message: "Nominal pembayaran melebihi outstanding invoice." };

  try {
    const rawRes = await prisma.$queryRawUnsafe<Array<{ data: unknown }>>(
      "SELECT public.c1_record_payment($1::uuid, $2, $3::numeric, $4::date, $5, $6::uuid) AS data",
      String(invoice.customer_id),
      invoice.invoice_number,
      input.amount,
      input.paymentDate,
      input.referenceNo.trim(),
      input.enteredBy
    );
    return { success: true as const, payment: rawRes?.[0]?.data ?? null };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Payment write failed";
    const code = message.split(":", 1)[0];
    if (code === "PAYMENT_EXCEEDS_OUTSTANDING" || code === "INVALID_AMOUNT" || code === "INVALID_PAYMENT") {
      return { success: false as const, code, message: message.slice(code.length + 1).trim() };
    }
    throw error;
  }
}

/** Perform Bulk Close on C1 outstanding staging rows in Neon. */
export async function bulkCloseInvoicesInSupabase(customerId: string, invoiceIds?: string[]) {
  try {
    if (!invoiceIds || invoiceIds.length === 0 || invoiceIds.includes("ALL_PENDING")) {
      const count = await prisma.$executeRawUnsafe(
        `UPDATE public.c1_outstanding_staging_rows SET bulk_close_status = 'CLOSED' WHERE c1_customer_id::text = $1 OR customer_id::text = $1`,
        customerId
      );
      return { success: true, count: Number(count) || 0 };
    }

    const count = await prisma.$executeRawUnsafe(
      `UPDATE public.c1_outstanding_staging_rows SET bulk_close_status = 'CLOSED' WHERE (c1_customer_id::text = $1 OR customer_id::text = $1) AND id::text = ANY($2::text[])`,
      customerId,
      invoiceIds
    );
    return { success: true, count: Number(count) || 0 };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Bulk close failed";
    console.error("Neon bulk close exception:", error);
    return { success: false, error: message };
  }
}

export type CustomerPaymentTransaction = {
  payment_id: string;
  invoice_number: string;
  customer_id: string;
  amount: number;
  payment_date: string;
  reference_no: string;
  created_at: string;
  entered_by?: string | null;
};

export async function fetchRecentCustomerPaymentsFromSupabase(customerId: string, limit = 50): Promise<CustomerPaymentTransaction[]> {
  try {
    const canonical = await resolveCanonicalCustomer(customerId);
    const memberIds = canonical?.memberIds?.length ? canonical.memberIds : [customerId];

    const paymentRows = await prisma.c1PaymentTransaction.findMany({
      where: { customerId: { in: memberIds } },
      orderBy: { createdAt: "desc" },
      take: limit,
    });

    return paymentRows.map((row) => ({
      payment_id: row.paymentId,
      invoice_number: row.invoiceNumber,
      customer_id: row.customerId,
      amount: Number(row.amount) || 0,
      payment_date: row.paymentDate.toISOString().slice(0, 10),
      reference_no: row.referenceNote ?? "",
      created_at: row.createdAt.toISOString(),
      entered_by: row.recordedBy,
    }));
  } catch (error) {
    console.error("Error fetching recent payments from Neon:", error);
    return [];
  }
}
