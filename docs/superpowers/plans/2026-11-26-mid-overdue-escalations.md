# MID Overdue Follow-up Escalation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Create a dedicated escalation table `public.c1_mid_escalations` and automated synchronization triggers in Supabase C1 for overdue invoice follow-up tracking by MID, with zero modifications to existing table structures.

**Architecture:** 
- Create a new table `public.c1_mid_escalations` containing the exact 7 fields required by MID (`pic`, `judul_issue`, `deskripsi_issue`, `date`, `priority`, `status`, `due_date`) plus relational metadata (`id`, `invoice_id`, `customer_name`, `c1_customer_id`, `outstanding_amount`, `days_overdue`, `created_at`, `updated_at`).
- Build an automated database synchronization mechanism:
  1. Overdue Invoice Sync: During overdue evaluation (`c1_refresh_overdue_alerts`), overdue invoices are automatically upserted into `c1_mid_escalations` with initial status `'pending'`, priority based on aging (>60d High, >30d Medium, <=30d Low), and default invoice due date.
  2. Follow-up Progress Sync Trigger: A database trigger on `c1_assignment` (`trg_c1_assignment_sync_mid_escalation`) executes on `AFTER INSERT OR UPDATE OR DELETE` to immediately propagate staff follow-up creation, edits, or settlement updates into `c1_mid_escalations`, updating `pic`, `deskripsi_issue`, `status` (`in_progress`, `in_review`, `done`), `due_date` (`promise_date`), and `date` (`assigned_at`).
- Expose TypeScript types (`MidEscalationRecord`) and a read-only endpoint `app/api/v1/mid/escalations/route.ts` within C1 for staff and MID data visibility.

**Tech Stack:** PostgreSQL / Supabase PL/pgSQL, Next.js 16 (App Router), TypeScript, PGlite / Node.js test runner.

**Spec:** User request:
- Eskalasi Log Follow Up per Invoice yang Telat ke MID.
- Pencatatan Update/Edit Log oleh Staf di MID.
- Visibilitas Follow Up per Invoice yang Telat di MID.
- 7 fields required by MID:
  1. `pic`
  2. `judul_issue`
  3. `deskripsi_issue`
  4. `date`
  5. `priority`
  6. `status` (`pending`, `in_progress`, `in_review`, `done`)
  7. `due_date`
- Constraint: No changes to existing tables; data preparation within C1 domain only.

---

## Global Constraints

- **Zero Alterations to Existing Tables:** Existing tables (`a1_customers`, `c1_document_uploads`, `c1_outstanding_staging_rows`, `c1_assignment`, `c1_overdue_alert`, etc.) must not have their schema altered.
- **Dedicated MID Table:** All escalation data for MID is maintained in `public.c1_mid_escalations`.
- **Status Compatibility:** `status` must support at minimum: `'pending'`, `'in_progress'`, `'in_review'`, `'done'`.
- **Automatic Data Flow:** No manual intervention required:
  - Validated uploads with overdue invoices automatically populate the table.
  - Creating, updating, or editing follow-up logs automatically updates the table.
- **Test Integrity:** All 97 existing tests must continue to pass with 0 failures.

---

## Review Focus

1. **Exact 7 Columns for MID:** `pic`, `judul_issue`, `deskripsi_issue`, `date`, `priority`, `status`, `due_date` exist with correct data types and nullability defaults.
2. **Staff Update & Edit Propagation:** When a staff member updates or edits an existing follow-up log in `c1_assignment` (via PATCH or direct update), `c1_mid_escalations` immediately reflects the updated `pic`, `notes`, `promise_date`, and `status`.
3. **Settled Invoices (`COMPLETED`):** Invoices settled or completed transition to status `'done'`.
4. **New Upload Ingestion:** When a document with overdue invoices is uploaded and processed, new overdue items enter `c1_mid_escalations` with status `'pending'`.
5. **RLS & Security:** RLS policies allow authenticated staff and service role to read and manage escalation records.

---

## Task Structure

### Task 1: Write Automated Integration Tests for MID Escalations

**Files:**
- Create: `tests/c1-mid-escalations.test.mjs`

- [ ] **Step 1: Write test exercising table creation and automatic sync**
Write `tests/c1-mid-escalations.test.mjs` using `PGlite` to test:
  - Creation of `c1_mid_escalations` table with all 7 MID columns and metadata columns.
  - Automated sync when overdue invoices are refreshed (inserts record with `status = 'pending'`, calculated `priority`, invoice `due_date`).
  - Automated trigger sync on `c1_assignment` INSERT (updates to `status = 'in_progress'`, assigns `pic`, updates `deskripsi_issue`, sets `due_date = promise_date`).
  - Automated trigger sync on `c1_assignment` UPDATE/EDIT (staff modifications to notes, promise date, or PIC are immediately reflected in `c1_mid_escalations`).
  - Automated trigger sync on `c1_assignment` status `'COMPLETED'` (sets `status = 'done'`).
  - TypeScript types and API endpoint structure assertions.

