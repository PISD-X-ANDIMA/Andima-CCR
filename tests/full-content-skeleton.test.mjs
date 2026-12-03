import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

test("Reusable Skeleton primitives exist and support pulse animations", () => {
  const primitiveContent = fs.readFileSync("components/ui/Skeleton.tsx", "utf8");
  assert.match(primitiveContent, /export function Skeleton\(/);
  assert.match(primitiveContent, /export function SkeletonNavbar\(/);
  assert.match(primitiveContent, /export function SkeletonMetricGrid\(/);
  assert.match(primitiveContent, /export function SkeletonPaginationBar\(/);
  assert.match(primitiveContent, /export function SkeletonTableRows\(/);
  assert.match(primitiveContent, /animate-pulse/);
});

test("FullContentSkeletons exports full-page and modal skeletons", () => {
  const fullContent = fs.readFileSync("components/skeletons/FullContentSkeletons.tsx", "utf8");
  const expectedExports = [
    "SalesOverviewFullSkeleton",
    "CustomerAnalyticsFullSkeleton",
    "CustomerDetailFullSkeleton",
    "OverdueAlertFullSkeleton",
    "UploadedDocumentsFullSkeleton",
    "LandingPageFullSkeleton",
    "CustomerCodeDetailSkeleton",
    "RecentPaymentsTableSkeleton",
    "DocumentPreviewBodySkeleton",
    "UploadPreviewSkeleton",
  ];
  for (const name of expectedExports) {
    assert.match(fullContent, new RegExp(`export function ${name}\\(`), `Missing export ${name}`);
  }
  assert.match(fullContent, /isInnerOnly\??\s*:\s*boolean/);
});

test("All main App Router pages define loading.tsx using Full Content Skeletons", () => {
  const routes = [
    ["app/loading.tsx", "LandingPageFullSkeleton"],
    ["app/sales-overview/loading.tsx", "SalesOverviewFullSkeleton"],
    ["app/customer-analytics/loading.tsx", "CustomerAnalyticsFullSkeleton"],
    ["app/customer-analytics/[customerId]/loading.tsx", "CustomerDetailFullSkeleton"],
    ["app/overdue-alert/loading.tsx", "OverdueAlertFullSkeleton"],
    ["app/uploaded-documents/loading.tsx", "UploadedDocumentsFullSkeleton"],
  ];
  for (const [filePath, symbol] of routes) {
    assert.ok(fs.existsSync(filePath), `${filePath} must exist`);
    const content = fs.readFileSync(filePath, "utf8");
    assert.match(content, new RegExp(symbol), `${filePath} must render ${symbol}`);
    if (filePath !== "app/loading.tsx") {
      assert.match(content, /<Header\s+pageName=/, `${filePath} must preserve real Header top bar during loading`);
      assert.match(content, new RegExp(`<${symbol}\\s+isInnerOnly\\s*/>`), `${filePath} must pass isInnerOnly to avoid rendering duplicate navbar`);
      assert.doesNotMatch(content, /LandingPageFullSkeleton/, `${filePath} must not render LandingPageFullSkeleton`);
    }
  }

  const rootLoading = fs.readFileSync("app/loading.tsx", "utf8");
  assert.match(rootLoading, /usePathname/);
  assert.match(rootLoading, /pathname\s*&&\s*pathname\s*!==\s*"\/"/);
});

test("Modals and panels use structured full-content skeletons instead of plain loading spinners", () => {
  const codeModal = fs.readFileSync("components/CustomerCodeDetailModal.tsx", "utf8");
  assert.match(codeModal, /CustomerCodeDetailSkeleton/);
  assert.doesNotMatch(codeModal, /Loader2/);

  const trendChart = fs.readFileSync("components/CustomerPaymentTrendChart.tsx", "utf8");
  assert.match(trendChart, /RecentPaymentsTableSkeleton/);
  assert.doesNotMatch(trendChart, /Loader2/);

  const docsPanel = fs.readFileSync("components/Sales Overview/DocumentsPanel.tsx", "utf8");
  assert.match(docsPanel, /DocumentPreviewBodySkeleton/);

  const salesOverview = fs.readFileSync("components/Sales Overview/SalesOverview.tsx", "utf8");
  assert.match(salesOverview, /SkeletonPaginationBar/);
  assert.match(salesOverview, /SalesOverviewFullSkeleton/);

  const uploadForm = fs.readFileSync("components/UploadForm/uploadform.tsx", "utf8");
  assert.match(uploadForm, /UploadPreviewSkeleton/);
});

test("Client pages render immediate LCP headings and targeted table/KPI skeletons instead of blocking full-page skeletons", () => {
  const uploadedDocs = fs.readFileSync("app/uploaded-documents/page.tsx", "utf8");
  assert.match(uploadedDocs, /<h1[\s\S]*upload\.title/);
  assert.match(uploadedDocs, /DocumentTableSkeleton/);

  const customerAnalytics = fs.readFileSync("app/customer-analytics/page.tsx", "utf8");
  assert.match(customerAnalytics, /<h1[\s\S]*Customer Analytics/);
  assert.match(customerAnalytics, /CustomerKpiSkeleton/);
  assert.match(customerAnalytics, /CustomerTableSkeleton/);

  const overdueAlert = fs.readFileSync("components/OverdueAlertView.tsx", "utf8");
  assert.match(overdueAlert, /<h1[\s\S]*Overdue Alerts/);
  assert.match(overdueAlert, /KpiSkeleton/);
});

test("SalesOverviewFullSkeleton matches single 380px chart above 4 macro cards without Overdue Alerts panel", () => {
  const fullContent = fs.readFileSync("components/skeletons/FullContentSkeletons.tsx", "utf8");
  const start = fullContent.indexOf("export function SalesOverviewFullSkeleton");
  const end = fullContent.indexOf("export function CustomerAnalyticsFullSkeleton");
  const block = fullContent.slice(start, end);

  assert.match(block, /max-w-\[1800px\] 2xl:max-w-\[2160px\]/);
  assert.match(block, /h-\[380px\]/);
  assert.match(block, /sm:grid-cols-2 lg:grid-cols-4/);
  assert.doesNotMatch(block, /Overdue Alerts Panel Skeleton/);
  assert.doesNotMatch(block, /4 Charts Grid Skeleton/);
  assert.ok(
    block.indexOf("h-[380px]") < block.indexOf("SkeletonMetricGrid"),
    "Chart skeleton must appear above 4 macro cards skeleton"
  );
});

test("UploadedDocumentsFullSkeleton and CustomerAnalyticsFullSkeleton match real page layout and row counts", () => {
  const fullContent = fs.readFileSync("components/skeletons/FullContentSkeletons.tsx", "utf8");

  const caStart = fullContent.indexOf("export function CustomerAnalyticsFullSkeleton");
  const caEnd = fullContent.indexOf("export function CustomerDetailFullSkeleton");
  const caBlock = fullContent.slice(caStart, caEnd);
  assert.match(caBlock, /max-w-\[1800px\] 2xl:max-w-\[2160px\]/);
  assert.match(caBlock, /sm:grid-cols-2 lg:grid-cols-4/);
  assert.doesNotMatch(caBlock, /min-w-\[560px\]/);
  assert.match(caBlock, /length:\s*10/);

  const upStart = fullContent.indexOf("export function UploadedDocumentsFullSkeleton");
  const upEnd = fullContent.indexOf("export function LandingPageFullSkeleton");
  const upBlock = fullContent.slice(upStart, upEnd);
  assert.match(upBlock, /max-w-\[1800px\] 2xl:max-w-\[2160px\]/);
  assert.match(upBlock, /w-full sm:w-\[180px\]/);
  assert.match(upBlock, /w-full sm:w-\[150px\]/);
  assert.match(upBlock, /border-b border-slate-100 px-4 py-3/);
  assert.match(upBlock, /rows=\{10\}/);
});

test("CustomerDetailFullSkeleton matches 7-col invoices table, 5 KPI cards, 260px chart, and overdue section", () => {
  const fullContent = fs.readFileSync("components/skeletons/FullContentSkeletons.tsx", "utf8");
  const start = fullContent.indexOf("export function CustomerDetailFullSkeleton");
  const end = fullContent.indexOf("export function OverdueAlertFullSkeleton");
  const block = fullContent.slice(start, end);

  assert.match(block, /max-w-\[1800px\] 2xl:max-w-\[2160px\]/);
  assert.match(block, /columns=\{7\}/);
  assert.match(block, /sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5/);
  assert.match(block, /h-\[260px\]/);
  assert.match(block, /Overdue Invoices Skeleton/);
});

test("OverdueAlertFullSkeleton, OverdueInvoicePreviewSkeleton, and FollowUpFormSkeleton match real views", () => {
  const fullContent = fs.readFileSync("components/skeletons/FullContentSkeletons.tsx", "utf8");
  const ovStart = fullContent.indexOf("export function OverdueAlertFullSkeleton");
  const ovEnd = fullContent.indexOf("export function UploadedDocumentsFullSkeleton");
  const ovBlock = fullContent.slice(ovStart, ovEnd);
  assert.match(ovBlock, /max-w-\[1800px\] 2xl:max-w-\[2160px\]/);
  assert.match(ovBlock, /sm:grid-cols-2 lg:grid-cols-4/);
  assert.match(ovBlock, /lg:flex-row lg:items-center lg:justify-between/);
  assert.match(ovBlock, /rows=\{10\}/);

  const previewSkeleton = fs.readFileSync("components/OverdueInvoicePreviewSkeleton.tsx", "utf8");
  assert.match(previewSkeleton, /max-w-3xl 2xl:max-w-4xl/);
  assert.match(previewSkeleton, /p-4 sm:p-6/);
  assert.match(previewSkeleton, /grid-cols-1 sm:grid-cols-2/);

  const followUpSkeleton = fs.readFileSync("components/FollowUpFormSkeleton.tsx", "utf8");
  assert.match(followUpSkeleton, /mode\??:\s*"create"\s*\|\s*"edit"/);
  assert.match(followUpSkeleton, /max-w-\[1800px\] 2xl:max-w-\[2160px\]/);
  assert.match(followUpSkeleton, /grid-cols-1 sm:grid-cols-3/);

  const editView = fs.readFileSync("components/OverdueInvoiceEditView.tsx", "utf8");
  const editLoading = fs.readFileSync("app/overdue-alert/[invoiceId]/edit/loading.tsx", "utf8");
  assert.match(editView, /FollowUpFormSkeleton\s+isInnerOnly\s+mode="edit"/);
  assert.match(editLoading, /FollowUpFormSkeleton\s+mode="edit"/);
});
