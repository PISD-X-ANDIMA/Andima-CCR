# Multi-Viewport Responsiveness Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make all core authenticated pages and modals (`Sales Overview`, `Upload Documents`, `Customer Analytics`, `Customer Analytics Breakdown`, `Overdue Alert`, `Overdue Alert Preview`, `Add Follow-up Log`, and `Edit Follow-up Log`) cleanly responsive across mobile (`360px+`), tablet (`768px+`), laptop (`1220px`), desktop (`1480px`), and TV/ultrawide (`1920px–2560px+`) viewports.

**Architecture:** Preserve existing domain logic and visual design tokens while fixing concrete layout breakpoints: (1) account for the `250px` sidebar at `1220px` (`970px` content width) and `1480px` (`1230px` content width), (2) eliminate fixed pixel widths on mobile inputs, dropdowns, and truncated filenames, (3) replace `height="100%"` in `CustomerPaymentTrendChart` with explicit numeric height so Recharts never collapses, and (4) standardize ultrawide/TV container bounds (`max-w-[2160px]`) across all pages including Add/Edit Follow-up Log.

**Tech Stack:** Next.js App Router, React 19, Tailwind CSS v4, Recharts, Node built-in test runner (`node --test`).

**Spec:** User To-Do request `<Responsiveability>` (all 7 named pages/flows across mobile, tablet, PC, `1220`, `1480`, TV, etc.).

## Global Constraints

- Strictly NO emojis anywhere in code, tests, docs, or commit messages.
- Keep `docs/` ignored by Git; do not force-add plan files.
- Preserve all existing API calls, translations (`en`/`id`), and functional test contracts.
- Run `npm run typecheck`, `npx next build`, and `node --env-file=.env --test --test-concurrency=4 tests/*.test.mjs` after final edits.

## Review Focus

- `360px` mobile horizontal overflow: fixed-width search boxes (`w-64`, `w-[180px]`, `min-w-[560px]`), notification popover (`w-72`), and 2-column button grids (`grid-cols-2`) must never push viewport width beyond `100vw`.
- `1220px` laptop with `250px` sidebar open (`970px` inner width): toolbars, KPI grids, and 5-card breakdown grids must not wrap into awkward orphan rows or clip currency text.
- `1480px` desktop with `250px` sidebar open (`1230px` inner width): 5-column breakdown cards must wrap/shrink text cleanly with `min-w-0` and `tabular-nums`.
- `1920px–2560px+` TV / ultrawide screens: pages without `max-w` (`OverdueInvoiceCreateView`, `OverdueInvoiceEditView`) must not stretch edge-to-edge; all pages must center cleanly up to `max-w-[2160px]`.
- Recharts collapse inside flex/card wrappers: `CustomerPaymentTrendChart` must use explicit numeric height (`260`) like `ChartAreaStacked` (`380`).

---

### Task 1: Shared Header, Pagination, and Table Overflow Guards

**Files:**
- Modify: `components/Header.tsx:46-197`
- Modify: `components/Pagination.tsx:91-125`
- Modify: `components/CustomTable.tsx:88-96`
- Test: `tests/ui-components-design.test.mjs`

**Interfaces:**
- Consumes: Existing `HeaderProps`, `PaginationProps`, `CustomTableProps<T>`.
- Produces: Mobile-safe header compartments, bounded notification popover (`w-[min(18rem,calc(100vw-1.5rem))]`), and responsive table/pagination wrapping.

- [ ] **Step 1: Write the failing test**

