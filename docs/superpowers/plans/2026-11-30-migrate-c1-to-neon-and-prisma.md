# Migrate C1 to Neon PostgreSQL, Prisma ORM, and Neon Object Storage Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrate the entire C1 subsystem (database schema, relations, data, storage, and authentication) from Supabase to Neon serverless Postgres with Prisma ORM and Neon Object Storage.

**Architecture:** Replace Supabase Postgres and Supabase Storage with Prisma ORM connecting to Neon Postgres (`DATABASE_URL` / `DIRECT_URL`), Neon Object Storage for document and evidence files via S3-compatible SDK, and an internal JWT/cookie authentication layer backed by Prisma `User` and `Profile` models replacing Supabase Auth.

**Tech Stack:** Next.js 16, TypeScript, Prisma ORM (`@prisma/client`, `prisma`), Neon CLI (`neon`), Neon Object Storage (`@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner`), `jose`, `bcryptjs`.

**Spec:** User requirement: Neon project `gentle-shape-79614198`, branch `production`, services `postgres,object-storage`, bucket `uploads`, migration of all 12 `c1_*` tables, schema, relations, files, and existing data.

## Global Constraints
- No emojis anywhere in commit messages, code, documentation, or comments.
- Preserve 100% backward compatibility of all Next.js API endpoints (`/api/v1/documents/*`, `/api/v1/overdue/*`, `/api/v1/customers/*`, `/api/v1/analytics/*`).
- Pass all existing tests in `tests/*.test.mjs` without regressions.
- All secrets, tokens, and database connection strings must reside in `.env` and never be printed or logged.

## Review Focus
1. Neon connection pool exhaustion under concurrent API requests: Use a singleton Prisma client in `lib/prisma.ts` with connection pooling enabled.
2. S3 Presigned URL expiration and signatures: Verify presigned URLs generated for file preview and download function correctly and expire safely.
3. Foreign key constraints during data migration: Ensure user profiles and customer records are migrated prior to child staging rows and follow-up logs to prevent foreign key violations.
4. Large document deletion cascade: Maintain atomic transaction semantics during document deletion without leaving orphaned storage files or unindexed records.
5. Password hashing security: Use `bcryptjs` with salt rounds >= 10 for user credentials in the new internal User model.

---

### Task 1: Neon CLI Setup & Object Storage Provisioning

**Files:**
- Create: `scripts/test-neon-storage.mjs`
- Modify: `.env` (or `.env.local` populated by `neon deploy`)
- Test: `tests/neon-storage-connection.test.mjs`

**Interfaces:**
- Consumes: Neon Project ID `gentle-shape-79614198`, branch `production`
- Produces: S3 credentials in `.env` (`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ENDPOINT_URL_S3`, `AWS_REGION`), bucket `uploads`

- [ ] **Step 1: Install Neon CLI**
Run: `npm install -g neon@latest || npx neon@latest --version`

- [ ] **Step 2: Initialize Neon project link**
Run: `npx neon@latest init -y --project-id gentle-shape-79614198 --branch production --services postgres,object-storage`
If browser sign-in opens, prompt user to finish authentication.

- [ ] **Step 3: Provision Object Storage bucket**
Run: `npx neon@latest config add bucket uploads`
Run: `npx neon@latest deploy`
Verify `.env` or `.env.local` contains `DATABASE_URL`, `DIRECT_URL`, and S3 environment variables.

- [ ] **Step 4: Write test probe script for upload and download verification**
Create `scripts/test-neon-storage.mjs` using `@aws-sdk/client-s3` to upload a small probe file to bucket `uploads`, list bucket, read the file back, and clean up.

- [ ] **Step 5: Run probe script to verify storage connectivity**
Run: `node scripts/test-neon-storage.mjs`
Expected: Output showing successful file upload and content match without printing secret keys.

- [ ] **Step 6: Commit**
```bash
git add scripts/test-neon-storage.mjs
git commit -m "feat(neon): initialize neon cli and provision object storage bucket uploads"
```

