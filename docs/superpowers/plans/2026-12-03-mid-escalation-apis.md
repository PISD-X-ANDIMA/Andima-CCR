# MID Escalation APIs Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Provide 3 read-only MID integration REST APIs (with `/api/v1/integrations/mid/*` aliases): (1) Sales Overview Macro Cards (`revenue`, `cost`, `profit`, `outstanding`), (2) Sales & Cost Performance Trend chart series, and (3) Overdue Invoices with their full follow-up logs for MID & manager visibility.

**Architecture:** Extract shared Sales Overview period parsing and `c1_get_sales_overview_analytics` RPC/Prisma fallback into `lib/server/midSalesOverviewApi.ts`, extend `lib/supabaseMidApi.ts` with a batch-loaded `fetchMidOverdueInvoicesWithLogs` helper (avoiding N+1 queries on `c1_follow_up_logs`, `c1_assignment`, and `b2_register`), and expose open read-only GET handlers under `app/api/v1/mid/*` with re-export aliases under `app/api/v1/integrations/mid/*` matching `app/api/v1/mid/escalations/route.ts`.

**Tech Stack:** Next.js App Router Route Handlers, TypeScript, Supabase Admin Client, Prisma (`$queryRawUnsafe`), Node built-in test runner (`node --test`).

**Spec:** User To-Do request `<MID Escalation>` (2 Sales Overview APIs: macro cards + trend chart; 1 Overdue Invoices + follow-up logs API for MID/manager access).

## Global Constraints

- Follow existing MID GET route convention: open read-only GET endpoints without `requireSession`/`getCcrProfile`/`canUseCcr` gates, with `Cache-Control: no-store, max-age=0` and `export const dynamic = "force-dynamic"`.
- Every `/api/v1/mid/*` route MUST have a matching `/api/v1/integrations/mid/*` alias route re-exporting `GET`.
- Strictly NO emojis anywhere in code, tests, docs, or commit messages.
- Keep `docs/` ignored by Git (update `docs/MID_ESCALATIONS_API.md` without force-adding).
- Run `npm run typecheck`, `npx next build`, and `node --env-file=.env --test --test-concurrency=4 tests/*.test.mjs` after final edits.

## Review Focus

- Invalid `start_period` / `end_period` formats or `start_period > end_period`: must return HTTP `400` (`INVALID_PERIOD`) instead of passing malformed dates to Postgres `c1_get_sales_overview_analytics`.
- Empty macro/trend periods (`summary === null` or `series === []`): must return `summary: { revenue: 0, cost: 0, profit: 0, outstanding: 0 }` (or `null` when empty) and `series: []` cleanly without throwing.
- Overdue invoices without follow-up logs: `logs` must be `[]` and `latest_log: null`, never `undefined` or throwing on missing `b2_register` profiles.
- Pagination & `limit` bounds on `/api/v1/mid/overdue-invoices`: `page >= 1`, `limit` clamped to `1..100` (default `20`), avoiding N+1 queries by batching `c1_follow_up_logs` and `c1_assignment` for the paginated slice only.
- Database unavailability: must return HTTP `503` (`DATABASE_ERROR`) or `500` (`INTERNAL_SERVER_ERROR`) via `apiError` without leaking raw stack traces.

---

### Task 1: Shared Sales Overview Analytics Helper for MID

**Files:**
- Create: `lib/server/midSalesOverviewApi.ts`
- Test: `tests/c1-mid-escalations.test.mjs`

**Interfaces:**
- Consumes: `createAdminClient` (`@/lib/server/admin`), `prisma` (`@/lib/prisma`).
- Produces:
  - `parseMidPeriodRange(startParam: string | null, endParam: string | null): { ok: true; startPeriod: string; endPeriod: string; startDate: string; endDateExclusive: string } | { ok: false; code: "INVALID_PERIOD"; message: string }`
  - `fetchMidSalesOverviewAnalytics(startPeriod: string | null, endPeriod: string | null): Promise<{ period: { start_period: string; end_period: string }; summary: { revenue: number; cost: number; profit: number; outstanding: number }; series: Array<{ period_month: string; revenue: number; cost: number; profit: number; outstanding: number }> }>`

