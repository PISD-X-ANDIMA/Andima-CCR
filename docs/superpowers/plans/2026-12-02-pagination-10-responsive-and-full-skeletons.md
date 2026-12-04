# Pagination Default 10, Wide Responsive Layout, and Full-Page Skeletons Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Align all remaining pagination/skeleton row counts to default `10` (including Sales Overview overdue alerts, UploadForm, and table skeletons), standardize all application pages to a responsive `max-w-[1800px]` fluid container scaling cleanly from mobile (`320px`) through wide monitors (`1440px+`) and TVs, and complete full-page loading skeletons (page headers, subtitles, action buttons, filter bars, and section headings) across every main view.

**Architecture:** Pagination defaults and skeleton row counts are updated consistently across `SalesOverview`, `OverdueAlertView`, `customer-analytics`, and `UploadForm`, leaving fixed-spec tests (`DocumentPreviewModal` `errorPageSize = 25` and `view=overview` 5-doc cap) intact. Responsive alignment replaces narrow `max-w-7xl`/`max-w-[1440px]` and unbounded `<main>` wrappers with a shared `mx-auto w-full max-w-[1800px]` + `p-4 sm:p-6 lg:p-8` pattern across all operational pages and `max-w-[1600px]` on `LandingPage`. Full-page skeleton coverage adds matching `animate-pulse` header/filter/section placeholders gated on `loading`/`isLoading` in each view so no static title or live filter control floats above loading skeletons.

**Tech Stack:** Next.js 16 (App Router, React 19, TypeScript), Tailwind CSS, Node.js native test runner (`node --test`).

**Spec:** Inline user specification from conversation (2026-12-02).

## Global Constraints

- Strictly no emojis in code, comments, tests, or commit messages.
- Preserve existing `tests/api-database.test.mjs` contracts: keep `DocumentPreviewModal` `errorPageSize = 25` (`DocumentsPanel.tsx`) and `/api/v1/documents/recent?view=overview&limit=5` (5 latest documents on Sales Overview).
- Preserve all existing `id` / `aria-label` attributes tested by existing suites (`tests/ui-components-design.test.mjs`, `tests/navbar-skeleton.test.mjs`, `tests/overdue-polish.test.mjs`).
- Keep `docs/` ignored by Git (commit only source and test files).

## Review Focus

- `SalesOverview` narrow container on `1440px+` / ultrawide / TV: `max-w-7xl` (`1280px`) previously left wide empty gutters; verify `max-w-[1800px]` and responsive wrapping on `<header>` filter controls at `320px` and `1440px+`.
- Half-skeleton ("nanggung") flash on initial load: verify `SalesOverview`, `DocumentsPanel`, `uploaded-documents`, `customer-analytics`, `OverdueAlertView`, and `CustomerAnalyticsDetail` hide static page titles, action buttons, and filter bars behind matching `animate-pulse` skeletons while `loading`/`isLoading` is true.
- Skeleton row count mismatch: `AlertSkeleton`, `InvoiceTableSkeleton`, and `CustomerTableSkeleton` previously rendered 5 placeholder items while default `pageSize` is `10`; verify all 4 main skeletons render `10` items matching `DocumentTableSkeleton`.
- Upload preflight pagination default: `UploadForm` (`components/UploadForm/uploadform.tsx`) still had `PAGE_SIZE = 25`; verify it uses `PAGE_SIZE = 10` without breaking existing upload tests.
- Header/sidebar mobile-to-TV compatibility: verify `Header`, `AppShell`, and `LandingPage` preserve responsive breakpoints without horizontal overflow.

---

### Task 1: Verify and Complete Default 10 Pagination & Skeleton Row Counts

**Files:**
- Modify: `components/Sales Overview/SalesOverview.tsx:364-386`
- Modify: `components/OverdueAlertView.tsx:669-705`
- Modify: `app/customer-analytics/page.tsx:209-230`
- Modify: `components/UploadForm/uploadform.tsx:12`
- Test: `tests/ui-components-design.test.mjs`

**Interfaces:**
- Consumes: `Pagination` (`pageSize = 10`)
- Produces: Consistent `10`-item `AlertSkeleton`, `InvoiceTableSkeleton`, `CustomerTableSkeleton`, and `UploadForm` `PAGE_SIZE = 10`

- [ ] **Step 1: Write the failing test**

