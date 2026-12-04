# Database Migration and Seeding Runbook Guide

## 1. Overview and Operational Architecture

This runbook guides engineers and DevOps on provisioning, migrating, seeding, and verifying the Customer Credit Risk (C1 / CCR) database on **Neon Serverless Postgres** with **Prisma ORM** and **Neon Object Storage**.

### System Architecture
- **Single Source of Truth**: All 12 tables under the C1 subsystem and all C1 storage files are hosted exclusively on Neon.
- **Pure Neon Execution**: C1 transactions write directly to Neon without split-brain fallback to Supabase, and authentication (`b2_register`, `users`, `d3_positions`, `d3_departments`) runs on the same Neon Postgres instance (`DATABASE_URL` + `JWT_SECRET`).
- **C1 + C2 Merge Note (Zero New Runtime Tables Required)**: Following the merge of C2 dashboard charts, tax metrics, and **Tax Component Tracing** (`/tax-tracing`), **no new database tables or migrations are needed**. All merged C2 features read directly from existing C1 tables (`c1_document_uploads`, `c1_company_sales_staging_rows`, and `a1_customers`). Dormant `c2_*` models retained in `prisma/schema.prisma` for schema history are never queried or seeded at runtime.

---

## 2. Environment Prerequisites

Ensure the following environment variables are present in your local `.env` (or cloud environment manager):

```ini
# Neon Serverless Postgres Connections
DATABASE_URL="postgresql://<user>:<password>@<neon-host>/neondb?sslmode=require&channel_binding=prefer"
DIRECT_URL="postgresql://<user>:<password>@<neon-direct-host>/neondb?sslmode=require&channel_binding=prefer"

# Neon Object Storage (S3-Compatible / Files SDK)
AWS_ACCESS_KEY_ID="<your-neon-storage-access-key>"
AWS_SECRET_ACCESS_KEY="<your-neon-storage-secret-key>"
AWS_ENDPOINT_URL_S3="https://<project-id>.storage.<region>.neon.tech"
AWS_REGION="aws-ap-southeast-1"

# Internal Authentication
JWT_SECRET="<your-secure-random-jwt-secret-min-32-chars>"

# Supabase (Required exclusively for non-C1 modules)
SUPABASE_URL="https://<supabase-project-id>.supabase.co"
SUPABASE_SERVICE_ROLE_KEY="<supabase-service-role-key>"
NEXT_PUBLIC_SUPABASE_URL="https://<supabase-project-id>.supabase.co"
NEXT_PUBLIC_SUPABASE_ANON_KEY="<supabase-anon-key>"
```

---

## 3. Step-by-Step Migration Guide

Follow these steps when standing up a fresh Neon branch or deploying schema updates to staging/production.

### Step 3.1: Install Dependencies and CLI Tools
```bash
# Install project dependencies
npm install

# Verify Neon CLI availability (optional for local management)
npm install -g neon@latest
```

### Step 3.2: Push Database Schema to Neon Postgres
Apply the 12 C1 models and table schemas directly to Neon:
```bash
npm run db:push
```
*Behind the scenes, this executes `prisma db push`, ensuring all tables, indices, and foreign keys match `prisma/schema.prisma` without dropping existing data.*

### Step 3.3: Deploy Stored Procedures, Functions, and Column Defaults
Deploy the 11 custom C1 PL/pgSQL routines and ensure all UUID primary keys have `DEFAULT gen_random_uuid()` applied:
```bash
npm run db:routines
```
*This executes `scripts/deploy-neon-c1-routines.mjs`. It deploys:*
- `c1_clean_company_name`
- `c1_normalize_company_name`
- `c1_resolve_uploaded_customers`
- `c1_cleanup_unreferenced_upload_customers`
- `c1_refresh_overdue_alerts`
- `c1_delete_uploaded_document`
- `c1_sync_overdue_to_mid_escalations`
- `c1_get_sales_overview_analytics`
- `c1_get_customer_analytics`
- `c1_record_payment`
- `c1_list_managed_documents`
- Column defaults for all 12 UUID primary key columns.

### Step 3.4: (Optional) Migrate Historical Data & Files from Supabase
If migrating legacy data and document objects from a Supabase instance into Neon:
```bash
npm run db:migrate-c1
```
*This executes `scripts/migrate-c1-supabase-to-neon.mjs`, transferring:*
1. All records across `c1_document_uploads`, `c1_company_sales_staging_rows`, `c1_outstanding_staging_rows`, `c1_overdue_alert`, `c1_follow_up_logs`, `c1_document_deletion_audit`.
2. All binary files from Supabase bucket `c1-document-uploads` to Neon Object Storage bucket `c1-document-uploads`.
3. Verifies row-for-row and file-for-file checksums.

