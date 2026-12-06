import "server-only";
import { prisma } from "@/lib/prisma";

type RawMacroSummary = {
  revenue?: number | null;
  cost?: number | null;
  sales_profit?: number | null;
  total_outstanding?: number | null;
};

type RawMacroPoint = {
  period_month: string;
  revenue?: number | null;
  cost?: number | null;
  sales_profit?: number | null;
  total_outstanding?: number | null;
};

type RawMacroRpcResult = {
  summary?: RawMacroSummary | null;
  series?: RawMacroPoint[] | null;
};

export interface MidPeriodRangeOk {
  ok: true;
  startPeriod: string;
  endPeriod: string;
  startDate: string;
  endDateExclusive: string;
}

export interface MidPeriodRangeError {
  ok: false;
  code: "INVALID_PERIOD";
  message: string;
}

export type MidPeriodRangeResult = MidPeriodRangeOk | MidPeriodRangeError;

export interface MidSalesOverviewSummary {
  revenue: number;
  cost: number;
  cogs: number;
  profit: number;
  outstanding: number;
}

export interface MidSalesOverviewTrendPoint {
  period_month: string;
  revenue: number;
  cost: number;
  cogs: number;
  profit: number;
  outstanding: number;
}

export interface MidSalesOverviewAnalyticsResult {
  period: { start_period: string; end_period: string };
  summary: MidSalesOverviewSummary;
  series: MidSalesOverviewTrendPoint[];
}

export interface MidTaxSummary {
  tax_base_dpp: number;
  vat_amount: number;
  pph23_amount: number;
  other_tax_amount: number;
  dip_iata_amount: number;
  total_tax_paid: number;
}

export interface MidCustomerCostShareItem {
  customer_name: string;
  customer_code: string | null;
  total_cost: number;
  share_pct: number;
}

export interface MidCustomerCostItem extends MidCustomerCostShareItem {
  revenue: number;
  tax_base_dpp: number;
  vat_amount: number;
  pph23_amount: number;
  other_tax_amount: number;
  dip_iata_amount: number;
}

export interface MidFinanceOverviewResult {
  period: { start_period: string; end_period: string };
  summary: MidSalesOverviewSummary;
  taxSummary: MidTaxSummary;
  charts: {
    salesCostTrend: MidSalesOverviewTrendPoint[];
    companyCostShare: MidCustomerCostShareItem[];
    costComparisonPerCustomer: MidCustomerCostItem[];
  };
}

function monthStart(value: string): string | null {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value) ? `${value}-01` : null;
}

function nextMonthStart(value: string): string {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + 1);
  return date.toISOString().slice(0, 10);
}

export function parseMidPeriodRange(startParam: string | null, endParam: string | null): MidPeriodRangeResult {
  const today = new Date();
  const defaultEnd = `${today.getUTCFullYear()}-${String(today.getUTCMonth() + 1).padStart(2, "0")}`;
  const endPeriod = endParam ?? defaultEnd;
  const endDate = monthStart(endPeriod);
  if (!endDate) {
    return { ok: false, code: "INVALID_PERIOD", message: "end_period must use YYYY-MM format." };
  }

  const defaultStartDate = new Date(`${endDate}T00:00:00Z`);
  defaultStartDate.setUTCMonth(defaultStartDate.getUTCMonth() - 2);
  const defaultStart = `${defaultStartDate.getUTCFullYear()}-${String(defaultStartDate.getUTCMonth() + 1).padStart(2, "0")}`;
  const startPeriod = startParam ?? defaultStart;
  const startDate = monthStart(startPeriod);
  if (!startDate || startDate > endDate) {
    return { ok: false, code: "INVALID_PERIOD", message: "start_period must be before or equal to end_period." };
  }

  return {
    ok: true,
    startPeriod,
    endPeriod,
    startDate,
    endDateExclusive: nextMonthStart(endDate),
  };
}

export async function resolveMidPeriodRange(
  startParam: string | null,
  endParam: string | null
): Promise<MidPeriodRangeResult> {
  if (startParam === null && endParam === null) {
    try {
      const latest = await prisma.c1CompanySalesStagingRow.aggregate({
        where: { document: { validationStatus: "validated" } },
        _max: { periodMonth: true },
      });
      const maxDate = latest?._max?.periodMonth;
      if (maxDate) {
        const parsedMax = maxDate instanceof Date ? maxDate : new Date(maxDate);
        if (!Number.isNaN(parsedMax.getTime())) {
          const latestEnd = `${parsedMax.getUTCFullYear()}-${String(parsedMax.getUTCMonth() + 1).padStart(2, "0")}`;
          return parseMidPeriodRange(null, latestEnd);
        }
      }
    } catch {
      // Fall back to current UTC month if metadata lookup fails
    }
  }
  return parseMidPeriodRange(startParam, endParam);
}

function mapRpcToSummaryAndSeries(rpcData: RawMacroRpcResult): {
  summary: MidSalesOverviewSummary;
  series: MidSalesOverviewTrendPoint[];
} {
  const summaryRaw = rpcData.summary ?? {};
  const summaryCost = Number(summaryRaw.cost ?? 0);
  const summary: MidSalesOverviewSummary = {
    revenue: Number(summaryRaw.revenue ?? 0),
    cost: summaryCost,
    cogs: summaryCost,
    profit: Number(summaryRaw.sales_profit ?? 0),
    outstanding: Number(summaryRaw.total_outstanding ?? 0),
  };

  const series: MidSalesOverviewTrendPoint[] = (rpcData.series ?? []).map((point) => {
    const pointCost = Number(point.cost ?? 0);
    return {
      period_month: point.period_month,
      revenue: Number(point.revenue ?? 0),
      cost: pointCost,
      cogs: pointCost,
      profit: Number(point.sales_profit ?? 0),
      outstanding: Number(point.total_outstanding ?? 0),
    };
  });

  return { summary, series };
}

