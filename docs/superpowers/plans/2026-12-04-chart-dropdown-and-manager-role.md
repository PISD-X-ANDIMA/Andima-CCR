# Chart Dropdown & Single Manager Role Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Convert the Sales Overview chart series filter into a `CustomDropdown` matching Customer Analytics, and unify all CCR user authorization, UI permissions, and role display labels into a single **Manager** user level.

**Architecture:** Replace the pill-button chart filter in `components/Sales Overview/chart.tsx` with `CustomDropdown` (`variant="pill"`). Unify server-side CCR role resolution in `lib/server/authorization.ts` and `lib/server/registration.ts` so every active provisioned CCR user resolves as `Manager` (`resolved_role = "MANAGEMENT"`, display `"Manager"`) and passes both `canUpload`, `canManage`, and `canUseCcr`, then remove all frontend/API multi-role locks (`!canAssign`, `userRole === "MANAGEMENT"`, `app_role === "STAFF"`).

**Tech Stack:** Next.js 16 (App Router), React 19, TypeScript, Prisma + Neon Postgres.

## Global Constraints

- **DO NOT** run `db:seed`, re-seed data, or run unnecessary database migrations.
- **DO NOT** modify existing user records in `users` or `b2_register` — normalize legacy `"STAFF"` / `"MANAGEMENT"` / `"MANAGER"` values in runtime role resolution so all existing accounts work seamlessly as **Manager**.
- Keep all existing i18n (`en` / `id`) support intact.
- Preserve existing comment/docstring integrity.

## Review Focus

- **Chart Dropdown Parity:** `ChartAreaStacked`'s series filter uses `CustomDropdown` (`variant="pill"`) matching `app/customer-analytics/page.tsx` and filters `All`, `Revenue`, `Cost`, `Outstanding`.
- **Single-Level Manager Access on Upload & Payments:** Managers can upload, preview, validate, delete documents, retry pending storage cleanup, and record customer payments without `403 FORBIDDEN`.
- **Single-Level Manager Access on Overdue & Follow-Up:** Managers can evaluate overdue alerts, assign PIC (`canAssign`), AND add/edit/delete follow-up progress logs (`Add Progress`, `Edit Progress`) across `OverdueAlertView`, `OverdueInvoicePreviewModal`, `OverdueInvoiceCreateView`, and `OverdueInvoiceEditView`.
- **Consistent Role Label:** `HeaderAccount` and `Sidebar` display `"Manager"` consistently via `accountRole()`.

---

### Task 1: Replace Sales Overview Chart Filter Pills with `CustomDropdown`

**Files:**
- Modify: `components/Sales Overview/chart.tsx:160-198`

**Interfaces:**
- Consumes: `CustomDropdown` from `@/components/CustomDropdown`, `ChartMetricFilter`, `selectedFilter`, `onFilterChange`

- [ ] **Step 1: Replace pill button group with `CustomDropdown` (`variant="pill"`)**

Import `CustomDropdown` in `components/Sales Overview/chart.tsx` and render `<CustomDropdown id="sales-chart-series-filter" ariaLabel={...} categoryTitle={...} placeholder={...} items={[...]} value={selectedFilter} onChange={(item) => onFilterChange(item.id as ChartMetricFilter)} variant="pill" />` inside a `w-full sm:w-[170px]` container next to the `Activity` icon in `CardHeader`.

- [ ] **Step 2: Verify typecheck**

Run: `npx tsc --noEmit`
Expected: Exit code `0`.

---

### Task 2: Unify Backend Authorization & Role Resolution to Single Manager Level

**Files:**
- Modify: `lib/server/authorization.ts:1-84`
- Modify: `lib/server/registration.ts:31-48,103-140`
- Modify: `app/api/auth/login/route.ts` (verify login role response)
- Modify: `app/api/v1/account/me/route.ts` (verify account payload)
- Modify: `app/api/v1/overdue/[invoiceId]/assign/route.ts` (remove `STAFF` vs `MANAGEMENT` restriction on progress/edit if present)

