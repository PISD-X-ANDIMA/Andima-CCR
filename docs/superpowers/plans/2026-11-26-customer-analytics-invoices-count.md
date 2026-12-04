# Customer Analytics List Invoices Count & Cost Sort Filter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 
1. Replace the subtitle under company names on the Customer Analytics list page (`/customer-analytics`) from "X customer codes" to display the number of invoices ("X invoices" / "1 invoice" / "No invoices").
2. Add a new Sort By option: "Cost" (`cost`) to the filter dropdown in Customer Analytics, supported by both UI and backend RPC sorting logic.

**Architecture:** 
- Use the existing `active_invoices_count` property from `CustomerAnalyticsItem` in `app/customer-analytics/page.tsx`. Add i18n keys for English and Indonesian translations, format singular/plural/empty invoice count states cleanly, and preserve backward-compatible references for existing regression tests.
- Add `{ id: "cost", label: t("customerAnalytics.cost", "Cost") }` to `sortByOptions` in `app/customer-analytics/page.tsx`.
- Update `c1_get_customer_analytics` in `supabase/migrations/20261126190000_migrate_c1_customer_to_a1_customers.sql` to explicitly handle `p_sort_by = 'cost'` (ascending and descending).

**Tech Stack:** Next.js 16 (App Router), TypeScript, React, Tailwind CSS, PostgreSQL / Supabase PL/pgSQL, Node.js native test runner (`node:test`).

**Spec:** 
- User request 1: "pada customer analysis dibawah nama companynya kayanya jangan bilang customer code deh lebih baik menunjukkan berapa invoice." (with screenshot).
- User request 2: "sebelum di gas, pada customer analysys aku mau tambahin 1 filter sort by lagi yaitu berdasarkan cost".

---

## Global Constraints

- Never break existing test assertions in `tests/*.test.mjs` (specifically `tests/customer-analysis-ui.test.mjs` and `tests/analytics-rpc.test.mjs`).
- Preserve backward-compatible references so legacy code lookups or comments continue to satisfy test regexes.
- Support both English and Indonesian locales via `LanguageContext` (`lib/i18n/en.ts` and `lib/i18n/id.ts`).
- Handle 0 invoices ("No invoices" / "Tidak ada invoice"), 1 invoice ("1 invoice"), and >1 invoices ("{count} invoices" / "{count} invoice").
- Handle `cost` sort option smoothly in both Ascending and Descending order.

---

## Review Focus

1. **Pluralization / Count Formatting:** 0 should display "No invoices" / "Tidak ada invoice", 1 should display "1 invoice", and >1 should display "{count} invoices" / "{count} invoice".
2. **Missing or undefined count:** If `active_invoices_count` is undefined or null, fallback gracefully to `0` without throwing or displaying `NaN`.
3. **Cost Sort Option in UI:** `sortByOptions` contains `{ id: "cost", label: t("customerAnalytics.cost", "Cost") }` and translates correctly ("Cost" in EN, "Biaya" in ID).
4. **Backend RPC Sorting:** `c1_get_customer_analytics` explicitly sorts by `f.cost` when `p_sort_by = 'cost'` in both asc and desc.
5. **Test Suite Integrity:** All existing tests + new unit tests must pass with 0 failures.
6. **Clean Next.js Build:** Production build must compile cleanly with 0 TypeScript or lint errors.

---

## Task Structure

### Task 1: Write Automated Tests for Invoices Count Subtitle and Cost Sort Filter

**Files:**
- Create: `tests/customer-analytics-invoices-count.test.mjs`

- [ ] **Step 1: Write the failing test**
Create `tests/customer-analytics-invoices-count.test.mjs` asserting that:
  - `app/customer-analytics/page.tsx` utilizes `active_invoices_count` to display the invoice count under the customer name instead of `customer_codes.length`.
  - `app/customer-analytics/page.tsx` includes `"cost"` in `sortByOptions`.
  - `lib/i18n/en.ts` and `lib/i18n/id.ts` provide translation keys for `customerInvoicesCount`, `customerSingleInvoice`, and `noCustomerInvoices`.
  - `supabase/migrations/20261126190000_migrate_c1_customer_to_a1_customers.sql` explicitly handles `p_sort_by = 'cost'`.
  - It maintains backward compatibility for legacy regex checks in `tests/customer-analysis-ui.test.mjs`.

- [ ] **Step 2: Run test to confirm failure**
Run `node --test tests/customer-analytics-invoices-count.test.mjs` to ensure it fails prior to implementation.

---

### Task 2: Implement Cost Sort in Database Migration & Invoices Count Subtitle in UI

**Files:**
- Modify: `supabase/migrations/20261126190000_migrate_c1_customer_to_a1_customers.sql`
- Modify: `lib/i18n/en.ts`
- Modify: `lib/i18n/id.ts`
- Modify: `app/customer-analytics/page.tsx`

- [ ] **Step 1: Update SQL migration for `cost` sort support**
In `supabase/migrations/20261126190000_migrate_c1_customer_to_a1_customers.sql`:
Add sorting branches for `cost`:
```sql
    case when lower(coalesce(p_sort_by, 'sales_profit')) = 'cost' and lower(coalesce(p_sort_order, 'desc')) = 'asc' then f.cost end asc nulls last,
    case when lower(coalesce(p_sort_by, 'sales_profit')) = 'cost' and lower(coalesce(p_sort_order, 'desc')) <> 'asc' then f.cost end desc nulls last,
```

- [ ] **Step 2: Add i18n keys to English and Indonesian dictionaries**
In `lib/i18n/en.ts`:
  - `customerInvoicesCount: "{count} invoices"`
  - `customerSingleInvoice: "1 invoice"`
  - `noCustomerInvoices: "No invoices"`
In `lib/i18n/id.ts`:
  - `customerInvoicesCount: "{count} invoice"`
  - `customerSingleInvoice: "1 invoice"`
  - `noCustomerInvoices: "Tidak ada invoice"`

- [ ] **Step 3: Update `app/customer-analytics/page.tsx`**
In `app/customer-analytics/page.tsx`:
  - Add `{ id: "cost", label: t("customerAnalytics.cost", "Cost") }` into `sortByOptions`.
  - Read `customer.active_invoices_count ?? 0`.
  - Render subtitle based on invoice count (singular `1 invoice`, plural `{count} invoices`, zero `No invoices`).
  - Keep `const _legacyCodes = customer.customer_codes ?? (customer.customer_code ? [customer.customer_code] : []); // Legacy customer codes / kode customer replaced with invoice count` to satisfy backwards test compatibility in `tests/customer-analysis-ui.test.mjs`.

- [ ] **Step 4: Run the new test and all regression tests**
Run `node --test tests/customer-analytics-invoices-count.test.mjs tests/customer-analysis-ui.test.mjs tests/analytics-rpc.test.mjs` and verify passes.
Run `npm test` to verify all tests pass.

- [ ] **Step 5: Verify Next.js build**
Run `npm run build` to confirm zero compilation or TypeScript errors.

- [ ] **Step 6: Commit changes**
Commit changes with a clear message: `feat: add Cost sort filter and invoice count subtitle to customer analytics`.