Add a test in `tests/ui-components-design.test.mjs` asserting:
- `components/Header.tsx` uses `w-[min(18rem,calc(100vw-1.5rem))]` on `#notifDropdown` and responsive padding `px-2.5 sm:px-3.5` on header compartments.
- `components/Pagination.tsx` includes `flex-wrap` on the pagination controls container so page numbers wrap cleanly on `360px` mobile.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/ui-components-design.test.mjs`
Expected: FAIL because `Header.tsx` still has fixed `w-72` and `px-3.5`/`px-4`.

- [ ] **Step 3: Update `components/Header.tsx`, `components/Pagination.tsx`, and `components/CustomTable.tsx`**

In `components/Header.tsx`:
- Update burger compartment padding to `px-2.5 sm:px-3.5`, language compartment to `px-2 sm:px-3`, notification compartment to `px-2.5 sm:px-4`, and `#notifDropdown` width to `w-[min(18rem,calc(100vw-1.5rem))] right-2 sm:right-3`.
In `components/Pagination.tsx`:
- Ensure the page-button list container uses `flex-wrap justify-center` so narrow mobile viewports never overflow horizontally.
In `components/CustomTable.tsx`:
- Ensure `<div className="w-full overflow-x-auto overscroll-x-contain">` for smooth mobile/tablet horizontal scrolling.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/ui-components-design.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add components/Header.tsx components/Pagination.tsx components/CustomTable.tsx tests/ui-components-design.test.mjs
git commit -m "fix(ui): harden header, pagination, and table containers for mobile viewports"
```

---

### Task 2: Sales Overview & Export Modal Responsiveness

**Files:**
- Modify: `components/Sales Overview/SalesOverview.tsx:190-265`
- Modify: `components/Sales Overview/SalesOverviewExportModal.tsx` (modal overlay & dialog wrapper)
- Test: `tests/ui-components-design.test.mjs`

**Interfaces:**
- Consumes: Existing `SalesOverviewProps` and `SalesOverviewExportModalProps`.
- Produces: Responsive Sales Overview container (`max-w-[2160px]` for TV), `1220px`-aware toolbar and 4-card KPI grid (`sm:grid-cols-2 lg:grid-cols-4`), and mobile-safe export modal padding.

- [ ] **Step 1: Write the failing test**

Add a test in `tests/ui-components-design.test.mjs` asserting:
- `components/Sales Overview/SalesOverview.tsx` uses `max-w-[2160px]` and `lg:grid-cols-4` for the 4 macro metric cards (`Revenue`, `Cost`, `Profit`, `Outstanding`) so `1220px` and `1480px` render 4 cards across instead of 2x2.
- `components/Sales Overview/SalesOverviewExportModal.tsx` uses responsive modal padding (`p-2 sm:p-4` on backdrop, `p-4 sm:p-6` on header/body/footer) and `max-h-[92vh]`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/ui-components-design.test.mjs`
Expected: FAIL because `SalesOverview.tsx` still uses `max-w-[1800px]` and `xl:grid-cols-4`.

- [ ] **Step 3: Update `SalesOverview.tsx` and `SalesOverviewExportModal.tsx`**

In `components/Sales Overview/SalesOverview.tsx`:
- Change `max-w-[1800px]` to `max-w-[2160px]` and `p-3.5 sm:p-6 lg:p-8` on `<main>`.
- Change `header` from `xl:flex-row xl:items-center` to `lg:flex-row lg:items-center` with `w-full lg:w-auto` on the filter/action wrapper so `1220px` aligns cleanly.
- Change KPI grid (and `MetricSkeleton`) from `sm:grid-cols-2 xl:grid-cols-4` to `sm:grid-cols-2 lg:grid-cols-4`, and ensure `MetricCard` root has `min-w-0` so long IDR currency values never overflow.
In `components/Sales Overview/SalesOverviewExportModal.tsx`:
- Update modal backdrop/dialog padding to `p-2 sm:p-4` and `max-h-[92vh]`, with responsive header/body/footer padding `p-4 sm:p-6` and `flex-wrap` on action buttons.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/ui-components-design.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add "components/Sales Overview/SalesOverview.tsx" "components/Sales Overview/SalesOverviewExportModal.tsx" tests/ui-components-design.test.mjs
git commit -m "fix(sales-overview): improve layout responsiveness from mobile to TV"
```

---

### Task 3: Upload Documents Page & Upload Form Modal Responsiveness

**Files:**
- Modify: `app/uploaded-documents/page.tsx:190-275`
- Modify: `components/UploadForm/uploadform.tsx` (modal container & padding)
- Test: `tests/ui-components-design.test.mjs`

**Interfaces:**
- Consumes: Existing `app/uploaded-documents/page.tsx` state and `UploadFormProps`.
- Produces: Mobile-friendly full-width filter dropdowns (`w-full sm:w-[180px]`, `w-full sm:w-[150px]`), `lg:flex-row` filter toolbar for `1220px`, and `max-w-[2160px]` TV container.

- [ ] **Step 1: Write the failing test**

Add a test in `tests/ui-components-design.test.mjs` asserting:
- `app/uploaded-documents/page.tsx` uses `max-w-[2160px]`, `lg:flex-row` on the search/filter bar, and `w-full sm:w-[180px]` / `w-full sm:w-[150px]` on the filter dropdown wrappers.
- `components/UploadForm/uploadform.tsx` uses `max-h-[92vh]` and `overflow-y-auto` on its modal dialog card.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/ui-components-design.test.mjs`
Expected: FAIL because `app/uploaded-documents/page.tsx` still uses `max-w-[1800px]`, `xl:flex-row`, and fixed `w-[180px]` / `w-[150px]`.

- [ ] **Step 3: Update `app/uploaded-documents/page.tsx` and `components/UploadForm/uploadform.tsx`**

