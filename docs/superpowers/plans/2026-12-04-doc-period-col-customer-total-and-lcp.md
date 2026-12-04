# Document Data Period Column, Customer Totals & Zero-Render-Delay LCP Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a **Data Period** column next to the document name in Sales Overview and Upload Documents tables, remove the month filter from the main Customer Analysis page while showing total `a1_customers` count and overall totals on KPI cards, and eliminate **LCP Element Render Delay** (up to 14s in deployment) across every page and modal.

**Architecture:** Enrich `/api/v1/documents/recent` with min/max staging periods (`data_period_start`, `data_period_end`) from `C1CompanySalesStagingRow` and `C1OutstandingStagingRow` and display them in `RecentDocumentsPanel` and `app/uploaded-documents/page.tsx`. Remove `QuickPeriodFilters` from `app/customer-analytics/page.tsx` (keeping it in `CustomerAnalyticsDetail.tsx`) and update `fetchCustomerAnalytics` / `KpiSummaryCards` to report total `a1_customers` count and overall totals. Eliminate LCP element render delay by rendering each page's real `<h1>`, `<p>` subtitle, and controls immediately on first paint (never hiding headings/subtitles behind full-page `if (isLoading) return <FullSkeleton />` gates) while keeping KPI cards, charts, and table bodies skeletonized during fetch, plus prefetching dynamic modals (`UploadForm`, `DocumentPreviewModal`, `OverdueInvoicePreviewModal`) on idle.

**Tech Stack:** Next.js 16 (App Router), React 19, TypeScript, Prisma + Neon Postgres, Tailwind CSS v4.

## Global Constraints

- **DO NOT** run `db:seed`, re-seed data, or run database migrations.
- **DO NOT** modify existing user records in `users` or `b2_register`.
- Keep `QuickPeriodFilters` inside `CustomerAnalyticsDetail.tsx` (customer detail page), removing it only from `app/customer-analytics/page.tsx`.
- Keep searchbar typing (`searchInput`, `codeSearchInput`) rendering **only** the `<tbody>` skeleton while keeping header, KPIs, and filters mounted.
- Keep `en` and `id` translations consistent.

## Review Focus

- **Data Period Column Accuracy:** Both `Recent Documents` (Sales Overview) and `Upload Documents` tables show a `Data Period` / `Periode Data` column immediately after the document name (e.g., `Jul 2026` or `May 2026 - Jul 2026`, `-` if rejected/empty).
- **Customer Analysis Totals:** `app/customer-analytics/page.tsx` has no month filter buttons; `Total Customers` reflects total rows in `a1_customers`, and `Sales Profit` / `Cost` / `Total Outstanding` reflect overall totals across all validated data (no `across the latest period` mismatch).
- **Zero LCP Element Render Delay:** `<h1>`, `<p>` subtitles, and filter toolbars in `SalesOverview`, `UploadedDocuments`, `CustomerAnalytics`, `OverdueAlertView`, `CustomerAnalyticsDetail`, `OverdueInvoiceCreateView`, and `OverdueInvoiceEditView` render on first paint without waiting for Neon DB API responses, while dynamic KPIs, charts, and tables show targeted skeletons.
- **Modal Render Delay:** `UploadForm`, `DocumentPreviewModal`, and `OverdueInvoicePreviewModal` chunks are prefetched on idle so opening them renders immediately without chunk-download stalls.

---

### Task 1: Add `Data Period` Column to Sales Overview & Upload Documents Tables

**Files:**
- Modify: `lib/salesOverviewDocuments.ts` (`data_period_start?: string | null; data_period_end?: string | null`)
- Modify: `app/api/v1/documents/recent/route.ts` (enrich returned documents with `data_period_start` & `data_period_end` via `groupBy` on `C1CompanySalesStagingRow` and `C1OutstandingStagingRow`)
- Modify: `components/Sales Overview/DocumentsPanel.tsx` (add `Data Period` column after `File`)
- Modify: `app/uploaded-documents/page.tsx` (add `Data Period` column after `Document`, update `colSpan` and `DocumentTableSkeleton`)
- Modify: `components/skeletons/FullContentSkeletons.tsx` (update `SalesOverviewFullSkeleton` and `UploadedDocumentsFullSkeleton` table column counts)
- Modify: `lib/i18n/en.ts`, `lib/i18n/id.ts` (`upload.colDataPeriod`)

**Interfaces:**
- Produces: `RecentDocument.data_period_start` & `RecentDocument.data_period_end` (`YYYY-MM` or `null`)

- [ ] **Step 1: Enrich `/api/v1/documents/recent` with staging period min/max**

Query `c1CompanySalesStagingRow.groupBy({ by: ["documentId"], _min: { periodMonth: true }, _max: { periodMonth: true } })` and `c1OutstandingStagingRow.groupBy({ by: ["documentId"], _min: { dueDate: true, createDate: true }, _max: { dueDate: true, createDate: true } })` for the returned page of `documentId`s and attach `data_period_start` / `data_period_end` (`YYYY-MM`).

- [ ] **Step 2: Render `Data Period` column next to File/Document name**

Create a small formatter helper (`formatDocumentPeriod(start, end, language)`) and add the `Data Period` column in `RecentDocumentsPanel` (`DocumentsPanel.tsx`) and `UploadedDocumentsPage` (`app/uploaded-documents/page.tsx`).

---

### Task 2: Remove Month Filter from Customer Analysis & Show All `a1_customers` + Overall Totals