---

### Task 2: Prisma ORM Scaffolding & C1 Schema Modeling

**Files:**
- Create: `prisma/schema.prisma`
- Create: `lib/prisma.ts`
- Modify: `package.json`
- Test: `tests/prisma-schema.test.mjs`

**Interfaces:**
- Consumes: `DATABASE_URL` (pooled) and `DIRECT_URL` (direct) from Neon
- Produces: Prisma Client types and schema covering:
  - `User`, `Profile` (internal auth)
  - `A1Customer` (customer mapping)
  - `C1DocumentUpload`, `C1DocumentValidationError`
  - `C1CompanySalesStagingRow`, `C1OutstandingStagingRow`
  - `C1OverdueAlert`, `C1Assignment`, `C1FollowUpLog`, `C1MidEscalation`
  - `C1PaymentTransaction`, `C1MacroMetric`, `C1DocumentDeletionAudit`, `C1MidFeed`

- [ ] **Step 1: Install Prisma dependencies**
Run: `pnpm add @prisma/client` and `pnpm add -D prisma`

- [ ] **Step 2: Create `prisma/schema.prisma`**
Define datasource with `url = env("DATABASE_URL")` and `directUrl = env("DIRECT_URL")`.
Define models matching existing C1 table schemas, data types, indexes, and foreign keys.

- [ ] **Step 3: Create singleton Prisma Client in `lib/prisma.ts`**
Implement global singleton pattern for `PrismaClient` to avoid hot-reloading connection leaks in development.

- [ ] **Step 4: Write test verifying schema validation**
Create `tests/prisma-schema.test.mjs` running `npx prisma validate`.
Run: `node tests/prisma-schema.test.mjs`
Expected: PASS with schema valid.

- [ ] **Step 5: Commit**
```bash
git add prisma/schema.prisma lib/prisma.ts package.json
git commit -m "feat(prisma): define c1 relational schema and singleton prisma client"
```

---

### Task 3: Execute Prisma Migrations on Neon

**Files:**
- Create: `prisma/migrations/*`
- Test: `tests/neon-db-connection.test.mjs`

**Interfaces:**
- Consumes: `prisma/schema.prisma`, `DIRECT_URL`
- Produces: Fully migrated PostgreSQL tables, primary keys, and foreign keys in Neon `production` branch

- [ ] **Step 1: Run initial Prisma migration**
Run: `npx prisma migrate dev --name init_c1_neon` (or `npx prisma migrate deploy`)

- [ ] **Step 2: Generate Prisma Client**
Run: `npx prisma generate`

- [ ] **Step 3: Write test verifying table existence in Neon**
Create `tests/neon-db-connection.test.mjs` querying `information_schema.tables` via `prisma.$queryRaw` to verify all 12 C1 tables and auth tables exist in Neon.
Run: `node tests/neon-db-connection.test.mjs`
Expected: PASS (all tables present).

- [ ] **Step 4: Commit**
```bash
git add prisma/migrations
git commit -m "feat(prisma): apply c1 database migrations to neon postgres"
```

---

### Task 4: Neon S3 Storage Service Adapter

**Files:**
- Create: `lib/server/neonStorage.ts`
- Test: `tests/neon-storage-adapter.test.mjs`

