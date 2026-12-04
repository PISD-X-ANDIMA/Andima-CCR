import { NextRequest, NextResponse } from "next/server";
import { getCcrProfile, canUseCcr } from "@/lib/server/authorization";
import { requireSession } from "@/lib/server/http";
import { prisma } from "@/lib/prisma";

type MacroPoint = { period_month: string; revenue: number; cost: number; sales_profit: number; total_outstanding: number };
type AlertRow = {
  id: string;
  days: number;
  client: string;
  due: string;
  amount: number;
  riskStatus?: string;
  branch?: string;
  branchCode?: string;
  picAssigned?: string | null;
  customerId?: string | null;
};
type MacroRpcResult = { summary: { revenue: number; cost: number; sales_profit: number; total_outstanding: number } | null; series: MacroPoint[]; alerts: AlertRow[] };
type TaxSummary = {
  tax_base_dpp: number;
  vat_amount: number;
  pph23_amount: number;
  other_tax_amount: number;
  dip_iata_amount: number;
  total_tax_paid: number;
};
type CostBreakdownItem = {
  customer_name: string;
  customer_code: string | null;
  revenue: number;
  tax_base_dpp: number;
  vat_amount: number;
  pph23_amount: number;
  other_tax_amount: number;
  dip_iata_amount: number;
  total_cost: number;
  share_pct: number;
};

function jsonError(message: string, status: number, code: string) {
  return NextResponse.json({ error: { code, message } }, {
    status,
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}

function monthStart(value: string) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value) ? `${value}-01` : null;
}

function nextMonthStart(value: string) {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + 1);
  return date.toISOString().slice(0, 10);
}

function noStore(response: NextResponse) {
  response.headers.set("Cache-Control", "no-store, max-age=0");
  return response;
}

function withTiming(response: NextResponse, startedAt: number, phases: Record<string, number>) {
  const total = Math.round(performance.now() - startedAt);
  response.headers.set("Server-Timing", [...Object.entries(phases).map(([name, duration]) => `${name};dur=${Math.round(duration)}`), `total;dur=${total}`].join(", "));
  response.headers.set("X-Analytics-Duration-Ms", String(total));
  return response;
}

export async function GET(request: NextRequest) {
  const startedAt = performance.now();
  const authStarted = performance.now();
  const session = await requireSession();
  const authDuration = performance.now() - authStarted;
  if (session.error || !session.user) return withTiming(jsonError("Authentication is required.", 401, "UNAUTHENTICATED"), startedAt, { auth: authDuration });

  const profile = await getCcrProfile(session.client, session.user.id, { includeOrgDetails: false });
  if (!canUseCcr(profile)) {
    return withTiming(jsonError("Sales Overview is limited to staff and management users.", 403, "FORBIDDEN"), startedAt, { auth: performance.now() - authStarted });
  }
  const role = profile.resolved_role;

  const params = request.nextUrl.searchParams;
  const endParam = params.get("end_period");
  const startParam = params.get("start_period");
  const today = new Date();
  const defaultEnd = `${today.getUTCFullYear()}-${String(today.getUTCMonth() + 1).padStart(2, "0")}`;
  const endPeriod = endParam ?? defaultEnd;
  const endDate = monthStart(endPeriod);
  if (!endDate) return withTiming(jsonError("end_period must use YYYY-MM format.", 400, "INVALID_PERIOD"), startedAt, { auth: performance.now() - authStarted });

  const defaultStartDate = new Date(`${endDate}T00:00:00Z`);
  defaultStartDate.setUTCMonth(defaultStartDate.getUTCMonth() - 2);
  const defaultStart = `${defaultStartDate.getUTCFullYear()}-${String(defaultStartDate.getUTCMonth() + 1).padStart(2, "0")}`;
  const startPeriod = startParam ?? defaultStart;
  const startDate = monthStart(startPeriod);
  if (!startDate || startDate > endDate) return withTiming(jsonError("start_period must be before or equal to end_period.", 400, "INVALID_PERIOD"), startedAt, { auth: performance.now() - authStarted });

  const endDateExclusive = nextMonthStart(endDate);
  const startMonthDate = new Date(`${startDate}T00:00:00.000Z`);
  const endMonthDateExclusive = new Date(`${endDateExclusive}T00:00:00.000Z`);
  const rpcStarted = performance.now();
  let rpcData: unknown;
  let rpcError: { message?: string } | null = null;
  let costBreakdown: CostBreakdownItem[] = [];
  let taxSummary: TaxSummary = {
    tax_base_dpp: 0,
    vat_amount: 0,
    pph23_amount: 0,
    other_tax_amount: 0,
    dip_iata_amount: 0,
    total_tax_paid: 0,
  };

  try {
    const [rawRes, groupedCosts] = await Promise.all([
      prisma.$queryRawUnsafe<any[]>(
        "SELECT public.c1_get_sales_overview_analytics($1::date, $2::date) as data",
        startDate,
        endDateExclusive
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

    if (rawRes?.[0]?.data) {
      rpcData = rawRes[0].data;
    } else {
      throw new Error("No data returned from Prisma query");
    }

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
    costBreakdown = mappedRows.map((item) => ({
      ...item,
      share_pct: totalCostAll > 0 ? Number(((item.total_cost / totalCostAll) * 100).toFixed(2)) : 0,
    }));

    const vatTotal = costBreakdown.reduce((sum, item) => sum + item.vat_amount, 0);
    const pph23Total = costBreakdown.reduce((sum, item) => sum + item.pph23_amount, 0);
    const otherTotal = costBreakdown.reduce((sum, item) => sum + item.other_tax_amount, 0);
    const dipTotal = costBreakdown.reduce((sum, item) => sum + item.dip_iata_amount, 0);
    taxSummary = {
      tax_base_dpp: costBreakdown.reduce((sum, item) => sum + item.tax_base_dpp, 0),
      vat_amount: vatTotal,
      pph23_amount: pph23Total,
      other_tax_amount: otherTotal,
      dip_iata_amount: dipTotal,
      total_tax_paid: vatTotal + pph23Total + otherTotal,
    };
  } catch (error) {
    console.error("Sales Overview analytics Prisma query failed", error instanceof Error ? error.message : error);
    rpcError = { message: error instanceof Error ? error.message : "Analytics database unavailable" };
  }
  const rpcDuration = performance.now() - rpcStarted;
  if (rpcError || !rpcData) return withTiming(noStore(jsonError("Unable to load Sales Overview data.", 503, "DATABASE_ERROR")), startedAt, { auth: performance.now() - authStarted, rpc: rpcDuration });

  const mappingStarted = performance.now();
  const result = rpcData as MacroRpcResult;
  const response = NextResponse.json({
    data: {
      period: { start_period: startPeriod, end_period: endPeriod },
      summary: result.summary ?? null,
      series: result.series ?? [],
      alerts: result.alerts ?? [],
      taxSummary,
      costBreakdown,
      branches: [],
      meta: { source: "c1_staging", validation_status: "validated", can_upload: role === "MANAGEMENT" },
    },
  });
  const mappingDuration = performance.now() - mappingStarted;
  return withTiming(noStore(response), startedAt, { auth: performance.now() - authStarted - rpcDuration - mappingDuration, rpc: rpcDuration, mapping: mappingDuration });
}