Append a test to `tests/ui-components-design.test.mjs` asserting `AlertSkeleton`, `InvoiceTableSkeleton`, `CustomerTableSkeleton`, and `UploadForm` use `10`:

```js
test("Loading skeletons and UploadForm pagination match default 10 items per page", () => {
  const sales = fs.readFileSync("components/Sales Overview/SalesOverview.tsx", "utf8");
  assert.match(sales, /function AlertSkeleton[\s\S]*length:\s*10/);

  const overdue = fs.readFileSync("components/OverdueAlertView.tsx", "utf8");
  assert.match(overdue, /function InvoiceTableSkeleton[\s\S]*length:\s*10/);

  const analytics = fs.readFileSync("app/customer-analytics/page.tsx", "utf8");
  assert.match(analytics, /function CustomerTableSkeleton[\s\S]*length:\s*10/);

  const uploadForm = fs.readFileSync("components/UploadForm/uploadform.tsx", "utf8");
  assert.match(uploadForm, /const PAGE_SIZE = 10;/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --env-file=.env --test tests/ui-components-design.test.mjs`
Expected: FAIL because skeletons use 5 items and `UploadForm` uses `PAGE_SIZE = 25`.

- [ ] **Step 3: Update skeleton lengths to `10` and `UploadForm` `PAGE_SIZE` to `10`**

- In `components/Sales Overview/SalesOverview.tsx` (`AlertSkeleton`): replace `[1, 2, 3, 4, 5].map` with `Array.from({ length: 10 }, (_, item) => ...)`.
- In `components/OverdueAlertView.tsx` (`InvoiceTableSkeleton`): replace `[1, 2, 3, 4, 5].map` with `Array.from({ length: 10 }, (_, item) => ...)`.
- In `app/customer-analytics/page.tsx` (`CustomerTableSkeleton`): change `Array.from({ length: 5 })` to `Array.from({ length: 10 })`.
- In `components/UploadForm/uploadform.tsx:12`: change `const PAGE_SIZE = 25;` to `const PAGE_SIZE = 10;`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --env-file=.env --test tests/ui-components-design.test.mjs tests/api-database.test.mjs`
Expected: PASS (0 failures).

- [ ] **Step 5: Commit**

```bash
git add "components/Sales Overview/SalesOverview.tsx" components/OverdueAlertView.tsx app/customer-analytics/page.tsx components/UploadForm/uploadform.tsx tests/ui-components-design.test.mjs
git commit -m "feat(pagination): align skeleton counts and UploadForm page size to 10"
```

---

### Task 2: Standardize Responsive Layout Across Mobile, Tablet, Wide Desktop (1440px+), and TV

**Files:**
- Modify: `components/Sales Overview/SalesOverview.tsx:191-218`
- Modify: `app/customer-analytics/page.tsx:92`
- Modify: `app/uploaded-documents/page.tsx:189`
- Modify: `components/CustomerAnalyticsDetail.tsx:508-524`
- Modify: `components/landing/LandingPage.tsx:196`
- Test: `tests/ui-components-design.test.mjs`

**Interfaces:**
- Produces: Consistent `mx-auto w-full max-w-[1800px] ... p-4 sm:p-6 lg:p-8` containers across operational pages (matching `OverdueAlertView.tsx`), responsive header wrapping on small screens, and `max-w-[1600px]` on `LandingPage`.

- [ ] **Step 1: Write the failing test**

Append a test to `tests/ui-components-design.test.mjs` asserting unified wide-screen container widths and absence of cramped `max-w-7xl` on `SalesOverview`:

```js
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --env-file=.env --test tests/ui-components-design.test.mjs`
Expected: FAIL because `SalesOverview` uses `max-w-7xl`, `customer-analytics` and `uploaded-documents` lack `max-w-[1800px]`, `CustomerAnalyticsDetail` uses `max-w-[1440px]`, and `LandingPage` uses `max-w-6xl`.

- [ ] **Step 3: Standardize responsive container classes across the 5 components/pages**

- In `components/Sales Overview/SalesOverview.tsx`: change `<main className="min-h-screen bg-slate-50 p-4 font-sans text-slate-800 sm:p-6 lg:p-8">` and `<div className="mx-auto w-full max-w-[1800px] space-y-6">`; make `<header>` wrap cleanly on `xl:flex-row xl:items-center` so filters + export + refresh never squash the title on tablets or wrap awkwardly on wide monitors.
- In `app/customer-analytics/page.tsx:92`: update `<main className="mx-auto w-full max-w-[1800px] flex-1 space-y-6 p-4 sm:p-6 lg:p-8">`.
- In `app/uploaded-documents/page.tsx:189`: update `<main className="mx-auto w-full max-w-[1800px] space-y-6 p-4 sm:p-6 lg:p-8">`.
- In `components/CustomerAnalyticsDetail.tsx:514,520`: update `max-w-[1440px]` -> `max-w-[1800px]` and responsive padding `px-4 sm:px-6 lg:px-8` / `p-4 sm:p-6 lg:p-8`.
- In `components/landing/LandingPage.tsx:196`: update `max-w-6xl` -> `max-w-[1600px]`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --env-file=.env --test tests/ui-components-design.test.mjs`
Expected: PASS (0 failures).

