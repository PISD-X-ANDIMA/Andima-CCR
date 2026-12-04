# Customer Analysis Table Sync, Full Data View & Skeleton Alignment Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sync Customer Analytics table with all 36 `a1_customers` rows, remove invoice counts under customer names and number badges (`01`-`04`) on KPI cards, add a **View Full Data** preview modal in Customer Detail showing all validated uploaded document rows for that company, and align full-load/refresh skeletons (including titles & filters) while keeping searchbar updates table-only and minimizing LCP element render delay.

**Architecture:** Merge missing `a1_customers` entries inside `fetchCustomerAnalytics` (`lib/customerApi.ts`). Add `GET /api/v1/customers/[customerId]/full-data` backed by `fetchCustomerFullData(customerId)` to return all Sales Report and Outstanding Report staging rows across all validated documents for that company, displayed in a lazy-loaded + idle-prefetched `CustomerFullDataModal`. Render `FullContentSkeleton` (`isInnerOnly`) on initial load (`!hasLoaded`) and manual full refresh (`isFullRefreshing`) so titles, filters, KPIs, charts, and tables skeletonize consistently with exact real layout shapes, while keeping searchbar typing strictly table-only (`<tbody>` skeleton) and optimizing `fetchCustomerAnalyticsItem` to reduce DB wait time.

**Tech Stack:** Next.js 16 (App Router), React 19, TypeScript, Prisma + Neon Postgres, Tailwind CSS v4.

## Global Constraints

- **DO NOT** run `db:seed`, re-seed data, or run database migrations.
- **DO NOT** modify existing records in `a1_customers`, `users`, or `b2_register`.
- Keep searchbar typing (`searchInput`, `codeSearchInput`) rendering **only** the `<tbody>` skeleton (never unmounting the page header or searchbar).
- Keep `en` and `id` translations consistent.

## Review Focus

- **36/36 Consistency:** `Total Customers` card count and Customer Analytics table `totalItems` both equal `36` (`a1_customers.length`).
- **Clean Customer Rows & KPI Cards:** No invoice count subtitle under customer names, and no `01`/`02`/`03`/`04` numbers on `KpiSummaryCards`.
- **Full Customer Data Modal:** Clicking `"View Full Data"` in `CustomerAnalyticsDetail` opens a modal showing all Sales Report and Outstanding Report rows across all uploaded documents for that company (with totals & pagination).
- **Consistent Full-Load Skeletons & Fast LCP:** Initial load / full refresh skeletonizes title + filters + KPI/chart/table matching real shapes (including 9-col Upload Documents with `Data Period`, 8-col Recent Documents, and Customer Detail with `View Full Data` button skeleton), while `fetchCustomerAnalyticsItem` avoids double full-table scans.

---

### Task 1: Sync All 36 `a1_customers`, Remove Invoice Subtitle & Card Numbers

**Files:**
- Modify: `lib/customerApi.ts:75-165,290-330`
- Modify: `app/customer-analytics/page.tsx:185-215`
- Modify: `components/KpiSummaryCards.tsx:22-68`
- Modify: `components/skeletons/FullContentSkeletons.tsx` (`CustomerAnalyticsFullSkeleton` row skeleton without invoice-count line)

- [ ] **Step 1: Merge missing `a1_customers` in `fetchCustomerAnalytics` and optimize `fetchCustomerAnalyticsItem`**

Fetch `prisma.a1Customer.findMany(...)` alongside `c1_get_customer_analytics(NULL, '', '', 'customer_name', 'asc', 1, 1000)`, append missing companies with zeroed financials, filter by `search`, sort, and paginate across all 36 companies. In `fetchCustomerAnalyticsItem`, resolve canonical customer first when `customerId` is a UUID so we avoid running `c1_get_customer_analytics` twice.

- [ ] **Step 2: Remove invoice count under customer name & number badges on KPI cards**

In `app/customer-analytics/page.tsx`, remove the `invoiceCount` subtitle `<span>` under `customer.customer_name`. In `components/KpiSummaryCards.tsx`, replace `"01"`..`"04"` with clean Lucide icons (`Users`, `TrendingUp`, `Receipt`, `AlertCircle`).

---

