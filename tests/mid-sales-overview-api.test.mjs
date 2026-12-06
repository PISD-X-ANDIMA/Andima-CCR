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
