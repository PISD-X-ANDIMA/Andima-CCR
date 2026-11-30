# Release Notes and Unreleased Notes Documentation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Create comprehensive, professional Release Notes for the recent C1 updates excluding sensitive architectural and escalation changes, and create a separate Unreleased Notes document in Markdown detailing those excluded items.

**Architecture:** Map all commits and modifications since `v1.0.0-staging` into two targeted documentation files: `docs/RELEASE_NOTES_v1.1.0.md` for client- and user-facing updates, and `docs/UNRELEASED_NOTES.md` for internal, architectural, and cross-module escalation changes. Link the new release in `docs/RELEASE_NOTES.md`.

**Tech Stack:** Markdown (GitHub Flavored Markdown), Semantic Versioning 2.0.0, Node.js verification script.

**Spec:** User request requiring:
1. Release Notes based on implemented changes with strict exclusions:
   - EXCLUDE customer table migration from `c1` to `a1`.
   - EXCLUDE MID overdue escalation table and synchronization.
   - EXCLUDE removal/decoupling of "branch".
   - INCLUDE all other updates (Customer Invoices rebrand, invoice count subtitle, Cost sort filter, staff follow-up log author-only protection, UI/UX design system enhancements, SweetAlert / notifications adjustments, Figma calendar popover, dynamic pagination, and i18n refinements).
2. Unreleased Notes in a dedicated `.md` file (`docs/UNRELEASED_NOTES.md`) documenting all items omitted from the Release Notes (C1->A1 customer table migration, MID overdue escalation schema & triggers, branch removal/decoupling, and pending integrations).

## Global Constraints

- Never mention C1 to A1 customer table migration in `docs/RELEASE_NOTES_v1.1.0.md` or the index summary in `docs/RELEASE_NOTES.md`.
- Never mention MID escalations or `c1_mid_escalations` in `docs/RELEASE_NOTES_v1.1.0.md` or the index summary in `docs/RELEASE_NOTES.md`.
- Never mention the removal of "branch" / branch filters in `docs/RELEASE_NOTES_v1.1.0.md` or the index summary in `docs/RELEASE_NOTES.md`.
- Include full technical and operational details of C1 to A1 migration, MID escalations, and branch removal in `docs/UNRELEASED_NOTES.md`.
- Use file links with forward slashes: `[link text](file:///path/to/file)`.
- Verify with an automated test script that the exclusion constraints are strictly respected.

## Review Focus

1. **Exclusion integrity in Release Notes**: Verify that terms like `c1_customer`, `a1_customers`, `mid_escalations`, `eskalasi`, and `branch` (in context of removal) do not appear in `docs/RELEASE_NOTES_v1.1.0.md`.
2. **Completeness in Unreleased Notes**: Verify that the C1->A1 table migration, MID overdue escalations (with 7 attributes and trigger automation), and branch removal are thoroughly documented with rationale in `docs/UNRELEASED_NOTES.md`.
3. **Customer Analytics accuracy**: Verify that invoice count subtitle, Cost sort filter, and Customer Invoices rebrand are accurately described matching `app/customer-analytics/page.tsx` and `components/CustomerAnalyticsDetail.tsx`.
4. **Follow-up log author protection accuracy**: Verify that staff log ownership (author-only edit/delete, PIC resolution) is accurately described matching `app/api/v1/overdue/[invoiceId]/progress/route.ts` and `components/OverdueInvoiceEditView.tsx`.
5. **UI & Design System coverage**: Verify that SweetAlert integration, Figma calendar popover, dynamic dropup pagination, skeletons, and language toggle refinements are documented.

---

### Task 1: Create Official Release Notes (`docs/RELEASE_NOTES_v1.1.0.md`)

**Files:**
- Create: `docs/RELEASE_NOTES_v1.1.0.md`
- Test: `tests/release-notes-exclusions.test.mjs`

**Interfaces:**
- Consumes: Features implemented in commits `98f6d27`, `f7ad269`, `11cf0e8`, `b769710`, `e7005c8`, `2e10684`, etc.
- Produces: Professional user- and stakeholder-facing release notes document for v1.1.0.

- [ ] **Step 1: Write test verifying exclusion rules on Release Notes**

Create `tests/release-notes-exclusions.test.mjs` with assertions ensuring forbidden topics are absent from `docs/RELEASE_NOTES_v1.1.0.md` and present in `docs/UNRELEASED_NOTES.md`.

- [ ] **Step 2: Run test to verify it fails before file creation**

Run: `node tests/release-notes-exclusions.test.mjs`
Expected: FAIL with "file not found".

- [ ] **Step 3: Author `docs/RELEASE_NOTES_v1.1.0.md`**

Write `docs/RELEASE_NOTES_v1.1.0.md` covering:
1. **Executive Summary**: Overview of v1.1.0 focusing on data accuracy, UI clarity, staff follow-up log security, and design system polish.
2. **Customer Analytics Enhancements**:
   - Rebranding of "Customer Codes" to "Customer Invoices": displaying validated invoices and transactions from Sales Report and Outstanding Report without dummy codes.
   - Dynamic Invoice Count Subtitle: replacing "X customer codes" with precise invoice count (`1 invoice`, `{n} invoices`, `Tidak ada invoice`).
   - "Cost" (*Biaya Operasional*) Sorting Filter: ascending and descending sort support in UI and backend queries.
