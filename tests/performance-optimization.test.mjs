import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

test("Root layout, sweetalert CSS, and next.config optimize critical path and tree-shaking", () => {
  const nextConfig = fs.readFileSync("next.config.ts", "utf8");
  assert.match(nextConfig, /optimizePackageImports/);
  assert.match(nextConfig, /lucide-react/);
  assert.match(nextConfig, /recharts/);

  const layout = fs.readFileSync("app/layout.tsx", "utf8");
  assert.doesNotMatch(layout, /sweetalert2\/dist\/sweetalert2\.min\.css/);
  assert.match(layout, /display:\s*"swap"/);
  assert.doesNotMatch(layout, /"300".*"800"/);

  const swal = fs.readFileSync("lib/swal.ts", "utf8");
  assert.match(swal, /sweetalert2\/dist\/sweetalert2\.min\.css/);
});

test("Sales Overview code-splits jsPDF, ExcelJS, export modal, preview modal, and fetches immediately on mount", () => {
  const exportModal = fs.readFileSync("components/Sales Overview/SalesOverviewExportModal.tsx", "utf8");
  assert.doesNotMatch(exportModal, /^import\s+\{\s*jsPDF\s*\}\s+from\s+"jspdf"/m);
  assert.doesNotMatch(exportModal, /^import\s+ExcelJS\s+from\s+"exceljs"/m);
  assert.match(exportModal, /await import\("jspdf"\)/);
  assert.match(exportModal, /await import\("exceljs"\)/);

  const salesOverview = fs.readFileSync("components/Sales Overview/SalesOverview.tsx", "utf8");
  assert.match(salesOverview, /import dynamic from "next\/dynamic"/);
  assert.match(salesOverview, /dynamic\(\(\)\s*=>\s*import\("\.\/SalesOverviewExportModal"\)/);
  assert.match(salesOverview, /dynamic\(\(\)\s*=>\s*import\("\.\/DocumentsPanel"\)\.then/);

  const salesPage = fs.readFileSync("app/sales-overview/page.tsx", "utf8");
  assert.doesNotMatch(salesPage, /setTimeout\(\(\) => void load\(\), 0\)/);
});

test("Upload Documents, Customer Analytics Detail, and Overdue Alert lazy-load heavy modals and charts", () => {
  const uploadsPage = fs.readFileSync("app/uploaded-documents/page.tsx", "utf8");
  assert.match(uploadsPage, /import dynamic from "next\/dynamic"/);
  assert.match(uploadsPage, /dynamic\(\(\)\s*=>\s*import\("@\/components\/UploadForm\/uploadform"\)/);
  assert.match(uploadsPage, /dynamic\(\(\)\s*=>\s*import\("@\/components\/Sales Overview\/DocumentsPanel"\)\.then/);
  assert.match(uploadsPage, /isInitialMount/);

  const detail = fs.readFileSync("components/CustomerAnalyticsDetail.tsx", "utf8");
  assert.match(detail, /import dynamic from "next\/dynamic"/);
  assert.match(detail, /dynamic\(\(\)\s*=>\s*import\("@\/components\/CustomerCodeDetailModal"\)/);
  assert.match(detail, /dynamic\(\(\)\s*=>\s*import\("@\/components\/InvoiceDetailModal"\)/);
  assert.match(detail, /dynamic\(\(\)\s*=>\s*import\("@\/components\/CustomerPaymentTrendChart"\)/);

  const overdue = fs.readFileSync("components/OverdueAlertView.tsx", "utf8");
  assert.match(overdue, /import dynamic from "next\/dynamic"/);
  assert.match(overdue, /dynamic\(\(\)\s*=>\s*import\("\.\/OverdueInvoicePreviewModal"\)/);
});
