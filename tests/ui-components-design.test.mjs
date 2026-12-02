import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

test("Pagination implements Figma spec: page-size dropdown and capsule pill page navigation", () => {
  const content = fs.readFileSync("components/Pagination.tsx", "utf8");
  assert.match(content, /pageSizeOptions/);
  assert.match(content, /rounded-full border border-slate-200/);
  assert.match(content, /bg-\[#1D60FF\]|bg-blue-600/);
  assert.match(content, /per halaman|per page/i);
});

test("CalendarModal implements Figma spec: month navigation, weekend red styling, and blue active date pill", () => {
  const content = fs.readFileSync("components/CalendarModal.tsx", "utf8");
  assert.match(content, /text-\[#EF4444\]|text-red-500/);
  assert.match(content, /bg-\[#2563EB\]|bg-blue-600/);
  assert.match(content, /Sun/);
  assert.match(content, /Sat/);
  assert.match(content, /export const Calendar/);
  assert.match(content, /export const CalendarModal/);
});

test("AlertModal implements Figma spec: SuccessAlertModal (green check, blue Yes) and ConfirmDeleteModal (red border, question mark, Yes/No buttons)", () => {
  const content = fs.readFileSync("components/AlertModal.tsx", "utf8");
  assert.match(content, /export const SuccessAlertModal/);
  assert.match(content, /export const ConfirmDeleteModal/);
  assert.match(content, /border-2 border-\[#DC2626\]|border-red-600/);
  assert.match(content, /bg-\[#D1FAE5\]|bg-emerald-100/);
  assert.match(content, /bg-\[#1D60FF\]|bg-blue-600/);
  assert.match(content, /bg-\[#DC2626\]|bg-red-600/);
});

test("ActionMenu and StatusBanner match Figma design specifications", () => {
  const actionContent = fs.readFileSync("components/ActionMenu.tsx", "utf8");
  assert.match(actionContent, /text-\[#DC2626\]|text-red-600/);
  assert.match(actionContent, /bg-\[#E2E8F0\]|bg-slate-200/);
  assert.match(actionContent, /export const ActionMenu/);

  const bannerContent = fs.readFileSync("components/StatusBanner.tsx", "utf8");
  assert.match(bannerContent, /bg-\[#ECFDF5\]/);
  assert.match(bannerContent, /SUCCEED/);
  assert.match(bannerContent, /export const StatusBanner/);
});

test("CustomDropdown supports pill variant and Figma menu styling", () => {
  const content = fs.readFileSync("components/CustomDropdown.tsx", "utf8");
  assert.match(content, /variant\?: "default" \| "pill"/);
  assert.match(content, /rounded-full/);
  assert.match(content, /rounded-2xl border border-slate-100/);
  assert.match(content, /bg-\[#E2E8F0\]/);
});

test("Pagination and table footers omit Showing count text while keeping page controls", () => {
  const content = fs.readFileSync("components/Pagination.tsx", "utf8");
  assert.doesNotMatch(content, /common\.showing|showingStart|showingEnd|Showing/);
  assert.match(content, /common\.page/);
  assert.match(content, /totalPages/);

  const detail = fs.readFileSync("components/CustomerAnalyticsDetail.tsx", "utf8");
  assert.doesNotMatch(detail, /common\.showing/);

  const customTable = fs.readFileSync("components/CustomTable.tsx", "utf8");
  assert.doesNotMatch(customTable, /Showing\s*</);
});

test("DatePicker is integrated in InvoiceDetailModal and CustomerAnalyticsDetail", () => {
  const invoiceModal = fs.readFileSync("components/InvoiceDetailModal.tsx", "utf8");
  assert.match(invoiceModal, /DatePicker/);
  assert.doesNotMatch(invoiceModal, /type="date"/);

  const customerDetail = fs.readFileSync("components/CustomerAnalyticsDetail.tsx", "utf8");
  assert.match(customerDetail, /DatePicker/);
  assert.doesNotMatch(customerDetail, /type="date"/);
});

test("CustomDropdown replaces native selects in uploaded-documents and matches Figma spec", () => {
  const content = fs.readFileSync("app/uploaded-documents/page.tsx", "utf8");
  assert.match(content, /CustomDropdown/);
  assert.doesNotMatch(content, /<select/);
});

test("Sidebar handles logout directly without confirmation alert modal", () => {
  const sidebar = fs.readFileSync("components/sidebar.tsx", "utf8");
  const appshell = fs.readFileSync("components/appshell.tsx", "utf8");
  assert.match(sidebar, /id="logoutBtn"/);
  assert.match(sidebar, /handleSignOut/);
  assert.doesNotMatch(sidebar, /requestLogout/);
  assert.doesNotMatch(sidebar, /<ConfirmDeleteModal/);
  assert.doesNotMatch(appshell, /<ConfirmDeleteModal/);
});

test("Header is responsive without collision and Sidebar mobile drawer uses burger collapse button", () => {
  const header = fs.readFileSync("components/Header.tsx", "utf8");
  assert.match(header, /id="breadcrumbLabel"[^>]*hidden md:inline/);

  const account = fs.readFileSync("components/headeraccount.tsx", "utf8");
  assert.match(account, /hidden sm:flex/);

  const sidebar = fs.readFileSync("components/sidebar.tsx", "utf8");
  assert.match(sidebar, /id="mobileSidebarCollapseBtn"/);
  assert.doesNotMatch(sidebar, /<X size={18} \/>/);
});

test("Pagination page-size dropdown is a dropup (bottom-full) to prevent table clipping", () => {
  const content = fs.readFileSync("components/Pagination.tsx", "utf8");
  assert.match(content, /bottom-full mb-1\.5 z-50/);
  assert.doesNotMatch(content, /md:top-full/);
});

test("Pagination supports custom page size input and option", () => {
  const content = fs.readFileSync("components/Pagination.tsx", "utf8");
  assert.match(content, /isCustomMode/);
  assert.match(content, /customValue/);
  assert.match(content, /Custom/);
  assert.match(content, /type="number"/);
});

test("CalendarModal exports PeriodRangeCalendarModal with month navigation and Figma styling", () => {
  const content = fs.readFileSync("components/CalendarModal.tsx", "utf8");
  assert.match(content, /export const PeriodRangeCalendarModal/);
  assert.match(content, /startPeriod/);
  assert.match(content, /endPeriod/);
  assert.match(content, /onApply/);
});

test("SalesOverview period filter uses the original custom month range picker", () => {
  const content = fs.readFileSync("components/Sales Overview/SalesOverview.tsx", "utf8");
  assert.match(content, /MonthRangePicker/);
  assert.match(content, /monthNames\.map/);
  assert.doesNotMatch(content, /CalendarPicker/);
});

test("Uploaded documents pagination uses skeleton loader when loading", () => {
  const content = fs.readFileSync("app/uploaded-documents/page.tsx", "utf8");
  assert.match(content, /loading \?[\s\S]*animate-pulse[\s\S]*<Pagination/);
});

test("Customer analytics filters use CustomDropdown instead of native selects", () => {
  const content = fs.readFileSync("app/customer-analytics/page.tsx", "utf8");
  assert.match(content, /CustomDropdown/);
  assert.doesNotMatch(content, /<select/);
});

test("Uploaded documents and Customer Analytics pass dynamic pageSize and onPageSizeChange to Pagination", () => {
  const uploadContent = fs.readFileSync("app/uploaded-documents/page.tsx", "utf8");
  assert.match(uploadContent, /onPageSizeChange/);
  assert.match(uploadContent, /params\.set\("limit",\s*String\(pageSize\)\)|limit:\s*String\(pageSize\)/);

  const analyticsContent = fs.readFileSync("app/customer-analytics/page.tsx", "utf8");
  assert.match(analyticsContent, /onPageSizeChange/);
  assert.match(analyticsContent, /limit:\s*String\(itemsPerPage\)/);
});

test("OverdueAlertView, CustomerAnalyticsDetail, and CustomTable support functional onPageSizeChange", () => {
  const overdueContent = fs.readFileSync("components/OverdueAlertView.tsx", "utf8");
  assert.match(overdueContent, /onPageSizeChange/);

  const detailContent = fs.readFileSync("components/CustomerAnalyticsDetail.tsx", "utf8");
  assert.match(detailContent, /onPageSizeChange/);

  const customTableContent = fs.readFileSync("components/CustomTable.tsx", "utf8");
  assert.match(customTableContent, /onPageSizeChange/);
});

test("i18n defines common.colNo in EN and ID without colliding with common.no, and main tables include No column", () => {
  const en = fs.readFileSync("lib/i18n/en.ts", "utf8");
  const id = fs.readFileSync("lib/i18n/id.ts", "utf8");
  assert.match(en, /"colNo":\s*"No\."/);
  assert.match(id, /"colNo":\s*"No"/);
  assert.match(en, /"no":\s*"No"/);
  assert.match(id, /"no":\s*"Tidak"/);

  const overdue = fs.readFileSync("components/OverdueAlertView.tsx", "utf8");
  assert.match(overdue, /common\.colNo/);
  assert.match(overdue, /\(currentPage - 1\) \* pageSize \+ index \+ 1/);
  assert.match(overdue, /colSpan=\{7\}/);

  const analytics = fs.readFileSync("app/customer-analytics/page.tsx", "utf8");
  assert.match(analytics, /common\.colNo/);
  assert.match(analytics, /\(currentPage - 1\) \* itemsPerPage \+ index \+ 1/);
  assert.match(analytics, /colSpan=\{2\}/);

  const docs = fs.readFileSync("app/uploaded-documents/page.tsx", "utf8");
  assert.match(docs, /common\.colNo/);
  assert.match(docs, /\(page - 1\) \* pageSize \+ index \+ 1/);
  assert.match(docs, /colSpan=\{8\}/);

  const detail = fs.readFileSync("components/CustomerAnalyticsDetail.tsx", "utf8");
  assert.match(detail, /common\.colNo/);
  assert.match(detail, /\(codePage - 1\) \* codePageSize \+ index \+ 1/);

  const panel = fs.readFileSync("components/Sales Overview/DocumentsPanel.tsx", "utf8");
  assert.match(panel, /common\.colNo/);
});

test("Detail modal tables include localized No column", () => {
  const codeModal = fs.readFileSync("components/CustomerCodeDetailModal.tsx", "utf8");
  const colNoMatches = codeModal.match(/common\.colNo/g) ?? [];
  assert.equal(colNoMatches.length, 2, "Both sales and outstanding tables in CustomerCodeDetailModal must include common.colNo");

  const trendModal = fs.readFileSync("components/CustomerPaymentTrendChart.tsx", "utf8");
  assert.match(trendModal, /common\.colNo/);
});

test("All tables with selectable pagination default to 10 items per page", () => {
  const overdue = fs.readFileSync("components/OverdueAlertView.tsx", "utf8");
  assert.match(overdue, /const PAGE_SIZE = 10;/);
  assert.match(overdue, /const \[pageSize, setPageSize\] = useState\(10\);/);

  const detail = fs.readFileSync("components/CustomerAnalyticsDetail.tsx", "utf8");
  assert.match(detail, /const \[codePageSize, setCodePageSize\] = useState\(10\);/);

  const customTable = fs.readFileSync("components/CustomTable.tsx", "utf8");
  assert.match(customTable, /itemsPerPage = 10,/);

  const analyticsPage = fs.readFileSync("app/customer-analytics/page.tsx", "utf8");
  assert.match(analyticsPage, /const \[itemsPerPage, setItemsPerPage\] = useState\(10\);/);

  const uploadsPage = fs.readFileSync("app/uploaded-documents/page.tsx", "utf8");
  assert.match(uploadsPage, /const \[pageSize, setPageSize\] = useState\(10\);/);

  const pagination = fs.readFileSync("components/Pagination.tsx", "utf8");
  assert.match(pagination, /pageSize = 10,/);

  const analyticsApi = fs.readFileSync("app/api/v1/customers/analytics/route.ts", "utf8");
  assert.match(analyticsApi, /searchParams\.get\('limit'\)\s*\|\|\s*'10'/);
});

test("Loading skeletons and UploadForm pagination match default 10 items per page", () => {
  const sales = fs.readFileSync("components/Sales Overview/SalesOverview.tsx", "utf8");
  assert.match(sales, /function MetricSkeleton/);

  const overdue = fs.readFileSync("components/OverdueAlertView.tsx", "utf8");
  assert.match(overdue, /function InvoiceTableSkeleton[\s\S]*length:\s*10/);

  const analytics = fs.readFileSync("app/customer-analytics/page.tsx", "utf8");
  assert.match(analytics, /function CustomerTableSkeleton[\s\S]*length:\s*10/);

  const uploadForm = fs.readFileSync("components/UploadForm/uploadform.tsx", "utf8");
  assert.match(uploadForm, /const PAGE_SIZE = 10;/);
});

test("Operational pages use consistent max-w-[1800px] responsive layout from mobile to wide/TV", () => {
  const sales = fs.readFileSync("components/Sales Overview/SalesOverview.tsx", "utf8");
  assert.match(sales, /max-w-\[1800px\]/);
  assert.doesNotMatch(sales, /mx-auto max-w-7xl/);

  const analytics = fs.readFileSync("app/customer-analytics/page.tsx", "utf8");
  assert.match(analytics, /max-w-\[1800px\]/);

  const uploads = fs.readFileSync("app/uploaded-documents/page.tsx", "utf8");
  assert.match(uploads, /max-w-\[1800px\]/);

  const detail = fs.readFileSync("components/CustomerAnalyticsDetail.tsx", "utf8");
  assert.match(detail, /max-w-\[1800px\]/);

  const landing = fs.readFileSync("components/landing/LandingPage.tsx", "utf8");
  assert.match(landing, /max-w-\[1600px\]/);
});

test("Upload Documents page/sidebar rename and Period-free metric i18n labels", () => {
  const en = fs.readFileSync("lib/i18n/en.ts", "utf8");
  const id = fs.readFileSync("lib/i18n/id.ts", "utf8");
  assert.match(en, /"uploadedDocuments":\s*"Upload Documents"/);
  assert.match(id, /"uploadedDocuments":\s*"Unggah Dokumen"/);
  assert.match(en, /"title":\s*"Upload Documents"/);
  assert.match(id, /"title":\s*"Unggah Dokumen"/);
  assert.match(en, /"tableTitle":\s*"Uploaded Documents"/);
  assert.match(id, /"tableTitle":\s*"Dokumen Terunggah"/);
  assert.match(en, /"salesProfit":\s*"Profit"/);
  assert.match(en, /"costRequirement":\s*"Cost"/);
  assert.match(en, /"outstandingPeriod":\s*"Outstanding"/);

  const sidebar = fs.readFileSync("components/sidebar.tsx", "utf8");
  assert.match(sidebar, /t\("nav\.uploadedDocuments",\s*"Upload Documents"\)/);

  const uploadsPage = fs.readFileSync("app/uploaded-documents/page.tsx", "utf8");
  assert.match(uploadsPage, /<Header pageName="Upload Documents" \/>/);
  assert.match(uploadsPage, /t\("upload\.tableTitle",\s*"Uploaded Documents"\)/);
});

test("SalesOverview renders 4 macro cards (Revenue, Cost, Profit, Outstanding), single full-width chart, and no AlertPanel", () => {
  const sales = fs.readFileSync("components/Sales Overview/SalesOverview.tsx", "utf8");
  assert.match(sales, /t\("salesOverview\.revenue",\s*"Revenue"\)/);
  assert.match(sales, /t\("salesOverview\.costRequirement",\s*"Cost"\)/);
  assert.match(sales, /t\("salesOverview\.salesProfit",\s*"Profit"\)/);
  assert.match(sales, /t\("salesOverview\.outstandingPeriod",\s*"Outstanding"\)/);
  assert.doesNotMatch(sales, /Sales Profit Period|Cost Requirement Period|Outstanding Period|Net Margin Ratio|function AlertPanel/);
  const chartCount = (sales.match(/<ChartAreaStacked/g) ?? []).length;
  assert.equal(chartCount, 1, "SalesOverview should render only the Sales & Cost Performance Trend chart");
  assert.match(sales, /aria-label="Sales Overview Charts" className="grid grid-cols-1 gap-6"/);
  assert.ok(
    sales.indexOf('aria-label="Sales Overview Charts"') < sales.indexOf('t("salesOverview.revenue"'),
    "Chart section must appear above the 4 macro metric cards"
  );
  assert.ok(
    sales.indexOf('aria-label="Sales Overview Charts"') < sales.indexOf("<MetricSkeleton />"),
    "Chart section must appear above MetricSkeleton"
  );
});

test("ChartAreaStacked removes Change unavailable and guarantees 380px chart height", () => {
  const chart = fs.readFileSync("components/Sales Overview/chart.tsx", "utf8");
  assert.doesNotMatch(chart, /changeUnavailable|Change unavailable/);
  assert.match(chart, /height=\{380\}/);
  assert.match(chart, /minHeight:\s*380/);
  assert.match(chart, /h-\[380px\]/);
});

test("Header, Pagination, and CustomTable guard against mobile overflow", () => {
  const header = fs.readFileSync("components/Header.tsx", "utf8");
  const pagination = fs.readFileSync("components/Pagination.tsx", "utf8");
  const table = fs.readFileSync("components/CustomTable.tsx", "utf8");
  assert.match(header, /w-\[min\(18rem,calc\(100vw-1\.5rem\)\)\]/);
  assert.match(header, /px-2\.5 sm:px-3\.5/);
  assert.match(pagination, /flex-wrap justify-center/);
  assert.match(table, /overflow-x-auto overscroll-x-contain/);
});

test("SalesOverview and SalesOverviewExportModal adapt across mobile, 1220px, 1480px, and TV", () => {
  const sales = fs.readFileSync("components/Sales Overview/SalesOverview.tsx", "utf8");
  const exportModal = fs.readFileSync("components/Sales Overview/SalesOverviewExportModal.tsx", "utf8");
  assert.match(sales, /max-w-\[1800px\] 2xl:max-w-\[2160px\]/);
  assert.match(sales, /sm:grid-cols-2 lg:grid-cols-4/);
  assert.match(sales, /min-w-0/);
  assert.match(exportModal, /overflow-y-auto md:overflow-hidden/);
});

test("Upload Documents page and UploadForm adapt across mobile, 1220px, 1480px, and TV", () => {
  const uploads = fs.readFileSync("app/uploaded-documents/page.tsx", "utf8");
  const uploadForm = fs.readFileSync("components/UploadForm/uploadform.tsx", "utf8");
  assert.match(uploads, /max-w-\[1800px\] 2xl:max-w-\[2160px\]/);
  assert.match(uploads, /lg:flex-row lg:items-center lg:justify-between/);
  assert.match(uploads, /w-full sm:w-\[180px\]/);
  assert.match(uploads, /w-full sm:w-\[150px\]/);
  assert.match(uploadForm, /max-h-\[92vh\]/);
});

test("Customer Analytics list, breakdown, and PaymentTrendChart adapt across mobile, 1220px, 1480px, and TV", () => {
  const analytics = fs.readFileSync("app/customer-analytics/page.tsx", "utf8");
  const kpi = fs.readFileSync("components/KpiSummaryCards.tsx", "utf8");
  const detail = fs.readFileSync("components/CustomerAnalyticsDetail.tsx", "utf8");
  const trendChart = fs.readFileSync("components/CustomerPaymentTrendChart.tsx", "utf8");
  assert.match(analytics, /max-w-\[1800px\] 2xl:max-w-\[2160px\]/);
  assert.match(analytics, /w-full sm:w-\[160px\]/);
  assert.doesNotMatch(analytics, /min-w-\[560px\]/);
  assert.match(kpi, /sm:grid-cols-2 lg:grid-cols-4/);
  assert.match(detail, /max-w-\[1800px\] 2xl:max-w-\[2160px\]/);
  assert.match(detail, /w-full sm:w-80/);
  assert.match(detail, /sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5/);
  assert.match(trendChart, /height=\{260\}/);
  assert.match(trendChart, /minHeight:\s*260/);
});

test("OverdueAlertView and OverdueInvoicePreviewModal adapt across mobile, 1220px, 1480px, and TV", () => {
  const overdue = fs.readFileSync("components/OverdueAlertView.tsx", "utf8");
  const preview = fs.readFileSync("components/OverdueInvoicePreviewModal.tsx", "utf8");
  assert.match(overdue, /max-w-\[1800px\] 2xl:max-w-\[2160px\]/);
  assert.match(overdue, /sm:grid-cols-2 lg:grid-cols-4/);
  assert.match(overdue, /lg:flex-row lg:items-center lg:justify-between/);
  assert.match(preview, /max-w-3xl 2xl:max-w-4xl/);
  assert.match(preview, /grid-cols-1 sm:grid-cols-2/);
});

test("Add and Edit Follow-up Log views adapt across mobile, 1220px, 1480px, and TV", () => {
  const createView = fs.readFileSync("components/OverdueInvoiceCreateView.tsx", "utf8");
  const editView = fs.readFileSync("components/OverdueInvoiceEditView.tsx", "utf8");
  assert.match(createView, /mx-auto w-full max-w-\[1800px\] 2xl:max-w-\[2160px\]/);
  assert.match(editView, /mx-auto w-full max-w-\[1800px\] 2xl:max-w-\[2160px\]/);
  assert.doesNotMatch(createView, /max-w-\[280px\]/);
  assert.doesNotMatch(editView, /max-w-\[220px\]/);
});













