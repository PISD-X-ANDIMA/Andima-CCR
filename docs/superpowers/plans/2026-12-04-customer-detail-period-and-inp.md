# Customer Detail Month Filter & INP Optimization Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the `This Month` / `Previous Months` / `Custom` month-range filter to `CustomerAnalyticsDetail` (matching Sales Overview & Customer Analytics) and reduce Interaction to Next Paint (INP) from ~1000ms to <100ms by eliminating unnecessary full-tree re-renders and chunk-load stalls.

**Architecture:** Reuse `QuickPeriodFilters` (`components/PeriodFilterBar.tsx`) in `CustomerAnalyticsDetail`'s top header to filter transactions, overdue invoices, KPI metrics, and payment trend data in memoized client selectors. Eliminate the ~1000ms INP bottleneck by wrapping heavy state transitions (`setCodeSearch`, `setStatusFilter`, `setStartPeriod`, `setEndPeriod`, `setCodePage`) in `startTransition`, memoizing `CustomerPaymentTrendChart` and the Overdue Invoices list (plus paginating Overdue Invoices at 10 per page), and prefetching `InvoiceDetailModal` chunk after initial mount so row clicks respond immediately.

**Tech Stack:** Next.js 16 (App Router), React 19 (`useTransition`, `memo`, `useMemo`), TypeScript, Tailwind CSS v4.

## Global Constraints

- **DO NOT** run `db:seed`, re-seed data, or run database migrations.
- **DO NOT** modify existing user records in `users` or `b2_register`.
- Keep searchbar typing (`codeSearchInput`) showing the `<tbody>` skeleton while keeping the page header, searchbar, and filters mounted.
- Keep `en` and `id` translations consistent.

## Review Focus

- **Period Filter Parity:** `CustomerAnalyticsDetail` header includes `QuickPeriodFilters` (`This Month`, `Previous Months`, `Custom` modal calendar picker) and updates Customer Invoices, KPI cards (`Sales Profit`, `Cost`, `Total Outstanding`, `Overdue Invoices`, `Oldest Overdue`), and Payment Trend chart.
- **INP < 100ms:** Typing in `codeSearchInput`, changing status/month filters, changing pages, and clicking an invoice row must never trigger full-tree re-renders of `CustomerPaymentTrendChart` or an unbounded list of Overdue Invoice DOM nodes.

---

### Task 1: Add Month-Range Filter (`QuickPeriodFilters`) to `CustomerAnalyticsDetail`

**Files:**
- Modify: `components/CustomerAnalyticsDetail.tsx`
- Modify: `components/skeletons/FullContentSkeletons.tsx` (`CustomerDetailFullSkeleton` header skeleton)

**Interfaces:**
- Consumes: `QuickPeriodFilters` from `@/components/PeriodFilterBar`, `shiftPeriod` from `@/lib/salesOverviewPeriod`

- [ ] **Step 1: Add `startPeriod` and `endPeriod` state in `components/CustomerAnalyticsDetail.tsx`**

Initialize `currentMonth` (`YYYY-MM`), `startPeriod` (`() => shiftPeriod(currentMonth, -2)`), and `endPeriod` (`currentMonth`), and render `<QuickPeriodFilters />` next to the `Refresh` button in the top header.

- [ ] **Step 2: Filter transactions, overdue invoices, KPI cards, and payment trend by `[startPeriod, endPeriod]`**

In `useMemo`:
- Filter `allTransactions` (`tx.date.slice(0, 7)`) and `invoices` (`inv.due_date.slice(0, 7)`) within `[startPeriod, endPeriod]`.
- Recompute `Sales Profit`, `Cost` (`COMPANY_SALES_REPORT` rows in range), `Total Outstanding` (`OUTSTANDING_REPORT` rows in range), `overdueSummary`, `oldestOverdue`, and `filteredPaymentTrend` (`pt.period_month.slice(0, 7)` in range).
- Align `CustomerDetailFullSkeleton` header skeleton with the period filter bar.

---

### Task 2: Eliminate ~1000ms INP Bottleneck in `CustomerAnalyticsDetail`

**Files:**
- Modify: `components/CustomerAnalyticsDetail.tsx`
- Modify: `components/CustomerPaymentTrendChart.tsx` (wrap export with `React.memo` if not already memoized)

**Interfaces:**
- Uses React `useTransition` (`startTransition`), `React.memo`, idle chunk prefetch for `InvoiceDetailModal`, and overdue-list pagination (10 per page).

- [ ] **Step 1: Memoize `CustomerPaymentTrendChart` and stabilize its `data` prop**

Wrap `CustomerPaymentTrendChart` in `React.memo` and memoize `filteredPaymentTrend` in `CustomerAnalyticsDetail` so typing in the searchbar or opening an invoice modal never re-renders the Recharts SVG tree.

- [ ] **Step 2: Extract & memoize `OverdueInvoicesSection` with pagination (10 per page)**

Move the overdue invoices `<section>` into a `React.memo` child component paginated at 10 items per page so customers with many overdue invoices don't mount/re-render dozens of hidden form cards on every interaction.

- [ ] **Step 3: Use `startTransition` for filter/search/page updates and prefetch `InvoiceDetailModal`**

Wrap `setCodeSearch`, `setStatusFilter`, `setStartPeriod`, `setEndPeriod`, and `setCodePage` updates in `startTransition` so typing/clicking yields immediately to browser paint, and prefetch `import("@/components/InvoiceDetailModal")` after initial data load so clicking an invoice row opens instantaneously.

- [ ] **Step 4: Run full verification**

Run:
1. `npm run lint`
2. `npm run typecheck`
3. `node --test --test-concurrency=2 tests/full-content-skeleton.test.mjs tests/navbar-skeleton.test.mjs tests/ui-components-design.test.mjs tests/performance-optimization.test.mjs tests/c1-pure-neon-verification.test.mjs`
4. `npx next build`
Expected: All exit with code `0`.
