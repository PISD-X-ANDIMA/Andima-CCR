# Sales Overview Layout Refactor & Upload Documents Naming Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Refactor Sales Overview to remove `"Period"` from metric card labels, replace the 4 macro cards with `Revenue`, `Cost`, `Profit`, and `Outstanding` in a 4-card top row, keep only the full-width `Sales & Cost Performance Trend` chart below them (matching the rough sketch), remove the Overdue Alert list from Sales Overview, and rename the Sidebar + Page title from `"Uploaded Documents"` to `"Upload Documents"` while placing `"Uploaded Documents"` as the document list table heading.

**Architecture:** Task 1 updates i18n (`lib/i18n/en.ts`, `lib/i18n/id.ts`), `components/sidebar.tsx`, `components/Header.tsx`, and `app/uploaded-documents/page.tsx` while keeping the `/uploaded-documents` URL intact to avoid breaking existing links. Task 2 updates `components/Sales Overview/SalesOverview.tsx` and `components/Sales Overview/SalesOverviewExportModal.tsx` to render the 4-card macro row (`Revenue`, `Cost`, `Profit`, `Outstanding`), a single full-width `Sales & Cost Performance Trend` chart, and no `AlertPanel`, then updates the stale `AlertPanel` test assertions and runs full `typecheck`, `next build`, and `node --test`.

**Tech Stack:** Next.js 16 (App Router, React 19, TypeScript), Tailwind CSS, Recharts, `useLanguage` i18n, Node.js native test runner (`node --test`).

**Spec:** Inline user specification + attached layout sketch (`media_1796231092430_41a67a9f.jpg`) from conversation (2026-12-03).

## Global Constraints

- Strictly no emojis in code, comments, tests, or commit messages.
- Keep route URL `/uploaded-documents` unchanged so existing bookmarks and `Link href="/uploaded-documents"` references continue working.
- Remove `"Period"` from Sales Overview metric card labels and details; keep period-range filter controls (`This Month` / `Previous Months` / `Custom`) functional.
- Keep `RecentDocumentsPanel` in `SalesOverview.tsx` intact.
- Keep `docs/` ignored by Git.

## Review Focus

- `SalesOverview` test alignment: `tests/ui-components-design.test.mjs` and `tests/navbar-skeleton.test.mjs` previously asserted `AlertPanel` (`onPageSizeChange` and `overdueAlertsList`) inside `SalesOverview.tsx`; Task 2 updates those assertions cleanly to reflect `AlertPanel` removal.
- Header translation lookup: `app/uploaded-documents/page.tsx` passes `pageName="Upload Documents"` to `<Header />`; `components/Header.tsx` must map both `"Upload Documents"` and `"Uploaded Documents"` to `t("nav.uploadedDocuments", "Upload Documents")`.
- 4-card top row + full-width chart responsiveness: `grid-cols-1 sm:grid-cols-2 xl:grid-cols-4` for the 4 cards and `grid-cols-1` for the single `Sales & Cost Performance Trend` chart must render cleanly from mobile (`320px`) to wide monitors (`1800px`).
- `SalesOverviewExportModal` consistency: remove `"Period"` from card titles inside `SalesOverviewExportModal.tsx` so exported reports match the updated UI labels.
- Unused imports/functions after removing `AlertPanel`: remove `Pagination`, `AlertPanel`, `AlertCard`, and `AlertSkeleton` from `SalesOverview.tsx` so `tsc --noEmit` and ESLint stay clean.

---

### Task 1: Rename Page/Sidebar to "Upload Documents" and Set Table Title to "Uploaded Documents"

**Files:**
- Modify: `lib/i18n/en.ts:5,103-118,325-327`
- Modify: `lib/i18n/id.ts:5,103-118,325-327`
- Modify: `components/sidebar.tsx:212`
- Modify: `components/Header.tsx:34-36`
- Modify: `app/uploaded-documents/page.tsx:190-215`
- Test: `tests/ui-components-design.test.mjs`