- [ ] **Step 5: Commit**

```bash
git add "components/Sales Overview/SalesOverview.tsx" app/customer-analytics/page.tsx app/uploaded-documents/page.tsx components/CustomerAnalyticsDetail.tsx components/landing/LandingPage.tsx tests/ui-components-design.test.mjs
git commit -m "style(responsive): standardize max-w-[1800px] fluid layout across all viewports"
```

---

### Task 3: Complete Full-Page Skeletons in SalesOverview and DocumentsPanel

**Files:**
- Modify: `components/Sales Overview/SalesOverview.tsx:194-272`
- Modify: `components/Sales Overview/DocumentsPanel.tsx:98-115`
- Test: `tests/navbar-skeleton.test.mjs`

**Interfaces:**
- Consumes: `isLoading` in `SalesOverview`, `loading` in `RecentDocumentsPanel`
- Produces: Full-page skeleton placeholders for `SalesOverview` header/controls, macro analytics heading, `AlertPanel` title/subtitle, and `DocumentsPanel` title/subtitle/actions while loading.

- [ ] **Step 1: Write the failing test**

Append a test to `tests/navbar-skeleton.test.mjs` verifying `SalesOverview` and `DocumentsPanel` render header/title skeletons when `isLoading`/`loading` is true:

```js
test("SalesOverview and DocumentsPanel render full header and section title skeletons while loading", () => {
  const sales = fs.readFileSync(path.join(rootDir, "components/Sales Overview/SalesOverview.tsx"), "utf8");
  assert.match(sales, /isLoading \?[\s\S]*animate-pulse[\s\S]*QuickPeriodFilters/);
  assert.match(sales, /loading \?[\s\S]*animate-pulse[\s\S]*salesOverview\.overdueAlertsList/);

  const panel = fs.readFileSync(path.join(rootDir, "components/Sales Overview/DocumentsPanel.tsx"), "utf8");
  assert.match(panel, /loading \?[\s\S]*animate-pulse[\s\S]*salesOverview\.recentDocuments/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --env-file=.env --test tests/navbar-skeleton.test.mjs`
Expected: FAIL because `SalesOverview` header/titles and `DocumentsPanel` header render static text/buttons during `isLoading`/`loading`.

- [ ] **Step 3: Add loading skeletons to `SalesOverview.tsx` header/headings/AlertPanel header and `DocumentsPanel.tsx` header**

- In `components/Sales Overview/SalesOverview.tsx`:
  - When `isLoading` is true, render `animate-pulse` skeletons inside `<header>` (title bar + period filter pill + Export button + Refresh button placeholders) instead of live controls/title, and render a skeleton bar for the `"Monthly Macro Analytics"` heading.
  - Inside `AlertPanel`, when `loading` is true, render `animate-pulse` skeletons for `"Overdue Alerts List"` title and subtitle alongside the existing right-side skeleton.
