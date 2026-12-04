# General Skeleton Alignment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Align every page and modal skeleton (`Sales Overview`, `Upload Documents`, `Customer Analytics`, `Customer Analytics Breakdown`, `Overdue Alert`, `Overdue Invoice Preview`, `Add Follow-up Log`, and `Edit Follow-up Log`) with the exact current layout, section order, column count, row count, and responsive breakpoints of its corresponding live view.

**Architecture:** Update `components/skeletons/FullContentSkeletons.tsx`, `components/CustomerAnalyticsDetail.tsx` (`DetailSkeleton`), `components/OverdueInvoicePreviewSkeleton.tsx`, and `components/FollowUpFormSkeleton.tsx` (adding `mode?: "create" | "edit"` for Add vs Edit Follow-up Log) while preserving all existing skeleton export names and contracts in `tests/full-content-skeleton.test.mjs`.

**Tech Stack:** Next.js App Router, React 19, Tailwind CSS v4, Node built-in test runner (`node --test`).

**Spec:** User To-Do request `<General Skeleton>` (align skeleton design with actual page content across Sales Overview, Upload Document, Customer Analysis, Customer Analysis Breakdown, Overdue Alert, Follow-up Preview, Edit, and Add).

## Global Constraints

- Preserve all existing exports in `components/skeletons/FullContentSkeletons.tsx`, `components/FollowUpFormSkeleton.tsx`, and `components/OverdueInvoicePreviewSkeleton.tsx`.
- Strictly NO emojis anywhere in code, tests, docs, or commit messages.
- Keep `docs/` ignored by Git.
- Run `npm run typecheck`, `npx next build`, and `node --env-file=.env --test --test-concurrency=4 tests/*.test.mjs` after final edits.

## Review Focus

- `SalesOverviewFullSkeleton` drift: must NOT render the removed 4-chart `lg:grid-cols-2` grid or `Overdue Alerts Panel`; must render 1 full-width `h-[380px]` chart ABOVE the 4 macro cards (`sm:grid-cols-2 lg:grid-cols-4`) and the 7-column Recent Documents table.
- Table column/row mismatch: `UploadedDocumentsFullSkeleton` must have the table title header bar and 10 rows; `CustomerDetailFullSkeleton` must have 7 columns (matching `No`, `Invoice Number`, `Source Name`, `Amount`, `Date / Period`, `Status`, `Customer ID`); `OverdueAlertFullSkeleton` must have 10 rows.
- Responsive container mismatch: all full-page skeletons must use `max-w-[1800px] 2xl:max-w-[2160px]` and `lg:grid-cols-4` / `sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5` so loading states do not shift layout width or grid columns on `1220px`, `1480px`, TV, or mobile.
- `OverdueInvoicePreviewSkeleton`: must match `OverdueInvoicePreviewModal`'s `max-w-3xl 2xl:max-w-4xl`, `p-2 sm:p-4`, `p-4 sm:p-6`, and `grid-cols-1 sm:grid-cols-2` contact buttons.
- `FollowUpFormSkeleton`: Add (`mode="create"`) must show Status `<select>` + 3-column Contact Method cards + Notes + Evidence + Timeline; Edit (`mode="edit"`) must omit the inline form card (since Edit uses a modal) and show Invoice Overview + Activity History Timeline.

---

### Task 1: Align `SalesOverviewFullSkeleton` with Current Sales Overview

**Files:**
- Modify: `components/skeletons/FullContentSkeletons.tsx:14-146`
- Test: `tests/full-content-skeleton.test.mjs`

**Interfaces:**
- Consumes: `Skeleton`, `SkeletonMetricGrid`, `SkeletonNavbar` from `@/components/ui/Skeleton`.
- Produces: `SalesOverviewFullSkeleton({ isInnerOnly = false }: FullSkeletonProps)` matching `SalesOverview.tsx`.

- [ ] **Step 1: Write the failing test**

