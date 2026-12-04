# Pure Neon Migration (Remove All Supabase Dependencies) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove all remaining Supabase runtime dependencies, fallbacks, middleware, auth clients, and environment variable requirements so the entire Andima CCR application (Auth, Authorization, Master Data, C1 Core, and Object Storage) runs 100% on Neon Serverless Postgres, Prisma, `jose` JWT, `bcryptjs`, and Neon Object Storage (`files-sdk`).

**Architecture:**
- **Authentication & Session**: Consolidate completely onto `jose` HS256 JWT cookies (`auth_token` / `session_token`) backed by `prisma.user` and `prisma.b2Register` in Neon Postgres, using `bcryptjs` for password hashing/verification. Remove `utils/supabase/server.ts`, `utils/supabase/middleware.ts`, and Supabase Auth fallbacks in `proxy.ts`, `app/page.tsx`, `app/api/auth/login/route.ts`, `app/api/auth/logout/route.ts`, `app/api/auth/register/route.ts`, `app/auth/route.ts`, `lib/server/http.ts`, and `lib/server/registration.ts`.
- **Authorization & Master Data**: Remove Supabase fallback branches in `lib/server/authorization.ts` and `app/api/v1/account/me/route.ts` so `B2Register`, `D3Position`, `D3Department`, and `A1Customer` are queried exclusively via Prisma (`@/lib/prisma`).
- **Overdue, Mid Escalations & C1 Helpers**: Replace remaining `createAdminClient()` / `getSupabaseClient()` / `SupabaseClient` query/RPC paths in `lib/supabaseApi.ts`, `lib/supabaseOverdueApi.ts`, `lib/supabaseMidApi.ts`, `lib/server/documentStorageCleanup.ts`, and `app/api/v1/**` routes with pure Prisma/Neon queries and `prisma.$queryRawUnsafe`.
- **Cleanup & Docs**: Remove `lib/server/admin.ts`, `lib/supabase.ts`, `utils/supabase/*`, uninstall `@supabase/supabase-js` and `@supabase/ssr` from `package.json`, update `tests/` to verify zero Supabase imports, and update `README.md` (preserving zero `;`, zero `—`, and zero emojis).

**Tech Stack:** Next.js 16 (App Router), TypeScript, Prisma 6 (`@prisma/client`), Neon Serverless Postgres, `jose` (JWT), `bcryptjs`, `files-sdk` (`files-sdk/neon`), Node built-in test runner (`node --test`).

---

### Task 1: Pure Neon Auth & Middleware (Remove Supabase Auth & SSR)

**Files:**
- Modify: `proxy.ts`
- Modify: `app/page.tsx`
- Modify: `app/auth/route.ts`
- Modify: `lib/server/http.ts`
- Modify: `app/api/auth/login/route.ts`
- Modify: `app/api/auth/logout/route.ts`
- Modify: `lib/server/registration.ts`
- Modify: `app/api/auth/register/route.ts`

- [ ] **Step 1: Update `proxy.ts` to verify JWT session directly with `jose` (`verifySessionToken`)**
  - Remove `import { updateSession } from "@/utils/supabase/middleware"`.
  - Check `auth_token` or `session_token` cookie via `verifySessionToken`.
  - Redirect unauthenticated requests on protected paths (`/dashboard`, `/c1`, `/upload`, `/overdue`, `/mid`, `/analytics`, etc.) to `/login` cleanly, and allow `/login`, `/register`, `/api/auth/*`, `/api/health`, `/_next/*`, static assets.

- [ ] **Step 2: Remove Supabase fallback in `app/page.tsx` and `app/api/auth/logout/route.ts`**
  - In `app/page.tsx`, remove `import { createClient } from "@/utils/supabase/server"` and the `// 2. Fallback to Supabase auth session` block. Rely solely on `verifySessionToken(authToken)` + `prisma.b2Register`.
  - In `app/api/auth/logout/route.ts`, remove `import { createClient } from "@/utils/supabase/server"` and `client.auth.signOut`; delete `auth_token` and `session_token` cookies via `NextResponse` cookie deletion + `cookieStore.delete`.