export async function fetchMidSalesOverviewAnalytics(
  startParam: string | null,
  endParam: string | null
): Promise<MidSalesOverviewAnalyticsResult> {
  const parsed = await resolveMidPeriodRange(startParam, endParam);
  if (!parsed.ok) {
    throw new Error(parsed.message);
  }

  let rpcData: RawMacroRpcResult | null = null;
  let rpcError: string | null = null;

  try {
    const rawRes = await prisma.$queryRawUnsafe<Array<{ data?: RawMacroRpcResult }>>(
      "SELECT public.c1_get_sales_overview_analytics($1::date, $2::date) as data",
      parsed.startDate,
      parsed.endDateExclusive
    );
    rpcData = rawRes?.[0]?.data ?? null;
    if (!rpcData) {
      rpcError = "No data returned from Prisma query";
    }
  } catch (error) {
    rpcError = error instanceof Error ? error.message : "Analytics database unavailable";
  }

  if (rpcError || !rpcData) {
    throw new Error(rpcError || "Unable to load Sales Overview data.");
  }

  const { summary, series } = mapRpcToSummaryAndSeries(rpcData);

  return {
    period: {
      start_period: parsed.startPeriod,
      end_period: parsed.endPeriod,
    },
    summary,
    series,
  };
}

export async function fetchMidFinanceOverview(
  startParam: string | null,
  endParam: string | null
): Promise<MidFinanceOverviewResult> {
  const parsed = await resolveMidPeriodRange(startParam, endParam);
  if (!parsed.ok) {
    throw new Error(parsed.message);
  }

  const startMonthDate = new Date(`${parsed.startDate}T00:00:00.000Z`);
  const endMonthDateExclusive = new Date(`${parsed.endDateExclusive}T00:00:00.000Z`);

  const [rawRes, groupedCosts] = await Promise.all([
    prisma.$queryRawUnsafe<Array<{ data?: RawMacroRpcResult }>>(
      "SELECT public.c1_get_sales_overview_analytics($1::date, $2::date) as data",
      parsed.startDate,
      parsed.endDateExclusive
    ),
    prisma.c1CompanySalesStagingRow.groupBy({
      by: ["customerName"],
      where: {
        periodMonth: { gte: startMonthDate, lt: endMonthDateExclusive },
        document: { validationStatus: "validated" },
      },
      _sum: {
        revenue: true,
        truckingCost: true,
        handlingCost: true,
        storageCost: true,
        otherOperationalCost: true,
        totalCost: true,
      },
    }),
  ]);

  const rpcData = rawRes?.[0]?.data ?? null;
  if (!rpcData) {
    throw new Error("No data returned from Prisma query");
  }

  const { summary, series } = mapRpcToSummaryAndSeries(rpcData);

  const mappedRows = groupedCosts
    .map((row) => {
      const revenue = Number(row._sum?.revenue ?? 0);
      const taxBaseDpp = Number(row._sum?.truckingCost ?? 0);
      const vatAmount = Number(row._sum?.handlingCost ?? 0);
      const pph23Amount = Number(row._sum?.storageCost ?? 0);
      const otherTaxAmount = Number(row._sum?.otherOperationalCost ?? 0);
      const dipIataAmount = 0;
      const computedTotal = taxBaseDpp + vatAmount + pph23Amount + otherTaxAmount + dipIataAmount;
      const totalCost = Number(row._sum?.totalCost ?? computedTotal);
      return {
        customer_name: row.customerName,
        customer_code: null as string | null,
        revenue,
        tax_base_dpp: taxBaseDpp,
        vat_amount: vatAmount,
        pph23_amount: pph23Amount,
        other_tax_amount: otherTaxAmount,
        dip_iata_amount: dipIataAmount,
        total_cost: totalCost,
        share_pct: 0,
      };
    })
    .sort((a, b) => Math.abs(b.total_cost) - Math.abs(a.total_cost));

  const totalCostAll = mappedRows.reduce((sum, item) => sum + item.total_cost, 0);
  const costComparisonPerCustomer: MidCustomerCostItem[] = mappedRows.map((item) => ({
    ...item,
    share_pct: totalCostAll > 0 ? Number(((item.total_cost / totalCostAll) * 100).toFixed(2)) : 0,
  }));

  const companyCostShare: MidCustomerCostShareItem[] = costComparisonPerCustomer.map((item) => ({
    customer_name: item.customer_name,
    customer_code: item.customer_code,
    total_cost: item.total_cost,
    share_pct: item.share_pct,
  }));

  const vatTotal = costComparisonPerCustomer.reduce((sum, item) => sum + item.vat_amount, 0);
  const pph23Total = costComparisonPerCustomer.reduce((sum, item) => sum + item.pph23_amount, 0);
  const otherTotal = costComparisonPerCustomer.reduce((sum, item) => sum + item.other_tax_amount, 0);
  const dipTotal = costComparisonPerCustomer.reduce((sum, item) => sum + item.dip_iata_amount, 0);

  return {
    period: {
      start_period: parsed.startPeriod,
      end_period: parsed.endPeriod,
    },
    summary,
    taxSummary: {
      tax_base_dpp: costComparisonPerCustomer.reduce((sum, item) => sum + item.tax_base_dpp, 0),
      vat_amount: vatTotal,
      pph23_amount: pph23Total,
      other_tax_amount: otherTotal,
      dip_iata_amount: dipTotal,
      total_tax_paid: vatTotal + pph23Total + otherTotal,
    },
    charts: {
      salesCostTrend: series,
      companyCostShare,
      costComparisonPerCustomer,
    },
  };
}
