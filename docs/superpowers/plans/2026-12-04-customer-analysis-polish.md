# Customer Analysis UI & Filter Polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove the `· YYYY-MM` period suffix from `Sales Profit` and `Cost` KPI cards, remove the `All` period button in Customer Analytics so it matches Sales Overview (`This Month`, `Previous Months`, `Custom`), and replace `"Unique customer portfolio from validated C1 records."` with a clearer, business-appropriate subtitle.

**Architecture:** Update `KpiSummaryCards.tsx` card labels directly, default `app/customer-analytics/page.tsx` period state to match `SalesOverviewPage` (`shiftPeriod(currentMonth, -2)` to `currentMonth`) without `showAllOption` (and remove the extra 4th skeleton pill in `CustomerAnalyticsFullSkeleton`), and update `customerAnalytics.subtitle` in `app/customer-analytics/page.tsx`, `lib/i18n/en.ts`, and `lib/i18n/id.ts`.

**Tech Stack:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4.

## Global Constraints

- **DO NOT** run `db:seed`, re-seed data, or run database migrations.
- Keep `en` and `id` translations consistent.
- Match `SalesOverview`'s `QuickPeriodFilters` layout (`This Month`, `Previous Months`, `Custom`).

## Review Focus

- `Sales Profit` and `Cost` cards in `KpiSummaryCards` must display clean labels with no `· 2026-12` suffix.
- `Customer Analytics` period bar must contain only `This Month`, `Previous Months`, and `Custom` (identical to `Sales Overview`), and `CustomerAnalyticsFullSkeleton` must match those 3 filter pills.
- `customerAnalytics.subtitle` must be natural and free of internal `"C1 records"` jargon.

---

### Task 1: Remove `· YYYY-MM` Suffix from KPI Cards & Update Subtitle

**Files:**
- Modify: `components/KpiSummaryCards.tsx:30-44`
- Modify: `app/customer-analytics/page.tsx:139`
- Modify: `lib/i18n/en.ts:473-475`
- Modify: `lib/i18n/id.ts:473-475`

**Interfaces:**
- Consumes: `useLanguage()` (`t("customerAnalytics.subtitle", ...)`), `KpiSummary`

- [ ] **Step 1: Remove `kpi.period` suffix from `Sales Profit` and `Cost` labels in `components/KpiSummaryCards.tsx`**

Change lines 31 and 38 to `label: t("customerAnalytics.salesProfit", "Sales Profit")` and `label: t("customerAnalytics.cost", "Cost")`.

- [ ] **Step 2: Update `customerAnalytics.subtitle` in `app/customer-analytics/page.tsx`, `lib/i18n/en.ts`, and `lib/i18n/id.ts`**

Replace `"Unique customer portfolio from validated C1 records."` / `"Portofolio pelanggan dari data C1 tervalidasi."` with:
- EN: `"Analyze customer revenue, operational costs, profit, and outstanding receivables."`
- ID: `"Analisis pendapatan, biaya operasional, laba, dan piutang pelanggan."`

---

### Task 2: Remove `All` Button from Customer Analysis Period Filter & Align Skeleton

**Files:**
- Modify: `app/customer-analytics/page.tsx:40-48,140-152`
- Modify: `components/skeletons/FullContentSkeletons.tsx:120-130`

**Interfaces:**
- Consumes: `shiftPeriod` from `@/lib/salesOverviewPeriod`, `QuickPeriodFilters` from `@/components/PeriodFilterBar`

- [ ] **Step 1: Default `startPeriod` & `endPeriod` to Sales Overview's 3-month window and remove `showAllOption`**

Import `shiftPeriod` from `@/lib/salesOverviewPeriod`, initialize `startPeriod` to `() => shiftPeriod(currentMonth, -2)` and `endPeriod` to `currentMonth`, and pass `<QuickPeriodFilters startPeriod={startPeriod} endPeriod={endPeriod} onStartPeriodChange={...} onEndPeriodChange={...} disabled={isLoading} />` without `showAllOption`.

- [ ] **Step 2: Align `CustomerAnalyticsFullSkeleton` period pills**

Remove the extra 4th `All` skeleton pill in `CustomerAnalyticsFullSkeleton` so the 3 skeleton pills match `This Month`, `Previous Months`, and `Custom`.

- [ ] **Step 3: Verify typecheck, tests, and build**

Run:
1. `npx tsc --noEmit`
2. `node --test --test-concurrency=2 tests/full-content-skeleton.test.mjs tests/navbar-skeleton.test.mjs tests/ui-components-design.test.mjs tests/performance-optimization.test.mjs tests/c1-pure-neon-verification.test.mjs`
3. `npx next build`
Expected: All exit with code `0`.
