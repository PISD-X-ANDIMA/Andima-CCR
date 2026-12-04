# Fix Sales Overview and RPC Integrations After c1_customer Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Decouple `c1_get_sales_overview_analytics`, `c1_record_payment`, and `reset_c1_sales_overview_data` from the dropped `c1_customer` table to restore data flow to Sales Overview charts, cards, and tables.

**Architecture:** Update the PostgreSQL RPCs in the migration script and apply them to Supabase so that `c1_get_sales_overview_analytics` joins against `a1_customers` rather than `c1_customer`, grant proper execution permissions to `service_role` and `authenticated`, and update `c1_record_payment` and `reset_c1_sales_overview_data` to ensure all backend routes execute cleanly.

**Tech Stack:** PostgreSQL (PL/pgSQL, Supabase RPC), Next.js App Router, TypeScript, Node.js test runner (`node:test`, PGlite).

**Spec:** User request: "coba check lagi koneksinya dari data data ke chart chart, card, table atau yang lainnya karena setelah di migrate ini data di sales overview ga ada data".

## Global Constraints
- Target database: Supabase remote project `ufjbbwqaztgkqmpdmcyv` and local test environments.
- Strictly keep `c1_customer` dropped without touching `a1_customers` or dropping other tables.
- Staging rows and overdue alerts must link and resolve to `public.a1_customers(id)`.
- All automated tests (`tests/*.test.mjs`) must pass cleanly.

## Review Focus
1. `c1_get_sales_overview_analytics` execution failure: `left join public.c1_customer` threw `relation "public.c1_customer" does not exist`, causing `/api/v1/analytics/macro` to return 503 and Sales Overview charts/cards/alerts to be completely blank.
2. Missing execute permissions on `c1_get_sales_overview_analytics` for `service_role`, `authenticated`, and `anon`.
3. `c1_record_payment` referencing `c1_customer.company_name_key` causing payment record failures on invoice details.
4. `reset_c1_sales_overview_data` referencing `delete from public.c1_customer` failing when admin reset is triggered.
5. Verification of the live `/api/v1/analytics/macro` endpoint and remote Supabase RPC response.

---

### Task 1: Update Migration SQL to Decouple Sales Overview Analytics, Payment, and Reset Functions

**Files:**
- Modify: `supabase/migrations/20261126190000_migrate_c1_customer_to_a1_customers.sql`
- Test: `tests/c1-tables-cleanup.test.mjs`

**Interfaces:**
- `public.c1_get_sales_overview_analytics(p_start_period date, p_end_period_exclusive date) -> jsonb`
- `public.c1_record_payment(p_customer_id uuid, p_invoice_number text, p_amount numeric, p_payment_date date, p_reference_no text, p_entered_by uuid) -> jsonb`
- `public.reset_c1_sales_overview_data() -> jsonb`

- [ ] **Step 1: Write test verifying that `c1_get_sales_overview_analytics` and `c1_record_payment` work without `c1_customer`**

In `tests/c1-tables-cleanup.test.mjs`, add assertions calling `c1_get_sales_overview_analytics` and `reset_c1_sales_overview_data` on a PGlite database where `c1_customer` is dropped and only `a1_customers` exists.

- [ ] **Step 2: Run test to verify failure**

Run: `node --test tests/c1-tables-cleanup.test.mjs`
Expected: FAIL due to missing `c1_customer` in `c1_get_sales_overview_analytics`.

- [ ] **Step 3: Update `supabase/migrations/20261126190000_migrate_c1_customer_to_a1_customers.sql`**

1. Replace `c1_customer` join in `c1_get_sales_overview_analytics` with `left join public.a1_customers cust on cust.id = coalesce(o.c1_customer_id, a.c1_customer_id)`.
2. Add execute permissions: `grant execute on function public.c1_get_sales_overview_analytics(date, date) to service_role, authenticated, anon;`.
3. Update `c1_record_payment` to resolve company key using `a1_customers` (`coalesce(nullif(c.company_code, ''), public.c1_normalize_company_name(c.company_name))`).
4. Update `reset_c1_sales_overview_data` to remove `delete from public.c1_customer`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/c1-tables-cleanup.test.mjs`
Expected: PASS with 3/3 tests passing.

---

### Task 2: Apply Migration to Remote Supabase Database and Verify RPC Execution

**Files:**
- Execute: `supabase/migrations/20261126190000_migrate_c1_customer_to_a1_customers.sql` on remote Supabase

**Interfaces:**
- Remote execution via `npx supabase db query --remote --file ... --yes`

- [ ] **Step 1: Execute updated migration against remote database**

Run: `npx supabase db query --remote --file supabase/migrations/20261126190000_migrate_c1_customer_to_a1_customers.sql --yes`
Expected: Exit code 0, successfully updating all RPCs on production database.

- [ ] **Step 2: Execute read-only verification query for Sales Overview RPC**

Run: `npx supabase db query --remote --read-only "SELECT public.c1_get_sales_overview_analytics('2026-05-01'::date, '2026-11-01'::date) as result;"`
Expected: Successfully returns populated JSON containing `summary` (revenue, cost, sales_profit, total_outstanding), `series` (monthly data points), and `alerts`.

- [ ] **Step 3: Run full local test suite and production build**

Run: `node --test tests/*.test.mjs` and `npm run build`
Expected: 85/85 tests pass, Next.js build compiles with 0 errors.