**Interfaces:**
- Produces: `nav.uploadedDocuments` (`"Upload Documents"` / `"Unggah Dokumen"`), `upload.title` (`"Upload Documents"` / `"Unggah Dokumen"`), `upload.tableTitle` (`"Uploaded Documents"` / `"Dokumen Terunggah"`), and `"Period"`-free `salesOverview` metric card keys in `en.ts` and `id.ts`.

- [ ] **Step 1: Write the failing test**

Append a test to `tests/ui-components-design.test.mjs` asserting:
1. `en.ts` and `id.ts` set `nav.uploadedDocuments` and `upload.title` to `"Upload Documents"` / `"Unggah Dokumen"` and `upload.tableTitle` to `"Uploaded Documents"` / `"Dokumen Terunggah"`.
2. `en.ts` and `id.ts` `salesOverview` metric card labels (`salesProfit`, `costRequirement`, `outstandingPeriod`, `revenue`) contain no `"Period"` / `"Periode"`.
3. `components/sidebar.tsx` and `app/uploaded-documents/page.tsx` use `"Upload Documents"` for nav/page title and `upload.tableTitle` above the documents list table.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --env-file=.env --test tests/ui-components-design.test.mjs`
Expected: FAIL on `"Uploaded Documents"` in `en.ts`, `sidebar.tsx`, and `app/uploaded-documents/page.tsx`.

- [ ] **Step 3: Update i18n, sidebar, header, and uploaded-documents page**

- In `lib/i18n/en.ts`:
  - `nav.uploadedDocuments`: `"Upload Documents"`
  - `upload.title`: `"Upload Documents"`, add `upload.tableTitle`: `"Uploaded Documents"`
  - `salesOverview`: `salesProfit`: `"Profit"`, `salesProfitFormula`: `"Profit = Revenue - Cost"`, `costRequirement`: `"Cost"`, `outstandingPeriod`: `"Outstanding"`, `revenue`: `"Revenue"`, `revenueDetail`: `"Total validated sales revenue"`.
- In `lib/i18n/id.ts`:
  - `nav.uploadedDocuments`: `"Unggah Dokumen"`
  - `upload.title`: `"Unggah Dokumen"`, add `upload.tableTitle`: `"Dokumen Terunggah"`
  - `salesOverview`: `salesProfit`: `"Laba"`, `salesProfitFormula`: `"Laba = Pendapatan - Biaya"`, `costRequirement`: `"Biaya"`, `outstandingPeriod`: `"Piutang"`, `revenue`: `"Pendapatan"`, `revenueDetail`: `"Total pendapatan penjualan tervalidasi"`.
- In `components/sidebar.tsx:212`: update fallback to `"Upload Documents"`.
- In `components/Header.tsx:34`: handle both `"Upload Documents"` and `"Uploaded Documents"`.
- In `app/uploaded-documents/page.tsx`: pass `pageName="Upload Documents"` to `<Header />`, use fallback `"Upload Documents"` on `<h1>`, and add a table section header `<div className="border-b border-slate-100 px-4 py-3"><h2 className="text-sm font-bold text-slate-900 font-heading">{t("upload.tableTitle", "Uploaded Documents")}</h2></div>` (or skeleton bar when `loading`) above the filter/table card.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --env-file=.env --test tests/ui-components-design.test.mjs`
Expected: PASS (0 failures).

- [ ] **Step 5: Commit**

```bash
git add lib/i18n/en.ts lib/i18n/id.ts components/sidebar.tsx components/Header.tsx app/uploaded-documents/page.tsx tests/ui-components-design.test.mjs
git commit -m "feat(i18n): rename page and sidebar to Upload Documents and strip Period from metric labels"
```

---

### Task 2: Refactor Sales Overview Cards, Single Full-Width Chart, Remove Overdue Alert List, and Verify Build

**Files:**
- Modify: `components/Sales Overview/SalesOverview.tsx:1-415`
- Modify: `components/Sales Overview/SalesOverviewExportModal.tsx:630-650,805-825,940-975,1220-1255`
- Modify: `tests/ui-components-design.test.mjs`
- Modify: `tests/navbar-skeleton.test.mjs`

