# Unified Lowercase Status Template, Open Read-Only MID API, and API Documentation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Unify Overdue Follow-Up and MID Escalation onto one lowercase 4-status template (`pending`, `in_progress`, `promise_to_pay`, `completed`), remove `DISPUTE` and `in_review`, make `GET /api/v1/mid/escalations` (with `/api/v1/integrations/mid/escalations` alias) an open read-only GET API without tokens, and write MID API usage documentation.

**Architecture:**
1. Database & Routines: Normalize existing rows in `c1_follow_up_logs` and `c1_mid_escalations` to lowercase (`pending`, `in_progress`, `promise_to_pay`, `completed`), replace `c1_mid_escalations_status_check` with those exact 4 values, update Prisma defaults, and update SQL triggers/routines (`c1_refresh_overdue_alerts`, `c1_sync_follow_up_log_to_mid_escalation`) to use lowercase 1:1 status mapping.
2. Application & UI Refactor: Remove `DISPUTE` options/branches and `in_review`/`done` mappings across UI views, label helpers, and API sync layers, defaulting follow-up status to `'in_progress'` and normalizing inputs defensively to lowercase.
3. Open MID Endpoint & Docs: Remove session/token gating on `GET /api/v1/mid/escalations`, add `/api/v1/integrations/mid/escalations` re-exporting `GET`, and create `docs/MID_ESCALATIONS_API.md` detailing query params, response payload, status meanings, and integration examples.

**Tech Stack:** Next.js 16 (App Router), React 19, Prisma v6, Neon Serverless Postgres, TypeScript, PGlite, Node.js `test` runner.

