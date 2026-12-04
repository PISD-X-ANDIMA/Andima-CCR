# Manager-Only CCR Access & Staff Restriction Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ensure **only** users with the **Manager (`MANAGEMENT`)** role can access the CCR module and APIs, preserve the real `STAFF` role during login/registration, and disable the Finance/CCR card on the Landing Page with a clear `"Anda tidak memiliki akses (Khusus Manager)"` / `"No access (Manager only)"` state for Staff users.

**Architecture:** Restore true `STAFF` vs `MANAGEMENT` role resolution in `app/api/auth/login/route.ts`, `lib/server/registration.ts`, `lib/server/authorization.ts`, and `components/account-provider.tsx`. Restrict `canUseCcr`, `canUpload`, `canManage`, and CCR page routes in `proxy.ts` exclusively to `MANAGEMENT`, while `app/page.tsx` and `components/landing/LandingPage.tsx` lock the CCR/Finance module card for `STAFF` users and show a clear access-restricted message.

**Tech Stack:** Next.js 16 (App Router, Proxy Middleware), React 19, TypeScript, Prisma + Neon Postgres, Jose JWT.

## Global Constraints

- **DO NOT** run `db:seed`, re-seed data, or run database migrations.
- **DO NOT** modify existing user records in `users` or `b2_register`.
- Preserve full CCR access (Upload, Delete, Preview, Record Payments, Overdue Assign PIC, Follow-Up Create/Edit/Delete) for `MANAGEMENT` (Manager) users.
- Keep `STAFF` users strictly at `STAFF` role (`"Staff"` display label) and block their access to CCR pages, APIs, and the Landing Page CCR card.

## Review Focus

- **Login & Session Accuracy:** Logging in as a Staff account must set session `role: "STAFF"` and display `"Staff"` on the Landing Page, NOT `"Manager"` / `"MANAGEMENT"`.
- **Landing Page CCR Card Lock:** For `STAFF`, the Finance/CCR card must be non-clickable (not a `<Link href="/sales-overview">`), visually locked (`Lock` icon), and display *"Anda tidak memiliki akses (Khusus Manager)"* (ID) / *"No access (Manager only)"* (EN).
- **Direct URL Guard (`proxy.ts`):** If a `STAFF` user navigates directly to `/sales-overview`, `/uploaded-documents`, `/customer-analytics`, or `/overdue-alert`, `proxy.ts` must redirect them to `/?denied=ccr` where the warning banner is shown.
- **API Guard (`403 FORBIDDEN`):** Every CCR API route using `canUseCcr`, `canUpload`, or `canManage` must reject `STAFF` with `403`.

---

### Task 1: Preserve Real Roles in Login, Registration, and Account Provider

**Files:**
- Modify: `app/api/auth/login/route.ts:57-75`
- Modify: `lib/server/registration.ts:23-48,103-138`
- Modify: `app/api/auth/register/route.ts:58-60`
- Modify: `components/account-provider.tsx:24-30`

**Interfaces:**
- Produces: Real `"STAFF" | "MANAGEMENT"` role in JWT session, `POST /api/auth/login` response, `GET /api/v1/account/me`, and `accountRole()` display (`"Manager"` vs `"Staff"`).

- [ ] **Step 1: Keep real role in `app/api/auth/login/route.ts`**

Derive `const resolvedRole = rawRole === "MANAGEMENT" || rawRole === "MANAGER" ? "MANAGEMENT" : "STAFF";` (only allowing `APPROVED` / `PROVISIONED` active accounts) instead of forcing `"MANAGEMENT"` for everyone.

- [ ] **Step 2: Restore title-based `STAFF` vs `MANAGEMENT` resolution in `lib/server/registration.ts` and `app/api/auth/register/route.ts`**

Restore `resolveCcrRoleFromTitle` / `resolvePositionCcrRole` returning `"STAFF" | "MANAGEMENT"` (`appRole: resolvedRole === "MANAGEMENT" ? "MANAGER" : "EMPLOYEE"`), and allow `role === "STAFF" || role === "MANAGEMENT"` in `app/api/auth/register/route.ts` eligible position list.