- [ ] **Step 1: Write the failing test**

In `tests/c1-mid-escalations.test.mjs`, add a test verifying `lib/server/midSalesOverviewApi.ts` exists, exports `parseMidPeriodRange` and `fetchMidSalesOverviewAnalytics`, validates `YYYY-MM` period bounds, and maps `sales_profit -> profit` and `total_outstanding -> outstanding`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/c1-mid-escalations.test.mjs`
Expected: FAIL because `lib/server/midSalesOverviewApi.ts` does not exist yet.

- [ ] **Step 3: Implement `lib/server/midSalesOverviewApi.ts`**

Implement `parseMidPeriodRange` (defaulting `endPeriod` to current UTC `YYYY-MM` and `startPeriod` to 2 months prior, validating `/^\d{4}-(0[1-9]|1[0-2])$/` and `startDate <= endDate`) and `fetchMidSalesOverviewAnalytics` (calling `c1_get_sales_overview_analytics` via `adminClient.rpc` with `prisma.$queryRawUnsafe` fallback, mapping `summary` and `series` fields to `{ revenue, cost, profit, outstanding }`).

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/c1-mid-escalations.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/server/midSalesOverviewApi.ts tests/c1-mid-escalations.test.mjs
git commit -m "feat(mid): add shared Sales Overview analytics helper for MID APIs"
```

---

### Task 2: Sales Overview Macro & Trend MID API Routes (+ Integration Aliases)

**Files:**
- Create: `app/api/v1/mid/sales-overview/macro/route.ts`
- Create: `app/api/v1/integrations/mid/sales-overview/macro/route.ts`
- Create: `app/api/v1/mid/sales-overview/trend/route.ts`
- Create: `app/api/v1/integrations/mid/sales-overview/trend/route.ts`
- Test: `tests/c1-mid-escalations.test.mjs`

**Interfaces:**
- Consumes: `fetchMidSalesOverviewAnalytics`, `parseMidPeriodRange` (`@/lib/server/midSalesOverviewApi`), `apiError` (`@/lib/server/http`).
- Produces:
  - `GET /api/v1/mid/sales-overview/macro` & `/api/v1/integrations/mid/sales-overview/macro` -> `{ data: { period, summary: { revenue, cost, profit, outstanding }, meta: { source: "c1_staging", validation_status: "validated" } } }`
  - `GET /api/v1/mid/sales-overview/trend` & `/api/v1/integrations/mid/sales-overview/trend` -> `{ data: { period, series: [{ period_month, revenue, cost, profit, outstanding }], meta: { source: "c1_staging", validation_status: "validated" } } }`

- [ ] **Step 1: Write the failing test**