**Interfaces:**
- Consumes: S3 environment variables (`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, bucket `uploads`)
- Produces:
  - `uploadStorageFile(path: string, buffer: Buffer, mimeType: string): Promise<string>`
  - `getSignedStorageUrl(path: string, expiresInSeconds: number): Promise<string>`
  - `deleteStorageFile(path: string): Promise<void>`
  - `deleteStorageFiles(paths: string[]): Promise<void>`

- [ ] **Step 1: Install AWS S3 SDK**
Run: `pnpm add @aws-sdk/client-s3 @aws-sdk/s3-request-presigner`

- [ ] **Step 2: Write failing unit test for storage adapter**
Create `tests/neon-storage-adapter.test.mjs` testing upload, signed URL generation, and delete operations.
Run: `node tests/neon-storage-adapter.test.mjs`
Expected: FAIL (module not implemented).

- [ ] **Step 3: Implement `lib/server/neonStorage.ts`**
Initialize `S3Client` with endpoint and credentials from environment variables.
Implement upload, presigned GET URL, and batch delete methods.

- [ ] **Step 4: Run unit test to verify storage adapter**
Run: `node tests/neon-storage-adapter.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**
```bash
git add lib/server/neonStorage.ts tests/neon-storage-adapter.test.mjs
git commit -m "feat(storage): implement neon object storage s3 adapter"
```

---

### Task 5: Internal User Authentication & Session Management (Option 1)

**Files:**
- Create: `lib/server/auth.ts`
- Modify: `lib/server/http.ts`
- Modify: `lib/server/authorization.ts`
- Modify: `lib/server/registration.ts`
- Modify: `app/api/auth/login/route.ts`
- Modify: `app/api/auth/logout/route.ts`
- Modify: `app/api/auth/register/route.ts`
- Test: `tests/internal-auth.test.mjs`

**Interfaces:**
- Consumes: Prisma `User` & `Profile` models, `JWT_SECRET`
- Produces:
  - `hashPassword(password: string): Promise<string>`
  - `verifyPassword(password: string, hash: string): Promise<boolean>`
  - `createSessionToken(payload: SessionPayload): Promise<string>`
  - `verifySessionToken(token: string): Promise<SessionPayload | null>`
  - `requireSession(): Promise<{ user: SessionUser | null, error: NextResponse | null }>`

- [ ] **Step 1: Install `bcryptjs` and `jose`**
Run: `pnpm add bcryptjs jose` and `pnpm add -D @types/bcryptjs`

- [ ] **Step 2: Write failing test for auth token and session verification**
Create `tests/internal-auth.test.mjs` testing password hashing, token creation, validation, and role resolution.
Run: `node tests/internal-auth.test.mjs`
Expected: FAIL.

- [ ] **Step 3: Implement `lib/server/auth.ts`**
Implement JWT signing/verification with `jose` and password hashing with `bcryptjs`.

- [ ] **Step 4: Refactor `lib/server/http.ts` and auth API routes**
Replace `@supabase/ssr` session calls with internal cookie-based JWT verification reading from HTTP-only cookie.
Update `/api/auth/login`, `/api/auth/logout`, and `/api/auth/register` to authenticate against Prisma `User` and `Profile`.

- [ ] **Step 5: Run internal auth tests**
Run: `node tests/internal-auth.test.mjs`
Expected: PASS.

- [ ] **Step 6: Commit**
```bash
git add lib/server/auth.ts lib/server/http.ts app/api/auth/ tests/internal-auth.test.mjs
git commit -m "feat(auth): implement prisma-backed internal jwt authentication"
```

---

### Task 6: Data Migration Script (Supabase -> Neon)

**Files:**
- Create: `scripts/migrate-c1-supabase-to-neon.mjs`
- Test: `tests/c1-data-migration-integrity.test.mjs`

**Interfaces:**
- Consumes: `SUPABASE_DB_URL` (or Supabase REST client with service role key)
- Produces: Exact records copied to Neon `production` branch:
  - Profiles and Users
  - `a1_customers`
  - `c1_document_uploads` and `c1_document_validation_errors`
  - `c1_company_sales_staging_rows` and `c1_outstanding_staging_rows`
  - `c1_overdue_alert`, `c1_assignment`, `c1_follow_up_logs`, `c1_mid_escalations`
  - Storage files from Supabase bucket copied to Neon bucket `uploads`

- [ ] **Step 1: Implement data migration script `scripts/migrate-c1-supabase-to-neon.mjs`**
Write batch migration script preserving IDs, timestamps, and relational integrity.
Include object storage copy pipeline downloading files from Supabase Storage and uploading to Neon Object Storage.

- [ ] **Step 2: Run dry-run data migration check**
Run: `node scripts/migrate-c1-supabase-to-neon.mjs --dry-run`
Expected: Outputs count of records and files to be transferred without errors.

- [ ] **Step 3: Execute data migration**
Run: `node scripts/migrate-c1-supabase-to-neon.mjs`
Expected: Success summary showing migrated row counts matching source.

- [ ] **Step 4: Verify data integrity in Neon**
Create `tests/c1-data-migration-integrity.test.mjs` comparing table record counts and sample rows between Supabase and Neon.
Run: `node tests/c1-data-migration-integrity.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**
```bash
git add scripts/migrate-c1-supabase-to-neon.mjs tests/c1-data-migration-integrity.test.mjs
git commit -m "feat(migration): script and verify data transfer from supabase to neon"
```

---

### Task 7: Refactor C1 Endpoints to Prisma & Neon Storage

**Files:**
- Modify: `app/api/v1/documents/upload/route.ts`
- Modify: `app/api/v1/documents/[id]/download/route.ts`
- Modify: `app/api/v1/documents/[id]/preview/route.ts`
- Modify: `app/api/v1/documents/[id]/route.ts`
- Modify: `app/api/v1/documents/cleanup-pending/route.ts`
- Modify: `app/api/v1/overdue/[invoiceId]/progress/route.ts`
- Modify: `app/api/v1/overdue/[invoiceId]/assign/route.ts`
- Modify: `lib/server/documentStorageCleanup.ts`
- Test: `tests/c1-endpoints-prisma.test.mjs`

**Interfaces:**
- Consumes: `prisma` from `lib/prisma.ts`, `neonStorage` from `lib/server/neonStorage.ts`
- Produces: C1 API endpoints operating entirely on Prisma and Neon Object Storage without calling Supabase

- [ ] **Step 1: Write integration test for document upload and overdue follow-up**
Create `tests/c1-endpoints-prisma.test.mjs` simulating document upload, preview, download, and overdue progress addition.
Run: `node tests/c1-endpoints-prisma.test.mjs`
Expected: Initial failure before refactoring.

- [ ] **Step 2: Refactor document upload, preview, and download routes**
Replace `persistenceClient.from("c1_document_uploads")` with `prisma.c1DocumentUpload`.
Replace Supabase Storage upload and signed URL creation with `uploadStorageFile` and `getSignedStorageUrl`.

- [ ] **Step 3: Refactor overdue progress and assignment routes**
Update `app/api/v1/overdue/[invoiceId]/progress/route.ts` to save follow-up logs and evidence uploads via Prisma and Neon Storage.

- [ ] **Step 4: Refactor document deletion and storage cleanup**
Update `lib/server/documentStorageCleanup.ts` to delete objects using `deleteStorageFile` in Neon Storage.

- [ ] **Step 5: Run integration tests**
Run: `node tests/c1-endpoints-prisma.test.mjs`
Expected: PASS.

- [ ] **Step 6: Commit**
```bash
git add app/api/v1/documents/ app/api/v1/overdue/ lib/server/documentStorageCleanup.ts tests/c1-endpoints-prisma.test.mjs
git commit -m "refactor(c1): migrate document and overdue endpoints to prisma and neon storage"
```

---

### Task 8: Full Verification & Cleanup

**Files:**
- Modify: `package.json` (remove `@supabase/ssr`, `@supabase/supabase-js`)
- Modify: `.env` (clean legacy Supabase keys)
- Test: All suites (`tests/*.test.mjs`)

**Interfaces:**
- Consumes: Fully migrated repository
- Produces: Green test suite, clean production build

- [ ] **Step 1: Run full test suite**
Run: `npm test`
Expected: 100% of test suites passing.

- [ ] **Step 2: Run production Next.js build**
Run: `npm run build`
Expected: Clean build with zero TypeScript or bundling errors.

- [ ] **Step 3: Final cleanup commit**
```bash
git add .
git commit -m "chore(cleanup): remove legacy supabase dependencies and finalize neon migration"
```
