import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

function loadTs(path, mocks = {}) {
  const exports = {};
  const mergedMocks = {
    "server-only": {},
    "@/lib/prisma": { prisma: {} },
    ...mocks,
  };
  const code = ts.transpileModule(read(path), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;

  vm.runInNewContext(code, {
    module: { exports },
    exports,
    URL,
    Date,
    Math,
    Number,
    String,
    Array,
    Object,
    console,
    require(id) {
      if (id in mergedMocks) return mergedMocks[id];
      throw new Error(`Unexpected require: ${id}`);
    },
  });
  return exports;
}

test("resolveMidPeriodRange defaults to latest validated 3-month window when params are omitted", async () => {
  const mod = loadTs("lib/server/midSalesOverviewApi.ts", {
    "@/lib/prisma": {
      prisma: {
        c1CompanySalesStagingRow: {
          aggregate: async () => ({ _max: { periodMonth: new Date("2026-08-01T00:00:00.000Z") } }),
        },
      },
    },
  });

  assert.equal(typeof mod.resolveMidPeriodRange, "function");
  const resolved = await mod.resolveMidPeriodRange(null, null);
  assert.deepEqual(JSON.parse(JSON.stringify(resolved)), {
    ok: true,
    startPeriod: "2026-06",
    endPeriod: "2026-08",
    startDate: "2026-06-01",
    endDateExclusive: "2026-09-01",
  });
});

test("resolveMidPeriodRange falls back to current UTC month when no validated rows exist", async () => {
  const mod = loadTs("lib/server/midSalesOverviewApi.ts", {
    "@/lib/prisma": {
      prisma: {
        c1CompanySalesStagingRow: {
          aggregate: async () => ({ _max: { periodMonth: null } }),
        },
      },
    },
  });

  const today = new Date();
  const expectedEnd = `${today.getUTCFullYear()}-${String(today.getUTCMonth() + 1).padStart(2, "0")}`;
  const resolved = await mod.resolveMidPeriodRange(null, null);
  assert.equal(resolved.ok, true);
  assert.equal(resolved.endPeriod, expectedEnd);
});

test("fetchMidSalesOverviewAnalytics includes cogs equal to cost in summary and series", async () => {
  const mod = loadTs("lib/server/midSalesOverviewApi.ts", {
    "@/lib/prisma": {
      prisma: {
        c1CompanySalesStagingRow: {
          aggregate: async () => ({ _max: { periodMonth: new Date("2026-08-01T00:00:00.000Z") } }),
        },
        $queryRawUnsafe: async () => [
          {
            data: {
              summary: { revenue: 1000, cost: 650, sales_profit: 350, total_outstanding: 200 },
              series: [
                { period_month: "2026-08-01", revenue: 1000, cost: 650, sales_profit: 350, total_outstanding: 200 },
              ],
            },
          },
        ],
      },
    },
  });

  const result = await mod.fetchMidSalesOverviewAnalytics(null, null);
  assert.equal(result.period.start_period, "2026-06");
  assert.equal(result.period.end_period, "2026-08");
  assert.equal(result.summary.cost, 650);
  assert.equal(result.summary.cogs, 650);
  assert.equal(result.series[0].cost, 650);
  assert.equal(result.series[0].cogs, 650);
});

test("fetchMidFinanceOverview returns summary, taxSummary, and all 3 finance charts", async () => {
  const mod = loadTs("lib/server/midSalesOverviewApi.ts", {
    "@/lib/prisma": {
      prisma: {
        c1CompanySalesStagingRow: {
          aggregate: async () => ({ _max: { periodMonth: new Date("2026-08-01T00:00:00.000Z") } }),
          groupBy: async () => [
            {
              customerName: "PT B",
              _sum: { revenue: 500, truckingCost: 250, handlingCost: 25, storageCost: 5, otherOperationalCost: 20, totalCost: 300 },
            },
            {
              customerName: "PT A",
              _sum: { revenue: 1200, truckingCost: 600, handlingCost: 66, storageCost: 12, otherOperationalCost: 22, totalCost: 700 },
            },
          ],
        },
        $queryRawUnsafe: async () => [
          {
            data: {
              summary: { revenue: 1700, cost: 1000, sales_profit: 700, total_outstanding: 250 },
              series: [
                { period_month: "2026-08-01", revenue: 1700, cost: 1000, sales_profit: 700, total_outstanding: 250 },
              ],
            },
          },
        ],
      },
    },
  });

  const result = await mod.fetchMidFinanceOverview(null, null);
  assert.equal(result.summary.revenue, 1700);
  assert.equal(result.summary.cost, 1000);
  assert.equal(result.summary.cogs, 1000);
  assert.equal(result.summary.profit, 700);
  assert.equal(result.summary.outstanding, 250);

  assert.deepEqual(JSON.parse(JSON.stringify(result.taxSummary)), {
    tax_base_dpp: 850,
    vat_amount: 91,
    pph23_amount: 17,
    other_tax_amount: 42,
    dip_iata_amount: 0,
    total_tax_paid: 150,
  });

  assert.equal(result.charts.salesCostTrend.length, 1);
  assert.equal(result.charts.companyCostShare[0].customer_name, "PT A");
  assert.equal(result.charts.companyCostShare[0].share_pct, 70);
  assert.equal(result.charts.companyCostShare[1].customer_name, "PT B");
  assert.equal(result.charts.companyCostShare[1].share_pct, 30);
  assert.equal(result.charts.costComparisonPerCustomer[0].customer_name, "PT A");
  assert.equal(result.charts.costComparisonPerCustomer[0].tax_base_dpp, 600);
});

test("fetchMidFinanceOverview avoids division by zero when total cost is 0", async () => {
  const mod = loadTs("lib/server/midSalesOverviewApi.ts", {
    "@/lib/prisma": {
      prisma: {
        c1CompanySalesStagingRow: {
          aggregate: async () => ({ _max: { periodMonth: new Date("2026-08-01T00:00:00.000Z") } }),
          groupBy: async () => [
            {
              customerName: "PT Zero",
              _sum: { revenue: 100, truckingCost: 0, handlingCost: 0, storageCost: 0, otherOperationalCost: 0, totalCost: 0 },
            },
          ],
        },
        $queryRawUnsafe: async () => [
          {
            data: {
              summary: { revenue: 100, cost: 0, sales_profit: 100, total_outstanding: 0 },
              series: [],
            },
          },
        ],
      },
    },
  });

  const result = await mod.fetchMidFinanceOverview("2026-06", "2026-08");
  assert.equal(result.charts.companyCostShare[0].share_pct, 0);
  assert.equal(Number.isNaN(result.charts.companyCostShare[0].share_pct), false);
});