**Files:**
- Modify: `app/customer-analytics/page.tsx` (remove `QuickPeriodFilters`, `startPeriod`, `endPeriod`, and `shiftPeriod`)
- Modify: `lib/customerApi.ts` (`fetchCustomerAnalytics` queries `prisma.a1Customer.count()` and sets `totalCustomers`, `totalActiveCustomers`, `currentMonthCost = totalCost`, `currentMonthSalesProfit = totalRevenue - totalCost`)
- Modify: `components/KpiSummaryCards.tsx` (update `salesProfitDetail` / `costDetail` fallback wording to overall totals)
- Modify: `components/skeletons/FullContentSkeletons.tsx` (`CustomerAnalyticsFullSkeleton` without period pills)
- Modify: `lib/i18n/en.ts`, `lib/i18n/id.ts`

**Interfaces:**
- Produces: Overall KPI totals and full `a1_customers` count in `KpiSummaryCards`.

- [ ] **Step 1: Remove `QuickPeriodFilters` from `app/customer-analytics/page.tsx` & `CustomerAnalyticsFullSkeleton`**

Remove period filter state and UI from `app/customer-analytics/page.tsx` (leaving `CustomerAnalyticsDetail.tsx` untouched with its month filter).

- [ ] **Step 2: Return total `a1_customers` count and overall totals in `lib/customerApi.ts` & `KpiSummaryCards.tsx`**

In `fetchCustomerAnalytics`, run `prisma.a1Customer.count()` in parallel with `c1_get_customer_analytics` so `kpi.totalCustomers` and `kpi.totalActiveCustomers` reflect all customers in `a1_customers`, and ensure `Sales Profit` (`totalRevenue - totalCost`) and `Cost` (`totalCost`) display overall totals.

---

### Task 3: Eliminate LCP Element Render Delay Across All Pages & Modals

**Files:**
- Modify: `components/Sales Overview/SalesOverview.tsx` (render `<header>` `<h1>` + `<p>` subtitle + controls immediately; use `MetricSkeleton`, `ChartAreaStacked` `loading`, and `RecentDocumentsPanel` `loading` instead of full-page `if (isLoading) return <SalesOverviewFullSkeleton />`; prefetch `UploadForm` / `DocumentPreviewModal` / `SalesOverviewExportModal` on idle)
- Modify: `app/uploaded-documents/page.tsx` (render `<h1>` + `<p>` subtitle + action buttons + search/filter bar immediately; show `DocumentStatsSkeleton` and `DocumentTableSkeleton` during initial load; prefetch `UploadForm` & `DocumentPreviewModal` on idle)
- Modify: `app/customer-analytics/page.tsx` (render `<h1>` + `<p>` subtitle + Refresh + search/sort bar immediately; show `CustomerKpiSkeleton` and `CustomerTableSkeleton` during initial load)
- Modify: `components/OverdueAlertView.tsx` (render `<h1>` + `<p>` subtitle + Refresh + search/filter bar immediately; show `KpiSkeleton` and `InvoiceTable` loading during initial load; prefetch `OverdueInvoicePreviewModal` on idle)
- Modify: `components/CustomerAnalyticsDetail.tsx` (render `<DetailShell>` with `Customer Analytics` + `Customer Invoices` card header immediately; show KPI & table skeletons while `loading` is true; optimize `fetchCustomerAnalyticsItem` in `lib/customerApi.ts` to avoid double full-table scan)
- Modify: `components/OverdueInvoiceCreateView.tsx` & `components/OverdueInvoiceEditView.tsx` (render outer `<header>` + section heading immediately while card bodies show targeted skeletons during `loading`)
- Modify: `tests/full-content-skeleton.test.mjs`, `tests/navbar-skeleton.test.mjs` (align assertions so immediate LCP headings + targeted KPI/chart/table skeletons are tested, while `loading.tsx` still uses `FullContentSkeletons`)

**Interfaces:**
- Consumes: Targeted skeleton components (`MetricSkeleton`, `DocumentStatsSkeleton`, `DocumentTableSkeleton`, `CustomerKpiSkeleton`, `CustomerTableSkeleton`, `KpiSkeleton`)

- [ ] **Step 1: Unblock `<h1>` and `<p>` first paint on Sales Overview, Upload Documents, Customer Analytics, and Overdue Alert**

Remove full-page `return <...FullSkeleton />` early returns on client loading states so the browser paints real `<h1>` and `<p>` text immediately (LCP < 1.5s), while dynamic KPI cards, charts, and tables render skeletons cleanly.

- [ ] **Step 2: Unblock first paint on Customer Detail and Follow-Up Create/Edit + Prefetch Modals**

Render page headings immediately on `CustomerAnalyticsDetail`, `OverdueInvoiceCreateView`, and `OverdueInvoiceEditView`, prefetch `UploadForm`, `DocumentPreviewModal`, and `OverdueInvoicePreviewModal` chunks on idle after mount, and optimize `fetchCustomerAnalyticsItem` to resolve UUIDs cleanly in 1 pass.

- [ ] **Step 3: Update skeleton tests and verify lint, typecheck, tests, and Next build**

Run:
1. `npm run lint`
2. `npm run typecheck`
3. `node --test --test-concurrency=2 tests/full-content-skeleton.test.mjs tests/navbar-skeleton.test.mjs tests/ui-components-design.test.mjs tests/performance-optimization.test.mjs tests/c1-pure-neon-verification.test.mjs`
4. `npx next build`
Expected: All exit with code `0`.