### Task 2: Add `View Full Data` Modal on Customer Detail

**Files:**
- Modify: `lib/customerApi.ts` (add `fetchCustomerFullData(customerId)`)
- Create: `app/api/v1/customers/[customerId]/full-data/route.ts`
- Create: `components/CustomerFullDataModal.tsx`
- Modify: `components/CustomerAnalyticsDetail.tsx` (add `"View Full Data"` button, idle prefetch, and modal state)
- Modify: `lib/i18n/en.ts`, `lib/i18n/id.ts`

- [ ] **Step 1: Implement `fetchCustomerFullData` and `GET /api/v1/customers/[customerId]/full-data`**

Return canonical company metadata + all `C1CompanySalesStagingRow` and `C1OutstandingStagingRow` rows across all validated documents (ordered by document upload date / period / row number, with document filename & period included).

- [ ] **Step 2: Build `CustomerFullDataModal.tsx` & wire `"View Full Data"` button**

Lazy-load `CustomerFullDataModal` with `next/dynamic(..., { ssr: false })` and prefetch on idle after mount; display company info + tabbed/sectioned Sales Report & Outstanding Report tables with column totals (`computeStagingRowTotals`) and pagination.

---

### Task 3: Align Full-Load/Refresh Skeletons (Title + Filter) vs Searchbar Table-Only & Verify

**Files:**
- Modify: `components/Sales Overview/SalesOverview.tsx` (render `SalesOverviewFullSkeleton isInnerOnly` on `isLoading`)
- Modify: `app/uploaded-documents/page.tsx` (render `UploadedDocumentsFullSkeleton isInnerOnly` on `loading && (!hasLoaded || isFullRefreshing)`)
- Modify: `app/customer-analytics/page.tsx` (render `CustomerAnalyticsFullSkeleton isInnerOnly` on `isLoading && (!hasLoaded || isFullRefreshing)`)
- Modify: `components/OverdueAlertView.tsx` (render `OverdueAlertFullSkeleton isInnerOnly` on `loading && (!hasLoaded || isFullRefreshing)`)
- Modify: `components/CustomerAnalyticsDetail.tsx` (render `DetailShell` + `DetailSkeleton` on `loading` matching the `View Full Data` button, period filter, 7-col table, 5 cards, chart, and overdue list)
- Modify: `components/skeletons/FullContentSkeletons.tsx` (match exact real UI for all pages)
- Modify: `tests/full-content-skeleton.test.mjs`, `tests/navbar-skeleton.test.mjs`

- [ ] **Step 1: Align `FullContentSkeletons.tsx` and page full-load skeletons**

Ensure initial load / manual refresh renders full skeletons matching each page's exact real layout (including `Data Period` columns, `View Full Data` button, no invoice-count line on Customer Analytics rows), while searchbar typing renders **only** `<tbody>` skeletons.

- [ ] **Step 2: Run full verification (`lint`, `typecheck`, tests, and `npx next build`)**

Run:
1. `npm run lint`
2. `npm run typecheck`
3. `node --test --test-concurrency=2 tests/full-content-skeleton.test.mjs tests/navbar-skeleton.test.mjs tests/ui-components-design.test.mjs tests/performance-optimization.test.mjs`
4. `npx next build`
Expected: All exit with code `0`.

---

### Task 4: Complete Indonesian Translations in `DocumentPreviewModal`

**Files:**
- Modify: `components/Sales Overview/DocumentsPanel.tsx` (`formatDocumentStagingKey` including `bulk_close_status`, localized error fallback `Failed to load preview.`, and cell status values)
- Modify: `lib/i18n/en.ts`, `lib/i18n/id.ts` (`upload.loadPreviewError`, `upload.associatedCustomers` cleanup)

- [ ] **Step 1: Add missing Indonesian labels in `DocumentPreviewModal` and `lib/i18n/id.ts`**

Translate `bulk_close_status` (`Status Penutupan`), `Failed to load preview.` (`Gagal memuat pratinjau.`), and ensure `extractedData`, `openOriginalFile`, `associatedCustomers`, `total`, `rows`, `page`, `of`, and `perPage` render cleanly in Indonesian when `language === "id"`.
