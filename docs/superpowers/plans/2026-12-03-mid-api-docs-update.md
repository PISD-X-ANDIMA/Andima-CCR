# MID Integration API Documentation Update Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reorganize and complete `docs/MID_ESCALATIONS_API.md` so all 4 MID read-only endpoints (`escalations`, `sales-overview/macro`, `sales-overview/trend`, and `overdue-invoices` with follow-up logs) have consistent numbering, full parameter tables, complete JSON payload examples, field references, error responses, and TypeScript/curl client examples.

**Architecture:** Keep Sections 1–6 for `escalations` intact (preserving all assertions in `tests/c1-mid-escalations.test.mjs`), renumber the appended Sales Overview & Overdue Invoices documentation cleanly to Sections 7, 8, and 9 with complete schemas matching `lib/server/midSalesOverviewApi.ts` and `lib/supabaseMidApi.ts`.

**Tech Stack:** Markdown, Node built-in test runner (`tests/c1-mid-escalations.test.mjs`).

**Spec:** User request to update `D:\Stev\Kuliah\Sem 5\PISD\Andima-POS\docs\MID_ESCALATIONS_API.md`.

## Global Constraints

- Strictly NO emojis anywhere in `docs/MID_ESCALATIONS_API.md` or tests.
- Keep `docs/` ignored by Git (do not force-add `docs/MID_ESCALATIONS_API.md`).
- Preserve all existing `tests/c1-mid-escalations.test.mjs` regex assertions on `docs/MID_ESCALATIONS_API.md`.

## Review Focus

- Duplicate heading numbers (`## 5.` appeared twice): must be cleanly numbered `## 1.` through `## 9.`.
- Exact field names from `lib/supabaseMidApi.ts` (`fetchMidOverdueInvoicesWithLogs`) and `lib/server/midSalesOverviewApi.ts` (`fetchMidSalesOverviewAnalytics`): `profit`, `outstanding`, `logs`, `latest_log`, `kpiSummary`, `total`, `page`, `limit`, `totalPages`.
- Error codes documented accurately: `400 INVALID_PERIOD`, `503 DATABASE_ERROR`, `500 INTERNAL_SERVER_ERROR`.

---

### Task 1: Complete & Renumber `docs/MID_ESCALATIONS_API.md` and Verify Tests

**Files:**
- Modify (git-ignored): `docs/MID_ESCALATIONS_API.md:208-261`
- Test: `tests/c1-mid-escalations.test.mjs`

**Interfaces:**
- Consumes: `lib/server/midSalesOverviewApi.ts`, `lib/supabaseMidApi.ts`, `app/api/v1/mid/sales-overview/macro/route.ts`, `app/api/v1/mid/sales-overview/trend/route.ts`, `app/api/v1/mid/overdue-invoices/route.ts`.
- Produces: Complete `docs/MID_ESCALATIONS_API.md` Sections 7–9.

- [ ] **Step 1: Write the failing test**

In `tests/c1-mid-escalations.test.mjs`, expand the `docs/MID_ESCALATIONS_API.md` check to assert:
- No duplicate `## 5.` heading.
- Documents `INVALID_PERIOD`, `kpiSummary`, `latest_log`, and `logs`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/c1-mid-escalations.test.mjs`
Expected: FAIL because `## 5.` is duplicated and `INVALID_PERIOD` / `latest_log` are missing from `docs/MID_ESCALATIONS_API.md`.

- [ ] **Step 3: Update `docs/MID_ESCALATIONS_API.md`**

Replace the appended `## 5. MID Sales Overview & Overdue Invoices Endpoints` block with:
- `## 7. Sales Overview Macro Cards API` (`/api/v1/mid/sales-overview/macro` + alias, query params `start_period`/`end_period`, `200 OK` JSON, `400 INVALID_PERIOD`, `503 DATABASE_ERROR`, field table).
- `## 8. Sales & Cost Performance Trend API` (`/api/v1/mid/sales-overview/trend` + alias, query params, `200 OK` JSON, field table, `curl` + TypeScript examples).
- `## 9. Overdue Invoices with Follow-up Logs API (Manager / MID Issue View)` (`/api/v1/mid/overdue-invoices` + alias, full query param table, `200 OK` JSON with `logs`, `latest_log`, `kpiSummary`, `total`, `page`, `limit`, `totalPages`, field tables for invoice + `MidOverdueLogItem`, `curl` + TypeScript examples).

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/c1-mid-escalations.test.mjs`
Expected: PASS (`6/6` tests passing).

- [ ] **Step 5: Commit test update**

```bash
git add tests/c1-mid-escalations.test.mjs
git commit -m "test(mid): verify complete MID API documentation sections"
```
