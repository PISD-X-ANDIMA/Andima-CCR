# Fix Cost=0 Sync, SweetAlert2/PDFJS Warnings, Notifications, LCP Performance & Detailed README Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix all remaining runtime bugs (`cost = 0` in Customer Analysis / Sales Overview, `heightAuto` SweetAlert2 toast warning, `pdfjs-dist` standard font warning), disable toast notifications after mutations/uploads, optimize page LCP across all CCR pages, and expand `README.md` with complete upload column specs and DB migration details.

**Root Causes Observed:**
1. **Customer Analysis & Sales Overview `cost = 0` (`c1_company_sales_staging_rows.total_cost = 0`)**:
   - `app/api/v1/documents/upload/route.ts` wrote `totalCost: Number(row.total_cost ?? 0)`, while `validateRows()` outputs component columns (`trucking_cost`, `handling_cost`, `storage_cost`, `other_operational_cost`) without `total_cost`. Thus `1,175` uploaded rows have `total_cost = 0` while `trucking + handling + storage + other = 2,630,299,224`, causing `cost = 0` and `sales_profit = revenue` across Sales Overview, Customer Analytics, and Customer Breakdown.
2. **SweetAlert2 `heightAuto` Warning & Toast Notifications**:
   - `lib/swal.ts` passes `heightAuto: false` inside `showToast` (`Swal.fire({ toast: true, ... })`), triggering `[browser] SweetAlert2: The parameter "heightAuto" is incompatible with toasts`.
   - `lib/uiFeedbackConfig.ts` has `ENABLE_NOTIFICATIONS: true`, which renders the toast popup (`"Document uploaded and validated."`) after actions.
3. **`pdfjs-dist` Font Warning**:
   - `lib/server/documentUploadParser.ts` does not pass `verbosity: 0` (`VerbosityLevel.ERRORS`) to `pdfjs.getDocument(...)`, emitting `Warning: UnknownErrorException: Unable to load font data ... LiberationSans-*.ttf` on every PDF parse.
4. **LCP Performance**:
   - Operational pages (`sales-overview`, `customer-analytics`, `customer-analytics/[customerId]`, `overdue-alert`, `uploaded-documents`) render full-screen skeletons and only start fetching after client hydration; `app/layout.tsx` / `next.config.ts` / API routes can further reduce render-blocking and DB round-trip overhead.

**Tech Stack:** Next.js 16 (App Router), TypeScript, Prisma 6, Neon Serverless Postgres, `pdfjs-dist`, `sweetalert2`.

---

### Task 1: Fix `cost = 0` Synchronization (Upload, Backfill & SQL Routines)

**Files:**
- Modify: `app/api/v1/documents/upload/route.ts`
- Modify: `scripts/deploy-neon-c1-routines.mjs`

- [ ] **Step 1: Compute `totalCost` on upload in `app/api/v1/documents/upload/route.ts`**
  - Compute `truckingCost`, `handlingCost`, `storageCost`, `otherOperationalCost`, and set `totalCost = Number(row.total_cost ?? (truckingCost + handlingCost + storageCost + otherOperationalCost))`.
- [ ] **Step 2: Harden `total_cost` calculation in `scripts/deploy-neon-c1-routines.mjs` & backfill Neon**
  - Update `c1_get_customer_analytics`, `c1_get_sales_overview_analytics`, and `c1_delete_uploaded_document` in `scripts/deploy-neon-c1-routines.mjs` to use `coalesce(nullif(r.total_cost, 0), r.trucking_cost + r.handling_cost + r.storage_cost + r.other_operational_cost)`.
  - Run `pnpm run db:routines` and execute a one-time `UPDATE public.c1_company_sales_staging_rows SET total_cost = trucking_cost + handling_cost + storage_cost + other_operational_cost WHERE coalesce(total_cost, 0) = 0;` on Neon so existing uploaded rows immediately reflect accurate Cost and Profit across Sales Overview, Customer Analytics, and Customer Breakdown.

---

### Task 2: Fix SweetAlert2 `heightAuto` Warning, Disable Toast Notifications & Silence `pdfjs-dist` Font Warnings

**Files:**
- Modify: `lib/swal.ts`
- Modify: `lib/uiFeedbackConfig.ts`
- Modify: `lib/server/documentUploadParser.ts`

- [ ] **Step 1: Fix `lib/swal.ts` and `lib/uiFeedbackConfig.ts`**
  - Remove `heightAuto: false` from `showToast` in `lib/swal.ts`.
  - Set `ENABLE_NOTIFICATIONS: false` in `lib/uiFeedbackConfig.ts` so toast notifications (such as `"Document uploaded and validated."`) are not displayed after actions.
- [ ] **Step 2: Silence non-error `pdfjs-dist` font warnings in `lib/server/documentUploadParser.ts`**
  - Pass `verbosity: 0` (`VerbosityLevel.ERRORS`) to `pdfjs.getDocument(...)` in `lib/server/documentUploadParser.ts`.

---

### Task 3: Improve LCP & Runtime Performance Across All Pages

**Files:**
- Modify: `app/sales-overview/page.tsx`, `app/customer-analytics/page.tsx`, `app/overdue-alert/page.tsx`, `app/uploaded-documents/page.tsx`
- Modify: `components/AppShell.tsx` / `components/Sidebar.tsx` / `next.config.ts` (as needed after profiling)

- [ ] **Step 1: Audit and optimize client-side & server-side bottlenecks**
  - Ensure `next/font` and CSS critical path remain minimal (`display: "swap"`), eliminate any unnecessary duplicate client fetches on mount (e.g. memoize/deduplicate `account/me` or pass initial shell/account props where safe), and ensure heavy modals/charts remain `dynamic(..., { ssr: false })` with lightweight immediate paint for the primary LCP heading/cards.
  - Optimize database queries in `lib/supabaseOverdueApi.ts` / `lib/supabaseApi.ts` (parallelize independent `Promise.all` queries and select only needed columns).

---

### Task 4: Expand `README.md` with Complete Upload Column Specs, System Coverage & DB Migration Details

**Files:**
- Modify: `README.md`
- Verify: `tests/readme-format.test.mjs`

- [ ] **Step 1: Document required columns, aliases, and validation rules for each document type**
  - Add a dedicated section in `README.md` detailing `COMPANY_SALES_REPORT` and `OUTSTANDING_REPORT` required columns, accepted header aliases, formats (`.xlsx`, `.xls`, `.pdf`), max file size (`5 MB`), and validation behavior.
- [ ] **Step 2: Expand DB schema, migration, routines, and system architecture coverage**
  - Expand the database migration guide (step-by-step `prisma db push`, `db:routines`, `db:seed`, `reset_c1_sales_overview_data`, rollback/troubleshooting) and ensure all pages, roles (`STAFF` vs `MANAGEMENT`), and API endpoints are documented.
  - Strictly preserve zero `;`, zero `—`, and zero emojis (`tests/readme-format.test.mjs`).

---

### Task 5: Verification

- [ ] **Step 1: Run `npx tsc --noEmit`, `node --test --test-concurrency=2 tests/*.test.mjs`, and `npx next build`**
  - Confirm all typechecks, tests (including `tests/readme-format.test.mjs` and `tests/performance-optimization.test.mjs`), and production build pass with zero errors.
