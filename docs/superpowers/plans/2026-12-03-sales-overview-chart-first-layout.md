# Sales Overview Chart-First Layout & Skeleton Refactor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove `"Change unavailable"` from the Sales Overview chart footer, move the full-width `Sales & Cost Performance Trend` chart to the top above the 4 macro metric cards (`Revenue`, `Cost`, `Profit`, `Outstanding`) matching the user's sketch, and align all loading skeletons (`ChartAreaStacked` + `MetricSkeleton`) to the new layout order and chart height.

**Architecture:** Task 1 updates `components/Sales Overview/chart.tsx` to omit `"Change unavailable"` when `error || change === null`, expand the chart and its skeleton/empty/error containers from `h-72` to `h-80 sm:h-96`, and simplify the footer skeleton. Task 2 reorders `components/Sales Overview/SalesOverview.tsx` so the wide chart sits first under `<header>`, the 4 macro metric cards (`MetricSkeleton` when loading) sit directly below the chart in `grid-cols-1 sm:grid-cols-2 xl:grid-cols-4`, and `RecentDocumentsPanel` follows below.

**Tech Stack:** Next.js 16 (App Router, React 19, TypeScript), Tailwind CSS, Recharts, Node.js native test runner (`node --test`).

**Spec:** Inline user specification + attached layout sketch (`media_1796231557640_f9077a3d.png`) from conversation (2026-12-03).

## Global Constraints

- Strictly no emojis in code, comments, tests, or commit messages.
- Preserve existing `SalesOverview` header, period range filters, export modal, and `RecentDocumentsPanel` behavior.
- Keep `docs/` ignored by Git.

## Review Focus

- `Change unavailable` removal without losing valid trend %: when `change !== null && !error`, the trend % line still displays; when `error || change === null`, only the period label renders in `CardFooter` with zero `"Change unavailable"` text.
- Layout & skeleton parity: `SalesOverview` must render the chart section (`Sales Overview Charts`) **before** the 4 macro cards both in loaded state and loading skeleton state (`ChartAreaStacked` `h-80 sm:h-96` skeleton followed by `MetricSkeleton` 4-card grid).
- Responsive grid from mobile to wide/TV: `grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4` on both `MetricCard` grid and `MetricSkeleton` ensures 1 col on phone, 2 cols on tablet, and 4 cols in one row below the wide chart on desktop/TV.

---

### Task 1: Remove "Change unavailable" and Expand Chart & Skeleton Height in `chart.tsx`

**Files:**
- Modify: `components/Sales Overview/chart.tsx:177-189,247-272`
- Test: `tests/ui-components-design.test.mjs`

**Interfaces:**
- Consumes: `ChartAreaStacked` props (`title`, `series`, `metrics`, `startPeriod`, `endPeriod`, `loading`, `error`)
- Produces: Taller full-width `ChartAreaStacked` (`h-80 sm:h-96`) without `"Change unavailable"` fallback text

- [ ] **Step 1: Write the failing test**

Append a test to `tests/ui-components-design.test.mjs` checking `components/Sales Overview/chart.tsx`:
- Does NOT contain `changeUnavailable` or `"Change unavailable"`.
- Uses `h-80 sm:h-96` on chart and loading/empty/error containers.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --env-file=.env --test tests/ui-components-design.test.mjs`
Expected: FAIL because `chart.tsx` still contains `changeUnavailable` and `h-72`.

- [ ] **Step 3: Update `components/Sales Overview/chart.tsx`**

- Replace `h-72` on the loading skeleton, error state, empty state, and `<ResponsiveContainer>` wrapper (lines 178, 180, 184, 188) with `h-80 sm:h-96`.
- In `CardFooter`:
  - When `loading` is true, render a single clean `h-3.5 w-36 animate-pulse rounded bg-slate-200` placeholder matching the period date footer.
  - When `loading` is false, render the trend line **only** when `!error && change !== null`, and always render the `{monthLabel(startPeriod, isId)} - {monthLabel(endPeriod, isId)}` line (removing `changeUnavailable`).

- [ ] **Step 4: Run test to verify it passes**

Run: `node --env-file=.env --test tests/ui-components-design.test.mjs`
Expected: PASS (0 failures).

- [ ] **Step 5: Commit**

```bash
git add "components/Sales Overview/chart.tsx" tests/ui-components-design.test.mjs
git commit -m "refactor(sales-overview): remove Change unavailable from chart and expand chart height"
```

---

### Task 2: Place Chart at Top Above 4 Metric Cards and Align Skeletons in `SalesOverview.tsx`

**Files:**
- Modify: `components/Sales Overview/SalesOverview.tsx:225-268`
- Test: `tests/ui-components-design.test.mjs`
- Test: `tests/navbar-skeleton.test.mjs`

**Interfaces:**
- Consumes: `ChartAreaStacked`, `MetricCard`, `MetricSkeleton`, `RecentDocumentsPanel`
- Produces: Chart-first layout (wide `Sales & Cost Performance Trend` chart on top, 4-card macro grid directly below, `RecentDocumentsPanel` at bottom) with matching loading skeleton order

- [ ] **Step 1: Write the failing test**

Update `tests/ui-components-design.test.mjs` and `tests/navbar-skeleton.test.mjs` to assert:
- In `SalesOverview.tsx`, `aria-label="Sales Overview Charts"` appears **before** `salesOverview.revenue` (`MetricCard` grid) and **before** `MetricSkeleton`.
- `MetricSkeleton` uses `sm:grid-cols-2 xl:grid-cols-4`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --env-file=.env --test tests/ui-components-design.test.mjs tests/navbar-skeleton.test.mjs`
Expected: FAIL because `MetricSkeleton` / metric cards currently appear before `Sales Overview Charts`.

- [ ] **Step 3: Reorder `SalesOverview.tsx` so Chart is first and 4 Metric Cards sit directly beneath**

- Move `<section aria-label="Sales Overview Charts" className="grid grid-cols-1 gap-6">...</section>` directly below `<header>...</header>`.
- Place the 4-card `<section>` (`{error ? <PanelError ... /> : isLoading ? <MetricSkeleton /> : <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">...</div>}`) directly below the chart section (omitting the redundant `"Monthly Macro Analytics"` sub-heading so the 4 cards sit flush beneath the chart as in the sketch).
- Keep `<RecentDocumentsPanel ... />` below the 4 cards.

- [ ] **Step 4: Run full verification**

Run sequentially:
- `npm run typecheck` (Expected: exit code 0)
- `npx next build` (Expected: exit code 0)
- `node --env-file=.env --test --test-concurrency=4 tests/*.test.mjs` (Expected: 0 failures)

- [ ] **Step 5: Commit**

```bash
git add "components/Sales Overview/SalesOverview.tsx" tests/ui-components-design.test.mjs tests/navbar-skeleton.test.mjs
git commit -m "refactor(sales-overview): place full-width chart above 4 metric cards and align skeletons"
```
