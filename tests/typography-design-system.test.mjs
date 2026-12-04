import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

function read(relPath) {
  return fs.readFileSync(path.join(root, relPath), "utf8");
}

const OFF_SCALE_REGEX =
  /\btext-\[(?:9|10|11|13|15|17|18|19)px\]|\btext-(?:lg|3xl)\b|fontSize:\s*(?:10|11)\b/;

test("app/layout.tsx and app/globals.css configure Poppins headings and Inter body", () => {
  const layout = read("app/layout.tsx");
  const globals = read("app/globals.css");
  assert.match(layout, /Poppins\(/);
  assert.match(layout, /Inter\(/);
  assert.match(globals, /--font-sans:\s*var\(--font-inter\)/);
  assert.match(globals, /--font-heading:\s*var\(--font-poppins\)/);
  assert.match(globals, /h1, h2, h3, h4, h5, h6, \.font-heading/);
  assert.doesNotMatch(globals, /font-size:\s*1\.125rem/);
});

test("Core UI, C1, and C2 files use only design-system font sizes (12/14/16/20/24/32/36px)", () => {
  const files = [
    "components/Header.tsx",
    "components/headeraccount.tsx",
    "components/sidebar.tsx",
    "components/c2-sidebar.tsx",
    "components/c2-workspace.tsx",
    "components/Sales Overview/chart.tsx",
    "components/Sales Overview/CustomerCostCharts.tsx",
    "components/Sales Overview/SalesOverview.tsx",
    "components/Sales Overview/DocumentsPanel.tsx",
    "components/KpiSummaryCards.tsx",
    "components/CustomerAnalyticsDetail.tsx",
    "components/CustomerFullDataModal.tsx",
    "components/CustomerPaymentTrendChart.tsx",
    "components/OverdueAlertView.tsx",
    "components/OverdueInvoicePreviewModal.tsx",
    "components/InvoiceDetailModal.tsx",
    "components/UploadForm/uploadform.tsx",
    "components/landing/LandingPage.tsx",
    "app/login/page.tsx",
    "app/register/page.tsx",
    "app/dashboard/page.tsx",
    "app/data-upload/page.tsx",
    "app/tax-tracing/page.tsx",
    "app/evidence/page.tsx",
    "app/validation/page.tsx",
    "app/export-report/page.tsx",
    "app/cost-exception/page.tsx",
    "app/priority-exception/page.tsx",
  ];

  const violations = [];
  for (const rel of files) {
    const content = read(rel);
    const match = content.match(OFF_SCALE_REGEX);
    if (match) {
      violations.push(`${rel}: ${match[0]}`);
    }
  }
  assert.deepEqual(violations, [], `Off-scale font sizes found:\n${violations.join("\n")}`);
});

test("Recharts components explicitly use Inter fontFamily and 12px tick fontSize", () => {
  const areaChart = read("components/Sales Overview/chart.tsx");
  const trendChart = read("components/CustomerPaymentTrendChart.tsx");
  assert.match(areaChart, /fontSize:\s*12/);
  assert.match(areaChart, /var\(--font-inter\)/);
  assert.match(trendChart, /fontSize:\s*12/);
  assert.match(trendChart, /var\(--font-inter\)/);
});
