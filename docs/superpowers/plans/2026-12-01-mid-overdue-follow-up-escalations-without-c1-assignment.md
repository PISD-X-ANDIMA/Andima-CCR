# MID Overdue Follow-up Escalation (Without c1_assignment) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Establish an automated escalation pipeline that sends overdue invoice follow-up logs to `public.c1_mid_escalations` for MID visibility, records every staff create/edit/update action, and operates directly with `c1_follow_up_logs` without using `c1_assignment`.

**Architecture:** 
1. Database Schema: Expand `public.c1_mid_escalations` in PostgreSQL and `prisma/schema.prisma` to include all 7 required MID fields (`pic`, `judul_issue`, `deskripsi_issue`, `date`, `priority`, `status`, `due_date`) and relational metadata (`customer_name`, `c1_customer_id`, `outstanding_amount`, `days_overdue`, `follow_up_action`, `promise_date`, `last_notes`, `log_id`).
2. Follow-Up Ingestion & Synchronization:
   - When a staff submits a new follow-up log via `POST /api/v1/overdue/[invoiceId]/progress`, sync the log directly into `c1_mid_escalations` with `status: 'in_progress'` (or `'done'` if completed, `'in_review'` if under review).
   - When a staff updates or edits a follow-up log via `PATCH /api/v1/overdue/[invoiceId]/progress`, immediately propagate the changes (PIC, notes, promise date, follow-up action, status) to `c1_mid_escalations`.
   - When overdue alerts are refreshed, ensure overdue invoices appear in `c1_mid_escalations` with `status: 'pending'` and `pic: 'Unassigned'`.
   - Remove any trigger or dependency on `c1_assignment`.
3. MID Visibility & Data Access: Provide robust queries in `lib/supabaseMidApi.ts` and `app/api/v1/mid/escalations/route.ts` powered by Prisma and Neon.

**Tech Stack:** Next.js 16 (App Router), Prisma ORM, Neon Serverless Postgres, TypeScript, Node.js `test` runner.

**Spec:** User story and acceptance criteria:
- Eskalasi Log Follow Up per Invoice yang Telat ke MID: Log follow up per invoice yang overdue dieskalasikan ke MID.
- Setiap staf yang melakukan update atau edit log tercatat dan masuk juga di MID.
- Visibilitas Follow Up per Invoice yang Telat di MID: Staf dapat melihat follow up per invoice yang telat di MID (cukup dengan table yang menampung data follow up untuk ditampilkan di MID).
- Constraint: Tidak perlu menggunakan tabel `c1_assignment`.

## Global Constraints
- Do not use `c1_assignment` for follow-up logs; use `c1_follow_up_logs` and `c1_mid_escalations`.
- The 7 required fields for MID must exist on `c1_mid_escalations`:
  1. `pic` (text)
  2. `judul_issue` (text)
  3. `deskripsi_issue` (text, nullable)
  4. `date` (timestamptz)
  5. `priority` (text: 'High' | 'Medium' | 'Low')
  6. `status` (text: 'pending' | 'in_progress' | 'in_review' | 'done')
  7. `due_date` (date, nullable)
- Strictly NO EMOJIS in any code, comments, test assertions, plans, or commit messages.
- TypeScript check (`npm run typecheck`) and automated tests (`node --test tests/*.test.mjs`) must pass with 0 errors.

## Review Focus
1. Field mapping: Ensure `due_date` in `c1_mid_escalations` is populated with `promise_date` if provided by staff, falling back to invoice due date.
2. Status transitions: Mapping from follow-up statuses (`IN_PROGRESS`, `PENDING`, `COMPLETED`, `WAITING_APPROVAL`, etc.) to MID statuses (`pending`, `in_progress`, `in_review`, `done`).
3. Staff audit trail: Every staff edit (`notes`, `followUpAction`, `assignedTo`, `updatedBy`) updates `c1_mid_escalations` immediately.
4. Clean decoupling from `c1_assignment`: Zero queries or dependencies on `c1_assignment` in the MID escalation flow.
5. In-sync Neon schema: Update `prisma/schema.prisma` and execute schema migration on Neon.

