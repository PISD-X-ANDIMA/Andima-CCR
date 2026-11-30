# Database Documentation, Migration Runbook, and Seeding Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Provide comprehensive database documentation for the C1 subsystem migration to Neon Serverless Postgres and Prisma, including detailed schema documentation, stored procedure references, a complete migration runbook, an idempotent database seeder script, and automated test verification.

**Architecture:** The C1 subsystem utilizes Neon Serverless Postgres with Prisma ORM as its single source of truth, backed by Neon Object Storage (`c1-document-uploads`) via Files SDK. The database migration and maintenance process combines Prisma schema pushing (`prisma db push`), stored routine deployment (`scripts/deploy-neon-c1-routines.mjs`), data extraction/loading from legacy Supabase (`scripts/migrate-c1-supabase-to-neon.mjs`), and an idempotent baseline seeder (`scripts/seed-c1-data.mjs`).

**Tech Stack:** Prisma v6, Neon Serverless Postgres, Node.js v20+, Files SDK (`files-sdk/neon`), TypeScript, Node.js Native Test Runner (`node:test`).

**Spec:** User request: "Dokumentasi Database: Tersedia dokumentasi perubahan database beserta panduan menjalankan migration dan seeding serta cara menjalankan migration dan seeding."

## Global Constraints

- Strictly NO emojis in code, comments, documentation, commit messages, or responses.
- Single source of truth for C1 is Neon Serverless Postgres and Neon Object Storage; non-C1 modules (`a1_*`, `b1_*`, `b2_*`, `d1_*` - `d4_*`) remain isolated on Supabase.
- All primary keys in C1 UUID tables must have `DEFAULT gen_random_uuid()` applied.
- All seeder operations must be idempotent (safe to run multiple times without duplicating baseline data).
- Never expose plaintext secrets or database passwords in documentation files.

## Review Focus

1. Seeder idempotency: running `scripts/seed-c1-data.mjs` twice in succession must not cause primary key collisions or duplicate rows.
2. Cross-module foreign key safety: C1 references to `a1_customers` and `b2_register` must resolve correctly without violating foreign key constraints.
3. Stored procedure compatibility: all 11 C1 functions must be documented with parameter types, return types, and expected behavior.
4. Storage bucket documentation: explicit instructions for configuring and verifying the `c1-document-uploads` bucket with Neon Files SDK.
5. Verification test reproducibility: `node --env-file=.env --test tests/c1-seeding-and-migration.test.mjs` passes consistently in CI and local environments.

---

### Task 1: Create Idempotent C1 Database Seeding Script

**Files:**
- Create: `scripts/seed-c1-data.mjs`
- Modify: `package.json:9-19`
- Test: `tests/c1-seeding-and-migration.test.mjs`

**Interfaces:**
- Consumes: PrismaClient (`@prisma/client`), `.env` (`DATABASE_URL`, `DIRECT_URL`)
- Produces: Executable script `node --env-file=.env scripts/seed-c1-data.mjs` and npm scripts `npm run db:seed`, `npm run db:push`, `npm run db:routines`

- [ ] **Step 1: Write test for C1 seeding and migration script verification**

Write `tests/c1-seeding-and-migration.test.mjs` ensuring that:
- Baseline seeded documents, staging rows, overdue alerts, and follow-up logs exist in Neon.
- Running the seeder script completes with exit code 0.
- Re-running the seeder script maintains idempotency without throwing unique constraint violations.

- [ ] **Step 2: Run test to verify it fails before script creation**

Run: `node --env-file=.env --test tests/c1-seeding-and-migration.test.mjs`
Expected: FAIL (file or script not found)

- [ ] **Step 3: Implement `scripts/seed-c1-data.mjs`**

Implement idempotent seeding script using Prisma:
- Ensure test/seed author in `b2_register` exists with CCR staff role.
- Seed sample customer entities in `a1_customers` (e.g. `SEED-CUST-001`, `SEED-CUST-002`).
- Seed sample validated document upload in `c1_document_uploads`.
- Seed sample sales staging rows in `c1_company_sales_staging_rows`.
- Seed sample outstanding staging rows in `c1_outstanding_staging_rows`.
- Trigger `c1_refresh_overdue_alerts` stored function to generate fresh alerts in `c1_overdue_alert`.
- Seed sample follow-up log in `c1_follow_up_logs`.
- Output summary of seeded entity counts.

- [ ] **Step 4: Update `package.json` with helper npm scripts**

Add commands to `package.json`:
- `"db:push": "prisma db push"`
- `"db:routines": "node --env-file=.env scripts/deploy-neon-c1-routines.mjs"`
- `"db:seed": "node --env-file=.env scripts/seed-c1-data.mjs"`
- `"db:migrate-c1": "node --env-file=.env scripts/migrate-c1-supabase-to-neon.mjs"`

- [ ] **Step 5: Run test to verify it passes**

