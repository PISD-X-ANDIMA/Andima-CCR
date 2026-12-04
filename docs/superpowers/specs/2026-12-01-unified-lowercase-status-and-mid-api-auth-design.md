# Unified Lowercase Status Template, Open Read-Only MID API, and API Documentation Design

**Date:** 2026-12-01
**Size:** Small change (unified lowercase status refactor across Overdue Follow-Up & MID Escalations, plain GET endpoint for MID, and MID API documentation)

## Intent & Why
Standardize Overdue Follow-Up (`c1_follow_up_logs` + UI) and MID Escalations (`c1_mid_escalations`) onto a single lowercase 4-status template (`pending`, `in_progress`, `promise_to_pay`, `completed`), remove unused `in_review` and `DISPUTE` statuses, expose `GET /api/v1/mid/escalations` (+ `/api/v1/integrations/mid/escalations` alias) as a plain read-only HTTP API without requiring tokens/cookies so MID can fetch escalation data directly without hitting the database table, and document API usage for the MID team.

## Goals, Non-Goals & Anti-Goals
- **Goals:**
  1. Adopt one unified lowercase 4-status template across `c1_follow_up_logs` and `c1_mid_escalations`: `pending`, `in_progress`, `promise_to_pay`, `completed`.
  2. Remove `DISPUTE` from follow-up UI dropdowns and remove `in_review` and `done` from `c1_mid_escalations` (`completed` replaces `done`, `in_review` is dropped).
  3. Migrate existing DB records in `c1_follow_up_logs` and `c1_mid_escalations` to lowercase and enforce `c1_mid_escalations_status_check` (`status in ('pending', 'in_progress', 'promise_to_pay', 'completed')`).
  4. Make `GET /api/v1/mid/escalations` (and `/api/v1/integrations/mid/escalations`) an open read-only GET API requiring no authentication token or browser session cookie.
  5. Publish MID integration API documentation in `docs/MID_ESCALATIONS_API.md`.
- **Non-Goals:**
  - Allowing MID to mutate escalation or follow-up data via HTTP (`POST`/`PATCH`/`DELETE`).
  - Modifying non-C1 tables or HRMS `d3_ticket_status`.
- **Anti-Goals:**
  - Leaving case-sensitive `'COMPLETED'` checks in settlement, overdue evaluation, or UI components.

## Constraints
- Preserve backward-compatible label formatting (`lib/followUpLabels.ts`) and case-insensitive SQL checks (`lower(trim(...))`).
- Do not break existing add/edit/delete follow-up log flows or settlement payment reversal in CCR.
- Strictly NO emojis in code, SQL, docs, tests, or commits.
- `docs/` remains git-ignored per repository `.gitignore`.

## Approaches
- **Approach A — Unified Lowercase Template + Plain Read-Only MID GET Endpoint [Selected]:**
  Migrate `c1_follow_up_logs` and `c1_mid_escalations` in-place to `pending | in_progress | promise_to_pay | completed`, update UI selects/helpers/SQL routines to lowercase (removing `DISPUTE` and `in_review`), remove session/token gate on `GET /api/v1/mid/escalations` (plus alias `/api/v1/integrations/mid/escalations`), and document the API in `docs/MID_ESCALATIONS_API.md`.
- **Approach B — Token-Gated Integration Endpoint:**
  Require `x-api-key` or `Bearer` token headers for MID.
  - *Why not:* Explicitly declined by user in favor of frictionless intra-squad read-only API consumption.

## Left to the Builder (Implementation Plan)
- SQL migration + Prisma defaults + routine updates in `scripts/deploy-neon-c1-routines.mjs`.
- UI & label updates in `components/OverdueInvoiceCreateView.tsx`, `components/OverdueInvoiceEditView.tsx`, `components/OverdueInvoicePreviewModal.tsx`, and `lib/followUpLabels.ts`.
- API & sync updates in `types/overdue.ts`, `lib/midEscalationSync.ts`, `lib/supabaseOverdueApi.ts`, `app/api/v1/overdue/[invoiceId]/progress/route.ts`, `app/api/v1/mid/escalations/route.ts`, and `app/api/v1/integrations/mid/escalations/route.ts`.
- Documentation in `docs/MID_ESCALATIONS_API.md`.
- Tests in `tests/c1-mid-escalations.test.mjs`, `tests/overdue-polish.test.mjs`, and `tests/api-database.test.mjs`.
