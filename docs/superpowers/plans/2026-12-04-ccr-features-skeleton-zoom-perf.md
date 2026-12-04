# CCR Features, Skeleton Alignment, Zoom Responsiveness & Performance Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add Sales Overview chart metric filtering and subtitle, document numeric totals in Upload/Preview tables, Customer Analytics month-range filtering, consistent layout-matched skeletons (while keeping searchbar updates table-only), and >67% zoom-out responsiveness + LCP/CLS/INP improvements across all CCR pages.

**Architecture:** Extract shared period-filter UI (`This Month`, `Previous Months`, `Custom` calendar modal) and document-totals helper so `SalesOverview`, `CustomerAnalyticsPage`, `UploadForm`, and `DocumentPreviewModal` share consistent logic without duplication. Update page containers from fixed `max-w-[2160px]` islands to fluid full-width layouts (`w-full`) with `overflow-x-clip` so zoomed-out viewports (<=50%) stay balanced and `sticky` headers work cleanly, while eliminating redundant `/api/v1/account/me` fetches in detail/follow-up views.

**Tech Stack:** Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4, Recharts, Prisma + Neon Postgres.

## Global Constraints

- **DO NOT** run `db:seed`, re-seed data, or run unnecessary database migrations.
- **DO NOT** modify user accounts in `users` or `b2_register`.
- Keep searchbar typing (`searchInput` / `codeSearchInput`) triggering **table-only** loading skeletons (`<tbody>` / `InvoiceTable`), while initial load and full refresh display full layout-matched page skeletons (title, subtitle, filters, charts/cards, table).
- Preserve all existing i18n (`en` / `id`) support and add translations for every new label/option.
- No emojis in UI or docs.

## Review Focus

- **Zoom-out <=50% (`3840px+` logical viewport):** Pages must span fluidly beside the sidebar without shrinking into a narrow centered strip or clipping content under the sticky header.
- **Searchbar vs Full-Load Skeleton:** Typing in any searchbar must never unmount the search input or skeletonize the page header/filters; only the table body skeletonizes.
- **Document Totals Accuracy:** Totals in `UploadForm` and `DocumentPreviewModal` must sum across **all rows in the document** (not just the 10 or 25 rows on the current pagination page) and handle formatted numbers/empty cells safely.
- **Customer Analytics Period Filter:** Selecting `This Month`, `Previous Months`, or `Custom` range must filter both KPI summary cards and customer list totals consistently, with a clear way to view/reset range.
- **Zero Duplicate Account Fetches (LCP/INP):** `CustomerAnalyticsDetail`, `OverdueInvoiceCreateView`, and `OverdueInvoiceEditView` must read role/user identity from `useAccount()` instead of firing extra `/api/v1/account/me` requests on every mount.

---

### Task 1: Sales Overview Chart Filter & Subtitle

**Files:**
- Modify: `components/Sales Overview/chart.tsx:104-175`
- Modify: `components/Sales Overview/SalesOverview.tsx:187-226`
- Modify: `lib/i18n/translations.ts` (or active translation dictionary)

**Interfaces:**
- Consumes: `Metric` (`"revenue" | "cost" | "total_outstanding"`)
- Produces: `ChartMetricFilter = "all" | Metric` filter control in `ChartAreaStacked` / `SalesOverview`

- [ ] **Step 1: Add chart metric filter state and subtitle in `components/Sales Overview/SalesOverview.tsx`**

Add `const [chartFilter, setChartFilter] = useState<"all" | Metric>("all");`, derive `activeMetrics` (`chartFilter === "all" ? ["revenue", "cost", "total_outstanding"] : [chartFilter]`), and wrap `<h1>` + `<p className="mt-1 text-xs text-slate-500">{t("salesOverview.subtitle", "Monitor monthly revenue, operational costs, profit, and outstanding receivables.")}</p>` inside a `<div>`.

- [ ] **Step 2: Render metric filter selector in `components/Sales Overview/chart.tsx`**

Accept optional `selectedFilter` / `onFilterChange` props (or `CustomDropdown` / compact pill buttons for `All`, `Revenue`, `Cost`, `Outstanding`) in `ChartAreaStacked`'s `CardHeader` right side next to the `Activity` icon so QA/users can isolate Revenue, Cost, Outstanding, or view All.

- [ ] **Step 3: Verify typecheck**

Run: `npx tsc --noEmit`
Expected: Exit code `0`.

---

### Task 2: Document Column Totals in Upload Review & Document Preview

**Files:**
- Create: `lib/documentTotals.ts`
- Modify: `components/UploadForm/uploadform.tsx:290-295`
- Modify: `components/Sales Overview/DocumentsPanel.tsx:430-475`
- Inspect: `app/api/v1/documents/[id]/preview/route.ts` (verify all rows are returned for totals)

