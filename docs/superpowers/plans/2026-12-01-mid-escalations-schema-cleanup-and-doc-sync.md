# MID Escalations Schema Cleanup, Drop c1_mid_feed, and Document Lifecycle Sync Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Clean up `c1_mid_escalations` (replacing `c1_customer_id` with `a1_customer_id` referencing `a1_customers`, replacing `pic` with `staff_name`, and dropping `due_date`), drop the obsolete `c1_mid_feed` table, and ensure uploaded document additions and deletions keep `c1_mid_escalations` strictly in sync.

**Architecture:**
1. In-Place SQL Migration + Prisma Sync: Rename `c1_customer_id` to `a1_customer_id` (adding FK to `public.a1_customers(id) ON DELETE SET NULL`), rename `pic` to `staff_name`, drop `due_date`, remove the cascade FK `c1_mid_escalations_invoice_id_fkey` to `c1_overdue_alert` (so settled `'done'` escalations survive alert removal), and drop `public.c1_mid_feed CASCADE` while preserving all 309 migrated rows in `c1_mid_escalations`.
2. Database Routines & Triggers: Update `c1_sync_overdue_to_mid_escalations`, `c1_sync_follow_up_log_to_mid_escalation`, `c1_refresh_overdue_alerts`, and `c1_delete_uploaded_document` in `scripts/deploy-neon-c1-routines.mjs` so that uploading an `OUTSTANDING_REPORT` upserts new overdue items into `c1_mid_escalations` and deleting an `OUTSTANDING_REPORT` immediately removes orphaned escalations (and orphaned `c1_follow_up_logs`) whose invoices no longer belong to any remaining validated document.
3. Application Layer & API: Update `types/overdue.ts`, `lib/midEscalationSync.ts`, `lib/supabaseMidApi.ts`, and `lib/supabaseOverdueApi.ts` to read/write `staff_name` and `a1_customer_id` cleanly without `due_date` or `pic`.

**Tech Stack:** Next.js 16 (App Router), Prisma v6, Neon Serverless Postgres, TypeScript, PGlite, Node.js `test` runner.