- [ ] **Step 3: Return `"Staff"` for `STAFF` and `"Manager"` for `MANAGEMENT` in `components/account-provider.tsx`**

Update `accountRole(role, fallback)` so `"MANAGEMENT"` / `"MANAGER"` returns `"Manager"` and `"STAFF"` returns `"Staff"`.

---

### Task 2: Enforce Manager-Only Access in Server Authorization & `proxy.ts`

**Files:**
- Modify: `lib/server/authorization.ts:5-84`
- Modify: `app/api/v1/analytics/macro/route.ts:111`
- Modify: `proxy.ts:1-11`

**Interfaces:**
- Produces: `isProvisionedCcr(profile)` returning true **only** when `profile.resolved_role === "MANAGEMENT"`.

- [ ] **Step 1: Restrict `lib/server/authorization.ts` to `MANAGEMENT` only**

Restore `CcrRole = "STAFF" | "MANAGEMENT"` in `role(value)` so `getCcrProfile` accurately reports `"STAFF"` vs `"MANAGEMENT"`, and update `isProvisionedCcr(profile)` (and thus `canUseCcr`, `canUpload`, `canManage`) to require `profile.resolved_role === "MANAGEMENT"`. Keep `app/api/v1/analytics/macro/route.ts` `can_upload: role === "MANAGEMENT"`.

- [ ] **Step 2: Protect CCR page routes in `proxy.ts`**

In `proxy.ts`, check if `pathname` is a CCR route (`/sales-overview`, `/uploaded-documents`, `/customer-analytics`, `/overdue-alert`, `/data-upload`, `/data-management`, `/employee-report-ticket`). When `auth_token` verifies to a valid session whose `role` is not `"MANAGEMENT"` / `"MANAGER"`, redirect to `/?denied=ccr`.

---

### Task 3: Lock CCR Card on Landing Page for Staff Users

**Files:**
- Modify: `app/page.tsx:13-66`
- Modify: `components/landing/LandingPage.tsx:96-270`

**Interfaces:**
- Consumes: `canAccessCcr?: boolean`, `accessDenied?: boolean` props on `LandingPage`

- [ ] **Step 1: Pass `canAccessCcr`, formatted `roleLabel`, and `accessDenied` from `app/page.tsx`**

Accept `searchParams?: Promise<{ denied?: string }>`, format `displayRole` (`"Manager"` for `MANAGEMENT`/`MANAGER`, `"Staff"` for `STAFF`), compute `canAccessCcr = normalizedRole === "MANAGEMENT" || normalizedRole === "MANAGER"`, and pass them to `<LandingPage userName={displayName} roleLabel={displayRole} canAccessCcr={canAccessCcr} accessDenied={resolvedSearchParams?.denied === "ccr"} />`.

- [ ] **Step 2: Render locked/disabled CCR card for non-Managers in `components/landing/LandingPage.tsx`**

Add localized `noAccess` strings:
- ID: `"Anda tidak memiliki akses (Khusus Manager)"`
- EN: `"No access (Manager only)"`
For `module.id === "finance"`, mark `hasAccess = Boolean(module.available && canAccessCcr)`. When `!hasAccess` on `finance`, render a non-interactive card (`aria-disabled="true"`, `opacity-75 cursor-not-allowed`, `Lock` icon, and `copy.noAccess` label) instead of a clickable `<Link>`.

- [ ] **Step 3: Verify lint, typecheck, tests, and Next build**

Run:
1. `npm run lint`
2. `npm run typecheck`
3. `node --test --test-concurrency=2 tests/full-content-skeleton.test.mjs tests/navbar-skeleton.test.mjs tests/ui-components-design.test.mjs tests/performance-optimization.test.mjs tests/c1-pure-neon-verification.test.mjs`
4. `npm run build`
Expected: All exit with code `0`.