In `app/uploaded-documents/page.tsx`:
- Update `<main>` to `max-w-[2160px]` and `p-3.5 sm:p-6 lg:p-8`.
- Update filter bar to `lg:flex-row lg:items-center lg:justify-between`.
- Update dropdown wrappers (and skeleton equivalents) to `w-full sm:w-[180px]` and `w-full sm:w-[150px]`.
- Update delete confirmation dialog padding to `p-5 sm:p-7`.
In `components/UploadForm/uploadform.tsx`:
- Ensure the modal wrapper uses `p-2 sm:p-4`, `max-h-[92vh]`, and `overflow-y-auto` so tall upload forms remain usable on landscape phones and small tablets.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/ui-components-design.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/uploaded-documents/page.tsx components/UploadForm/uploadform.tsx tests/ui-components-design.test.mjs
git commit -m "fix(upload-documents): make filters, table shell, and upload modal responsive"
```

---

### Task 4: Customer Analytics & Customer Analysis Breakdown Responsiveness

**Files:**
- Modify: `app/customer-analytics/page.tsx:90-235`
- Modify: `components/KpiSummaryCards.tsx:53-68`
- Modify: `components/CustomerAnalyticsDetail.tsx:160-355,510-585`
- Modify: `components/CustomerPaymentTrendChart.tsx:120-170`
- Test: `tests/ui-components-design.test.mjs`

**Interfaces:**
- Consumes: Existing `KpiSummary`, `CustomerAnalyticsDetail` props, and `CustomerPaymentTrendChartProps`.
- Produces: Horizontal-scroll-free Customer Analytics list table on mobile, `1220px`-aware KPI grids (`lg:grid-cols-4` on list, `sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5` on breakdown), full-width mobile search in breakdown (`w-full sm:w-80`), and explicit `height={260}` on `CustomerPaymentTrendChart`.

- [ ] **Step 1: Write the failing test**

Add a test in `tests/ui-components-design.test.mjs` asserting:
- `app/customer-analytics/page.tsx` uses `max-w-[2160px]`, `w-full sm:w-[160px]` for the sort dropdown, and does not force `min-w-[560px]` on the 2-column company table.
- `components/KpiSummaryCards.tsx` uses `sm:grid-cols-2 lg:grid-cols-4` and `min-w-0`.
- `components/CustomerAnalyticsDetail.tsx` uses `max-w-[2160px]`, `w-full sm:w-80` for `#codeSearch`, and `sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5` for the 5-card breakdown grid.
- `components/CustomerPaymentTrendChart.tsx` uses `height={260}` and `minHeight: 260` on its chart container and `<ResponsiveContainer>`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/ui-components-design.test.mjs`
Expected: FAIL on all 4 assertions.

- [ ] **Step 3: Update Customer Analytics & Breakdown components**

In `app/customer-analytics/page.tsx`:
- Update `<main>` to `max-w-[2160px]` and `p-3.5 sm:p-6 lg:p-8`.
- Update sort dropdown wrapper to `w-full sm:w-[160px]`.
- Remove `min-w-[560px]` from the 2-column table (`w-full`) and adjust cell padding to `px-3 py-3.5 sm:px-6 sm:py-4`.
In `components/KpiSummaryCards.tsx`:
- Update grid to `sm:grid-cols-2 lg:grid-cols-4` and add `min-w-0` on each card + `break-words tabular-nums` on value text.
In `components/CustomerAnalyticsDetail.tsx`:
- Update header/main containers to `max-w-[2160px]`.
- Change search wrapper from `w-64 sm:w-80` to `w-full sm:w-80` (and parent to `w-full sm:w-auto`).
- Update 5-card breakdown grid (and `DetailSkeleton`) from `md:grid-cols-2 xl:grid-cols-5` to `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5`, adding `min-w-0` on cards.
In `components/CustomerPaymentTrendChart.tsx`:
- Replace `<div className="h-64 w-full min-w-0"><ResponsiveContainer width="100%" height="100%">` with `<div className="w-full min-w-0" style={{ width: "100%", height: 260, minHeight: 260 }}><ResponsiveContainer width="100%" height={260}>`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/ui-components-design.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/customer-analytics/page.tsx components/KpiSummaryCards.tsx components/CustomerAnalyticsDetail.tsx components/CustomerPaymentTrendChart.tsx tests/ui-components-design.test.mjs
git commit -m "fix(customer-analytics): responsive grids, mobile search, and explicit chart height"
```

---

### Task 5: Overdue Alert & Overdue Alert Preview Modal Responsiveness

**Files:**
- Modify: `components/OverdueAlertView.tsx:215-330`
- Modify: `components/OverdueInvoicePreviewModal.tsx:105-245`
- Test: `tests/ui-components-design.test.mjs`

**Interfaces:**
- Consumes: Existing `OverdueAlertView` state and `OverdueInvoicePreviewModalProps`.
- Produces: `1220px`-aligned KPI grid and filter bar in `OverdueAlertView`, `max-w-[2160px]` TV container, and mobile-safe `grid-cols-1 sm:grid-cols-2` action buttons + responsive padding in `OverdueInvoicePreviewModal`.