---

## 4. Step-by-Step Seeding Guide

The repository includes an **idempotent seeder** designed for development, staging, testing, and demo environments.

### Step 4.1: Run the Database Seeder
Execute the automated seeder:
```bash
npm run db:seed
```
*Alternative direct execution:*
```bash
node --env-file=.env scripts/seed-c1-data.mjs
```

### What Gets Seeded?
1. **CCR Seed Author**: Upserts employee record in `b2_register` (`ccr.seeder@andima.co.id`) with `STAFF` role and `APPROVED` status, and matching auth account in `users`.
2. **Master Customers**: Upserts baseline entities in `a1_customers`:
   - `SEED-CUST-001` ("PT SEED INDONESIA SEJAHTERA")
   - `SEED-CUST-002` ("PT SEED LOGISTIK NUSANTARA")
3. **Validated Sales Document**:
   - Creates document `seed_sales_report_2026.xlsx` in `c1_document_uploads`.
   - Seeds 3 staging rows in `c1_company_sales_staging_rows` across October and November 2026 with revenue and itemized trucking/handling costs (which automatically feed both **Sales Overview** and **Tax Component Tracing**).
4. **Validated Outstanding Document**:
   - Creates document `seed_outstanding_report_2026.xlsx` in `c1_document_uploads`.
   - Seeds 2 outstanding invoices (`INV-SEED-2026-001`, `INV-SEED-2026-002`) with past due dates.
5. **Credit Risk Evaluation**:
   - Triggers `c1_refresh_overdue_alerts(current_date)` to populate `c1_overdue_alert`.
6. **Follow-Up Activity Log**:
   - Inserts progress record into `c1_follow_up_logs` with action `WHATSAPP_CONFIRMATION` and promised payment date.

### Idempotency Guarantee
The seeder uses `upsert` and cleans existing staging rows before re-populating. You can run `npm run db:seed` multiple times consecutively without encountering primary key or unique constraint errors.

---

## 5. Neon Object Storage Configuration

Neon Object Storage provides native S3-compatible storage with automatic branching support.

### Provisioning the Bucket
```bash
# Add bucket configuration to Neon project
neon config add bucket c1-document-uploads

# Deploy bucket to target branch
neon deploy
```

### Testing Storage Operations
Verify upload, presigned URL generation, listing, and deletion using the test suite:
```bash
node --env-file=.env --test tests/neon-object-storage.test.mjs
```

---

## 6. Verification and Health Check Runbook

To confirm the database, migrations, and seeder are fully operational, execute the verification suite:

```bash
# 1. Verify C1 Single Source of Truth (zero runtime c2_* / vw_c2_* references)
node --test tests/c1-single-source-of-truth.test.mjs

# 2. Run Pure Neon verification test
node --env-file=.env --test tests/c1-pure-neon-verification.test.mjs

# 3. Run Seeding & Migration verification test
node --env-file=.env --test tests/c1-seeding-and-migration.test.mjs

# 4. Run complete project test suite
node --test tests/*.test.mjs

# 5. Verify TypeScript compiler
npm run typecheck

# 6. Verify Next.js production build
npm run build
```

---

## 7. Troubleshooting and Common Errors

### 1. `Foreign key constraint violated on b2_register_position_id_fkey`
- **Cause**: Attempting to insert a user in `b2_register` with a random `position_id` that does not exist in `d3_positions`.
- **Solution**: Query an existing position via `prisma.d3Position.findFirst()` or create a placeholder position before inserting user profiles.

### 2. `null value in column alert_id of relation c1_overdue_alert`
- **Cause**: Table was created without database default expression for primary key.
- **Solution**: Execute `npm run db:routines`. The routine deployment script executes `ALTER TABLE public.<table_name> ALTER COLUMN <col> SET DEFAULT gen_random_uuid()` on all 12 C1 primary key columns.

### 3. `cannot insert multiple commands into a prepared statement`
- **Cause**: Prisma `$executeRawUnsafe` does not permit multiple semicolon-delimited SQL statements in a single call.
- **Solution**: Execute SQL DDL statements individually as structured in `scripts/deploy-neon-c1-routines.mjs`.

### 4. `Storage upload failed / 403 Forbidden`
- **Cause**: Missing or incorrect `AWS_ENDPOINT_URL_S3`, `AWS_ACCESS_KEY_ID`, or `AWS_SECRET_ACCESS_KEY`.
- **Solution**: Ensure your `.env` contains valid Neon Object Storage credentials generated via `neon deploy` or the Neon Console.
