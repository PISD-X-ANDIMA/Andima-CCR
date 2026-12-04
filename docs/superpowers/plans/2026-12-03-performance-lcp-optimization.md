# Performance & LCP Optimization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reduce LCP (currently 2.7s–3.6s on deployed routes) and initial JS/CSS payload across all pages without breaking any existing UI, SSR/CSR behavior, or tests.

**Architecture:** Remove heavy libraries (`jsPDF`, `ExcelJS`, `Recharts` on detail pages) and on-demand modals (`SalesOverviewExportModal`, `DocumentPreviewModal`, `UploadForm`, `CustomerCodeDetailModal`, `InvoiceDetailModal`, `OverdueInvoicePreviewModal`) from initial page bundles using `next/dynamic` and dynamic `import()`, move non-critical `sweetalert2` CSS out of the root layout, trim unused font weights, enable `optimizePackageImports` in `next.config.ts`, and eliminate artificial initial fetch timers on `/sales-overview` and `/uploaded-documents`.

**Tech Stack:** Next.js 16 (Turbopack), React 19, `next/dynamic`, `next/font/google`, Node built-in test runner (`node --test`).

**Spec:** User To-Do request `<performance>` (improve slow 2.7s–3.6s LCP across every page without breaking existing functionality).

## Global Constraints

- Do NOT alter any API response semantics, visual layout, or existing test contracts.
- Strictly NO emojis anywhere in code, tests, docs, or commit messages.
- Keep `docs/` ignored by Git.
- Run `npm run typecheck`, `npm run build`, `pnpm run build`, and `node --env-file=.env --test --test-concurrency=4 tests/*.test.mjs` after final edits.

## Review Focus

- `SalesOverviewExportModal`: `handleExportPdf` and `handleExportExcel` must become `async` and dynamically `import("jspdf")` / `import("exceljs")` inside `try/finally` so `setIsExporting(false)` still runs on error.
- `next/dynamic` with named exports (`DocumentPreviewModal` from `./DocumentsPanel`): must return `.then((m) => m.DocumentPreviewModal)` cleanly with `{ ssr: false }`.
- `app/uploaded-documents/page.tsx`: initial mount must fetch immediately (0ms delay), while subsequent `search` edits keep the `250ms` debounce so typing doesn't spam `/api/v1/documents/recent`.
- `CustomerPaymentTrendChart` lazy-loaded in `CustomerAnalyticsDetail`: must render a `h-[260px]` skeleton placeholder while loading so there is zero layout shift (CLS = 0).

---

### Task 1: Root Layout, Package Imports & Critical CSS/Font Optimization

**Files:**
- Modify: `next.config.ts:1-7`
- Modify: `app/layout.tsx:1-20`
- Modify: `lib/swal.ts:1-6`
- Test: `tests/performance-optimization.test.mjs` (create)

**Interfaces:**
- Consumes: `next/font/google`, `sweetalert2/dist/sweetalert2.min.css`.
- Produces: Slimmer root layout CSS/font payload and `experimental.optimizePackageImports` for `lucide-react` and `recharts`.

- [ ] **Step 1: Write the failing test**

Create `tests/performance-optimization.test.mjs` asserting:
- `next.config.ts` configures `optimizePackageImports` containing `"lucide-react"` and `"recharts"`.
- `app/layout.tsx` does NOT import `sweetalert2/dist/sweetalert2.min.css`, configures `display: "swap"` on `Poppins`/`Inter`, and trims `Poppins` weights to `["400", "500", "600", "700"]`.
- `lib/swal.ts` imports `sweetalert2/dist/sweetalert2.min.css`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/performance-optimization.test.mjs`
Expected: FAIL because `next.config.ts` and `app/layout.tsx` are not optimized yet.

- [ ] **Step 3: Update `next.config.ts`, `app/layout.tsx`, and `lib/swal.ts`**

Add `experimental: { optimizePackageImports: ["lucide-react", "recharts"] }` to `next.config.ts`, move `import "sweetalert2/dist/sweetalert2.min.css";` from `app/layout.tsx` to `lib/swal.ts`, and set `weight: ["400", "500", "600", "700"]` + `display: "swap"` in `app/layout.tsx`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/performance-optimization.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add next.config.ts app/layout.tsx lib/swal.ts tests/performance-optimization.test.mjs
git commit -m "perf(layout): trim font weights, defer sweetalert2 CSS, and optimize package imports"
```

---

### Task 2: Code-Split `jsPDF`, `ExcelJS`, and On-Demand Modals in Sales Overview