3. **Overdue Follow-Up & Staff Security**:
   - Author-Only Edit & Delete Protection: staff can only edit/delete their own follow-up logs; UI controls are disabled/hidden for logs created by others; backend API enforces `403 Forbidden`.
   - PIC Mapping: follow-up PIC accurately displays the staff author's full name.
   - Test Notification Suppression: intrusive popups suppressed during test flows while preserving essential toasts.
4. **UI/UX & Design System Modernization**:
   - Modernized pagination with customizable page size selector and dropup positioning.
   - Figma-spec Calendar Popover on Sales Overview with quick range selectors.
   - Comprehensive Skeleton loading states for follow-up previews and form pages.
   - Redesigned responsive navigation bar with mobile hamburger sidebar.
   - Semantically integrated Signout Confirmation Modal.
   - Bilingual localization improvements across Indonesian and English strings.
5. **Quality & Test Status**: 99 passing unit/integration tests and zero Turbopack build errors across 31 routes.

- [ ] **Step 4: Run test to verify `docs/RELEASE_NOTES_v1.1.0.md` passes**

Run: `node tests/release-notes-exclusions.test.mjs`
Expected: PASS for Release Notes section.

---

### Task 2: Create Unreleased Notes (`docs/UNRELEASED_NOTES.md`)

**Files:**
- Create: `docs/UNRELEASED_NOTES.md`
- Test: `tests/release-notes-exclusions.test.mjs`

**Interfaces:**
- Consumes: Features implemented in `20261126190000_migrate_c1_customer_to_a1_customers.sql`, `20261126210000_create_c1_mid_escalations.sql`, and commit `b95e603`.
- Produces: Internal/architecture documentation for features excluded from public release notes.

- [ ] **Step 1: Author `docs/UNRELEASED_NOTES.md`**

Write `docs/UNRELEASED_NOTES.md` covering:
1. **Purpose & Confidentiality**: Explain why these items are tracked separately (internal architectural transitions, cross-department MID staging integration, and backend schema decoupling).
2. **Customer Master Schema Migration (C1 to A1)**:
   - Migration rationale: consolidating fragmented `c1_customer` into centralized `a1_customers`.
   - Dropping `public.c1_customer` and cascading foreign key adjustments on staging tables (`c1_company_sales_staging_rows`, `c1_outstanding_staging_rows`, `c1_overdue_alert`).
   - Updated resolution logic in `c1_resolve_uploaded_customers`.
3. **MID Overdue Escalations System (`public.c1_mid_escalations`)**:
   - Purpose: cross-module issue feed prepared for Management Information Dashboard (MID).
   - 7 core required attributes: `pic`, `judul_issue`, `deskripsi_issue`, `date`, `priority`, `status` (`pending`, `in_progress`, `in_review`, `done`), `due_date`.
   - Automated triggers: `trg_c1_assignment_sync_mid_escalation` on `c1_assignment` and ingest sync `c1_sync_overdue_to_mid_escalations()`.
   - Data-only preparation: zero impact on existing C1 tables; standalone table for MID consumption.
4. **Branch Decoupling & Removal**:
   - Rationale: transition to centralized corporate billing ('Head Office'), eliminating redundant branch office filtering.
   - Backend query simplifications removing branch parameters and filter clauses.
5. **Future Roadmap / Pending Integrations**:
   - MID frontend issue board consumption of `c1_mid_escalations`.
   - Final end-to-end sync validation between CCR staff operations and MID dashboards.

- [ ] **Step 2: Run test to verify `docs/UNRELEASED_NOTES.md` passes**

Run: `node tests/release-notes-exclusions.test.mjs`
Expected: PASS for Unreleased Notes section.

---

### Task 3: Update Release Notes Index (`docs/RELEASE_NOTES.md`)

**Files:**
- Modify: `docs/RELEASE_NOTES.md`

- [ ] **Step 1: Add v1.1.0 Entry to `docs/RELEASE_NOTES.md`**

Add an entry for `[v1.1.0-staging] — 26 November 2026` referencing:
- Documentation link: `docs/RELEASE_NOTES_v1.1.0.md`
- Internal notes reference: `docs/UNRELEASED_NOTES.md`
- Summary of user-facing changes (Customer Invoices, invoice count subtitle, Cost sort filter, staff log author protection, UI components & pagination polish, 99 tests passing).

- [ ] **Step 2: Verify formatting and link integrity**

Run: `node -e "assert(fs.readFileSync('docs/RELEASE_NOTES.md', 'utf8').includes('v1.1.0'))"`
Expected: Success with exit code 0.

---

### Task 4: Full Verification and Build Check

**Files:**
- Execute test runner across entire repository: `npm test`

- [ ] **Step 1: Run complete test suite**

Run: `npm test`
Expected: 100/100 tests pass.

- [ ] **Step 2: Commit documentation additions**

```bash
git add docs/ tests/release-notes-exclusions.test.mjs
git commit -m "docs: add v1.1.0 release notes and unreleased notes for internal/mid architecture"
```
