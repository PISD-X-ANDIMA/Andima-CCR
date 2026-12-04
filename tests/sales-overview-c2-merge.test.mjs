import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

function read(relPath) {
  return fs.readFileSync(path.join(root, relPath), "utf8");
}

test("Macro analytics route aggregates C1 company cost & tax breakdown from c1CompanySalesStagingRow", () => {
  const macroRoute = read("app/api/v1/analytics/macro/route.ts");
  assert.match(macroRoute, /c1CompanySalesStagingRow\.groupBy/);
  assert.match(macroRoute, /validationStatus:\s*["']validated["']/);
  assert.match(macroRoute, /taxSummary/);
  assert.match(macroRoute, /costBreakdown/);
  assert.doesNotMatch(macroRoute, /c2_monthly_cost_records/);
});

test("CustomerCostCharts renders Company Cost Share (%) donut and Cost Comparison per Customer bars", () => {
  const charts = read("components/Sales Overview/CustomerCostCharts.tsx");
  assert.match(charts, /Company Cost Share \(%\)/);
  assert.match(charts, /Cost Comparison per Customer/);
  assert.match(charts, /conic-gradient\(/);
  assert.match(charts, /Selected Total/);
  assert.match(charts, /onSelectCompany/);
});

test("SalesOverview integrates CustomerCostCharts and 10 KPI cards in a 2x5 grid", () => {
  const salesOverview = read("components/Sales Overview/SalesOverview.tsx");
  const page = read("app/sales-overview/page.tsx");
  assert.match(salesOverview, /CustomerCostCharts/);
  assert.match(salesOverview, /lg:grid-cols-5/);
  assert.match(salesOverview, /Tax Base \(DPP\)/);
  assert.match(salesOverview, /VAT \(11%\)/);
  assert.match(salesOverview, /WHT PPh 23 \(2%\)/);
  assert.match(salesOverview, /Other Tax/);
  assert.match(salesOverview, /DIP IATA/);
  assert.match(salesOverview, /Total Tax Paid/);
  assert.match(page, /costBreakdown/);
  assert.match(page, /taxSummary/);
});