**Files:**
- Modify: `components/Sales Overview/SalesOverviewExportModal.tsx:10-20,170-185,535-550`
- Modify: `components/Sales Overview/SalesOverview.tsx:1-15`
- Modify: `app/sales-overview/page.tsx:68-72`
- Test: `tests/performance-optimization.test.mjs`

**Interfaces:**
- Consumes: `next/dynamic`, dynamic `import("jspdf")` and `import("exceljs")`.
- Produces: Zero `jspdf`/`exceljs` in `/sales-overview` initial bundle and immediate `load()` on mount.

- [ ] **Step 1: Write the failing test**

Add assertions to `tests/performance-optimization.test.mjs`:
- `components/Sales Overview/SalesOverviewExportModal.tsx` has no static `from "jspdf"` or `from "exceljs"` imports, and uses `await import("jspdf")` and `await import("exceljs")`.
- `components/Sales Overview/SalesOverview.tsx` uses `dynamic(` (`next/dynamic`) for `SalesOverviewExportModal` and `DocumentPreviewModal`.
- `app/sales-overview/page.tsx` calls `void load()` directly in `useEffect` without `setTimeout(..., 0)`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/performance-optimization.test.mjs`
Expected: FAIL.

- [ ] **Step 3: Update `SalesOverviewExportModal.tsx`, `SalesOverview.tsx`, and `app/sales-overview/page.tsx`**

Convert `handleExportPdf` to `async` with `const { jsPDF } = await import("jspdf")` and `handleExportExcel` with `const ExcelJS = (await import("exceljs")).default`, lazy-load `SalesOverviewExportModal` and `DocumentPreviewModal` in `SalesOverview.tsx` via `next/dynamic(..., { ssr: false })`, and call `void load()` directly in `app/sales-overview/page.tsx`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/performance-optimization.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add "components/Sales Overview/SalesOverviewExportModal.tsx" "components/Sales Overview/SalesOverview.tsx" app/sales-overview/page.tsx tests/performance-optimization.test.mjs
git commit -m "perf(sales-overview): code-split jsPDF, ExcelJS, and modals and remove mount timer"
```

---

### Task 3: Lazy-Load Modals/Charts & Remove Initial Mount Delay on Upload, Customer Analytics, and Overdue Pages

**Files:**
- Modify: `app/uploaded-documents/page.tsx:1-15,175-185`
- Modify: `components/CustomerAnalyticsDetail.tsx:1-20`
- Modify: `components/OverdueAlertView.tsx:1-25`
- Test: `tests/performance-optimization.test.mjs`

**Interfaces:**
- Consumes: `next/dynamic`.
- Produces: Deferred modal/chart chunks (`UploadForm`, `DocumentPreviewModal`, `CustomerCodeDetailModal`, `InvoiceDetailModal`, `CustomerPaymentTrendChart`, `OverdueInvoicePreviewModal`) and instant initial mount fetch on `/uploaded-documents`.

- [ ] **Step 1: Write the failing test**

Add assertions to `tests/performance-optimization.test.mjs`:
- `app/uploaded-documents/page.tsx` uses `dynamic(` for `UploadForm` and `DocumentPreviewModal`, and runs `void load()` immediately on initial mount (`isInitialMount` ref) while keeping `250ms` debounce for subsequent filter/search updates.
- `components/CustomerAnalyticsDetail.tsx` uses `dynamic(` for `CustomerCodeDetailModal`, `InvoiceDetailModal`, and `CustomerPaymentTrendChart`.
- `components/OverdueAlertView.tsx` uses `dynamic(` for `OverdueInvoicePreviewModal`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/performance-optimization.test.mjs`
Expected: FAIL.

- [ ] **Step 3: Update `app/uploaded-documents/page.tsx`, `components/CustomerAnalyticsDetail.tsx`, and `components/OverdueAlertView.tsx`**

Apply `next/dynamic(..., { ssr: false })` to the modals and `CustomerPaymentTrendChart` (with a `h-[260px]` skeleton loading fallback), and remove the 250ms initial mount delay in `app/uploaded-documents/page.tsx`.

- [ ] **Step 4: Run full verification suite**

Run: `npm run typecheck` -> `pnpm run build` -> `node --env-file=.env --test --test-concurrency=4 tests/*.test.mjs`
Expected: Exit code `0`, all non-skipped tests pass.

- [ ] **Step 5: Commit**

```bash
git add app/uploaded-documents/page.tsx components/CustomerAnalyticsDetail.tsx components/OverdueAlertView.tsx tests/performance-optimization.test.mjs
git commit -m "perf(pages): lazy-load heavy modals and charts and eliminate initial mount debounce"
```