- [ ] **Step 3: Remove Supabase Auth fallback in `lib/server/http.ts` and `app/api/auth/login/route.ts`**
  - In `lib/server/http.ts`, remove `import { createClient } from "@/utils/supabase/server"`. `requireSession()` checks `auth_token` / `session_token` via `verifySessionToken` and returns `{ user, error: null }` (no `client` Supabase object needed; return `client: null` only if a caller signature still destructures it during migration, or update callers directly).
  - In `app/api/auth/login/route.ts`, remove `import { createClient } from "@/utils/supabase/server"` and the Supabase `signInWithPassword` fallback. Authenticate solely against `prisma.user` (with `bcryptjs.compare`) and `prisma.b2Register`, sign JWT with `signSessionToken`, and set `auth_token` HTTP-only cookie.

- [ ] **Step 4: Migrate `lib/server/registration.ts`, `app/api/auth/register/route.ts`, and `app/auth/route.ts` to Prisma/Neon**
  - In `app/api/auth/register/route.ts`:
    - `GET`: Query `prisma.d3Position.findMany` and `prisma.d3Department.findMany`, filter canonical FAT/COM positions, and resolve eligible `STAFF` / `MANAGEMENT` roles without `createAdminClient()` or Supabase RPC.
    - `POST`: Validate payload with `validateRegistration(body)`, check duplicate email in `prisma.user` / `prisma.b2Register`, hash password with `bcryptjs.hash(data.password, 10)`, and create `User` + `B2Register` atomically inside `prisma.$transaction`. Return `201` with `{ data: { employee_id, app_role, confirmation_required: false } }`.
  - In `app/auth/route.ts`: remove `@supabase/supabase-js` and `@/utils/supabase/server`; redirect to `/login`.

- [ ] **Step 5: Run typecheck & auth-related tests**
  - Run `npx tsc --noEmit` and `node --test tests/api-database.test.mjs` to verify zero TypeScript errors.

---

### Task 2: Pure Neon Authorization & Account Profile

**Files:**
- Modify: `lib/server/authorization.ts`
- Modify: `app/api/v1/account/me/route.ts`

- [ ] **Step 1: Remove `createAdminClient()` and `SupabaseClient` from `lib/server/authorization.ts`**
  - Keep `getCcrProfile(_client: unknown, userId: string)` (or optional first arg for backward compatibility with any test mocks) querying `prisma.b2Register`, `prisma.d3Position`, `prisma.d3Department` exclusively.
  - Remove the `client.from("b2_register")` and `createAdminClient()` fallback blocks.
  - Ensure `requireCcrRole` calls `requireSession()` and `getCcrProfile(null, user.id)`.

- [ ] **Step 2: Clean up `app/api/v1/account/me/route.ts`**
  - Call `getCcrProfile(null, user.id)` and return the user profile from Neon `B2Register` + `D3Position` + `D3Department`.

---

### Task 3: Migrate Remaining `lib/supabase*.ts` & API Routes to Pure Prisma/Neon

**Files:**
- Modify: `lib/supabaseApi.ts`
- Modify: `lib/supabaseOverdueApi.ts`
- Modify: `lib/supabaseMidApi.ts`
- Modify: `lib/server/documentStorageCleanup.ts`
- Modify: `app/api/v1/analytics/macro/route.ts`
- Modify: `app/api/v1/customers/**/*.ts`
- Modify: `app/api/v1/documents/**/*.ts`
- Modify: `app/api/v1/mid/**/*.ts`
- Modify: `app/api/v1/overdue/**/*.ts`
- Modify: `app/api/v1/overdue-alerts/route.ts`