- [ ] **Step 2: Run test to confirm failure**
Run `node --test tests/c1-mid-escalations.test.mjs` to ensure it fails prior to migration and API implementation.

---

### Task 2: Create Supabase Migration for `c1_mid_escalations` & Triggers

**Files:**
- Create: `supabase/migrations/20261126210000_create_c1_mid_escalations.sql`

- [ ] **Step 1: Create `public.c1_mid_escalations` table**
Define the table with:
  - `id uuid primary key default gen_random_uuid()`
  - `invoice_id text not null unique`
  - `pic text not null default 'Unassigned'`
  - `judul_issue text not null`
  - `deskripsi_issue text`
  - `date timestamptz not null default now()`
  - `priority text not null default 'Medium'`
  - `status text not null default 'pending'` (check constraint: `pending`, `in_progress`, `in_review`, `done`)
  - `due_date date`
  - Additional metadata: `customer_name text`, `c1_customer_id uuid`, `outstanding_amount numeric(18,2) default 0`, `days_overdue integer default 0`, `follow_up_action text`, `promise_date date`, `created_at timestamptz default now()`, `updated_at timestamptz default now()`.

- [ ] **Step 2: Create synchronization trigger on `c1_assignment`**
Create function `public.c1_sync_assignment_to_mid_escalation()`:
  - Resolves invoice metadata (customer name, outstanding amount, days overdue, due date).
  - Determines status:
    - If `follow_up_status = 'COMPLETED'` -> `'done'`
    - If `follow_up_status in ('IN_REVIEW', 'REVIEW', 'WAITING_APPROVAL')` -> `'in_review'`
    - Else -> `'in_progress'`
  - Sets `due_date = coalesce(new.promise_date::date, invoice.due_date)`.
  - Sets `pic = coalesce(new.assigned_to, 'Unassigned')`.
  - Formats `deskripsi_issue = coalesce('[' || new.follow_up_action || '] ', '') || coalesce(new.notes, 'Follow up recorded.')`.
  - Upserts into `public.c1_mid_escalations`.
Create trigger `trg_c1_assignment_sync_mid_escalation` on `public.c1_assignment` `after insert or update or delete for each row execute function public.c1_sync_assignment_to_mid_escalation()`.

- [ ] **Step 3: Update `c1_refresh_overdue_alerts` to sync overdue alerts into `c1_mid_escalations`**
At the conclusion of `c1_refresh_overdue_alerts()`:
  - Upsert all overdue records (`days_overdue > 30` or active alerts) into `public.c1_mid_escalations`.
  - If no assignment exists yet, insert with `status = 'pending'`, `pic = 'Unassigned'`, `due_date = alert.due_date`, `priority = case when days_overdue > 60 then 'High' when days_overdue > 30 then 'Medium' else 'Low' end`.
  - If assignment exists, preserve staff assignment progress.

- [ ] **Step 4: Add RLS policies and grants**
  - Enable RLS on `public.c1_mid_escalations`.
  - Grant select/all to authenticated and service_role.

---

### Task 3: Expose TypeScript Types and Read Endpoint in C1

**Files:**
- Create/Modify: `types/overdue.ts` (or `types/mid.ts`)
- Create: `app/api/v1/mid/escalations/route.ts`
- Create/Modify: `lib/supabaseMidApi.ts`

- [ ] **Step 1: Define `MidEscalationRecord` type**
In `types/overdue.ts`:
```typescript
export interface MidEscalationRecord {
  id: string;
  invoice_id: string;
  pic: string;
  judul_issue: string;
  deskripsi_issue: string | null;
  date: string;
  priority: 'High' | 'Medium' | 'Low' | string;
  status: 'pending' | 'in_progress' | 'in_review' | 'done' | string;
  due_date: string | null;
  customer_name?: string | null;
  c1_customer_id?: string | null;
  outstanding_amount?: number;
  days_overdue?: number;
  created_at?: string;
  updated_at?: string;
}
```

- [ ] **Step 2: Add query helper `fetchMidEscalationsFromSupabase`**
In `lib/supabaseMidApi.ts`:
  - Query `c1_mid_escalations` with optional filters (status, priority, search, limit, offset).

- [ ] **Step 3: Add read route `app/api/v1/mid/escalations/route.ts`**
  - Enforce session and CCR access.
  - Support query parameters: `status`, `priority`, `search`, `page`, `limit`.
  - Return JSON `{ data: MidEscalationRecord[], total: number }`.

---

### Task 4: Verify Tests and Production Build

**Files:**
- All created and modified files.

- [ ] **Step 1: Run integration test**
Run `node --test tests/c1-mid-escalations.test.mjs` and confirm all assertions pass.

- [ ] **Step 2: Run full regression test suite**
Run `npm test` to ensure all 98+ tests pass with zero regressions.

- [ ] **Step 3: Run Next.js production build**
Run `npm run build` to ensure type-checking and page generation complete cleanly.

- [ ] **Step 4: Commit changes**
Commit changes with message: `feat: add c1_mid_escalations table with automated follow-up sync for MID`.