In `tests/c1-mid-escalations.test.mjs`, add VM-executed tests for both `macro/route.ts` and `trend/route.ts` (and verify both `/integrations/mid/*` alias files exist and re-export `GET`), asserting:
- No `requireSession`, `getCcrProfile`, or `canUseCcr` in either route.
- Invalid `start_period`/`end_period` returns HTTP `400` (`INVALID_PERIOD`).
- Valid request returns HTTP `200` with `Cache-Control: no-store, max-age=0`, `summary` fields (`revenue`, `cost`, `profit`, `outstanding`) on `/macro`, and `series` array on `/trend`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/c1-mid-escalations.test.mjs`
Expected: FAIL because the 4 route files do not exist yet.

- [ ] **Step 3: Create the 4 route files**

Create `app/api/v1/mid/sales-overview/macro/route.ts`, `app/api/v1/mid/sales-overview/trend/route.ts`, and their `app/api/v1/integrations/mid/sales-overview/*/route.ts` aliases with `export const dynamic = "force-dynamic"`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/c1-mid-escalations.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/api/v1/mid/sales-overview/ app/api/v1/integrations/mid/sales-overview/ tests/c1-mid-escalations.test.mjs
git commit -m "feat(mid): add Sales Overview macro and trend API endpoints"
```

---

### Task 3: MID Overdue Invoices + Follow-up Logs API (+ Integration Alias & Docs)

**Files:**
- Modify: `lib/supabaseMidApi.ts`
- Create: `app/api/v1/mid/overdue-invoices/route.ts`
- Create: `app/api/v1/integrations/mid/overdue-invoices/route.ts`
- Update (git-ignored): `docs/MID_ESCALATIONS_API.md`
- Test: `tests/c1-mid-escalations.test.mjs`

**Interfaces:**
- Consumes: `fetchOverdueAlertsFromSupabase`, `calculateOverdueKpi` (`@/lib/supabaseOverdueApi`), `createAdminClient` (`@/lib/server/admin`), `apiError` (`@/lib/server/http`).
- Produces:
  - `fetchMidOverdueInvoicesWithLogs(query: MidOverdueQuery)` in `lib/supabaseMidApi.ts`
  - `GET /api/v1/mid/overdue-invoices` & `/api/v1/integrations/mid/overdue-invoices` -> `{ data: OverdueWithLogs[], kpiSummary, total, page, limit, totalPages }`

- [ ] **Step 1: Write the failing test**

In `tests/c1-mid-escalations.test.mjs`, add tests for `app/api/v1/mid/overdue-invoices/route.ts` and `app/api/v1/integrations/mid/overdue-invoices/route.ts` asserting:
- `lib/supabaseMidApi.ts` exports `fetchMidOverdueInvoicesWithLogs` and batch-loads `c1_follow_up_logs`, `c1_assignment`, and `b2_register`.
- Route is open read-only (`GET`) without `requireSession`/`getCcrProfile`/`canUseCcr`, parses `search`, `status`, `agingBucket`, `onlyOverdue30`, `invoiceId`, `page`, and `limit` (clamped `1..100`), and returns `200` with `Cache-Control: no-store, max-age=0`.
- `docs/MID_ESCALATIONS_API.md` (when `docs/` exists) documents `/api/v1/mid/sales-overview/macro`, `/api/v1/mid/sales-overview/trend`, and `/api/v1/mid/overdue-invoices` plus their `/api/v1/integrations/mid/*` aliases.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/c1-mid-escalations.test.mjs`
Expected: FAIL because `fetchMidOverdueInvoicesWithLogs` and the `overdue-invoices` route files do not exist yet.

- [ ] **Step 3: Implement `fetchMidOverdueInvoicesWithLogs`, route files, and update `docs/MID_ESCALATIONS_API.md`**

In `lib/supabaseMidApi.ts`:
- Add `MidOverdueQuery` (`invoiceId`, `search`, `status`, `agingBucket`, `onlyOverdue30`, `page`, `limit`) and `fetchMidOverdueInvoicesWithLogs(query)`:
  - Calls `fetchOverdueAlertsFromSupabase({ onlyOverdue30: query.onlyOverdue30 ?? false }, createAdminClient())`.
  - Applies `invoiceId`, `search`, `status`, and `agingBucket` filters.
  - Paginates (`page`, `limit`), then batch-fetches `c1_follow_up_logs` and `c1_assignment` for `paginated.map(i => i.id)` (plus `b2_register` names/roles) and attaches `logs` (sorted newest first) and `latest_log` to each invoice.
Create `app/api/v1/mid/overdue-invoices/route.ts` and `app/api/v1/integrations/mid/overdue-invoices/route.ts`.
Update `docs/MID_ESCALATIONS_API.md` with clear endpoint specs and example payloads for all 3 new endpoints.

- [ ] **Step 4: Run full verification suite**

Run: `npm run typecheck`
Expected: Exit code `0`.
Run: `npx next build`
Expected: Exit code `0`.
Run: `node --env-file=.env --test --test-concurrency=4 tests/*.test.mjs`
Expected: All non-skipped tests pass (`0` failures).

- [ ] **Step 5: Commit**

```bash
git add lib/supabaseMidApi.ts app/api/v1/mid/overdue-invoices/ app/api/v1/integrations/mid/overdue-invoices/ tests/c1-mid-escalations.test.mjs
git commit -m "feat(mid): add overdue invoices with follow-up logs endpoint for MID"
```