- [ ] **Step 1: Remove `createAdminClient` / `SupabaseClient` from `lib/supabaseApi.ts` and `lib/supabaseMidApi.ts`**
  - In `lib/supabaseMidApi.ts`, remove the `catch` fallback to `getSupabaseClient()` / `createAdminClient()`. Keep all Mid Escalation reads/writes purely on `prisma.c1MidEscalation` and `prisma.$queryRawUnsafe`.
  - In `lib/supabaseApi.ts`, remove `createAdminClient` alias and replace any remaining `getSupabaseClient()` usage with Prisma queries.

- [ ] **Step 2: Migrate `lib/supabaseOverdueApi.ts` completely to Prisma/Neon**
  - Replace all `supabase.from(...)` and `supabase.rpc(...)` calls in `lib/supabaseOverdueApi.ts` with `prisma.c1OverdueAlert`, `prisma.c1OutstandingStagingRow`, `prisma.c1Assignment`, `prisma.c1FollowUpLog`, `prisma.a1Customer`, `prisma.b2Register`, and `prisma.$queryRawUnsafe`.
  - Remove `import { type SupabaseClient } from "@supabase/supabase-js"` and `import { createAdminClient } from "@/lib/server/admin"`.

- [ ] **Step 3: Clean up `lib/server/documentStorageCleanup.ts` and `app/api/v1/**` routes**
  - Remove `createAdminClient()` / `getSupabaseClient()` imports and fallback branches in `app/api/v1/analytics/macro/route.ts`, `app/api/v1/overdue/[invoiceId]/assign/route.ts`, `app/api/v1/overdue/[invoiceId]/progress/route.ts`, `app/api/v1/overdue/staff/route.ts`, `app/api/v1/overdue/evaluate/route.ts`, `app/api/v1/overdue-alerts/route.ts`, `app/api/v1/mid/**`, `app/api/v1/documents/**`, `app/api/v1/customers/**`, and `lib/server/documentStorageCleanup.ts`.
  - Use `prisma` directly everywhere.

- [ ] **Step 4: Verify no `supabase` imports remain in `app/`, `lib/`, `utils/`, `proxy.ts`**
  - Run PowerShell `Select-String` across `app`, `lib`, `utils`, `proxy.ts` to confirm zero `@supabase/*` or `createAdminClient` references remain.

---

### Task 4: Remove Legacy Supabase Files, Packages, and Update Tests + `README.md`

**Files:**
- Delete: `lib/server/admin.ts`, `lib/supabase.ts`, `utils/supabase/server.ts`, `utils/supabase/middleware.ts`
- Modify: `package.json` (remove `@supabase/supabase-js` and `@supabase/ssr`)
- Modify: `tests/` (update any test referencing `createAdminClient` or `@supabase/*` and add a zero-Supabase check to `tests/c1-pure-neon-verification.test.mjs`)
- Modify: `README.md` (remove `SUPABASE_*` env vars, document 100% Pure Neon Auth + DB + Object Storage; strictly NO `;`, NO `—`, NO emojis)

- [ ] **Step 1: Delete `lib/server/admin.ts`, `lib/supabase.ts`, `utils/supabase/server.ts`, `utils/supabase/middleware.ts`**
  - Remove the dead Supabase client files and empty `utils/supabase` directory.

- [ ] **Step 2: Uninstall `@supabase/supabase-js` and `@supabase/ssr`**
  - Run `pnpm remove @supabase/supabase-js @supabase/ssr`.

- [ ] **Step 3: Update `tests/` and run full test suite + build**
  - Add an assertion in `tests/c1-pure-neon-verification.test.mjs` verifying `package.json` and `app/`, `lib/`, `proxy.ts` contain zero `@supabase/` imports.
  - Update `README.md` to reflect 100% Pure Neon architecture (Auth via `jose` JWT + `bcryptjs` + Neon `users`/`b2_register`, Database via Prisma + Neon Postgres, Storage via `files-sdk` + Neon Object Storage) while passing `tests/readme-format.test.mjs` (no `;`, no `—`, no emojis).
  - Run `pnpm test`, `npx tsc --noEmit`, and `npx next build` and verify all checks pass.