In `tests/full-content-skeleton.test.mjs`, add a test asserting `SalesOverviewFullSkeleton` in `components/skeletons/FullContentSkeletons.tsx`:
- Uses `max-w-[1800px] 2xl:max-w-[2160px]`.
- Uses `h-[380px]` for the single chart skeleton and does NOT render `[1, 2, 3, 4].map` for 4 charts or `Overdue Alerts Panel`.
- Renders the chart section before `SkeletonMetricGrid` with `sm:grid-cols-2 lg:grid-cols-4`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/full-content-skeleton.test.mjs`
Expected: FAIL because `SalesOverviewFullSkeleton` still has `max-w-7xl`, 4 charts, and KPI cards above charts.

- [ ] **Step 3: Update `SalesOverviewFullSkeleton` in `components/skeletons/FullContentSkeletons.tsx`**

Update container to `max-w-[1800px] 2xl:max-w-[2160px]`, header to `lg:flex-row lg:items-center`, single full-width chart card with `h-[380px]` above `SkeletonMetricGrid count={4} columnsClass="grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"`, remove the 4-chart grid and Overdue Alerts Panel skeleton, and keep the 7-column, 5-row Recent Documents skeleton.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/full-content-skeleton.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add components/skeletons/FullContentSkeletons.tsx tests/full-content-skeleton.test.mjs
git commit -m "fix(skeleton): align SalesOverviewFullSkeleton with single 380px chart and 4 cards below"
```

---

### Task 2: Align `UploadedDocumentsFullSkeleton` and `CustomerAnalyticsFullSkeleton`

**Files:**
- Modify: `components/skeletons/FullContentSkeletons.tsx:148-227,386-451`
- Modify: `app/customer-analytics/page.tsx:255-302` (`CustomerKpiSkeleton` if `xl:grid-cols-4`)
- Test: `tests/full-content-skeleton.test.mjs`

**Interfaces:**
- Consumes: `Skeleton`, `SkeletonMetricGrid`, `SkeletonNavbar`, `SkeletonPaginationBar`, `SkeletonTableRows`.
- Produces: `UploadedDocumentsFullSkeleton` and `CustomerAnalyticsFullSkeleton` matching their live pages.

- [ ] **Step 1: Write the failing test**

In `tests/full-content-skeleton.test.mjs`, add assertions that:
- `UploadedDocumentsFullSkeleton` uses `max-w-[1800px] 2xl:max-w-[2160px]`, `w-full sm:w-[180px]`, `w-full sm:w-[150px]`, includes the table title bar skeleton, and renders `rows={10}`.
- `CustomerAnalyticsFullSkeleton` uses `max-w-[1800px] 2xl:max-w-[2160px]`, `sm:grid-cols-2 lg:grid-cols-4`, does not use `min-w-[560px]`, and renders 10 table rows.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/full-content-skeleton.test.mjs`
Expected: FAIL.

- [ ] **Step 3: Update `UploadedDocumentsFullSkeleton`, `CustomerAnalyticsFullSkeleton`, and `CustomerKpiSkeleton`**

Apply `max-w-[1800px] 2xl:max-w-[2160px]`, `p-3.5 sm:p-6 lg:p-8`, `lg:grid-cols-4`, responsive filter widths (`w-full sm:w-[180px]`, `w-full sm:w-[150px]`, `w-full sm:w-40`), table title header strip on Uploaded Documents, and `10` rows on both tables.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/full-content-skeleton.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add components/skeletons/FullContentSkeletons.tsx app/customer-analytics/page.tsx tests/full-content-skeleton.test.mjs
git commit -m "fix(skeleton): align Upload Documents and Customer Analytics skeletons"
```

---

### Task 3: Align `CustomerDetailFullSkeleton` and `DetailSkeleton`

**Files:**
- Modify: `components/skeletons/FullContentSkeletons.tsx:229-311`
- Modify: `components/CustomerAnalyticsDetail.tsx:550-615` (`DetailSkeleton`)
- Test: `tests/full-content-skeleton.test.mjs`

**Interfaces:**
- Consumes: `Skeleton`, `SkeletonNavbar`, `SkeletonPaginationBar`, `SkeletonTableRows`.
- Produces: `CustomerDetailFullSkeleton` and `DetailSkeleton` matching `CustomerAnalyticsDetail.tsx`.

- [ ] **Step 1: Write the failing test**