**Interfaces:**
- Produces:
  - `parseNumericCell(value: unknown): number`
  - `computeUploadReviewTotals(headers: string[], rows: Array<{ status: string; values: string[] }>): Record<number, number | null>`
  - `computeStagingRowTotals(keys: string[], rows: Array<Record<string, unknown>>): Record<string, number | null>`

- [ ] **Step 1: Create `lib/documentTotals.ts`**

Implement `parseNumericCell` (handles numbers, `"1,234,567"`, `"Rp 1.234.567"`, ignores non-numeric text/dates) and both totals helpers:
- Sum numeric monetary columns for `COMPANY_SALES_REPORT` (`revenue`, `sub_total` / `trucking_cost`, `vat` / `handling_cost`, `pph_23` / `storage_cost`, `others_dip_cost` / `others` / `dip_iata` / `other_operational_cost`, `total_cost`) and `OUTSTANDING_REPORT` (`outstanding_amount` / `amount` / `amount rp`).
- Exclude `"ignored"` rows in `UploadForm` review so totals reflect actual valid/invalid extracted data rows across **all pages**.

- [ ] **Step 2: Add `<tfoot>` total row to `UploadForm` (`components/UploadForm/uploadform.tsx`)**

Compute `columnTotals` via `useMemo` over `review.rows` and render a sticky/highlighted `<tfoot className="border-t-2 border-slate-200 bg-slate-50 font-bold text-slate-900">` row at the bottom of the Extracted Data table showing `Total` and formatted sums for each numeric column.

- [ ] **Step 3: Add `<tfoot>` total row to `DocumentPreviewModal` (`components/Sales Overview/DocumentsPanel.tsx`)**

Compute `stagingTotals` via `useMemo` over all `preview.rows` and render `<tfoot className="border-t-2 border-slate-200 bg-slate-50 font-bold text-slate-900">` at the bottom of the Extracted Data table in `DocumentPreviewModal` so QA can cross-check document totals directly from Recent Documents and Upload Documents.

- [ ] **Step 4: Verify typecheck**

Run: `npx tsc --noEmit`
Expected: Exit code `0`.

---

### Task 3: Customer Analysis Month Filter (`This Month`, `Previous Months`, `Custom`)

**Files:**
- Create: `components/PeriodFilterBar.tsx` (shared `QuickPeriodFilters` & `MonthRangePicker` extracted from `SalesOverview.tsx`)
- Modify: `components/Sales Overview/SalesOverview.tsx` (consume `PeriodFilterBar`)
- Modify: `app/customer-analytics/page.tsx` (add `startPeriod`, `endPeriod` state, `PeriodFilterBar`, and pass `start_period`/`end_period` query params)
- Modify: `app/api/v1/customers/analytics/route.ts`
- Modify: `lib/customerApi.ts` (support optional `startPeriod` & `endPeriod` filtering in `fetchCustomerAnalytics`)

**Interfaces:**
- Produces: `<QuickPeriodFilters startPeriod endPeriod onStartPeriodChange onEndPeriodChange disabled showAllOption? onClearPeriod? />` in `components/PeriodFilterBar.tsx`

- [ ] **Step 1: Extract `QuickPeriodFilters` & `MonthRangePicker` into `components/PeriodFilterBar.tsx`**

Keep identical styling and behavior to `SalesOverview.tsx`, and add an optional `All` / reset chip or default range support for `CustomerAnalyticsPage` so users can switch between `All`, `This Month`, `Previous Months`, and `Custom` calendar modal picker.

- [ ] **Step 2: Add `start_period` and `end_period` filtering to `app/api/v1/customers/analytics/route.ts` and `lib/customerApi.ts`**

When `startPeriod` and `endPeriod` are provided, filter `c1_sales_records` (`period_month` between `startPeriod` and `endPeriod`) and `c1_outstanding_invoices` (`create_date` / `due_date` YYYY-MM within range) via Prisma aggregation/query so KPI cards and customer rows reflect the selected month range accurately without changing DB schema or running migrations.

- [ ] **Step 3: Wire `QuickPeriodFilters` into `app/customer-analytics/page.tsx`**

Add `startPeriod` / `endPeriod` state (sync with URL params if present) and pass to `/api/v1/customers/analytics`.

- [ ] **Step 4: Verify typecheck**

Run: `npx tsc --noEmit`
Expected: Exit code `0`.

---

### Task 4: Skeleton Consistency & Design Alignment (Full-Load vs Searchbar Table-Only)

**Files:**
- Modify: `components/skeletons/FullContentSkeletons.tsx`
- Modify: `components/Sales Overview/SalesOverview.tsx`
- Modify: `app/uploaded-documents/page.tsx`
- Modify: `app/customer-analytics/page.tsx`
- Modify: `components/OverdueAlertView.tsx`
- Modify: `tests/full-content-skeleton.test.mjs` & `tests/navbar-skeleton.test.mjs`

