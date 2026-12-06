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

  return {
    period: {
      start_period: parsed.startPeriod,
      end_period: parsed.endPeriod,
    },
    summary,
    series,
  };
}
