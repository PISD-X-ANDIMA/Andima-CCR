import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

test("CustomerAnalyticsDetail and en.ts use 'All Status' instead of 'All Statuses'", () => {
  const detail = fs.readFileSync("components/CustomerAnalyticsDetail.tsx", "utf8");
  const en = fs.readFileSync("lib/i18n/en.ts", "utf8");

  assert.doesNotMatch(detail, /All Statuses/, "CustomerAnalyticsDetail must not contain 'All Statuses'");
  assert.doesNotMatch(en, /All Statuses/, "en.ts must not contain 'All Statuses'");
  assert.match(en, /"allStatuses"\s*:\s*"All Status"/, "en.ts allStatuses must be 'All Status'");
});

test("Global skeleton pulse animation duration is reduced to 0.85s and Customer Analytics uses aligned skeletons", () => {
  const globals = fs.readFileSync("app/globals.css", "utf8");
  assert.match(globals, /--animate-pulse:\s*pulse\s+0\.85s/, "globals.css must override --animate-pulse to 0.85s");
  assert.match(globals, /\.animate-pulse\s*\{[^}]*0\.85s/, "globals.css must set .animate-pulse duration to 0.85s");

  const customerAnalytics = fs.readFileSync("app/customer-analytics/page.tsx", "utf8");
  assert.match(customerAnalytics, /CustomerAnalyticsFullSkeleton/);
  assert.match(customerAnalytics, /CustomerKpiSkeleton/);
  assert.match(customerAnalytics, /CustomerTableSkeleton/);
});