**Spec:** [2026-12-01-unified-lowercase-status-and-mid-api-auth-design.md](file:///d:/Stev/Kuliah/Sem%205/PISD/Andima-POS/docs/superpowers/specs/2026-12-01-unified-lowercase-status-and-mid-api-auth-design.md)

## Global Constraints
- Strictly NO emojis in code, SQL, docs, tests, or commits.
- Unified status values across `c1_follow_up_logs` and `c1_mid_escalations`: `'pending'`, `'in_progress'`, `'promise_to_pay'`, `'completed'`.
- `DISPUTE` is removed from follow-up dropdown options (`in_progress`, `promise_to_pay`, `completed` only); `in_review` and `done` are removed from `c1_mid_escalations`.
- `GET /api/v1/mid/escalations` and `GET /api/v1/integrations/mid/escalations` require no auth cookie or token (read-only).
- `docs/` remains git-ignored per repository `.gitignore`; do not stage `docs/` files in git commits.

## Review Focus
1. Settlement & reversal behavior: `follow_up_status = 'completed'` must continue triggering `recordSettlementPaymentInSupabase` and removing the invoice from `c1_overdue_alert` via `c1_refresh_overdue_alerts` (`lower(trim(log.follow_up_status)) = 'completed'`), while keeping `status = 'completed'` in `c1_mid_escalations`.
2. Legacy uppercase/old-status tolerance: Any historical uppercase rows (`IN_PROGRESS`, `PROMISE_TO_PAY`, `COMPLETED`) or `done` / `in_review` / `dispute` in DB are cleanly migrated in-place without breaking constraint creation.
3. UI editability of existing logs: Opening the edit modal on a follow-up log selects the matching lowercase option (`in_progress`, `promise_to_pay`, `completed`).
4. Open MID GET endpoint safety: `GET /api/v1/mid/escalations` exposes only read-only data from `c1_mid_escalations` with `Cache-Control: no-store, max-age=0` and bounded pagination (`limit <= 100`).
5. Existing follow-up tests (`tests/overdue-polish.test.mjs`) updated to reflect lowercase status options and `DISPUTE` removal without relaxing unrelated assertions.

---

### Task 1: Unify Database Statuses (`lowercase`) & SQL Routines

**Files:**
- Create: `supabase/migrations/20261201190000_unify_lowercase_statuses.sql`
- Modify: `prisma/schema.prisma:1370-1415`
- Modify: `scripts/deploy-neon-c1-routines.mjs:174-206,960-1000`
- Modify: `scripts/seed-c1-data.mjs:260-266`
- Modify: `tests/c1-mid-escalations.test.mjs`

**Interfaces:**
- Consumes: `c1_follow_up_logs`, `c1_mid_escalations`.
- Produces: Normalized lowercase rows, `c1_mid_escalations_status_check` enforcing `('pending', 'in_progress', 'promise_to_pay', 'completed')`, and updated routines on Neon.

- [ ] **Step 1: Update PGlite tests in `tests/c1-mid-escalations.test.mjs` for lowercase 4-status template (RED)**

Update `tests/c1-mid-escalations.test.mjs`:
- Apply `20261201190000_unify_lowercase_statuses.sql` in PGlite after prior migrations.
- Assert `c1_follow_up_logs` status transitions: `'in_progress'` -> `c1_mid_escalations.status === 'in_progress'`, `'promise_to_pay'` -> `'promise_to_pay'`, `'completed'` -> `'completed'`.
- Assert `c1_refresh_overdue_alerts` respects lowercase `'completed'` settlement while keeping `'completed'` in `c1_mid_escalations`.
- Assert `in_review` and `done` are rejected by `c1_mid_escalations_status_check`.

- [ ] **Step 2: Run test to verify it fails before migration/routine changes**

Run: `node --env-file=.env --test tests/c1-mid-escalations.test.mjs`
Expected: FAIL (migration file missing and triggers still map `'COMPLETED'` -> `'done'`).

- [ ] **Step 3: Create `20261201190000_unify_lowercase_statuses.sql`, update `prisma/schema.prisma`, `scripts/deploy-neon-c1-routines.mjs`, and `scripts/seed-c1-data.mjs`**

1. Migration SQL:
   - Normalize `c1_follow_up_logs`: `'done'`/`'settled'`/`'COMPLETED'` -> `'completed'`, `'promise_to_pay'`/`'PROMISE_TO_PAY'` -> `'promise_to_pay'`, `'pending'` -> `'pending'`, others (`'dispute'`, `'in_review'`, `'IN_PROGRESS'`) -> `'in_progress'` (except `'ASSIGNED'` if any).
   - Set default on `c1_follow_up_logs.follow_up_status` to `'in_progress'`.
   - Normalize `c1_mid_escalations`: `'done'`/`'completed'`/`'settled'` -> `'completed'`, `'promise_to_pay'` -> `'promise_to_pay'`, `'in_review'`/`'dispute'`/`'in_progress'` -> `'in_progress'`, else `'pending'`.
   - Drop old `c1_mid_escalations_status_check` and add `constraint c1_mid_escalations_status_check check (status in ('pending', 'in_progress', 'promise_to_pay', 'completed'))`.
   - Update `c1_sync_follow_up_log_to_mid_escalation()` to map 1:1 into `('pending', 'in_progress', 'promise_to_pay', 'completed')`.
   - Update `c1_refresh_overdue_alerts()` to compare `lower(trim(log.follow_up_status)) = 'completed'`.
2. Update `prisma/schema.prisma` (`C1FollowUpLog.followUpStatus @default("in_progress")`, `C1MidEscalation.status @default("pending")`).
3. Update `scripts/deploy-neon-c1-routines.mjs` (`c1_refresh_overdue_alerts`, `c1_sync_follow_up_log_to_mid_escalation`) and `scripts/seed-c1-data.mjs` (`followUpStatus: "in_progress"`).

- [ ] **Step 4: Apply migration to live Neon, regenerate Prisma Client, deploy routines, and verify `tests/c1-mid-escalations.test.mjs` passes**

Run: SQL migration on Neon, `npx prisma validate`, `npx prisma generate`, `npm run db:routines`, `node --env-file=.env --test tests/c1-mid-escalations.test.mjs`
Expected: PASS

- [ ] **Step 5: Commit Task 1**

```bash
git add supabase/migrations/20261201190000_unify_lowercase_statuses.sql prisma/schema.prisma scripts/deploy-neon-c1-routines.mjs scripts/seed-c1-data.mjs tests/c1-mid-escalations.test.mjs
git commit -m "feat(database): unify overdue follow-up and mid escalation statuses to lowercase template"
```

---

### Task 2: Refactor Backend Sync, Progress API, Labels, and Overdue UI Components

**Files:**
- Modify: `types/overdue.ts:43-62`
- Modify: `lib/midEscalationSync.ts:15-26`
- Modify: `lib/followUpLabels.ts:3-37`
- Modify: `lib/supabaseOverdueApi.ts:339-345,600-805`
- Modify: `app/api/v1/overdue/[invoiceId]/progress/route.ts:30-100,160-225`
- Modify: `components/OverdueInvoiceCreateView.tsx:79-112,224-305,575-755`
- Modify: `components/OverdueInvoiceEditView.tsx:69-105,218-275,650-715`
- Modify: `components/OverdueInvoicePreviewModal.tsx:64-72`
- Modify: `tests/overdue-polish.test.mjs`

**Interfaces:**
- Consumes: Lowercase status template `('pending' | 'in_progress' | 'promise_to_pay' | 'completed')`.
- Produces: Consistent UI options (`in_progress`, `promise_to_pay`, `completed` without `DISPUTE`), normalized backend storage & sync without `in_review`/`done`.

- [ ] **Step 1: Update assertions in `tests/overdue-polish.test.mjs` and `tests/c1-mid-escalations.test.mjs` (RED)**

In `tests/overdue-polish.test.mjs`:
- Assert `followUpLabels` contains lowercase keys `pending`, `in_progress`, `promise_to_pay`, `completed` and does not contain `dispute` or `DISPUTE`.
- Assert `OverdueInvoiceCreateView` uses `<option value="in_progress">`, `<option value="promise_to_pay">`, `<option value="completed">` and has NO `DISPUTE` option.
In `tests/c1-mid-escalations.test.mjs`:
- Assert `types/overdue.ts` defines `status: 'pending' | 'in_progress' | 'promise_to_pay' | 'completed' | string` (and does NOT match `in_review`).

- [ ] **Step 2: Run tests to verify failure before refactoring app code**

Run: `node --env-file=.env --test tests/overdue-polish.test.mjs tests/c1-mid-escalations.test.mjs`
Expected: FAIL

- [ ] **Step 3: Apply refactors across `types/overdue.ts`, `lib/`, `app/api/`, and `components/`**

1. `types/overdue.ts`: `status: 'pending' | 'in_progress' | 'promise_to_pay' | 'completed' | string`.
2. `lib/midEscalationSync.ts`: update `mapStatusToMid` to return `'pending' | 'in_progress' | 'promise_to_pay' | 'completed'` (remove `'in_review'` and `'done'`).
3. `lib/followUpLabels.ts`: key `STATUS_TRANSLATIONS` with `'pending'`, `'in_progress'`, `'promise_to_pay'`, `'completed'` (remove `DISPUTE`); normalize `status.trim().toLowerCase()`.
4. `lib/supabaseOverdueApi.ts` & `app/api/v1/overdue/[invoiceId]/progress/route.ts`:
   - Add `normalizeFollowUpStatus(status?: string | null)` returning `'in_progress' | 'promise_to_pay' | 'completed' | 'pending'`.
   - Default `followUpStatus` to `'in_progress'`.
   - Check settlement via `normalizeFollowUpStatus(...) === 'completed'` and `.in("follow_up_status", ["completed", "COMPLETED"])` for queries.
5. `components/OverdueInvoiceCreateView.tsx`, `OverdueInvoiceEditView.tsx`, `OverdueInvoicePreviewModal.tsx`:
   - Dropdown values: `'in_progress'`, `'promise_to_pay'`, `'completed'` (English/Indonesian labels; remove `DISPUTE` option and all `DISPUTE` conditional text/placeholders).
   - Badge color helper normalizes with `.toLowerCase()`.
   - When loading an existing record into edit modal (`setEditStatus`), normalize via `.trim().toLowerCase()` (mapping `'dispute'`/`'in_review'` -> `'in_progress'`, `'done'` -> `'completed'`).

- [ ] **Step 4: Run tests to verify Task 2 passes**

Run: `node --env-file=.env --test tests/overdue-polish.test.mjs tests/c1-mid-escalations.test.mjs`
Expected: PASS

- [ ] **Step 5: Commit Task 2**

```bash
git add types/overdue.ts lib/midEscalationSync.ts lib/followUpLabels.ts lib/supabaseOverdueApi.ts app/api/v1/overdue/[invoiceId]/progress/route.ts components/OverdueInvoiceCreateView.tsx components/OverdueInvoiceEditView.tsx components/OverdueInvoicePreviewModal.tsx tests/overdue-polish.test.mjs tests/c1-mid-escalations.test.mjs
git commit -m "refactor(overdue): adopt unified lowercase status template across UI, API, and MID sync"
```

---

### Task 3: Open Read-Only MID API (`GET`) & Create MID API Usage Documentation

**Files:**
- Modify: `app/api/v1/mid/escalations/route.ts`
- Create: `app/api/v1/integrations/mid/escalations/route.ts`
- Modify: `tests/c1-mid-escalations.test.mjs`
- Create: `docs/MID_ESCALATIONS_API.md` (git-ignored documentation directory)

**Interfaces:**
- Consumes: `fetchMidEscalationsFromSupabase` from `lib/supabaseMidApi.ts`.
- Produces: Open read-only `GET /api/v1/mid/escalations` (and alias `GET /api/v1/integrations/mid/escalations`) requiring no tokens/sessions, plus `docs/MID_ESCALATIONS_API.md`.

- [ ] **Step 1: Add test assertions for open read-only MID endpoint behavior & docs in `tests/c1-mid-escalations.test.mjs` (RED)**

Assert that:
- `app/api/v1/mid/escalations/route.ts` exports `GET`, calls `fetchMidEscalationsFromSupabase`, and does NOT require `requireSession` or `getCcrProfile`.
- Executing `GET` returns HTTP 200 without auth cookies/headers when `fetchMidEscalationsFromSupabase` returns records.
- `app/api/v1/integrations/mid/escalations/route.ts` exists and re-exports `GET`.
- `docs/MID_ESCALATIONS_API.md` exists and documents `/api/v1/mid/escalations`, `/api/v1/integrations/mid/escalations`, all 4 statuses (`pending`, `in_progress`, `promise_to_pay`, `completed`), query parameters, and response format without emojis.

- [ ] **Step 2: Run test to verify failure before route & docs changes**

Run: `node --env-file=.env --test tests/c1-mid-escalations.test.mjs`
Expected: FAIL

- [ ] **Step 3: Update `app/api/v1/mid/escalations/route.ts`, create `app/api/v1/integrations/mid/escalations/route.ts`, and write `docs/MID_ESCALATIONS_API.md`**

1. In `app/api/v1/mid/escalations/route.ts`: remove `requireSession` and `getCcrProfile` checks so any caller (e.g., MID service) can run `GET /api/v1/mid/escalations` directly. Parse `status`, `priority`, `search`, `page` (`>= 1`), and `limit` (`1..100`), return JSON with `Cache-Control: no-store, max-age=0`.
2. In `app/api/v1/integrations/mid/escalations/route.ts`: re-export `{ GET }` and `export const dynamic = "force-dynamic"` from `@/app/api/v1/mid/escalations/route`.
3. Write `docs/MID_ESCALATIONS_API.md` covering endpoint URLs, query parameters, status definitions (`pending`, `in_progress`, `promise_to_pay`, `completed`), priority rules, JSON schema, curl + TypeScript `fetch()` examples, and sync rules.

- [ ] **Step 4: Run tests to verify Task 3 passes**

Run: `node --env-file=.env --test tests/c1-mid-escalations.test.mjs`
Expected: PASS

- [ ] **Step 5: Commit tracked files for Task 3**

```bash
git add app/api/v1/mid/escalations/route.ts app/api/v1/integrations/mid/escalations/route.ts tests/c1-mid-escalations.test.mjs
git commit -m "feat(mid): open read-only GET escalations API without token and add integrations alias"
```

---

### Task 4: Full Verification (Live Neon Inspection, Full Test Suite, Typecheck, Production Build)

- [ ] **Step 1: Verify live Neon database row statuses and constraint**

Query `SELECT status, count(*)::int FROM public.c1_mid_escalations GROUP BY status` and `SELECT follow_up_status, count(*)::int FROM public.c1_follow_up_logs GROUP BY follow_up_status` on Neon to verify 100% lowercase compliance.

- [ ] **Step 2: Run full test suite, TypeScript check, and Next.js build**

Run: `node --env-file=.env --test tests/*.test.mjs`
Run: `npm run typecheck`
Run: `npm run build`
Expected: All active tests PASS (0 failures), 0 typecheck errors, clean production build.