**Interfaces:**
- Consumes: `hasLoaded`, `isFullRefreshing`, `isLoading` states on each page

- [ ] **Step 1: Align `FullContentSkeletons.tsx` dimensions with real UI**

Update `SalesOverviewFullSkeleton` (include subtitle + chart filter skeleton), `UploadedDocumentsFullSkeleton`, `CustomerAnalyticsFullSkeleton` (include subtitle + period filter bar + sort/search), `OverdueAlertFullSkeleton`, `CustomerDetailFullSkeleton`, and `FollowUpFormSkeleton` so every title, subtitle, filter, card, chart, and table row matches the exact real layout dimensions (zero CLS).

- [ ] **Step 2: Gate initial load & full refresh with full skeleton; keep searchbar typing table-only**

- In `SalesOverview.tsx`: when `isLoading`, render `SalesOverviewFullSkeleton isInnerOnly` (or header/filter skeletons matching real layout) so title, subtitle, and filters skeletonize on load/refresh.
- In `app/uploaded-documents/page.tsx`, `app/customer-analytics/page.tsx`, and `components/OverdueAlertView.tsx`: track `isTableRefetching` / `hasLoaded && !isFullRefreshing` so:
  - On **initial load (`!hasLoaded`)** or **manual full refresh (`isFullRefreshing`)**: render the full page skeleton (`UploadedDocumentsFullSkeleton isInnerOnly`, `CustomerAnalyticsFullSkeleton isInnerOnly`, `OverdueAlertFullSkeleton isInnerOnly`) including title and filter skeletons.
  - When **typing in the searchbar or changing table filters/page after initial load**: keep heading, KPIs, and searchbar/filters mounted and only render the table body skeleton (`DocumentTableSkeleton`, `CustomerTableSkeleton`, `InvoiceTable` loading).

- [ ] **Step 3: Update skeleton tests**

Update assertions in `tests/full-content-skeleton.test.mjs` and `tests/navbar-skeleton.test.mjs` to verify both full-load skeletons and table-only search skeletons.

---

### Task 5: >67% Zoom-Out Responsiveness & LCP / CLS / INP Optimization Across All Pages

**Files:**
- Modify: `components/AppShell.tsx`, `components/Header.tsx`, `components/sidebar.tsx`
- Modify: `components/Sales Overview/SalesOverview.tsx`, `app/uploaded-documents/page.tsx`, `app/customer-analytics/page.tsx`, `components/OverdueAlertView.tsx`, `components/CustomerAnalyticsDetail.tsx`, `components/OverdueInvoiceCreateView.tsx`, `components/OverdueInvoiceEditView.tsx`, `components/skeletons/FullContentSkeletons.tsx`

**Interfaces:**
- Consumes: `useAccount()` from `components/account-provider.tsx`

- [ ] **Step 1: Fix zoom-out (>67% / <=50%) layout clipping & narrow strip issue**

- Replace `overflow-x-hidden` on outer page `<main>` / wrapper shells with `overflow-x-clip` so `position: sticky` on `<Header />` never misbehaves or clips content on extreme zoom/scroll.
- Replace restrictive `max-w-[1800px] 2xl:max-w-[2160px]` content caps with fluid `w-full` (keeping comfortable responsive padding `p-3.5 sm:p-6 lg:p-8`) across all pages and skeletons so at 50% zoom (`3840px` logical width) the dashboard expands cleanly without leaving huge empty side margins.
- Ensure `Header.tsx` and `sidebar.tsx` maintain `shrink-0`, non-collapsing flex widths, and full viewport height (`h-dvh` / `inset-y-0`) at any zoom scale.

- [ ] **Step 2: Optimize LCP, CLS, and INP in Detail & Follow-up Views**

- In `components/CustomerAnalyticsDetail.tsx`, `components/OverdueInvoiceCreateView.tsx`, and `components/OverdueInvoiceEditView.tsx`: remove redundant `fetch("/api/v1/account/me")` calls and read `account?.app_role` & `account?.id` directly from `useAccount()`, eliminating an extra blocking network request per navigation.
- Add `useMemo` around heavy derived arrays/totals (`CustomerAnalyticsDetail` rows, `UploadForm` / `DocumentPreviewModal` totals) and `loading="eager"` / explicit dimensions to prevent CLS and improve INP.

- [ ] **Step 3: Run full verification**

Run:
1. `npx tsc --noEmit`
2. `node --test --test-concurrency=2 tests/*.test.mjs`
3. `npx next build`
Expected: All typechecks, tests, and production build exit with code `0`.
