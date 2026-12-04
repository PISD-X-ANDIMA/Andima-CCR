# Migrate Upload Document to A1 Customers, Drop C1 Customers, and Remove Branch Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Direct the document upload ingestion pipeline to resolve against `a1_customers`, drop the deprecated `c1_customer` table (without modifying any other table), and completely remove the "branch" filter, table column, and display elements from the UI and backend logic.

**Architecture:** 
1. Database migration: Drop foreign key constraints pointing to `c1_customer`, re-target staging and alert customer references to `a1_customers(id)`, drop `public.c1_customer`, and rewrite `c1_resolve_uploaded_customers`, `c1_get_customer_analytics`, and `c1_delete_uploaded_document` to query `a1_customers` without branch filters.
2. Ingestion pipeline: Update `app/api/v1/documents/upload/route.ts` and `app/api/v1/documents/[id]/preview/route.ts` to query `a1_customers` (`id, company_name, company_code`), resolve uploaded company names/codes directly against `a1_customers`, and populate staging rows with `a1_customers.id`.
3. API & Data Access: Refactor `lib/supabaseApi.ts` and `lib/supabaseOverdueApi.ts` to query `a1_customers` instead of `c1_customer`, eliminating branch references.
4. User Interface: Remove the branch filter dropdown, table header, and data cell from `app/customer-analytics/page.tsx`; remove branch subtitle in `components/CustomerAnalyticsDetail.tsx`; remove branch callouts in `components/OverdueInvoiceCreateView.tsx`, `components/OverdueInvoicePreviewModal.tsx`, and `components/Sales Overview/SalesOverview.tsx`.

**Tech Stack:** Next.js 16 (App Router), React 19, TypeScript, PostgreSQL (Supabase), Node.js `test` runner.

**Spec:** User story and acceptance criteria:
- Pengarahan Upload Document ke a1_customers: Proses upload document diarahkan untuk menggunakan tabel a1_customers.
- Penghapusan Tabel c1_customers: Tabel c1_customers dihapus dari skema/basis data serta referensi terkaitnya disesuaikan.
- Penghapusan Filter dan Bagian "Branch": Filter "branch" dan bagian "branch" dihapus dari antarmuka maupun logika terkait sesuai kebutuhan.
- Pengamanan Skema: Pastikan penghapusan tabel hanya menyentuh `c1_customer` / `c1_customers` saja dan tidak menyentuh tabel lain.

## Global Constraints
- Target table for customers: `public.a1_customers` (columns: `id`, `company_name`, `company_code`, `address`, `pic_name`, `pic_phone`, `deleted_at`).
- Only `c1_customer` / `c1_customers` can be dropped. Do not drop or recreate `a1_customers`, staging tables (`c1_company_sales_staging_rows`, `c1_outstanding_staging_rows`), `c1_document_uploads`, `c1_overdue_alert`, or any user auth tables.
- Foreign keys from staging/alert tables must safely re-point to `public.a1_customers(id)` with `ON DELETE SET NULL`.
- All TypeScript types, Next.js build (`npm run build`), and test suite (`node --test tests/*.test.mjs`) must pass cleanly.

## Review Focus
1. Upload resolution matching: Company names with variations (e.g. `PT.` vs `PT`, uppercase/lowercase, trailing whitespace) must match accurately against `a1_customers`.
2. Safe cascade drop: Dropping `c1_customer` must not orphan dependent RPCs or trigger cascading deletion of staging/alert rows.
3. UI cleanliness: Removing the "Branch" column from `Customer Analytics` table must not break column alignments, table headers, or responsive layouts.
4. Customer Analytics detail page routing: URL query params without `branch` must continue to support search, sorting, and pagination.
5. Backward compatibility of overdue alerts: Invoices without branch data should render cleanly without broken labels or empty badges.

---

### Task 1: Supabase Database Migration (Drop `c1_customer` & Re-point to `a1_customers`)

**Files:**
- Create: `supabase/migrations/20261126190000_migrate_c1_customer_to_a1_customers.sql`
- Test: `tests/c1-tables-cleanup.test.mjs`

**Interfaces:**
- Consumes: `public.a1_customers` (`id`, `company_name`, `company_code`, `deleted_at`), `public.c1_company_sales_staging_rows`, `public.c1_outstanding_staging_rows`, `public.c1_overdue_alert`.
- Produces: Updated RPCs `c1_resolve_uploaded_customers`, `c1_get_customer_analytics`, `c1_delete_uploaded_document`; drops `c1_customer`.

