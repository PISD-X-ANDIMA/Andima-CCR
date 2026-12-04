import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

function read(relPath) {
  return fs.readFileSync(path.join(root, relPath), "utf8");
}

test("SalesOverview passes taxSummary and costBreakdown to SalesOverviewExportModal", () => {
  const salesOverview = read("components/Sales Overview/SalesOverview.tsx");
  assert.match(salesOverview, /taxSummary=\{taxSummary\}/);
  assert.match(salesOverview, /costBreakdown=\{costBreakdown\}/);
});

test("SalesOverviewExportModal includes all 10 KPI cards and Customer Cost Breakdown in checklist and exports", () => {
  const modal = read("components/Sales Overview/SalesOverviewExportModal.tsx");
  for (const key of [
    "revenue",
    "cost",
    "salesProfit",
    "outstanding",
    "taxBaseDpp",
    "vat11",
    "whtPph23",
    "otherTax",
    "dipIata",
    "totalTaxPaid",
  ]) {
    assert.match(modal, new RegExp(`selectedCards\\.${key}`));
  }
  assert.match(modal, /includeCustomerCostBreakdown/);
  assert.match(modal, /renderCustomerCostSection/);
  assert.match(modal, /Customer Cost Breakdown/);
});
