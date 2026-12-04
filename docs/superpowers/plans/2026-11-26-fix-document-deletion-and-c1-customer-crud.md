# Fix Document Deletion and Complete c1_customer Decoupling Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix uploaded document CRUD deletion error by aligning `c1_delete_uploaded_document` with production schema (`c1_assignment.invoice_id`) and restoring `storage_bucket` and `storage_path` in its return payload, ensuring complete decoupling from `c1_customer`.

**Architecture:** Update `c1_delete_uploaded_document` in the migration script to handle invoice cascade on `c1_assignment` using dynamic column inspection (`invoice_id` on Supabase production / `invoice_number` on legacy mocks), return storage metadata so `cleanupDocumentStorage` can delete physical files from storage bucket `c1-document-uploads`, and grant execute permissions to `service_role` and `authenticated`.

**Tech Stack:** PostgreSQL (PL/pgSQL, Supabase RPC), Next.js App Router (Route Handlers), TypeScript, Node.js test runner (`node:test`, PGlite).

**Spec:** User request: "coba check lagi deh secara menyeluruh yang masih ada hubungan dengan c1_customer coba di perbaiki lagi karena aku liat crud upload document masi error ni aku coba hapus error."

## Global Constraints
- Target database: Supabase remote project `ufjbbwqaztgkqmpdmcyv` and local test environments.
- Strictly keep `c1_customer` dropped without touching `a1_customers` or dropping other tables.
- Staging rows and overdue alerts must link and resolve to `public.a1_customers(id)`.
- All automated tests (`tests/*.test.mjs`) must pass cleanly.
- Next.js production build (`npm run build`) must compile with 0 errors.

## Review Focus
1. `c1_delete_uploaded_document` execution failure: `delete from public.c1_assignment a where a.invoice_number in (...)` threw `ERROR: column a.invoice_number does not exist` on remote Supabase because production `c1_assignment` uses column `invoice_id`.
2. Missing `storage_bucket` and `storage_path` in `c1_delete_uploaded_document` return JSON, causing `cleanupDocumentStorage` to skip physical file deletion from Supabase Storage.
3. Deletion of `OUTSTANDING_REPORT` vs `COMPANY_SALES_REPORT` documents and macro metrics recalculation.
4. Complete audit of all database functions ensuring zero remaining dependencies on `c1_customer`.
5. Verification of the live document deletion via remote Supabase.

---

### Task 1: Update Migration SQL and Add Automated Tests for Document Deletion

**Files:**
- Modify: `supabase/migrations/20261126190000_migrate_c1_customer_to_a1_customers.sql`
- Test: `tests/c1-tables-cleanup.test.mjs`

**Interfaces:**
- `public.c1_delete_uploaded_document(p_document_id uuid, p_deleted_by uuid default null) -> jsonb`
  - Returns: `{"audit_id": uuid, "document_id": uuid, "file_name": text, "document_type": text, "storage_bucket": text, "storage_path": text}`

- [ ] **Step 1: Write test verifying document deletion for both OUTSTANDING_REPORT (with c1_assignment.invoice_id) and COMPANY_SALES_REPORT**

In `tests/c1-tables-cleanup.test.mjs`, add assertions that:
1. Insert an uploaded document of type `OUTSTANDING_REPORT` with linked staging rows, assignment (using `invoice_id`), and payment transaction.
2. Call `public.c1_delete_uploaded_document(p_document_id, p_deleted_by)`.
3. Assert that returned JSON contains `storage_bucket: 'c1-document-uploads'` and `storage_path`.
4. Assert that the document in `c1_document_uploads` is deleted (count 0).
5. Assert that the orphaned assignment and payment transaction are deleted.

- [ ] **Step 2: Run test to verify failure or need for fix**

Run: `node --test tests/c1-tables-cleanup.test.mjs`

- [ ] **Step 3: Update `c1_delete_uploaded_document` in `supabase/migrations/20261126190000_migrate_c1_customer_to_a1_customers.sql`**

1. Use dynamic column detection on `c1_assignment`:
   ```sql
   if exists (
     select 1 from information_schema.columns 
     where table_schema = 'public' and table_name = 'c1_assignment' and column_name = 'invoice_id'
   ) then
     execute '
       delete from public.c1_assignment a
       where a.invoice_id in (
         select o.invoice_number 
         from public.c1_outstanding_staging_rows o 
         where o.document_id = $1
       )
       and not exists (
         select 1 
         from public.c1_outstanding_staging_rows other_o
         where other_o.invoice_number = a.invoice_id
           and other_o.document_id <> $1
       )' using target.id;
   elsif exists (
     select 1 from information_schema.columns 
     where table_schema = 'public' and table_name = 'c1_assignment' and column_name = 'invoice_number'
   ) then
     execute '
       delete from public.c1_assignment a
       where a.invoice_number in (
         select o.invoice_number 
         from public.c1_outstanding_staging_rows o 
         where o.document_id = $1
       )
       and not exists (
         select 1 
         from public.c1_outstanding_staging_rows other_o
         where other_o.invoice_number = a.invoice_number
           and other_o.document_id <> $1
       )' using target.id;
   end if;
   ```
2. Include `storage_bucket` and `storage_path` in return object:
   ```sql
   return jsonb_build_object(
     'audit_id', audit_key,
     'document_id', target.id,
     'file_name', target.file_name,
     'document_type', target.document_type,
     'storage_bucket', target.storage_bucket,
     'storage_path', target.storage_path
   );
   ```
3. Grant execute permissions:
   `grant execute on function public.c1_delete_uploaded_document(uuid, uuid) to service_role, authenticated;`

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/c1-tables-cleanup.test.mjs`
Expected: PASS with all tests passing.

---

### Task 2: Apply Migration to Remote Supabase and Verify Document CRUD Operations

**Files:**
- Execute: `supabase/migrations/20261126190000_migrate_c1_customer_to_a1_customers.sql` on remote Supabase

**Interfaces:**
- Remote execution via `npx supabase db query --remote --file ... --yes`

- [ ] **Step 1: Execute updated migration against remote database**

Run: `npx supabase db query --remote --file supabase/migrations/20261126190000_migrate_c1_customer_to_a1_customers.sql --yes`
Expected: Exit code 0, successfully updating `c1_delete_uploaded_document` on production database.

- [ ] **Step 2: Verify `c1_delete_uploaded_document` definition on remote Supabase**

Run query to verify function definition contains the dynamic column handling and storage metadata return.

- [ ] **Step 3: Run full automated test suite and production build**

Run: `node --test tests/*.test.mjs` and `npm run build`
Expected: All 85+ tests pass, Next.js build compiles with 0 errors.