**Interfaces:**
- Consumes: `summary`, `series`, `documents` props in `SalesOverview` (keeping optional `alerts?: AlertRow[]` on `Props` so `app/sales-overview/page.tsx` and tests remain compatible without type errors).
- Produces: 4-card macro row (`Revenue`, `Cost`, `Profit`, `Outstanding`), single full-width `Sales & Cost Performance Trend` chart, `RecentDocumentsPanel`, and no `AlertPanel`.

- [ ] **Step 1: Write the failing test**

- Update `tests/ui-components-design.test.mjs` (removing stale `AlertPanel` `onPageSizeChange` check on `SalesOverview.tsx`) and `tests/navbar-skeleton.test.mjs` (removing stale `salesOverview.overdueAlertsList` skeleton check on `SalesOverview.tsx`), and add a test asserting:
  - `SalesOverview.tsx` renders the 4 macro cards (`Revenue`, `Cost`, `Profit`, `Outstanding`) without `"Period"` labels or `Net Margin Ratio`.
  - `SalesOverview.tsx` renders only 1 `<ChartAreaStacked` (`metrics={["revenue", "cost", "total_outstanding"]}`) inside a full-width `grid-cols-1` section.
  - `SalesOverview.tsx` does NOT define or render `AlertPanel` or `AlertCard`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --env-file=.env --test tests/ui-components-design.test.mjs tests/navbar-skeleton.test.mjs`
Expected: FAIL because `SalesOverview.tsx` still renders 4 charts, `AlertPanel`, and `"Period"` card labels.

- [ ] **Step 3: Refactor `SalesOverview.tsx` and strip `"Period"` in `SalesOverviewExportModal.tsx`**

- In `components/Sales Overview/SalesOverview.tsx`:
  - Update the 4 `MetricCard`s in `grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4`:
    1. `Revenue`: `t("salesOverview.revenue", "Revenue")`, value `summary?.revenue ?? 0`, detail `t("salesOverview.revenueDetail", "Total validated sales revenue")`, `Wallet` icon.
    2. `Cost`: `t("salesOverview.costRequirement", "Cost")`, value `summary?.cost ?? 0`, detail `t("salesOverview.costDetail", "Total operational costs")`, `Receipt` icon.
    3. `Profit`: `t("salesOverview.salesProfit", "Profit")`, value `summary?.sales_profit ?? 0`, detail `t("salesOverview.salesProfitFormula", "Profit = Revenue - Cost")`, formula `t("salesOverview.salesProfitFormula", "Profit = Revenue - Cost")`, `PieChart` icon.
    4. `Outstanding`: `t("salesOverview.outstandingPeriod", "Outstanding")`, value `summary?.total_outstanding ?? 0`, detail `t("salesOverview.outstandingDetail", "Total uncollected invoices")`, `AlertCircle` icon.
  - Change `<section aria-label="Sales Overview Charts" className="grid grid-cols-1 gap-6">` to contain only the single full-width `<ChartAreaStacked title={t("salesOverview.chartsTitle", "Sales & Cost Performance Trend")} series={series} metrics={["revenue", "cost", "total_outstanding"]} startPeriod={startPeriod} endPeriod={endPeriod} loading={isLoading} error={error} />`.
  - Remove `<AlertPanel ... />`, `AlertPanel`, `AlertCard`, `AlertSkeleton`, and unused `Pagination` import.
- In `components/Sales Overview/SalesOverviewExportModal.tsx`: replace `"Sales Profit Period"`, `"Cost Requirement Period"`, and `"Outstanding Period"` labels with `"Profit"`, `"Cost"`, and `"Outstanding"` (keeping export modal layout intact).

- [ ] **Step 4: Run full verification**

Run sequentially:
- `npm run typecheck` (Expected: exit code 0)
- `npx next build` (Expected: exit code 0)
- `node --env-file=.env --test --test-concurrency=4 tests/*.test.mjs` (Expected: 0 failures)

- [ ] **Step 5: Commit**

```bash
git add "components/Sales Overview/SalesOverview.tsx" "components/Sales Overview/SalesOverviewExportModal.tsx" tests/ui-components-design.test.mjs tests/navbar-skeleton.test.mjs
git commit -m "refactor(sales-overview): 4 macro cards (Revenue, Cost, Profit, Outstanding), single full-width chart, remove overdue alert list"
```