- [ ] **Step 1: Write SQL migration file `supabase/migrations/20261126190000_migrate_c1_customer_to_a1_customers.sql`**
  1. Drop foreign key constraints on `c1_customer`:
     ```sql
     alter table if exists public.c1_company_sales_staging_rows drop constraint if exists c1_company_sales_staging_rows_c1_customer_id_fkey;
     alter table if exists public.c1_outstanding_staging_rows drop constraint if exists c1_outstanding_staging_rows_c1_customer_id_fkey;
     alter table if exists public.c1_overdue_alert drop constraint if exists c1_overdue_alert_c1_customer_id_fkey;
     alter table if exists public.c1_payment_transactions drop constraint if exists c1_payment_transactions_customer_id_fkey;
     ```
  2. Drop table `public.c1_customer` and `public.c1_customers` if exists (strictly no other tables):
     ```sql
     drop table if exists public.c1_customer cascade;
     drop table if exists public.c1_customers cascade;
     ```
  3. Re-link foreign key constraints to `public.a1_customers(id)`:
     ```sql
     alter table if exists public.c1_company_sales_staging_rows
       add constraint c1_company_sales_staging_rows_c1_customer_id_fkey
       foreign key (c1_customer_id) references public.a1_customers(id) on delete set null;

     alter table if exists public.c1_outstanding_staging_rows
       add constraint c1_outstanding_staging_rows_c1_customer_id_fkey
       foreign key (c1_customer_id) references public.a1_customers(id) on delete set null;

     alter table if exists public.c1_overdue_alert
       add constraint c1_overdue_alert_c1_customer_id_fkey
       foreign key (c1_customer_id) references public.a1_customers(id) on delete set null;
     ```
  4. Redefine `c1_resolve_uploaded_customers(p_document_id uuid, p_customers jsonb)` to resolve against `public.a1_customers`:
     - Match by `a.company_code = item.customer_code` or `c1_normalize_company_name(a.company_name) = c1_normalize_company_name(item.customer_name)` where `a.deleted_at is null`.
     - If not found, insert into `public.a1_customers (company_name, company_code)`.
     - Return resolved `id` as `c1_customer_id`, `company_name`, `company_code`.
  5. Redefine `c1_get_customer_analytics(...)` to use `public.a1_customers` as `customer_members` (ignoring `p_branch`), returning company profiles from `a1_customers`.
  6. Redefine `c1_delete_uploaded_document(p_document_id uuid)` to cleanly remove staging rows, payment transactions, and document uploads without querying `c1_customer`.

- [ ] **Step 2: Run migration on Supabase database**
  Execute the migration SQL via Node.js / Supabase admin script.
  Verify `c1_customer` is dropped and `a1_customers` remains intact.

- [ ] **Step 3: Update `tests/c1-tables-cleanup.test.mjs`**
  Verify that test suite checks that `c1_customer` does not exist in schema.

---

### Task 2: Update Ingestion & Preview APIs to use `a1_customers`

**Files:**
- Modify: `app/api/v1/documents/upload/route.ts:38-48, 160-220`
- Modify: `app/api/v1/documents/[id]/preview/route.ts:40-60`
- Test: `tests/api-database.test.mjs`

**Interfaces:**
- Consumes: `supabase.from("a1_customers").select("id, company_name, company_code")`.
- Produces: `c1_customer_id` containing `a1_customers.id` attached to persisted staging rows.

- [ ] **Step 1: Refactor `getCustomerMap` in `app/api/v1/documents/upload/route.ts`**
  Change query target from `a1_company_list` to `a1_customers`:
  ```typescript
  async function getCustomerMap(supabase: ReturnType<typeof createClient>) {
    const { data, error } = await supabase
      .from("a1_customers")
      .select("id, company_name, company_code")
      .is("deleted_at", null);
    if (error) throw error;
    const map = new Map<string, string>();
    for (const row of data ?? []) {
      if (row.company_name) map.set(normalize(row.company_name), row.id);
      if (row.company_code) map.set(normalize(row.company_code), row.id);
    }
    return map;
  }
  ```

- [ ] **Step 2: Update fallback customer insertion in `app/api/v1/documents/upload/route.ts`**
  If `c1_resolve_uploaded_customers` is not used or customer is unresolved:
  Insert into `a1_customers` with `company_name: name, company_code: generatedCode` (no `branch` field).
  Remove all references to `c1_customer` and `branch`.

- [ ] **Step 3: Update `app/api/v1/documents/[id]/preview/route.ts`**
  Replace `.from("c1_customer").select("customer_id, customer_code, customer_name, branch, source_type, source_document_id")`
  with `.from("a1_customers").select("id, company_code, company_name")`.
  Map `id` to `customer_id` and remove `branch`.

- [ ] **Step 4: Run upload unit tests**
  Run: `node --test tests/api-database.test.mjs`
  Verify upload ingestion passes without errors.

---

### Task 3: Refactor Data Access Layer & Remove Branch from Backend APIs