Run: `node --env-file=.env --test tests/c1-seeding-and-migration.test.mjs`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add scripts/seed-c1-data.mjs package.json tests/c1-seeding-and-migration.test.mjs
git commit -m "feat(database): add idempotent c1 seeder script and helper npm commands"
```

---

### Task 2: Author Comprehensive Database Documentation and Schema Reference

**Files:**
- Create: `docs/DATABASE_SCHEMA_REFERENCE.md`

**Interfaces:**
- Consumes: `prisma/schema.prisma`, `scripts/deploy-neon-c1-routines.mjs`, database metadata
- Produces: Exhaustive markdown reference covering all 12 C1 models and 11 stored routines

- [ ] **Step 1: Write `docs/DATABASE_SCHEMA_REFERENCE.md`**

Document:
1. Executive Summary: Migration from Supabase to Neon Serverless Postgres with Prisma ORM.
2. Complete Entity-Relationship (ER) Architecture and module boundary mapping.
3. Detailed Table Dictionary for each of the 12 C1 tables:
   - `c1_document_uploads`
   - `c1_document_validation_errors`
   - `c1_company_sales_staging_rows`
   - `c1_outstanding_staging_rows`
   - `c1_overdue_alert`
   - `c1_assignment`
   - `c1_follow_up_logs`
   - `c1_mid_escalations`
   - `c1_payment_transactions`
   - `c1_document_deletion_audit`
   - `c1_mid_feed`
   - `c1_macro_metric`
   (Listing every column name, SQL data type, nullability, default values, indices, foreign keys, and business purpose).
4. Cross-Module Relations:
   - Relation to `a1_customers` (`c1_customer_id` and customer resolution).
   - Relation to `b2_register` / auth (`uploader_user_id`, `assigned_to`, `entered_by`).
   - Relation to `d3_positions` and `d3_departments` for role validation.
5. Complete Stored Functions & Procedures Reference (all 11 routines):
   - Signature, input parameters, return structure, transaction semantics, and usage examples.

- [ ] **Step 2: Commit**

```bash
git add docs/DATABASE_SCHEMA_REFERENCE.md
git commit -m "docs(database): add comprehensive c1 schema reference and routines catalog"
```

---

### Task 3: Author Step-by-Step Migration and Seeding Runbook Guide

**Files:**
- Create: `docs/DATABASE_MIGRATION_AND_SEEDING_GUIDE.md`
- Modify: `README.md` (add navigation link to database guides)

**Interfaces:**
- Consumes: `docs/DATABASE_SCHEMA_REFERENCE.md`, `scripts/deploy-neon-c1-routines.mjs`, `scripts/seed-c1-data.mjs`, `scripts/migrate-c1-supabase-to-neon.mjs`
- Produces: Operational runbook for engineers and DevOps on onboarding, running migrations, and seeding test environments

- [ ] **Step 1: Write `docs/DATABASE_MIGRATION_AND_SEEDING_GUIDE.md`**

Document:
1. Architecture Overview: Single source of truth model (Pure Neon for C1, Supabase for non-C1).
2. Environment Configuration:
   - Required environment variables (`DATABASE_URL`, `DIRECT_URL`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, `JWT_SECRET`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`).
   - Neon CLI setup and project linking guide.
3. Migration Runbook (Step-by-step from zero to operational):
   - Step 1: Connecting to Neon branch (`neon init` / `DATABASE_URL`).
   - Step 2: Applying database schema (`npm run db:push` or `npx prisma db push`).
   - Step 3: Deploying database routines and column defaults (`npm run db:routines`).
   - Step 4: Transferring existing data and storage from Supabase (if migrating historical data: `npm run db:migrate-c1`).
4. Seeding Runbook (Step-by-step for fresh or staging environments):
   - Step 1: Running the idempotent seeder (`npm run db:seed`).
   - Step 2: Verifying seeded baseline data (queries, document counts, overdue alert generation).
   - Step 3: Resetting and re-seeding procedures.
5. Neon Object Storage Setup Guide:
   - Bucket provisioning (`c1-document-uploads`).
   - Verification using Files SDK script.
6. Troubleshooting & Common Operational Errors:
   - Prepared statement errors (`cannot insert multiple commands`).
   - Default column value errors (`null value in column alert_id`).
   - S3 credentials / Files SDK connectivity.
   - Storage cleanup audit log inspection.

- [ ] **Step 2: Update `README.md` with links to documentation**

Add section in `README.md` pointing to:
- `docs/DATABASE_SCHEMA_REFERENCE.md`
- `docs/DATABASE_MIGRATION_AND_SEEDING_GUIDE.md`

- [ ] **Step 3: Commit**

```bash
git add docs/DATABASE_MIGRATION_AND_SEEDING_GUIDE.md README.md
git commit -m "docs(database): add migration and seeding operational runbook"
```

---

### Task 4: Full Suite Verification & Build Validation

**Files:**
- Test: All tests in `tests/*.test.mjs`

- [ ] **Step 1: Execute full test suite including new seeding and migration tests**

Run: `node --env-file=.env --test tests/*.test.mjs`
Expected: 100% PASS (all tests pass)

- [ ] **Step 2: Execute TypeScript type check**

Run: `npm run typecheck`
Expected: Exit code 0 (zero errors)

- [ ] **Step 3: Execute production build**

Run: `npm run build`
Expected: Exit code 0 (all 31 routes generated)

- [ ] **Step 4: Final verification and git status check**

Verify git log, status clean, no emojis.