**Spec:** [2026-12-01-mid-escalations-schema-cleanup-design.md](file:///d:/Stev/Kuliah/Sem%205/PISD/Andima-POS/docs/superpowers/specs/2026-12-01-mid-escalations-schema-cleanup-design.md)

## Global Constraints
- Strictly NO emojis in code, SQL, comments, commits, tests, or responses.
- Preserve existing escalation rows in `c1_mid_escalations` during schema migration.
- `c1_mid_escalations` must use `a1_customer_id` referencing `public.a1_customers(id)` (`ON DELETE SET NULL`), `staff_name` (not `pic`), and must NOT have `c1_customer_id`, `pic`, or `due_date`.
- `c1_mid_feed` must be dropped from Neon DB, Prisma schema, deploy routines, and active tests.
- Document deletion must immediately delete `c1_mid_escalations` rows whose invoices no longer exist in remaining validated `c1_outstanding_staging_rows`, while invoice settlement (`COMPLETED` follow-up) keeps the `'done'` escalation record.
- `docs/` remains ignored by git; commit only tracked source/migration/test files.

## Review Focus
1. Settlement vs Document Delete separation: Marking a follow-up `COMPLETED` deletes the row from `c1_overdue_alert`, which must NOT delete the `'done'` row in `c1_mid_escalations`; deleting the source `OUTSTANDING_REPORT` document MUST delete that invoice's row from `c1_mid_escalations` unless another validated document still contains the invoice.
2. Multi-document invoice overlap: If Invoice X appears in Document A and Document B, deleting Document A must keep Invoice X in `c1_mid_escalations` (updated with Document B's remaining metadata), while deleting Document B removes Invoice X.
3. Follow-up staff attribution: Creating or updating a follow-up log populates `staff_name` (from `assigned_to`) without breaking `POST`/`PATCH`/`DELETE /api/v1/overdue/[invoiceId]/progress`.
4. Live Neon database integrity: Columns, constraints, and routines deployed on Neon match `prisma/schema.prisma` (`prisma validate` and `prisma generate` pass cleanly).
5. API filtering & search: `GET /api/v1/mid/escalations` searches `staff_name`, `invoice_id`, `judul_issue`, and `customer_name` without querying removed columns (`pic`, `due_date`, `c1_customer_id`).

---

### Task 1: Update Tests (RED) & Apply In-Place Schema Migration + Drop `c1_mid_feed`

**Files:**
- Create: `supabase/migrations/20261201180000_cleanup_mid_escalations_and_drop_mid_feed.sql`
- Modify: `prisma/schema.prisma:68-87,1326-1470`
- Modify: `tests/c1-mid-escalations.test.mjs`
- Modify: `tests/prisma-schema.test.mjs`
- Modify: `tests/neon-db-connection.test.mjs`
- Modify: `tests/c1-pure-neon-verification.test.mjs`

**Interfaces:**
- Consumes: `public.a1_customers(id)`, `public.c1_mid_escalations`, `public.c1_mid_feed`.
- Produces: Updated `C1MidEscalation` model (`staffName`, `a1CustomerId`, `a1Customer` relation; no `pic`, `c1CustomerId`, `dueDate`, or cascade FK to `C1OverdueAlert`), removed `C1MidFeed` model, and SQL migration `20261201180000_cleanup_mid_escalations_and_drop_mid_feed.sql`.

- [ ] **Step 1: Update schema verification tests (RED)**

Update `tests/prisma-schema.test.mjs`:
- Replace `12 C1 models` check list by removing `"C1MidFeed"` from `requiredModels` and asserting `assert.doesNotMatch(schema, /model C1MidFeed\s*\{/)`.

Update `tests/neon-db-connection.test.mjs`:
- Remove `"c1_mid_feed"` from `expectedC1Tables` and assert `assert.ok(!tableNames.includes("c1_mid_feed"), "c1_mid_feed must not exist in Neon PostgreSQL")`.

Update `tests/c1-pure-neon-verification.test.mjs`:
- Remove `prisma.c1MidFeed.count()` step.

Update `tests/c1-mid-escalations.test.mjs`:
- Assert migration `20261201180000_cleanup_mid_escalations_and_drop_mid_feed.sql` exists and applies cleanly in PGlite after prior migrations.
- Assert `c1_mid_escalations` columns include `staff_name`, `a1_customer_id`, `judul_issue`, `deskripsi_issue`, `date`, `priority`, `status`, `promise_date`, `last_notes`, `log_id`, `customer_name`, `outstanding_amount`, `days_overdue`.
- Assert `c1_mid_escalations` does NOT include `pic`, `c1_customer_id`, or `due_date`.
- Assert `c1_mid_feed` table is dropped (`does not exist`).

- [ ] **Step 2: Run schema tests to confirm they fail before migration**

Run: `node --env-file=.env --test tests/c1-mid-escalations.test.mjs tests/prisma-schema.test.mjs tests/neon-db-connection.test.mjs`
Expected: FAIL because `C1MidFeed` still exists in schema/Neon and `c1_mid_escalations` still has `pic`, `c1_customer_id`, `due_date`.

- [ ] **Step 3: Write `supabase/migrations/20261201180000_cleanup_mid_escalations_and_drop_mid_feed.sql`**

Include idempotent `ALTER TABLE` statements:
1. Drop constraint `c1_mid_escalations_invoice_id_fkey` (`ON DELETE CASCADE` to `c1_overdue_alert`).
2. Drop index `c1_mid_escalations_customer_idx` if present.
3. Conditionally rename `c1_customer_id` -> `a1_customer_id` (if `c1_customer_id` exists and `a1_customer_id` does not), clean invalid orphan UUIDs not present in `a1_customers(id)`, and add FK `c1_mid_escalations_a1_customer_id_fkey` referencing `public.a1_customers(id) ON DELETE SET NULL`.
4. Conditionally rename `pic` -> `staff_name` (if `pic` exists and `staff_name` does not), keeping default `'Unassigned'`.
5. `alter table if exists public.c1_mid_escalations drop column if exists due_date;`
6. Recreate index `c1_mid_escalations_a1_customer_idx on public.c1_mid_escalations (a1_customer_id)`.
7. `drop table if exists public.c1_mid_feed cascade;`

- [ ] **Step 4: Update `prisma/schema.prisma` and apply SQL migration to live Neon**

In `prisma/schema.prisma`:
- Add `midEscalations C1MidEscalation[]` to `model A1Customer`.
- Remove `escalations C1MidEscalation[]` and `midFeeds C1MidFeed[]` from `model C1OverdueAlert`.
- Update `model C1MidEscalation`:
  - Replace `pic String @default("Unassigned")` with `staffName String @default("Unassigned") @map("staff_name")`.
  - Replace `c1CustomerId String? @map("c1_customer_id") @db.Uuid` with `a1CustomerId String? @map("a1_customer_id") @db.Uuid` and relation `a1Customer A1Customer? @relation(fields: [a1CustomerId], references: [id], onDelete: SetNull)`.
  - Remove `dueDate` and `overdueAlert` relation.
  - Update index `@@index([a1CustomerId], map: "c1_mid_escalations_a1_customer_idx")`.
- Remove `model C1MidFeed`.
- Execute migration statements safely on live Neon via a temporary Node runner script, then run `npx prisma validate` and `npx prisma generate`.

- [ ] **Step 5: Run schema tests (expecting `tests/prisma-schema.test.mjs`, `tests/neon-db-connection.test.mjs`, and `tests/c1-pure-neon-verification.test.mjs` to PASS)**

Run: `node --env-file=.env --test tests/prisma-schema.test.mjs tests/neon-db-connection.test.mjs tests/c1-pure-neon-verification.test.mjs`
Expected: PASS

- [ ] **Step 6: Commit Task 1**

```bash
git add prisma/schema.prisma supabase/migrations/20261201180000_cleanup_mid_escalations_and_drop_mid_feed.sql tests/prisma-schema.test.mjs tests/neon-db-connection.test.mjs tests/c1-pure-neon-verification.test.mjs tests/c1-mid-escalations.test.mjs
git commit -m "feat(database): clean up c1_mid_escalations schema and drop c1_mid_feed"
```

---

### Task 2: Update Database Routines & Document Lifecycle Sync in `scripts/deploy-neon-c1-routines.mjs`

**Files:**
- Modify: `scripts/deploy-neon-c1-routines.mjs:8-33,150-470,908-1037`
- Modify: `supabase/migrations/20261201180000_cleanup_mid_escalations_and_drop_mid_feed.sql`
- Test: `tests/c1-mid-escalations.test.mjs`

**Interfaces:**
- Consumes: `c1_document_uploads`, `c1_outstanding_staging_rows`, `c1_overdue_alert`, `c1_follow_up_logs`, `a1_customers`.
- Produces: Updated PostgreSQL functions `c1_sync_overdue_to_mid_escalations`, `c1_sync_follow_up_log_to_mid_escalation`, `c1_refresh_overdue_alerts`, and `c1_delete_uploaded_document` deployed to Neon.

- [ ] **Step 1: Add PGlite lifecycle tests in `tests/c1-mid-escalations.test.mjs` (RED)**

Test the full lifecycle in PGlite:
1. Upload Document A (`INV-OVERDUE-001`) -> `c1_refresh_overdue_alerts` creates `INV-OVERDUE-001` in `c1_mid_escalations` with `staff_name = 'Unassigned'`, `a1_customer_id = <a1 id>`, `status = 'pending'`.
2. Staff adds follow-up log in `c1_follow_up_logs` -> trigger updates `staff_name = 'Budi Santoso'`, `status = 'in_progress'`, `deskripsi_issue`, `promise_date`.
3. Staff updates follow-up log to `'COMPLETED'` and runs `c1_refresh_overdue_alerts` -> `c1_overdue_alert` removes settled alert, while `c1_mid_escalations` PRESERVES `INV-OVERDUE-001` with `status = 'done'`.
4. Staff deletes Document A via `c1_delete_uploaded_document` -> `INV-OVERDUE-001` no longer exists in `c1_outstanding_staging_rows`, so both `c1_mid_escalations` and orphaned `c1_follow_up_logs` for `INV-OVERDUE-001` are deleted.
5. Multi-document case: Invoice `INV-SHARED-001` is in both Document B and Document C; deleting Document B keeps `INV-SHARED-001` in `c1_mid_escalations`; deleting Document C removes it.

- [ ] **Step 2: Run test to verify it fails before routine updates**

Run: `node --env-file=.env --test tests/c1-mid-escalations.test.mjs`
Expected: FAIL (current SQL functions reference `pic`, `c1_customer_id`, `due_date`, and do not prune deleted documents from `c1_mid_escalations`).

- [ ] **Step 3: Update SQL routines in `scripts/deploy-neon-c1-routines.mjs` and `supabase/migrations/20261201180000_cleanup_mid_escalations_and_drop_mid_feed.sql`**

1. Remove `["c1_mid_feed", "feed_id"]` from `tablesAndCols`.
2. In `c1_sync_overdue_to_mid_escalations()`:
   - Resolve `a1_customer_id` via `coalesce(a.c1_customer_id, a.customer_id)` matched against `public.a1_customers(id)`.
   - Insert/upsert using `staff_name` (`'Unassigned'`), `judul_issue`, `deskripsi_issue`, `date`, `priority`, `status`, `customer_name`, `a1_customer_id`, `outstanding_amount`, `days_overdue`. Do NOT reference `pic`, `c1_customer_id`, or `due_date`.
   - Delete stale rows from `public.c1_mid_escalations m` where no validated `c1_outstanding_staging_rows` exists for `lower(trim(m.invoice_id))`.
3. In `c1_refresh_overdue_alerts(p_evaluation_date)`:
   - At the end of refreshing `c1_overdue_alert`, execute `perform public.c1_sync_overdue_to_mid_escalations();`.
4. In `c1_delete_uploaded_document(p_document_id, p_deleted_by)`:
   - When `target.document_type = 'OUTSTANDING_REPORT'`, for invoices present in `target.id` and NOT present in any other `c1_outstanding_staging_rows` (`other_o.document_id <> target.id`):
     - Delete orphaned rows from `public.c1_follow_up_logs`.
     - Delete orphaned rows from `public.c1_mid_escalations`.
   - After deleting staging rows and `c1_document_uploads`, run `perform public.c1_refresh_overdue_alerts(current_date);` (which automatically re-syncs remaining escalations).
5. In `c1_sync_follow_up_log_to_mid_escalation()`:
   - Map `assigned_to` -> `staff_name`, `a1_customer_id` -> `public.a1_customers(id)` (validating existence in `a1_customers`), and omit `pic`, `c1_customer_id`, and `due_date`.

- [ ] **Step 4: Deploy routines to Neon and verify PGlite test passes**

Run: `npm run db:routines`
Run: `node --env-file=.env --test tests/c1-mid-escalations.test.mjs`
Expected: PASS

- [ ] **Step 5: Commit Task 2**

```bash
git add scripts/deploy-neon-c1-routines.mjs supabase/migrations/20261201180000_cleanup_mid_escalations_and_drop_mid_feed.sql tests/c1-mid-escalations.test.mjs
git commit -m "feat(database): update mid escalation routines and sync on document upload and delete"
```

---

### Task 3: Update TypeScript Types, Sync Helper, Query API, and Overdue/Document Hooks

**Files:**
- Modify: `types/overdue.ts:53-74`
- Modify: `lib/midEscalationSync.ts`
- Modify: `lib/supabaseMidApi.ts`
- Modify: `lib/supabaseOverdueApi.ts`
- Modify: `app/api/v1/documents/[id]/route.ts`
- Modify: `tests/api-database.test.mjs`
- Modify: `tests/c1-mid-escalations.test.mjs`

**Interfaces:**
- Consumes: `prisma.c1MidEscalation` (`staffName`, `a1CustomerId`, without `dueDate`/`pic`/`c1CustomerId`).
- Produces: Updated `MidEscalationRecord`, `syncFollowUpToMidEscalation`, `handleFollowUpLogDeletedFromMid`, `syncPendingOverdueToMidEscalations`, `syncDocumentDeletedFromMidEscalations`, and `fetchMidEscalationsFromSupabase`.

- [ ] **Step 1: Add assertions for updated TypeScript contract & API helper in `tests/c1-mid-escalations.test.mjs` (RED)**

Assert that:
- `types/overdue.ts` defines `MidEscalationRecord` with `staff_name: string`, `a1_customer_id?: string | null`, and does NOT have `pic:`, `c1_customer_id`, or `due_date:`.
- `lib/midEscalationSync.ts` writes `staffName` and `a1CustomerId` without `dueDate`, `pic`, or `c1CustomerId` on `prisma.c1MidEscalation`.
- `lib/supabaseMidApi.ts` searches `staffName` / `staff_name` and returns `staff_name`, `a1_customer_id` without `pic`, `due_date`, or `c1_customer_id`.

- [ ] **Step 2: Run test to verify failure before TypeScript changes**

Run: `node --env-file=.env --test tests/c1-mid-escalations.test.mjs`
Expected: FAIL

- [ ] **Step 3: Update `types/overdue.ts`, `lib/midEscalationSync.ts`, `lib/supabaseMidApi.ts`, and `app/api/v1/documents/[id]/route.ts`**

1. `types/overdue.ts`: Replace `pic` with `staff_name`, `c1_customer_id` with `a1_customer_id`, `assignment_id` with `log_id`, and remove `due_date`.
2. `lib/midEscalationSync.ts`:
   - In `syncFollowUpToMidEscalation`: look up `a1Customer` cleanly (`let a1CustomerId = alert?.c1CustomerId || alert?.customerId || staging?.c1CustomerId || staging?.customerId || null`), verify existence in `prisma.a1Customer` to satisfy FK safety, map `assignedTo` -> `staffName`, omit `dueDate`.
   - In `handleFollowUpLogDeletedFromMid`: reset `staffName: "Unassigned"`, `status: "pending"` when no logs remain.
   - In `syncPendingOverdueToMidEscalations`: prune rows whose `invoiceId` is no longer in validated `c1_outstanding_staging_rows`, and upsert overdue invoices using `staffName`, `a1CustomerId` without `dueDate`.
   - Add `pruneOrphanedMidEscalations()` safe helper called after `DELETE /api/v1/documents/[id]` (fail-safe non-blocking fallback complementing the SQL procedure).
3. `lib/supabaseMidApi.ts`:
   - Search `staffName` in Prisma `OR` filter and `staff_name` in fallback filter.
   - Map `staff_name: item.staffName`, `a1_customer_id: item.a1CustomerId`, `log_id: item.logId`, omit `pic`, `due_date`, `c1_customer_id`.
4. `app/api/v1/documents/[id]/route.ts` and `tests/api-database.test.mjs`:
   - Call `void pruneOrphanedMidEscalations()` after successful document deletion (adding a no-op mock in `tests/api-database.test.mjs` if needed).

- [ ] **Step 4: Run tests to verify Task 3 passes**

Run: `node --env-file=.env --test tests/c1-mid-escalations.test.mjs tests/api-database.test.mjs`
Expected: PASS

- [ ] **Step 5: Commit Task 3**

```bash
git add types/overdue.ts lib/midEscalationSync.ts lib/supabaseMidApi.ts app/api/v1/documents/[id]/route.ts tests/c1-mid-escalations.test.mjs tests/api-database.test.mjs
git commit -m "refactor(mid): update escalations API and sync helpers for a1_customer_id, staff_name, and document sync"
```

---

### Task 4: Full Verification (Live DB Inspection, Test Suite, Typecheck, Build)

**Files:**
- Verify only (no code edits expected).

- [ ] **Step 1: Verify live Neon `c1_mid_escalations` columns, constraints, and `c1_mid_feed` removal**

Query `information_schema.columns`, `pg_constraint`, and `information_schema.tables` on Neon to verify:
- `c1_mid_escalations` has `staff_name`, `a1_customer_id` (with FK to `a1_customers(id)`), NO `pic`, NO `c1_customer_id`, NO `due_date`, and NO cascade FK to `c1_overdue_alert`.
- `c1_mid_feed` does not exist.
- Existing records in `c1_mid_escalations` are intact and match `c1_outstanding_staging_rows`.

- [ ] **Step 2: Run full test suite**

Run: `node --env-file=.env --test tests/*.test.mjs`
Expected: All tests PASS (0 failed).

- [ ] **Step 3: Run TypeScript check and Next.js production build**

Run: `npm run typecheck`
Run: `npm run build`
Expected: 0 TypeScript errors and clean build output.