---

### Task 1: Update Schema & Migration for `c1_mid_escalations` Without `c1_assignment`

**Files:**
- Modify: `prisma/schema.prisma`
- Create: `supabase/migrations/20261201040000_update_c1_mid_escalations_schema.sql`
- Test: `tests/c1-mid-escalations.test.mjs`

**Interfaces:**
- Consumes: `c1_follow_up_logs`, `c1_overdue_alert`, `c1_outstanding_staging_rows`, `a1_customers`.
- Produces: `c1_mid_escalations` with all 7 MID fields plus metadata and `log_id`.

- [ ] **Step 1: Write the updated test in `tests/c1-mid-escalations.test.mjs`**
  Assert that:
  - `c1_mid_escalations` table contains all 7 MID fields: `pic`, `judul_issue`, `deskripsi_issue`, `date`, `priority`, `status`, `due_date`.
  - Metadata columns exist: `invoice_id`, `customer_name`, `c1_customer_id`, `outstanding_amount`, `days_overdue`, `follow_up_action`, `promise_date`, `last_notes`, `log_id`.
  - Test does NOT create or depend on `c1_assignment`.
  - Inserting a follow-up log in `c1_follow_up_logs` syncs to `c1_mid_escalations`.
  - Updating a follow-up log in `c1_follow_up_logs` updates `c1_mid_escalations`.
  - Completed follow-up sets `status = 'done'`.

- [ ] **Step 2: Run test to verify it fails with the current schema**
  Run: `node --env-file=.env --test tests/c1-mid-escalations.test.mjs`
  Expected: FAIL (due to missing `log_id`, missing `due_date` in existing mock schema or `c1_assignment` dependency).

- [ ] **Step 3: Update `prisma/schema.prisma` and create migration SQL**
  Add missing fields to `model C1MidEscalation` in `prisma/schema.prisma`:
  - `dueDate DateTime? @map("due_date") @db.Date`
  - `customerName String? @map("customer_name")`
  - `c1CustomerId String? @map("c1_customer_id") @db.Uuid`
  - `outstandingAmount Decimal? @default(0) @map("outstanding_amount") @db.Decimal(18, 2)`
  - `daysOverdue Int? @default(0) @map("days_overdue")`
  - `followUpAction String? @map("follow_up_action")`
  - `promiseDate DateTime? @map("promise_date") @db.Date`
  - `lastNotes String? @map("last_notes")`
  - `logId String? @map("log_id") @db.Uuid`

  Create `supabase/migrations/20261201040000_update_c1_mid_escalations_schema.sql` adding these columns and dropping any legacy trigger on `c1_assignment`.

- [ ] **Step 4: Push schema updates to live Neon database**
  Run: `npx prisma db push`
  Verify all columns exist in live Neon DB.

- [ ] **Step 5: Run test to verify Task 1 passes**
  Run: `node --env-file=.env --test tests/c1-mid-escalations.test.mjs`
  Expected: PASS

- [ ] **Step 6: Commit**
  ```bash
  git add prisma/schema.prisma supabase/migrations/20261201040000_update_c1_mid_escalations_schema.sql tests/c1-mid-escalations.test.mjs
  git commit -m "feat: align c1_mid_escalations schema with MID fields and follow-up logs"
  ```

---

### Task 2: Implement Real-time Escalation Sync in Follow-up Progress API & Helper

**Files:**
- Create: `lib/midEscalationSync.ts`
- Modify: `lib/supabaseOverdueApi.ts`
- Modify: `app/api/v1/overdue/[invoiceId]/progress/route.ts`
- Test: `tests/c1-mid-escalations.test.mjs`

**Interfaces:**
- Consumes: Follow-up log data from `recordFollowUpProgressInSupabase`, `updateFollowUpProgressInSupabase`, and `deleteFollowUpProgressInSupabase`.
- Produces: Upsert/update/delete actions on `c1_mid_escalations`.

