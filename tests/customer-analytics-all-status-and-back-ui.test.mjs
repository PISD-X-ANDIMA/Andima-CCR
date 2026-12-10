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

test("CustomerAnalyticsDetail renders Back button above title inside main instead of navbar", () => {
  const detail = fs.readFileSync("components/CustomerAnalyticsDetail.tsx", "utf8");
  assert.match(detail, /<Header\s+pageName="Customer Analytics"\s*\/>/, "CustomerAnalyticsDetail must use standard Header");

  const shellStart = detail.indexOf("function DetailShell");
  const shellEnd = detail.indexOf("function DetailSkeleton");
  const shellBlock = detail.slice(shellStart, shellEnd);
  assert.doesNotMatch(shellBlock, /<header\b/, "DetailShell must use <Header /> instead of custom <header>");
  assert.ok(
    shellBlock.indexOf("<main") < shellBlock.indexOf("ArrowLeft") &&
      shellBlock.indexOf("ArrowLeft") < shellBlock.indexOf("{children}"),
    "Back button must be rendered inside <main> above {children}"
  );

  const fullSkeletons = fs.readFileSync("components/skeletons/FullContentSkeletons.tsx", "utf8");
  const cdStart = fullSkeletons.indexOf("export function CustomerDetailFullSkeleton");
  const cdEnd = fullSkeletons.indexOf("export function OverdueAlertFullSkeleton");
  const cdBlock = fullSkeletons.slice(cdStart, cdEnd);
  assert.match(cdBlock, /Back Button Skeleton/, "CustomerDetailFullSkeleton must include Back Button Skeleton above title");
});