In `tests/full-content-skeleton.test.mjs`, assert `CustomerDetailFullSkeleton` uses `max-w-[1800px] 2xl:max-w-[2160px]`, `columns={7}` for Customer Invoices, `sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5` for the 5 KPI cards, `h-[260px]` for Payment Trend chart, and includes the Overdue Invoices skeleton card.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/full-content-skeleton.test.mjs`
Expected: FAIL.

- [ ] **Step 3: Update `CustomerDetailFullSkeleton` and `DetailSkeleton`**

Align `CustomerDetailFullSkeleton` (`max-w-[1800px] 2xl:max-w-[2160px]`, 7-column table, 5 KPI cards `sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5`, `h-[260px]` chart, and Overdue Invoices section) and `DetailSkeleton` (`h-[260px]` chart, 7-row/column table hints).

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/full-content-skeleton.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add components/skeletons/FullContentSkeletons.tsx components/CustomerAnalyticsDetail.tsx tests/full-content-skeleton.test.mjs
git commit -m "fix(skeleton): align Customer Analysis Breakdown skeletons with 7-col table and 260px chart"
```

---

### Task 4: Align `OverdueAlertFullSkeleton`, `OverdueInvoicePreviewSkeleton`, and `FollowUpFormSkeleton`

**Files:**
- Modify: `components/skeletons/FullContentSkeletons.tsx:313-384`
- Modify: `components/OverdueInvoicePreviewSkeleton.tsx:33-119`
- Modify: `components/FollowUpFormSkeleton.tsx:8-170`
- Modify: `components/OverdueInvoiceEditView.tsx` (pass `mode="edit"` to `FollowUpFormSkeleton`)
- Modify: `app/overdue-alert/[invoiceId]/edit/loading.tsx` (pass `mode="edit"` to `FollowUpFormSkeleton`)
- Test: `tests/full-content-skeleton.test.mjs`

**Interfaces:**
- Consumes: Existing props + `mode?: "create" | "edit"` on `FollowUpFormSkeleton`.
- Produces: Exact-match skeletons for Overdue Alert, Overdue Preview Modal, Add Follow-up Log, and Edit Follow-up Log.

- [ ] **Step 1: Write the failing test**

In `tests/full-content-skeleton.test.mjs`, assert:
- `OverdueAlertFullSkeleton` uses `max-w-[1800px] 2xl:max-w-[2160px]`, `sm:grid-cols-2 lg:grid-cols-4`, `lg:flex-row`, and `rows={10}`.
- `OverdueInvoicePreviewSkeleton` uses `max-w-3xl 2xl:max-w-4xl`, `p-4 sm:p-6`, and `grid-cols-1 sm:grid-cols-2`.
- `FollowUpFormSkeleton` accepts `mode?: "create" | "edit"`, uses `max-w-[1800px] 2xl:max-w-[2160px]`, and `OverdueInvoiceEditView.tsx` + `app/overdue-alert/[invoiceId]/edit/loading.tsx` pass `mode="edit"`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/full-content-skeleton.test.mjs`
Expected: FAIL.

- [ ] **Step 3: Update `OverdueAlertFullSkeleton`, `OverdueInvoicePreviewSkeleton`, `FollowUpFormSkeleton`, `OverdueInvoiceEditView.tsx`, and `app/overdue-alert/[invoiceId]/edit/loading.tsx`**

Update all 5 files, then run `npm run typecheck`, `npx next build`, and `node --env-file=.env --test --test-concurrency=4 tests/*.test.mjs`.

- [ ] **Step 4: Run full verification suite**

Run: `npm run typecheck` -> `npx next build` -> `node --env-file=.env --test --test-concurrency=4 tests/*.test.mjs`
Expected: Exit code `0`, all non-skipped tests pass.

- [ ] **Step 5: Commit**

```bash
git add components/skeletons/FullContentSkeletons.tsx components/OverdueInvoicePreviewSkeleton.tsx components/FollowUpFormSkeleton.tsx components/OverdueInvoiceEditView.tsx app/overdue-alert/[invoiceId]/edit/loading.tsx tests/full-content-skeleton.test.mjs
git commit -m "fix(skeleton): align Overdue Alert, Preview Modal, and Add/Edit Follow-up skeletons"
```