- In `components/Sales Overview/DocumentsPanel.tsx`:
  - When `loading` is true, render `animate-pulse` skeletons for `"Recent Documents"` title, subtitle, and `"View all"` + icon link on the right.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --env-file=.env --test tests/navbar-skeleton.test.mjs`
Expected: PASS (all assertions pass).

- [ ] **Step 5: Commit**

```bash
git add "components/Sales Overview/SalesOverview.tsx" "components/Sales Overview/DocumentsPanel.tsx" tests/navbar-skeleton.test.mjs
git commit -m "feat(skeleton): complete full-page loading skeletons in SalesOverview and DocumentsPanel"
```

---

### Task 4: Complete Full-Page Skeletons in Uploaded Documents, Customer Analytics, Overdue Alert, and Customer Detail, then Run Full Verification

**Files:**
- Modify: `app/uploaded-documents/page.tsx:190-196`
- Modify: `app/customer-analytics/page.tsx:93-135`
- Modify: `components/OverdueAlertView.tsx:218-318,482-492`
- Modify: `components/CustomerAnalyticsDetail.tsx:152,508-524`
- Test: `tests/navbar-skeleton.test.mjs`

**Interfaces:**
- Consumes: `loading` / `isLoading` boolean state on each page
- Produces: Complete full-page skeletons covering page header, action buttons, search/filter bars, and table headings across all remaining operational pages.

- [ ] **Step 1: Write the failing test**

Append a test to `tests/navbar-skeleton.test.mjs` verifying full header & filter skeletons on `uploaded-documents`, `customer-analytics`, `OverdueAlertView`, and `DetailShell`:

```js
test("UploadedDocuments, CustomerAnalytics, OverdueAlertView, and CustomerAnalyticsDetail render full header and filter skeletons while loading", () => {
  const uploads = fs.readFileSync(path.join(rootDir, "app/uploaded-documents/page.tsx"), "utf8");
  assert.match(uploads, /loading \?[\s\S]*animate-pulse[\s\S]*upload\.title/);
  assert.match(uploads, /loading \?[\s\S]*animate-pulse[\s\S]*CustomDropdown/);

  const analytics = fs.readFileSync(path.join(rootDir, "app/customer-analytics/page.tsx"), "utf8");
  assert.match(analytics, /isLoading \?[\s\S]*animate-pulse[\s\S]*customerAnalytics\.subtitle/);
  assert.match(analytics, /isLoading \?[\s\S]*animate-pulse[\s\S]*sortByOptions/);

  const overdue = fs.readFileSync("components/OverdueAlertView.tsx", "utf8");
  assert.match(overdue, /loading \?[\s\S]*animate-pulse[\s\S]*overdue\.subtitle/);
  assert.match(overdue, /loading \?[\s\S]*animate-pulse[\s\S]*agingBucket/);
  assert.match(overdue, /loading \?[\s\S]*animate-pulse[\s\S]*overdue\.tableTitle/);

  const detail = fs.readFileSync("components/CustomerAnalyticsDetail.tsx", "utf8");
  assert.match(detail, /DetailShell returnTo=\{returnTo\} loading=\{loading\}/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --env-file=.env --test tests/navbar-skeleton.test.mjs`
Expected: FAIL because headers and filter toolbars on those pages are not skeletonized yet.

- [ ] **Step 3: Implement header, filter, and table-heading skeletons across the 4 files**

- In `app/uploaded-documents/page.tsx`: when `loading` is true, render `animate-pulse` header skeleton (title, subtitle, Refresh + Add button placeholders) and filter toolbar skeleton (search input + 2 dropdown pill placeholders) instead of live controls.
- In `app/customer-analytics/page.tsx`: when `isLoading` is true, render `animate-pulse` header skeleton (title, subtitle, Refresh button placeholder) and filter toolbar skeleton (search input + sort dropdown + order button placeholders) instead of live controls.
- In `components/OverdueAlertView.tsx`: when `loading` is true, render `animate-pulse` header skeleton (title, subtitle, Refresh button placeholder), filter bar skeleton (search input + 2 dropdown placeholders), and table card title skeleton (`Overdue Invoices List`).
- In `components/CustomerAnalyticsDetail.tsx`: add optional `loading?: boolean` to `DetailShell`, pass `loading={loading}` on line 152, and render a skeleton pill instead of `Back to Customer Analytics` while `loading` is true.

- [ ] **Step 4: Run full test suite, typecheck, and production build**

Run sequentially:
- `node --env-file=.env --test tests/*.test.mjs` (Expected: 0 failures)
- `npm run typecheck` (Expected: exit code 0)
- `npm run build` (Expected: exit code 0)

- [ ] **Step 5: Commit**

```bash
git add app/uploaded-documents/page.tsx app/customer-analytics/page.tsx components/OverdueAlertView.tsx components/CustomerAnalyticsDetail.tsx tests/navbar-skeleton.test.mjs
git commit -m "feat(skeleton): complete full-page header and filter skeletons across operational views"
```
