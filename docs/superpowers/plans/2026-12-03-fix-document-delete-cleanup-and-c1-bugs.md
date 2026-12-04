# Fix Document Delete, Full C1 Data Cleaning, and Related Bugs Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the `"Unable to delete document data."` (`23502` NOT NULL violation on `c1_document_deletion_audit.deleted_by_role`) error, ensure deleting documents cascades cleanly to all C1 staging/alert/escalation/payment/macro/upload-customer tables and Neon Object Storage, delete all existing uploaded documents and stale C1 data for a clean slate, and fix related bugs in `reset_c1_sales_overview_data` and `fetchCustomerTransactionsFromSupabase`.

**Root Causes Identified:**
1. **`DELETE /api/v1/documents/[id]` (`"Unable to delete document data."`)**: `public.c1_delete_uploaded_document(uuid, uuid)` inserts into `public.c1_document_deletion_audit` without supplying `deleted_by_role`, while `c1_document_deletion_audit.deleted_by_role` is `NOT NULL` without a column default in Neon (`PostgresError 23502`).
2. **Orphaned Upload Customers & Missing `reset_c1_sales_overview_data`**: `c1_delete_uploaded_document` did not invoke `c1_cleanup_unreferenced_upload_customers(target.id)`, and `public.reset_c1_sales_overview_data()` (called by `POST /api/v1/admin/c1-reset`) was missing from both `scripts/deploy-neon-c1-routines.mjs` and Neon Postgres.
3. **Customer Analytics vs Customer Detail Mismatch**: `27` distinct customers existed in `c1_company_sales_staging_rows` while only `6` existed in `c1_outstanding_staging_rows`, and `fetchCustomerTransactionsFromSupabase` in `lib/supabaseApi.ts` only filtered by `c1CustomerId` (missing `customerId` and `customerName` fallbacks used by `validatedOutstandingRows`).

**Tech Stack:** Next.js 16, Prisma 6 (`@prisma/client`), Neon Serverless Postgres (PL/pgSQL routines), Neon Object Storage (`files-sdk`).

---

### Task 1: Fix `c1_delete_uploaded_document`, Audit Default, and `reset_c1_sales_overview_data`

**Files:**
- Modify: `scripts/deploy-neon-c1-routines.mjs`
- Run: `pnpm run db:routines`

- [ ] **Step 1: Add `deleted_by_role` default & resolution in `scripts/deploy-neon-c1-routines.mjs`**
  - Add `ALTER TABLE public.c1_document_deletion_audit ALTER COLUMN deleted_by_role SET DEFAULT 'STAFF';` in the schema alignment step of `scripts/deploy-neon-c1-routines.mjs`.
  - Update `public.c1_delete_uploaded_document(p_document_id uuid, p_deleted_by uuid default null)` to resolve `v_deleted_by_role` from `public.b2_register` (fallback `'STAFF'`) and include `deleted_by_role` in the `INSERT INTO public.c1_document_deletion_audit (...)` statement.
  - Also call `perform public.c1_cleanup_unreferenced_upload_customers(target.id);` inside `c1_delete_uploaded_document` after deleting staging rows so orphaned `UPLOAD-%` rows in `a1_customers` are removed.

- [ ] **Step 2: Add `public.reset_c1_sales_overview_data()` to `scripts/deploy-neon-c1-routines.mjs`**
  - Create `public.reset_c1_sales_overview_data()` returning `jsonb` that truncates/deletes all C1 tables (`c1_document_validation_errors`, `c1_company_sales_staging_rows`, `c1_outstanding_staging_rows`, `c1_overdue_alert`, `c1_assignment`, `c1_follow_up_logs`, `c1_mid_escalations`, `c1_payment_transactions`, `c1_macro_metric`, `c1_document_uploads`) and cleans up `a1_customers` where `company_code LIKE 'UPLOAD-%'` and unreferenced.

- [ ] **Step 3: Deploy updated routines to Neon**
  - Run `pnpm run db:routines` and verify both functions exist and execute cleanly.

---

### Task 2: Delete All Existing Uploaded Documents & Clean All Associated C1 Data

**Files:**
- Verify: `app/api/v1/documents/[id]/route.ts`
- Verify: `app/api/v1/admin/c1-reset/route.ts`

- [ ] **Step 1: Delete all 7 existing documents and their Neon Object Storage objects**
  - List all files in Neon Object Storage bucket `c1-document-uploads` and remove them via `deleteStorageFiles`.
  - Execute `public.c1_delete_uploaded_document(id, null)` for every document in `c1_document_uploads` (or `public.reset_c1_sales_overview_data()`), then verify all C1 tables (`c1_document_uploads`, `c1_document_validation_errors`, `c1_company_sales_staging_rows`, `c1_outstanding_staging_rows`, `c1_overdue_alert`, `c1_assignment`, `c1_follow_up_logs`, `c1_mid_escalations`, `c1_payment_transactions`, `c1_macro_metric`) have `0` rows and zero `UPLOAD-%` customers remain.

---

### Task 3: Fix Customer Detail Transaction Lookup Consistency (`lib/supabaseApi.ts`)

**Files:**
- Modify: `lib/supabaseApi.ts`

- [ ] **Step 1: Align `fetchCustomerTransactionsFromSupabase` with `validatedOutstandingRows`**
  - Update `c1OutstandingStagingRow` and `c1CompanySalesStagingRow` queries in `fetchCustomerTransactionsFromSupabase` to match `OR: [{ c1CustomerId: { in: canonical.memberIds } }, { customerId: { in: canonical.memberIds } }]` (with `customerName` fallback when memberIds yield 0 rows), so Sales and Outstanding rows are never dropped by ID-column mismatch.

---

### Task 4: Add Regression Tests & Run Full Verification

**Files:**
- Modify: `tests/api-database.test.mjs`

- [ ] **Step 1: Add/verify regression test for `c1_delete_uploaded_document` with `deleted_by_role NOT NULL` and `reset_c1_sales_overview_data`**
  - Verify `c1_delete_uploaded_document` inserts `deleted_by_role` cleanly and `reset_c1_sales_overview_data` is defined in `scripts/deploy-neon-c1-routines.mjs`.
- [ ] **Step 2: Run `npx tsc --noEmit`, `node --test --test-concurrency=2 tests/*.test.mjs`, and `npx next build`**
  - Confirm all typechecks, tests, and production build pass with zero errors.
