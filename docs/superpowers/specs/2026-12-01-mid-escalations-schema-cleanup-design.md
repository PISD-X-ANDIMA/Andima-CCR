# MID Escalations Schema Cleanup & Document Sync Design

**Date:** 2026-12-01
**Size:** Small change (focused database schema update, routine & API refactor, and test updates)

## Intent & Why
Clean up `c1_mid_escalations` and related MID integration tables so they accurately match the current CCR domain model: A1's master customer table (`a1_customers`) replaces `c1_customer`, the obsolete `pic` concept is replaced by `staff_name`, `due_date` is removed, legacy `c1_mid_feed` is retired, and uploaded document additions or deletions keep `c1_mid_escalations` strictly in sync with validated documents.

## Goals, Non-Goals & Anti-Goals
- **Goals:**
  1. Rename `c1_customer_id` to `a1_customer_id` on `c1_mid_escalations` with a foreign key (`ON DELETE SET NULL`) referencing `public.a1_customers(id)`.
  2. Rename `pic` to `staff_name` on `c1_mid_escalations` (default `"Unassigned"`, populated from `c1_follow_up_logs.assigned_to` whenever staff creates or edits a follow-up log).
  3. Drop `due_date` from `c1_mid_escalations` (retaining `promise_date` for optional payment commitment dates from follow-up logs).
  4. Drop the unused `public.c1_mid_feed` table and remove `C1MidFeed` from Prisma, database routine scripts, and schema tests.
  5. Sync `c1_mid_escalations` automatically whenever an `OUTSTANDING_REPORT` document is uploaded or deleted, removing escalation rows (and orphaned follow-up logs) whose invoices no longer exist in any remaining validated document, while preserving `'done'` escalations when an invoice is legitimately settled via follow-up (`COMPLETED`) or payment.
- **Non-Goals:**
  - Modifying A1/B2/MID frontend pages or altering non-MID CCR tables (`c1_outstanding_staging_rows`, `c1_company_sales_staging_rows`).
  - Removing `c1_follow_up_logs.assigned_to` column (existing CCR APIs rely on it for storing staff author display names).
- **Anti-Goals:**
  - Leaving stale escalation rows in `c1_mid_escalations` after the source uploaded document is deleted.
  - Deleting `'done'` escalation records when an invoice is settled via a `COMPLETED` follow-up log (note: the existing `c1_mid_escalations_invoice_id_fkey` `ON DELETE CASCADE` to `c1_overdue_alert` must be dropped so settlement deletion from `c1_overdue_alert` does not erase `'done'` escalations, while document deletion explicitly cleans up orphaned escalations).

## Constraints
- Preserve the existing 309 migrated records in `c1_mid_escalations` without data loss.
- Do not break existing add/edit/delete follow-up log flows in CCR.
- Strictly NO emojis in code, SQL, comments, commits, or docs.
- `docs/` remains git-ignored per repository configuration.

## Approaches
- **Approach A — In-Place Schema Migration (`ALTER TABLE` + Drop `c1_mid_feed` + Routine/API Sync) [Selected]:**
  Modify `public.c1_mid_escalations` in place on Neon (`RENAME COLUMN c1_customer_id TO a1_customer_id`, `RENAME COLUMN pic TO staff_name`, `DROP COLUMN due_date`, drop `c1_mid_escalations_invoice_id_fkey` cascade FK to `c1_overdue_alert`, add FK `a1_customer_id -> a1_customers(id)`), drop `public.c1_mid_feed CASCADE`, and update SQL routines (`c1_sync_overdue_to_mid_escalations`, `c1_sync_follow_up_log_to_mid_escalation`, `c1_refresh_overdue_alerts`, `c1_delete_uploaded_document`), `prisma/schema.prisma`, `lib/midEscalationSync.ts`, `lib/supabaseMidApi.ts`, `types/overdue.ts`, and automated tests.
  - *Trade-off:* Requires carefully updating both database triggers/functions and TypeScript code atomically, but preserves all existing escalation records.
- **Approach B — Drop & Recreate `c1_mid_escalations`:**
  Drop `c1_mid_escalations` and recreate it from scratch.
  - *Why not:* Discards existing timestamps and active escalation state needlessly when `ALTER TABLE` handles the column changes cleanly.

## Decided Structure of `c1_mid_escalations`
- Columns kept/updated: `id`, `invoice_id` (unique), `staff_name` (replaces `pic`), `judul_issue`, `deskripsi_issue`, `date`, `priority`, `status`, `customer_name`, `a1_customer_id` (replaces `c1_customer_id`, FK to `a1_customers.id`), `outstanding_amount`, `days_overdue`, `follow_up_action`, `promise_date`, `last_notes`, `log_id`, `attachment_url`, `created_at`, `updated_at`.
- Columns removed: `pic`, `c1_customer_id`, `due_date`.
- Document Lifecycle Sync:
  - **Upload (`OUTSTANDING_REPORT`):** `c1_refresh_overdue_alerts` / upload pipeline runs `c1_sync_overdue_to_mid_escalations()` to upsert new or updated overdue invoices into `c1_mid_escalations` without overwriting active follow-up `staff_name`, `status`, or `last_notes`.
  - **Delete (`DELETE /api/v1/documents/[id]`):** `c1_delete_uploaded_document` deletes orphaned `c1_follow_up_logs` and `c1_mid_escalations` for invoices that no longer exist in any remaining `c1_outstanding_staging_rows` (with validated uploads), then refreshes overdue alerts and re-syncs remaining escalations.

## Left to the Builder (Implementation Plan)
- Exact SQL migration script and Prisma schema updates.
- Routine deployment updates in `scripts/deploy-neon-c1-routines.mjs`.
- TypeScript updates in `types/overdue.ts`, `lib/midEscalationSync.ts`, `lib/supabaseMidApi.ts`, and `lib/supabaseOverdueApi.ts`.
- Verification tests in `tests/c1-mid-escalations.test.mjs`, `tests/prisma-schema.test.mjs`, `tests/neon-db-connection.test.mjs`, `tests/c1-pure-neon-verification.test.mjs`, and document upload/delete sync cases.