**Interfaces:**
- Produces: `CcrRole = "MANAGEMENT"`, `canUpload(profile) -> boolean` (`isProvisionedCcr(profile)`), `canManage(profile) -> boolean` (`isProvisionedCcr(profile)`), `canUseCcr(profile) -> boolean` (`isProvisionedCcr(profile)`)

- [ ] **Step 1: Normalize provisioned CCR users to `"MANAGEMENT"` in `lib/server/authorization.ts`**

Update `role(value)` so any recognized provisioned CCR role (`"STAFF"`, `"MANAGEMENT"`, `"MANAGER"`, or active CCR registration) resolves to `"MANAGEMENT"` (`CcrRole`), and update `canUpload(profile)` and `canManage(profile)` to both return `isProvisionedCcr(profile)` so Manager has full CCR access without legacy multi-role splits.

- [ ] **Step 2: Update `lib/server/registration.ts` and `app/api/auth/login/route.ts`**

Ensure `resolveCcrRoleFromTitle` / `resolvePositionCcrRole` / `provisionRegistration` default all CCR registrations to `"MANAGEMENT"` (`appRole: "MANAGER"`), and verify `app/api/auth/login/route.ts` returns `"MANAGEMENT"` for provisioned CCR users without mutating existing DB rows.

- [ ] **Step 3: Audit `app/api/v1/overdue/**` for inline `resolved_role === "MANAGEMENT"` / `"STAFF"` checks**

Check `app/api/v1/overdue/[invoiceId]/assign/route.ts` and `app/api/v1/overdue/[invoiceId]/progress/route.ts` (or `overdue-alerts/route.ts`) so Manager can perform both assignment and follow-up log creation/editing/deletion cleanly.

---

### Task 3: Unify Frontend Role Display & Remove Multi-Role UI Restrictions

**Files:**
- Modify: `components/account-provider.tsx:24-26`
- Modify: `components/CustomerAnalyticsDetail.tsx:41`
- Modify: `components/OverdueAlertView.tsx:660-690`
- Modify: `components/OverdueInvoicePreviewModal.tsx:390-410`
- Modify: `components/OverdueInvoiceCreateView.tsx:235-250,545-560,810-830`
- Modify: `components/OverdueInvoiceEditView.tsx:210-225`

**Interfaces:**
- Consumes: `accountRole()` from `components/account-provider.tsx`

- [ ] **Step 1: Update `accountRole()` in `components/account-provider.tsx`**

Return `"Manager"` for `"MANAGEMENT"`, `"MANAGER"`, or `"STAFF"` (keeping `fallback` only when `role` is null/unknown, and updating `HeaderAccount` / `Sidebar` fallbacks if needed to `"Manager"`).

- [ ] **Step 2: Unlock payment recording in `components/CustomerAnalyticsDetail.tsx`**

Change `const canRecordPayment = account?.app_role === "STAFF";` to `const canRecordPayment = Boolean(account);` so Manager users can record invoice payments.

- [ ] **Step 3: Unlock Follow-Up Create / Edit / Delete in Overdue Alert & Follow-Up Views**

- In `components/OverdueAlertView.tsx` and `components/OverdueInvoicePreviewModal.tsx`: remove `{!canAssign && ...}` gates around `Add Progress` and `Edit Progress` buttons so Manager sees both PIC assignment and Follow-Up progress actions.
- In `components/OverdueInvoiceCreateView.tsx`: remove `userRole === "MANAGEMENT"` submit block, warning banner, and disabled button guard.
- In `components/OverdueInvoiceEditView.tsx`: remove `isManagement` guard blocking `openEditModal` / edit/delete actions.

- [ ] **Step 4: Run full verification**

Run:
1. `npx tsc --noEmit`
2. `node --test --test-concurrency=2 tests/full-content-skeleton.test.mjs tests/navbar-skeleton.test.mjs tests/ui-components-design.test.mjs tests/performance-optimization.test.mjs tests/c1-pure-neon-verification.test.mjs`
3. `npx next build`
Expected: All typechecks, tests, and production build exit with code `0`.