- [ ] **Step 1: Write helper `syncFollowUpToMidEscalation` in `lib/midEscalationSync.ts`**
  Function signature:
  ```ts
  export async function syncFollowUpToMidEscalation(params: {
    logId: string;
    invoiceId: string;
    followUpStatus: string;
    followUpAction?: string | null;
    promiseDate?: string | null;
    notes?: string | null;
    assignedTo?: string | null;
    updatedBy?: string | null;
    paymentAmount?: number | null;
  }): Promise<void>;
  ```
  - Fetch invoice context from `c1_overdue_alert` or `c1_outstanding_staging_rows` (days overdue, customer name, outstanding amount, due date).
  - Determine `priority`: >60 days: `'High'`, >30 days: `'Medium'`, <=30 days: `'Low'`.
  - Determine `status`:
    - `'COMPLETED'` -> `'done'`
    - `'IN_REVIEW'`, `'REVIEW'`, `'WAITING_APPROVAL'` -> `'in_review'`
    - `'PENDING'` -> `'pending'`
    - Default -> `'in_progress'`
  - Determine `due_date`: `params.promiseDate` or invoice `due_date`.
  - Upsert into `c1_mid_escalations` using Prisma (`prisma.c1MidEscalation.upsert`).

- [ ] **Step 2: Connect `syncFollowUpToMidEscalation` in `lib/supabaseOverdueApi.ts`**
  - In `recordFollowUpProgressInSupabase`: call `syncFollowUpToMidEscalation` after follow-up log insertion.
  - In `updateFollowUpProgressInSupabase`: call `syncFollowUpToMidEscalation` after follow-up log update.
  - In `deleteFollowUpProgressInSupabase`: recalculate or reset `c1_mid_escalations` for the invoice.

- [ ] **Step 3: Connect initial overdue synchronization**
  - Add helper `syncOverdueAlertsToMidEscalations()` to ensure overdue invoices with no follow-up logs yet are recorded in `c1_mid_escalations` with `status: 'pending'`, `pic: 'Unassigned'`.

- [ ] **Step 4: Run integration test to verify sync**
  Run: `node --env-file=.env --test tests/c1-mid-escalations.test.mjs`
  Expected: PASS

- [ ] **Step 5: Commit**
  ```bash
  git add lib/midEscalationSync.ts lib/supabaseOverdueApi.ts tests/c1-mid-escalations.test.mjs
  git commit -m "feat: synchronize follow-up logs directly to c1_mid_escalations"
  ```

---

### Task 3: Enhance MID Escalations API Query with Prisma and Neon

**Files:**
- Modify: `lib/supabaseMidApi.ts`
- Modify: `app/api/v1/mid/escalations/route.ts`
- Test: `tests/c1-mid-escalations.test.mjs`

**Interfaces:**
- Consumes: Query params (`status`, `priority`, `search`, `page`, `limit`).
- Produces: `{ data: MidEscalationRecord[], total: number, page: number, limit: number, totalPages: number }`.

- [ ] **Step 1: Update `fetchMidEscalationsFromSupabase` in `lib/supabaseMidApi.ts`**
  Use `prisma.c1MidEscalation.findMany` with where filters for `status`, `priority`, and `search` (matching `invoiceId`, `judulIssue`, `customerName`, `pic`), returning exact fields required by MID.

- [ ] **Step 2: Run test suite**
  Run: `node --env-file=.env --test tests/c1-mid-escalations.test.mjs`
  Expected: PASS

- [ ] **Step 3: Commit**
  ```bash
  git add lib/supabaseMidApi.ts app/api/v1/mid/escalations/route.ts tests/c1-mid-escalations.test.mjs
  git commit -m "feat: query mid escalations using prisma and neon serverless"
  ```

---

### Task 4: Verification and System Sanity

- [ ] **Step 1: Run full test suite**
  Run: `node --env-file=.env --test tests/*.test.mjs`
  Expected: All 138+ tests PASS.

- [ ] **Step 2: Run TypeScript check**
  Run: `npm run typecheck`
  Expected: 0 errors.

- [ ] **Step 3: Run production build**
  Run: `npm run build`
  Expected: Build succeeds.