- [ ] **Step 1: Write the failing test**

Add a test in `tests/ui-components-design.test.mjs` asserting:
- `components/OverdueAlertView.tsx` uses `max-w-[2160px]`, `sm:grid-cols-2 lg:grid-cols-4` for KPI cards, and `lg:flex-row lg:items-center lg:justify-between` for the filter bar.
- `components/OverdueInvoicePreviewModal.tsx` uses `grid-cols-1 sm:grid-cols-2` for the WhatsApp/Email contact buttons, `p-4 sm:p-6` on body, and `max-w-3xl 2xl:max-w-4xl`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/ui-components-design.test.mjs`
Expected: FAIL because `OverdueAlertView.tsx` uses `max-w-[1800px]`/`xl:grid-cols-4` and `OverdueInvoicePreviewModal.tsx` uses `grid-cols-2` and `p-6`.

- [ ] **Step 3: Update `OverdueAlertView.tsx` and `OverdueInvoicePreviewModal.tsx`**

In `components/OverdueAlertView.tsx`:
- Update `<main>` to `max-w-[2160px]` and `p-3.5 sm:p-6 lg:p-8`.
- Update KPI grid and `KpiSkeleton` to `sm:grid-cols-2 lg:grid-cols-4` with `min-w-0`.
- Update filter bar container from `xl:flex-row` to `lg:flex-row lg:items-center lg:justify-between`.
In `components/OverdueInvoicePreviewModal.tsx`:
- Update modal backdrop padding to `p-2 sm:p-4`, dialog width to `max-w-3xl 2xl:max-w-4xl`, header to `px-4 py-3 sm:px-6 sm:py-4`, body to `p-4 sm:p-6`, and quick-contact buttons from `grid-cols-2` to `grid-cols-1 sm:grid-cols-2`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/ui-components-design.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add components/OverdueAlertView.tsx components/OverdueInvoicePreviewModal.tsx tests/ui-components-design.test.mjs
git commit -m "fix(overdue-alert): responsive alert dashboard and preview modal layouts"
```

---

### Task 6: Add & Edit Follow-up Log Responsiveness

**Files:**
- Modify: `components/OverdueInvoiceCreateView.tsx:330-460,550-775`
- Modify: `components/OverdueInvoiceEditView.tsx:335-465,620-810`
- Test: `tests/ui-components-design.test.mjs`

**Interfaces:**
- Consumes: Existing `OverdueInvoiceCreateViewProps` and `OverdueInvoiceEditViewProps`.
- Produces: Centered `mx-auto w-full max-w-[2160px]` containers for TV, `flex-wrap` mobile-safe headers, and fluid `min-w-0 max-w-full truncate` attachment labels.

- [ ] **Step 1: Write the failing test**

Add a test in `tests/ui-components-design.test.mjs` asserting:
- `components/OverdueInvoiceCreateView.tsx` and `components/OverdueInvoiceEditView.tsx` both use `mx-auto w-full max-w-[2160px]` on their header inner wrapper and `<main>`, and neither uses fixed `max-w-[280px]` or `max-w-[220px]` on attachment filenames.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/ui-components-design.test.mjs`
Expected: FAIL because neither view has `max-w-[2160px]` and both have fixed `max-w-[280px]` / `max-w-[220px]`.

- [ ] **Step 3: Update `OverdueInvoiceCreateView.tsx` and `OverdueInvoiceEditView.tsx`**

In both `components/OverdueInvoiceCreateView.tsx` and `components/OverdueInvoiceEditView.tsx`:
- Add `mx-auto w-full max-w-[2160px]` to both the `<header>` inner flex container and `<main>`, with `px-3.5 sm:px-6 lg:px-8` and `flex-wrap gap-2`.
- Replace fixed `max-w-[280px]` / `max-w-[220px]` attachment filename truncation with `min-w-0 flex-1 truncate`.
- In `OverdueInvoiceEditView.tsx` edit modal: update backdrop `p-2 sm:p-4`, header `px-4 py-3 sm:px-6 sm:py-4`, form body `p-4 sm:p-6`, and `max-w-xl 2xl:max-w-2xl`.

- [ ] **Step 4: Run full verification suite**

Run: `npm run typecheck`
Expected: Exit code `0`.
Run: `npx next build`
Expected: Exit code `0`.
Run: `node --env-file=.env --test --test-concurrency=4 tests/*.test.mjs`
Expected: All non-skipped tests pass (`0` failures).

- [ ] **Step 5: Commit**

```bash
git add components/OverdueInvoiceCreateView.tsx components/OverdueInvoiceEditView.tsx tests/ui-components-design.test.mjs
git commit -m "fix(follow-up): responsive header, TV bounds, and mobile modals on add/edit logs"
```