**Files:**
- Modify: `lib/supabaseApi.ts:160-195`
- Modify: `lib/supabaseOverdueApi.ts:270-280, 350-370, 460-485`
- Modify: `app/api/v1/customers/analytics/route.ts:30-45`
- Modify: `app/api/v1/overdue-alerts/route.ts:35-60`
- Modify: `types/customer.ts` & `types/overdue.ts`
- Test: `tests/customer-audit.test.mjs`

**Interfaces:**
- Consumes: `a1_customers` rows (`id`, `company_name`, `company_code`).
- Produces: Canonical customer data for analytics and overdue alerts without branch dependencies.

- [ ] **Step 1: Refactor `resolveCanonicalCustomer` in `lib/supabaseApi.ts`**
  Query `a1_customers` (`id, company_name, company_code`) where `deleted_at is null` instead of `c1_customer`.
  Map `id` to `customerId` and `company_name` to `customerName`.

- [ ] **Step 2: Refactor `lib/supabaseOverdueApi.ts`**
  Replace `.from("c1_customer")` lookups with `.from("a1_customers").select("id, company_name, company_code")`.
  Set `branch` to `""` or remove branch resolution.

- [ ] **Step 3: Clean up `app/api/v1/customers/analytics/route.ts` & `app/api/v1/overdue-alerts/route.ts`**
  Remove `branch` parameter parsing and filtering from `app/api/v1/customers/analytics/route.ts` and `app/api/v1/overdue-alerts/route.ts`.

---

### Task 4: Refactor UI Components (Remove Branch Filter, Table Column, & Display Sections)

**Files:**
- Modify: `app/customer-analytics/page.tsx`
- Modify: `components/CustomerAnalyticsDetail.tsx`
- Modify: `components/OverdueInvoiceCreateView.tsx`
- Modify: `components/OverdueInvoicePreviewModal.tsx`
- Modify: `components/Sales Overview/SalesOverview.tsx`
- Modify: `components/OverdueAlertView.tsx`
- Test: `tests/customer-analysis-ui.test.mjs`

- [ ] **Step 1: Remove Branch Filter & Column in `app/customer-analytics/page.tsx`**
  1. Remove `const [branch, setBranch] = useState("All Branches");` and `branchOptions`.
  2. Remove the `<CustomDropdown id="branch-filter" ... />` component.
  3. Remove the table header `<th className="px-6 py-3.5">{t("common.branch", "Branch")}</th>`.
  4. Remove the table cell `<td className="px-6 py-4 font-medium text-slate-600">{formatBranch(customer.branch)}</td>`.
  5. Remove `branch` from URL search parameters, `fetchCustomerAnalytics` query, and `returnTo` URLs.

- [ ] **Step 2: Remove Branch Badge in `components/CustomerAnalyticsDetail.tsx`**
  Remove `<p className="mt-1 text-xs font-semibold text-slate-500">{formatBranch(customer.branch)}</p>` and helper `formatBranch`.

- [ ] **Step 3: Remove Branch Display in `components/OverdueInvoiceCreateView.tsx`**
  In the customer information block, remove `{t("common.branch", "Branch")}: ...` and only display Customer name, NPWP, and relevant info.

- [ ] **Step 4: Update `components/OverdueInvoicePreviewModal.tsx`**
  Change title label from `t("overdue.customerAndBranch")` to `t("overdue.colCustomer", "Customer")`.
  Remove `{invoice.branch ...}` display element.

- [ ] **Step 5: Remove Branch Badge in `components/Sales Overview/SalesOverview.tsx`**
  In the Overdue Alert item badge list, remove `<span>{alert.branch ...}</span>`.

- [ ] **Step 6: Clean up `components/OverdueAlertView.tsx`**
  Remove `branch: "All Branches"` from API search params query builder.

---

### Task 5: Verification, Tests, and Build

**Files:**
- Modify: `tests/customer-analysis-ui.test.mjs`
- Modify: `tests/api-database.test.mjs`

- [ ] **Step 1: Update assertions in `tests/customer-analysis-ui.test.mjs`**
  Replace assertions expecting Branch with assertions confirming Branch is removed:
  ```javascript
  assert.doesNotMatch(customerPage, /id="branch-filter"/);
  assert.doesNotMatch(customerPage, /formatBranch/);
  ```

- [ ] **Step 2: Run automated test suite**
  Run: `node --test tests/*.test.mjs`
  Expected: All tests pass.

- [ ] **Step 3: Run TypeScript compiler and production build**
  Run: `npm run build`
  Expected: 0 TypeScript errors, all 30 routes compile cleanly.

- [ ] **Step 4: Commit changes**
  ```bash
  git add supabase/migrations/ app/ components/ lib/ types/ tests/
  git commit -m "feat(c1): migrate upload to a1_customers, drop c1_customer, and remove branch filters"
  ```
