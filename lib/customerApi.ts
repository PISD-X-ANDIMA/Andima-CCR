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
  startPeriod?: string | null;
  endPeriod?: string | null;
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

function parsePeriodRange(startPeriod?: string | null, endPeriod?: string | null) {
  const periodRegex = /^\d{4}-\d{2}$/;
  if (!startPeriod || !endPeriod || !periodRegex.test(startPeriod) || !periodRegex.test(endPeriod)) {
    return null;
  }
  const [sYear, sMonth] = startPeriod.split("-").map(Number);
  const [eYear, eMonth] = endPeriod.split("-").map(Number);
  const startDate = new Date(Date.UTC(sYear, sMonth - 1, 1));
  const endDate = new Date(Date.UTC(eYear, eMonth, 0, 23, 59, 59, 999));
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) return null;
  return startDate <= endDate ? { startDate, endDate, startPeriod, endPeriod } : { startDate: endDate, endDate: startDate, startPeriod: endPeriod, endPeriod: startPeriod };
}

/** Fetch company-level customer analytics from the validated C1 routine in Neon. */
export async function fetchCustomerAnalytics(options: CustomerAnalyticsQuery = {}) {
  try {
    const periodRange = parsePeriodRange(options.startPeriod, options.endPeriod);
    if (periodRange) {
      const [baseRes, salesRows, outstandingRows] = await Promise.all([
        prisma.$queryRawUnsafe<Array<{ data: unknown }>>(
          "SELECT public.c1_get_customer_analytics($1, $2, $3, $4, $5, $6::integer, $7::integer) as data",
          options.branch ?? null,
          options.search ?? "",
          options.paymentCycle ?? "",
          options.sortBy ?? "sales_profit",
          options.sortOrder ?? "desc",
          1,
          1000
        ),
        prisma.c1CompanySalesStagingRow.findMany({
          where: {
            periodMonth: { gte: periodRange.startDate, lte: periodRange.endDate },
            document: { validationStatus: "validated" },
          },
          select: {
            c1CustomerId: true,
            customerId: true,
            customerName: true,
            revenue: true,
            totalCost: true,
          },
        }),
        prisma.c1OutstandingStagingRow.findMany({
          where: {
            dueDate: { gte: periodRange.startDate, lte: periodRange.endDate },
            document: { validationStatus: "validated" },
          },
          select: {
            c1CustomerId: true,
            customerId: true,
            customerName: true,
            invoiceNumber: true,
            outstandingAmount: true,
            dueDate: true,
          },
        }),
      ]);

      const baseData = baseRes?.[0]?.data as { customers?: CustomerAnalyticsItem[]; kpi?: unknown } | undefined;
      const baseCustomers = Array.isArray(baseData?.customers) ? baseData.customers : [];
      const baseKpi = normalizeCustomerAnalyticsKpi(baseData?.kpi);

      const salesByKey = new Map<string, { revenue: number; cost: number }>();
      const addSales = (key: string, rev: number, cost: number) => {
        const cur = salesByKey.get(key) ?? { revenue: 0, cost: 0 };
        cur.revenue += rev;
        cur.cost += cost;
        salesByKey.set(key, cur);
      };

      let periodRevenue = 0;
      let periodCost = 0;
      for (const row of salesRows) {
        const rev = Number(row.revenue) || 0;
        const cost = Number(row.totalCost) || 0;
        periodRevenue += rev;
        periodCost += cost;
        if (row.c1CustomerId) addSales(`id:${row.c1CustomerId}`, rev, cost);
        if (row.customerId) addSales(`id:${row.customerId}`, rev, cost);
        if (row.customerName) addSales(`name:${companyNameKey(row.customerName)}`, rev, cost);
      }

      const todayMs = Date.now();
      const outByKey = new Map<string, { outstanding: number; invoices: Set<string> }>();
      const addOut = (key: string, amount: number, inv: string) => {
        const cur = outByKey.get(key) ?? { outstanding: 0, invoices: new Set<string>() };
        cur.outstanding += amount;
        if (inv) cur.invoices.add(inv);
        outByKey.set(key, cur);
      };

      let periodOutstanding = 0;
      let periodOverdueOutstanding = 0;
      for (const row of outstandingRows) {
        const amt = Number(row.outstandingAmount) || 0;
        periodOutstanding += amt;
        if (row.dueDate.getTime() < todayMs) {
          periodOverdueOutstanding += amt;
        }
        if (row.c1CustomerId) addOut(`id:${row.c1CustomerId}`, amt, row.invoiceNumber);
        if (row.customerId) addOut(`id:${row.customerId}`, amt, row.invoiceNumber);
        if (row.customerName) addOut(`name:${companyNameKey(row.customerName)}`, amt, row.invoiceNumber);
      }

      const filteredCustomers: CustomerAnalyticsItem[] = [];
      for (const cust of baseCustomers) {
        const candidateKeys = [
          cust.company_group_id ? `id:${cust.company_group_id}` : null,
          cust.customer_id ? `id:${cust.customer_id}` : null,
          cust.id ? `id:${cust.id}` : null,
          cust.customer_name ? `name:${companyNameKey(cust.customer_name)}` : null,
        ].filter((k): k is string => Boolean(k));

        let salesAgg: { revenue: number; cost: number } | undefined;
        let outAgg: { outstanding: number; invoices: Set<string> } | undefined;
        for (const key of candidateKeys) {
          if (!salesAgg && salesByKey.has(key)) salesAgg = salesByKey.get(key);
          if (!outAgg && outByKey.has(key)) outAgg = outByKey.get(key);
        }

        if (!salesAgg && !outAgg) continue;

        const revenue = salesAgg?.revenue ?? 0;
        const cost = salesAgg?.cost ?? 0;
        const salesProfit = revenue - cost;
        const totalOutstanding = outAgg?.outstanding ?? 0;
        const activeInvoices = outAgg?.invoices.size ?? 0;

        filteredCustomers.push({
          ...cust,
          revenue,
          cost,
          current_month_cost: cost,
          sales_profit: salesProfit,
          total_outstanding: totalOutstanding,
          active_invoices_count: activeInvoices,
        });
      }

      const sortBy = options.sortBy ?? "sales_profit";
      const asc = options.sortOrder === "asc";
      filteredCustomers.sort((a, b) => {
        if (sortBy === "customer_name") {
          return asc
            ? (a.customer_name || "").localeCompare(b.customer_name || "")
            : (b.customer_name || "").localeCompare(a.customer_name || "");
        }
        const valA = (sortBy === "cost" ? a.cost : sortBy === "total_outstanding" ? a.total_outstanding : a.sales_profit) ?? 0;
        const valB = (sortBy === "cost" ? b.cost : sortBy === "total_outstanding" ? b.total_outstanding : b.sales_profit) ?? 0;
        return asc ? valA - valB : valB - valA;
      });

      const page = Math.max(1, options.page ?? 1);
      const limit = Math.max(1, options.limit ?? 10);
      const pagedCustomers = filteredCustomers.slice((page - 1) * limit, page * limit);

      return {
        customers: pagedCustomers,
        kpi: {
          ...baseKpi,
          totalCustomers: filteredCustomers.length,
          totalActiveCustomers: filteredCustomers.length,
          totalRevenue: periodRevenue,
          totalCost: periodCost,
          currentMonthCost: periodCost,
          currentMonthSalesProfit: periodRevenue - periodCost,
          totalOutstanding: periodOutstanding,
          overdueOutstanding: periodOverdueOutstanding,
          period: `${periodRange.startPeriod} - ${periodRange.endPeriod}`,
        },
        totalItems: filteredCustomers.length,
        fromDb: true,
      };
    }

    const [rawRes, a1Customers] = await Promise.all([
      prisma.$queryRawUnsafe<Array<{ data: unknown }>>(
        "SELECT public.c1_get_customer_analytics($1, $2, $3, $4, $5, $6::integer, $7::integer) as data",
        options.branch ?? null,
        "",
        options.paymentCycle ?? "",
        options.sortBy ?? "sales_profit",
        options.sortOrder ?? "desc",
        1,
        1000
      ),
      prisma.a1Customer
        .findMany({
          where: { deletedAt: null },
          select: {
            id: true,
            companyName: true,
            companyCode: true,
            address: true,
            picName: true,
            picPhone: true,
          },
        })
        .catch(() => []),
    ]);
    const data = rawRes?.[0]?.data;
    if (data && typeof data === "object" && Array.isArray((data as { customers?: unknown }).customers)) {
      const result = data as { customers: CustomerAnalyticsItem[]; kpi?: unknown; total_items?: number };
      const normalizedKpi = normalizeCustomerAnalyticsKpi(result.kpi);
      const totalRevenue = normalizedKpi.totalRevenue ?? 0;
      const totalCost = normalizedKpi.totalCost ?? 0;

      const mergedCustomers = [...result.customers];
      const existingIds = new Set<string>();
      const existingNames = new Set<string>();
      for (const c of mergedCustomers) {
        if (c.id) existingIds.add(String(c.id));
        if (c.customer_id) existingIds.add(String(c.customer_id));
        if (c.company_group_id) existingIds.add(String(c.company_group_id));
        if (c.customer_name) existingNames.add(companyNameKey(c.customer_name));
      }

      for (const a1 of a1Customers) {
        const nameKey = companyNameKey(a1.companyName);
        if (existingIds.has(a1.id) || (nameKey && existingNames.has(nameKey))) continue;
        mergedCustomers.push({
          id: a1.id,
          company_group_id: a1.id,
          customer_id: a1.id,
          customer_code: a1.companyCode ?? null,
          customer_codes: a1.companyCode ? [a1.companyCode] : [],
          customer_name: a1.companyName,
          npwp: "-",
          location_detail: a1.address ?? "-",
          branch: "Tidak ditentukan",
          branch_office_badge: "Tidak ditentukan",
          sales_profit: 0,
          revenue: 0,
          sales_profit_trend: "flat",
          cost: 0,
          current_month_cost: 0,
          total_outstanding: 0,
          dso_days: 0,
          credit_limit: 0,
          payment_accuracy: 100,
          active_invoices_count: 0,
          dso_trend: { may_2026: 0, june_2026: 0, july_2026: 0 },
          pic: { name: a1.picName ?? "-", phone: a1.picPhone ?? "-" },
          connected_routes: [],
        });
      }

      const searchTerm = (options.search ?? "").trim().toLowerCase();
      const filtered = searchTerm
        ? mergedCustomers.filter(
            (c) =>
              (c.customer_name || "").toLowerCase().includes(searchTerm) ||
              (c.customer_code || "").toLowerCase().includes(searchTerm) ||
              (c.npwp || "").toLowerCase().includes(searchTerm) ||
              String(c.id || "").toLowerCase().includes(searchTerm) ||
              String(c.company_group_id || "").toLowerCase().includes(searchTerm)
          )
        : mergedCustomers;

      const sortBy = options.sortBy ?? "sales_profit";
      const asc = options.sortOrder === "asc";
      filtered.sort((a, b) => {
        if (sortBy === "customer_name") {
          return asc
            ? (a.customer_name || "").localeCompare(b.customer_name || "")
            : (b.customer_name || "").localeCompare(a.customer_name || "");
        }
        const valA = (sortBy === "cost" ? a.cost : sortBy === "total_outstanding" ? a.total_outstanding : a.sales_profit) ?? 0;
        const valB = (sortBy === "cost" ? b.cost : sortBy === "total_outstanding" ? b.total_outstanding : b.sales_profit) ?? 0;
        return asc ? valA - valB : valB - valA;
      });

      const page = Math.max(1, options.page ?? 1);
      const limit = Math.max(1, options.limit ?? 5);
      const paged = filtered.slice((page - 1) * limit, page * limit);
      const totalCustomerCount = a1Customers.length > 0 ? Math.max(a1Customers.length, mergedCustomers.length) : mergedCustomers.length;

      return {
        customers: paged,
        kpi: {
          ...normalizedKpi,
          totalCustomers: totalCustomerCount,
          totalActiveCustomers: totalCustomerCount,
          currentMonthCost: totalCost,
          currentMonthSalesProfit: totalRevenue - totalCost,
        },
        totalItems: filtered.length,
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
export async function fetchCustomerAnalyticsItem(customerId: string) {
  const result = await fetchCustomerAnalytics({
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
  const canonicalResult = await fetchCustomerAnalytics({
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
export async function fetchCustomerCodeDetail(customerId: string, code: string): Promise<CustomerCodeDetail | null> {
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
export async function fetchInvoices(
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

export async function fetchCustomerTransactions(customerId: string): Promise<CustomerTransactionItem[]> {
  try {
    const canonical = await resolveCanonicalCustomer(customerId);
    if (!canonical || !canonical.memberIds.length) return [];

    const [salesDocIds, outstandingDocIds] = await Promise.all([
      validatedDocumentIds("COMPANY_SALES_REPORT"),
      validatedDocumentIds("OUTSTANDING_REPORT"),
    ]);

    const memberCodeMap = new Map<string, string | null>();
    let primaryCompanyCode: string | null = null;
    for (const member of canonical.members) {
      const code = member.customer_code ?? null;
      memberCodeMap.set(member.customer_id, code);
      if (!primaryCompanyCode && code) primaryCompanyCode = code;
    }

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
          customer_code: memberCodeMap.get(String(row.c1CustomerId ?? row.customerId ?? "")) ?? primaryCompanyCode,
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
          customer_code: memberCodeMap.get(String(row.c1CustomerId ?? row.customerId ?? "")) ?? primaryCompanyCode,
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

export async function recordPayment(input: {
  customerId: string;
  invoiceNumber: string;
  amount: number;
  paymentDate: string;
  referenceNo: string;
  enteredBy: string;
}) {
  const invoices = await fetchInvoices(input.customerId, { includeClosed: true });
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
export async function bulkCloseInvoices(customerId: string, invoiceIds?: string[]) {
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

export async function fetchRecentCustomerPayments(customerId: string, limit = 50): Promise<CustomerPaymentTransaction[]> {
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

export async function fetchCustomerFullData(customerId: string) {
  const canonical = await resolveCanonicalCustomer(customerId);
  const memberIds = canonical?.memberIds?.length ? canonical.memberIds : [customerId];

  const companyRow = await prisma.a1Customer.findFirst({
    where: { id: { in: memberIds } },
    select: {
      id: true,
      companyName: true,
      companyCode: true,
      address: true,
      picName: true,
      picPhone: true,
    },
  });

  if (!companyRow && !canonical) return null;

  const [salesDocIds, outDocIds] = await Promise.all([
    validatedDocumentIds("COMPANY_SALES_REPORT"),
    validatedDocumentIds("OUTSTANDING_REPORT"),
  ]);

  const [salesRaw, outRaw, docs] = await Promise.all([
    salesDocIds.length
      ? prisma.c1CompanySalesStagingRow.findMany({
          where: {
            documentId: { in: salesDocIds },
            OR: [{ c1CustomerId: { in: memberIds } }, { customerId: { in: memberIds } }],
          },
          orderBy: [{ periodMonth: "desc" }, { rowNumber: "asc" }],
        })
      : Promise.resolve([]),
    outDocIds.length
      ? prisma.c1OutstandingStagingRow.findMany({
          where: {
            documentId: { in: outDocIds },
            OR: [{ c1CustomerId: { in: memberIds } }, { customerId: { in: memberIds } }],
          },
          orderBy: [{ dueDate: "desc" }, { rowNumber: "asc" }],
        })
      : Promise.resolve([]),
    prisma.c1DocumentUpload.findMany({
      where: { id: { in: [...salesDocIds, ...outDocIds] } },
      select: { id: true, fileName: true },
    }),
  ]);

  const docNameMap = new Map(docs.map((d) => [d.id, d.fileName]));

  return {
    company: {
      id: companyRow?.id ?? canonical?.customerId ?? customerId,
      company_name: companyRow?.companyName ?? canonical?.customerName ?? "Unknown Company",
      company_code: companyRow?.companyCode ?? canonical?.members.find((m) => m.customer_code)?.customer_code ?? null,
      address: companyRow?.address ?? null,
      pic_name: companyRow?.picName ?? null,
      pic_phone: companyRow?.picPhone ?? null,
    },
    sales_rows: salesRaw.map((r) => {
      const revenue = numeric(r.revenue);
      const totalCost = numeric(r.totalCost);
      return {
        id: r.id,
        document_id: r.documentId,
        document_name: docNameMap.get(r.documentId) ?? r.documentId,
        row_number: r.rowNumber,
        period_month: r.periodMonth.toISOString().slice(0, 10),
        customer_name: r.customerName,
        revenue,
        sub_total: numeric(r.truckingCost),
        vat: numeric(r.handlingCost),
        pph_23: numeric(r.storageCost),
        others_dip: numeric(r.otherOperationalCost),
        total_cost: totalCost,
        sales_profit: revenue - totalCost,
      };
    }),
    outstanding_rows: outRaw.map((r) => ({
      id: r.id,
      document_id: r.documentId,
      document_name: docNameMap.get(r.documentId) ?? r.documentId,
      row_number: r.rowNumber,
      invoice_number: r.invoiceNumber,
      customer_name: r.customerName,
      job_number: r.jobNumber,
      mawb: r.mawb,
      outstanding_amount: numeric(r.outstandingAmount),
      due_date: r.dueDate.toISOString().slice(0, 10),
      create_date: r.createDate ? r.createDate.toISOString().slice(0, 10) : null,
    })),
  };
}
